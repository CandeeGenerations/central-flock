// Replay check for /webhooks/* (plans/tanstack-migration.md, Phase 4 step 3): sends the same requests
// to the Express app and to a running Start build and compares what a caller could tell apart:
// status, Content-Type, the rate-limit headers and the exact body text (so JSON key order counts).
//
// The Express side runs in this process, as Nitro's bridge served it (createApp({serveClient: false})),
// on the database in CENTRAL_FLOCK_DB_PATH. Give the Start server its own copy of the same seeded
// database, freshly started (the rate-limit buckets must both be empty):
//
//   pnpm db:migrate && pnpm db:seed          (into one file, then copy it twice)
//   <start the Start build on copy A, with CENTRAL_FLOCK_INTERNAL_SECRET=s>
//   CENTRAL_FLOCK_SANDBOX=1 CENTRAL_FLOCK_DB_PATH=<copy B> CENTRAL_FLOCK_INTERNAL_SECRET=s \
//     npx tsx scripts/webhooks-replay.ts http://localhost:<start port>
//
// Exits 1 if any response differs. The last case drains the 120/minute bucket on both servers.
import type {AddressInfo} from 'node:net'

const startBase = process.argv[2]
const secret = process.env.CENTRAL_FLOCK_INTERNAL_SECRET
if (!startBase || !secret || !process.env.CENTRAL_FLOCK_DB_PATH) {
  console.error(
    'usage: CENTRAL_FLOCK_DB_PATH=… CENTRAL_FLOCK_INTERNAL_SECRET=… tsx scripts/webhooks-replay.ts <start base url>',
  )
  process.exit(2)
}

interface Case {
  name: string
  method?: string
  path: string
  /** A JSON value, or a raw string sent as is. */
  body?: unknown
  contentType?: string | null
  secret?: string | null
}

const today = new Date()
const sunday = (() => {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d.toISOString().slice(0, 10)
})()
const wednesday = (() => {
  const [y, m, d] = sunday.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 3)).toISOString().slice(0, 10)
})()
// Well after any Correction either server logs during the run, so a Tally always lands.
const tappedAt = new Date(Date.now() + 60_000).toISOString()

const cases: Case[] = [
  // Quotes
  {name: 'quotes: new quote', method: 'POST', path: '/webhooks/quotes', body: quote('replay-1')},
  {name: 'quotes: same externalId (update)', method: 'POST', path: '/webhooks/quotes', body: quote('replay-1')},
  {
    name: 'quotes: hashtag string',
    method: 'POST',
    path: '/webhooks/quotes',
    body: {...quote('replay-2'), tags: '#Joy #Hope'},
  },
  {name: 'quotes: missing fields', method: 'POST', path: '/webhooks/quotes', body: {externalId: 'x'}},
  {name: 'quotes: wrong secret', method: 'POST', path: '/webhooks/quotes', body: quote('replay-3'), secret: 'wrong'},
  {name: 'quotes: no secret', method: 'POST', path: '/webhooks/quotes', body: quote('replay-3'), secret: null},
  {
    name: 'quotes: malformed JSON',
    method: 'POST',
    path: '/webhooks/quotes',
    body: '{"externalId": ',
    contentType: 'application/json',
  },
  {
    name: 'quotes: malformed JSON, wrong secret',
    method: 'POST',
    path: '/webhooks/quotes',
    body: '{nope',
    contentType: 'application/json',
    secret: 'wrong',
  },
  {
    name: 'quotes: JSON string body (strict)',
    method: 'POST',
    path: '/webhooks/quotes',
    body: '"hello"',
    contentType: 'application/json',
  },
  {name: 'quotes: text body', method: 'POST', path: '/webhooks/quotes', body: 'hello', contentType: 'text/plain'},
  {name: 'quotes: GET (no such method)', path: '/webhooks/quotes'},
  {name: 'quotes: trailing slash', method: 'POST', path: '/webhooks/quotes/', body: quote('replay-4')},
  // RSVP
  {name: 'rsvp: get', path: '/webhooks/rsvp/seed-rsvp-1'},
  {name: 'rsvp: get unknown token', path: '/webhooks/rsvp/no-such-token'},
  {name: 'rsvp: get, wrong secret', path: '/webhooks/rsvp/seed-rsvp-1', secret: 'wrong'},
  {name: 'rsvp: get, encoded token', path: '/webhooks/rsvp/seed%2Drsvp%2D2'},
  {
    name: 'rsvp: yes, party of 3',
    method: 'POST',
    path: '/webhooks/rsvp/seed-rsvp-1',
    body: {status: 'yes', headcount: 3, note: ' hi '},
  },
  {name: 'rsvp: change to no', method: 'POST', path: '/webhooks/rsvp/seed-rsvp-1', body: {status: 'no'}},
  {name: 'rsvp: maybe without headcount', method: 'POST', path: '/webhooks/rsvp/seed-rsvp-2', body: {status: 'maybe'}},
  {name: 'rsvp: bad status', method: 'POST', path: '/webhooks/rsvp/seed-rsvp-1', body: {status: 'perhaps'}},
  {
    name: 'rsvp: headcount 500',
    method: 'POST',
    path: '/webhooks/rsvp/seed-rsvp-1',
    body: {status: 'yes', headcount: 500},
  },
  {name: 'rsvp: post unknown token', method: 'POST', path: '/webhooks/rsvp/no-such-token', body: {status: 'yes'}},
  {name: 'rsvp: post, no body', method: 'POST', path: '/webhooks/rsvp/seed-rsvp-3', contentType: null},
  {name: 'rsvp: no token', path: '/webhooks/rsvp'},
  // Attendance
  {name: 'attendance: session', path: '/webhooks/attendance/seed-recorder-token'},
  {name: 'attendance: unknown recorder', path: '/webhooks/attendance/no-such-token'},
  {name: 'attendance: record', path: `/webhooks/attendance/seed-recorder-token/record/1/${sunday}`},
  {name: 'attendance: record, bad date', path: '/webhooks/attendance/seed-recorder-token/record/1/2026-1-1'},
  {name: 'attendance: record, bad id', path: `/webhooks/attendance/seed-recorder-token/record/abc/${sunday}`},
  {name: 'attendance: record, missing date', path: '/webhooks/attendance/seed-recorder-token/record/1'},
  {name: 'attendance: week', path: `/webhooks/attendance/seed-recorder-token/week/${sunday}`},
  {name: 'attendance: week, not a Sunday', path: `/webhooks/attendance/seed-recorder-token/week/${wednesday}`},
  {name: 'attendance: week, unknown recorder', path: `/webhooks/attendance/no-such-token/week/${sunday}`},
  {
    name: 'attendance: correction',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, attendance: 50, streaming: 10, editId: 'replay-e1'},
  },
  {
    name: 'attendance: correction repeat',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, attendance: 51, streaming: 11, editId: 'replay-e1'},
  },
  {
    name: 'attendance: tally',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, field: 'attendance', adjustment: 1, tappedAt, editId: 'replay-e2'},
  },
  {
    name: 'attendance: tally repeat',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, field: 'attendance', adjustment: 1, tappedAt, editId: 'replay-e2'},
  },
  {
    name: 'attendance: tally, bad field',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, field: 'x', adjustment: 1, tappedAt},
  },
  {
    name: 'attendance: tally, no tappedAt',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, field: 'streaming', adjustment: -1},
  },
  {
    name: 'attendance: wrong weekday',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: wednesday, attendance: 5},
  },
  {
    name: 'attendance: unknown service time',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 99, date: sunday, attendance: 5},
  },
  {
    name: 'attendance: neither count',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday},
  },
  {
    name: 'attendance: bad count',
    method: 'POST',
    path: '/webhooks/attendance/seed-recorder-token/record',
    body: {serviceTimeId: 1, date: sunday, attendance: -4},
  },
  {
    name: 'attendance: unknown recorder, post',
    method: 'POST',
    path: '/webhooks/attendance/no-such-token/record',
    body: {serviceTimeId: 1, date: sunday, attendance: 5},
  },
  {name: 'attendance: GET on record (no such method)', path: '/webhooks/attendance/seed-recorder-token/record'},
  // Sermons
  {name: 'sermons: speaker keys', path: '/webhooks/sermons/speaker-keys'},
  {name: 'sermons: speaker keys, HEAD', method: 'HEAD', path: '/webhooks/sermons/speaker-keys'},
  {
    name: 'sermons: unknown service code',
    method: 'POST',
    path: '/webhooks/sermons',
    body: {serviceCode: 'satam', date: sunday, transcript: 'x'},
  },
  {
    name: 'sermons: bad date',
    method: 'POST',
    path: '/webhooks/sermons',
    body: {serviceCode: 'sunam', date: '12/6/2026', transcript: 'x'},
  },
  {
    name: 'sermons: no transcript',
    method: 'POST',
    path: '/webhooks/sermons',
    body: {serviceCode: 'sunam', date: sunday, transcript: '  '},
  },
  {
    name: 'sermons: default speaker key',
    method: 'POST',
    path: '/webhooks/sermons',
    body: {serviceCode: 'sunam', date: sunday, transcript: 'In the beginning.'},
  },
  {
    name: 'sermons: create (202)',
    method: 'POST',
    path: '/webhooks/sermons',
    body: {
      serviceCode: 'sunam',
      date: sunday,
      speakerKey: 'Aaron',
      transcript: 'In the beginning.',
      sourceFile: 'replay.m4a',
    },
  },
  {
    name: 'sermons: duplicate (409)',
    method: 'POST',
    path: '/webhooks/sermons',
    body: {serviceCode: 'sunam', date: sunday, speakerKey: 'aaron', transcript: 'Again.'},
  },
  {name: 'sermons: no body', method: 'POST', path: '/webhooks/sermons', contentType: null},
  // Nursery
  {name: 'nursery: coming Sunday', path: '/webhooks/nursery/day'},
  {name: 'nursery: given date', path: `/webhooks/nursery/day?date=${sunday}`},
  {name: 'nursery: padded date', path: `/webhooks/nursery/day?date=%20${sunday}%20`},
  {name: 'nursery: empty date', path: '/webhooks/nursery/day?date='},
  {name: 'nursery: bad date', path: '/webhooks/nursery/day?date=Dec%206'},
  {name: 'nursery: date given twice', path: `/webhooks/nursery/day?date=${sunday}&date=nope`},
  {name: 'nursery: POST (no such method)', method: 'POST', path: '/webhooks/nursery/day', body: {}},
  // Unknown paths under /webhooks
  {name: '/webhooks itself', path: '/webhooks'},
  {name: 'unknown webhook', path: '/webhooks/nope/deeper'},
  {name: 'unknown webhook, wrong secret', path: '/webhooks/nope', secret: 'wrong'},
]

function quote(externalId: string) {
  return {
    externalId,
    author: 'Replay Check',
    dateCaptured: 'Dec 1, 2026 at 9:00 AM',
    summary: 'A summary',
    quoteText: 'A quote — Someone Famous',
    tags: ['#one', 'two'],
  }
}

interface Seen {
  status: number
  contentType: string | null
  rateLimit: string | null
  rateLimitPolicy: string | null
  retryAfter: string | null
  body: string
}

async function send(base: string, c: Case): Promise<Seen> {
  const headers: Record<string, string> = {}
  const s = c.secret === undefined ? secret! : c.secret
  if (s !== null) headers['X-Internal-Secret'] = s
  let body: string | undefined
  if (c.body !== undefined) {
    body = typeof c.body === 'string' ? c.body : JSON.stringify(c.body)
    const type = c.contentType === undefined ? 'application/json' : c.contentType
    if (type) headers['Content-Type'] = type
  } else if (c.method === 'POST') {
    body = ''
  }
  const res = await fetch(base + c.path, {method: c.method ?? 'GET', headers, body, redirect: 'manual'})
  return {
    status: res.status,
    contentType: res.headers.get('content-type'),
    // The reset time is seconds-until-reset, which can tick between the two requests.
    rateLimit: res.headers.get('ratelimit')?.replace(/; t=\d+$/, '; t=…') ?? null,
    rateLimitPolicy: res.headers.get('ratelimit-policy'),
    retryAfter: res.headers.get('retry-after') === null ? null : 'set',
    body: await res.text(),
  }
}

function diff(a: Seen, b: Seen): string[] {
  return (Object.keys(a) as Array<keyof Seen>)
    .filter((k) => a[k] !== b[k])
    .map((k) => `${k}: express=${JSON.stringify(a[k]).slice(0, 300)} start=${JSON.stringify(b[k]).slice(0, 300)}`)
}

async function main() {
  process.env.CENTRAL_FLOCK_SANDBOX = '1'
  const {createApp} = await import('../server/app.js')
  const server = createApp({serveClient: false}).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  const expressBase = `http://localhost:${(server.address() as AddressInfo).port}`

  let failures = 0
  const rows: string[] = []
  const record = (name: string, a: Seen, b: Seen) => {
    const d = diff(a, b)
    if (d.length) failures++
    rows.push(`${d.length ? 'DIFF' : 'same'}  ${String(a.status).padEnd(3)} ${name}`)
    for (const line of d) rows.push(`        ${line}`)
  }

  for (const c of cases) record(c.name, await send(expressBase, c), await send(startBase, c))

  // Drain the shared 120/minute bucket: both must refuse at the same request, with the same 429.
  const probe: Case = {name: 'rate limit', path: '/webhooks/sermons/speaker-keys'}
  let firstRefusal: number | null = null
  for (let i = 1; i <= 130; i++) {
    const [a, b] = [await send(expressBase, probe), await send(startBase, probe)]
    if (a.status === 429 || b.status === 429 || diff(a, b).length) {
      record(`rate limit: probe ${i} after the cases`, a, b)
      if (a.status === 429 && b.status === 429) {
        firstRefusal = i
        record(
          'rate limit: next refusal, wrong secret',
          await send(expressBase, {...probe, secret: 'wrong'}),
          await send(startBase, {...probe, secret: 'wrong'}),
        )
        break
      }
    }
  }

  server.close()
  console.log(rows.join('\n'))
  console.log(
    `\n${cases.length + (firstRefusal ? 2 : 0)} cases compared, ${failures} differ.` +
      (firstRefusal ? ` Both answered 429 from probe ${firstRefusal} on.` : ' No 429 seen.'),
  )
  process.exit(failures ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exit(2)
})
