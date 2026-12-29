/**
 * Checks Central Flock's MCP server end to end the way a Bot uses it (plans/central-flock-mcp.md
 * decision 13): the MCP SDK's own client discovers the OAuth server, registers, signs in through the
 * consent page (clicked in a headless browser), lists its tools and calls each read tool. It runs
 * each write Area's tools in a round trip that leaves nothing behind (the calendar's: add, edit, look
 * up, delete; Special Music's: switch and switch back, change notes and put them back), except two
 * things a Bot can't delete: one prayer chain Draft named "mcp-check", reused on later runs, and one
 * Passage named "mcp-check" per run. Then it refreshes its token, and checks that the old refresh
 * token no longer works.
 *
 *   pnpm mcp:check                                   # the local dev server (pnpm dev)
 *   pnpm mcp:check https://<pr-environment>.up.railway.app
 *
 * Meant for PR environments and local runs, which have no login. Grok is the only Bot that signs in
 * to production; don't point this at it.
 */
import {type OAuthClientProvider, UnauthorizedError} from '@modelcontextprotocol/sdk/client/auth.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type {OAuthClientInformationMixed, OAuthTokens} from '@modelcontextprotocol/sdk/shared/auth.js'
import {createRequire} from 'node:module'

const base = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '')
if (new URL(base).hostname === 'flock.cgen.cc') {
  console.error('Not against production: only Grok signs in there.')
  process.exit(1)
}
const REDIRECT = 'http://localhost:8976/callback'

// Playwright is installed in the cloud sandbox, not as a project dependency.
const {chromium} = createRequire(import.meta.url)('playwright') as typeof import('playwright')

let pendingCode: Promise<string> | undefined

class CheckProvider implements OAuthClientProvider {
  info?: OAuthClientInformationMixed
  saved?: OAuthTokens
  verifier = ''
  get redirectUrl() {
    return REDIRECT
  }
  get clientMetadata() {
    return {
      client_name: 'mcp-check',
      redirect_uris: [REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_post',
    }
  }
  clientInformation() {
    return this.info
  }
  saveClientInformation(info: OAuthClientInformationMixed) {
    this.info = info
  }
  tokens() {
    return this.saved
  }
  saveTokens(tokens: OAuthTokens) {
    this.saved = tokens
  }
  saveCodeVerifier(verifier: string) {
    this.verifier = verifier
  }
  codeVerifier() {
    return this.verifier
  }
  redirectToAuthorization(url: URL) {
    pendingCode = consent(url)
  }
}

/** Opens the consent page, clicks Allow and returns the code it redirects back with. */
async function consent(url: URL): Promise<string> {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    let code: string | undefined
    await page.route(`${REDIRECT}**`, async (route) => {
      const back = new URL(route.request().url())
      code = back.searchParams.get('code') ?? undefined
      if (!code) throw new Error(`Consent came back without a code: ${back.search}`)
      await route.fulfill({status: 200, body: 'ok'})
    })
    await page.goto(url.toString())
    const allow = page.getByRole('button', {name: 'Allow'})
    await allow.waitFor({timeout: 30_000}).catch(async () => {
      throw new Error(`No Allow button (a login page?): ${(await page.textContent('body'))?.slice(0, 300)}`)
    })
    console.log(
      `✓ consent page: ${(
        await page
          .getByText(/to use Central Flock\?$/)
          .first()
          .textContent()
      )?.trim()}`,
    )
    await allow.click()
    await page.waitForURL(`${REDIRECT}**`, {timeout: 30_000})
    return code!
  } finally {
    await browser.close()
  }
}

async function connect(provider: CheckProvider): Promise<Client> {
  const client = new Client({name: 'mcp-check', version: '1.0.0'})
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {authProvider: provider})
  try {
    await client.connect(transport)
  } catch (error) {
    if (!(error instanceof UnauthorizedError) || !pendingCode) throw error
    await transport.finishAuth(await pendingCode)
    return connect(provider)
  }
  return client
}

// Arguments for tools that need some; every other tool is called with none.
const SAMPLE_ARGUMENTS: Record<string, Record<string, unknown>> = {
  check_scripture_references: {references: ['John 10:11', 'Psalm 23', 'John 3:40']},
  lookup_calendar_events: {ids: [1, 999999]},
}

async function main() {
  const provider = new CheckProvider()
  const client = await connect(provider)
  console.log(`✓ signed in as client ${provider.info?.client_id} with scope "${provider.saved?.scope}"`)

  const {tools} = await client.listTools()
  console.log(`✓ tools: ${tools.map((t) => t.name).join(', ')}`)
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({name, arguments: args})
    if (result.isError) throw new Error(`${name} failed: ${JSON.stringify(result.content)}`)
    const text = (result.content as {type: string; text?: string}[])[0]?.text ?? ''
    console.log(`✓ ${name}: ${text.replace(/\s+/g, ' ').slice(0, 160)}…`)
    return result.structuredContent as Record<string, unknown>
  }
  for (const tool of tools) {
    if (tool.annotations?.readOnlyHint) await call(tool.name, SAMPLE_ARGUMENTS[tool.name] ?? {})
  }
  const has = (name: string) => tools.some((t) => t.name === name)

  // Calendar — change: add an Event, edit it, look it up, delete it, and see it reported removed.
  if (has('create_calendar_event')) {
    const created = await call('create_calendar_event', {
      date: '2030-01-05',
      title: 'mcp-check\n\n9 am',
      unconfirmed: true,
    })
    const id = created.id as number
    const edited = await call('update_calendar_event', {id, date: '2030-01-06', unconfirmed: false})
    if ((edited.event as {date: string}).date !== '2030-01-06') throw new Error('update_calendar_event did not move it')
    await call('delete_calendar_event', {id})
    if (has('lookup_calendar_events')) {
      const looked = await call('lookup_calendar_events', {ids: [id]})
      if (!(looked.results as {removed: boolean}[])[0].removed) throw new Error('deleted Event not reported removed')
    }
  }
  // Prayer chains — draft: a Bot can't delete a Draft, so reuse the one an earlier run left (named
  // "mcp-check") rather than start another each time.
  if (has('create_prayer_chain_draft')) {
    const {template} = (await call('get_prayer_chain_template', {})) as {
      template: {blanks: {name: string; type: 'text' | 'date'}[]}
    }
    const blanks = Object.fromEntries(
      template.blanks.map((b) => [b.name, b.type === 'date' ? '2030-01-05' : 'mcp-check']),
    )
    const content = template.blanks.length ? {blanks} : {text: 'mcp-check'}
    const waiting = has('get_prayer_chain_drafts')
      ? ((await call('get_prayer_chain_drafts', {})).drafts as {id: number; name: string | null}[])
      : []
    const earlier = waiting.find((d) => d.name === 'mcp-check')
    const draft = earlier
      ? ((await call('update_prayer_chain_draft', {id: earlier.id, ...content})).draft as {id: number})
      : await call('create_prayer_chain_draft', {name: 'mcp-check', ...content})
    const moved = await call('update_prayer_chain_draft', {id: draft.id, sendAt: '2030-01-05T09:00'})
    if ((moved.draft as {sendAt: string}).sendAt !== '2030-01-05T09:00') throw new Error('sendAt not saved')
  }
  // Special Music — change: switch two filled cells and back, then change one cell's notes and back.
  if (has('switch_special_music') && has('get_special_music_schedules')) {
    type Cell = {date: string; service: string; empty: boolean; song: string | null; notes: string | null}
    const {schedules} = (await call('get_special_music_schedules', {})) as {schedules: {id: number}[]}
    const today = new Date().toISOString().slice(0, 10)
    let found: {id: number; cells: Cell[]} | undefined
    for (const s of schedules) {
      const {cells} = (await call('get_special_music_schedule', {schedule: s.id})) as {cells: Cell[]}
      const filled = cells.filter((c) => !c.empty && c.date > today)
      if (filled.length >= 2) {
        found = {id: s.id, cells: filled}
        break
      }
    }
    if (!found) {
      console.log('– no schedule with two filled cells after today; skipped the Special Music round trip')
    } else {
      const [first, second] = found.cells.map(({date, service}) => ({date, service}))
      const switched = await call('switch_special_music', {schedule: found.id, first, second})
      const after = switched.changes as {after: Cell}[]
      if (after[0].after.song !== found.cells[1].song) throw new Error('switch_special_music did not trade songs')
      await call('switch_special_music', {schedule: found.id, first, second})
      // Notes, not the song: a new song drops the old one's hymn, writer and sheet, which putting the
      // title back wouldn't restore.
      await call('replace_special_music', {schedule: found.id, cell: first, notes: 'mcp-check'})
      const back = await call('replace_special_music', {schedule: found.id, cell: first, notes: found.cells[0].notes})
      if ((back.changes as {after: Cell}[])[0].after.notes !== found.cells[0].notes)
        throw new Error('notes not put back')
    }
  }
  // Devotions — add Passages: a Bot can't delete a Passage, so each run adds one named "mcp-check"
  // (delete it from the pool page). One broken entry shows the rest of a batch still goes in.
  if (has('add_passages')) {
    const added = await call('add_passages', {
      passages: [
        {
          reference: 'Jn 10:11',
          title: 'mcp-check',
          talkingPoints: ['mcp-check one', 'mcp-check two', 'mcp-check three'],
          plannedDate: '2099-01-01',
        },
        {reference: 'Hezekiah 1:1', title: 'mcp-check broken', talkingPoints: ['a', 'b', 'c']},
      ],
    })
    const results = added.results as {ok: boolean; id: number; reference: string; plannedDate: string | null}[]
    if (!results[0].ok || results[0].reference !== 'John 10:11') throw new Error('add_passages did not add it')
    if (results[0].plannedDate !== '2099-01-01') throw new Error('add_passages lost the planned date')
    if (results[1].ok) throw new Error('add_passages took a reference that is not in the Bible')
    if (has('set_passage_planned_dates')) {
      const set = await call('set_passage_planned_dates', {
        passages: [{passageId: results[0].id, plannedDate: '2099-01-02'}],
      })
      const [r] = set.results as {ok: boolean; plannedDate: string | null}[]
      if (!r.ok || r.plannedDate !== '2099-01-02') throw new Error('set_passage_planned_dates did not set it')
    }
    if (has('set_passage_subcodes')) {
      const set = await call('set_passage_subcodes', {passages: [{passageId: results[0].id, subcode: 'mcp-check'}]})
      const [r] = set.results as {ok: boolean; subcode: string | null}[]
      if (!r.ok || r.subcode !== 'mcp-check') throw new Error('set_passage_subcodes did not set it')
    }
  }
  // Devotions — edit: set the newest devotion's subcode and put it back (two Changes in its History).
  if (has('update_devotions') && has('get_devotions')) {
    const today = new Date().toISOString().slice(0, 10)
    const {devotions} = (await call('get_devotions', {from: '2000-01-01', to: today})) as {
      devotions: {number: number; subcode: string | null}[]
    }
    const last = devotions.at(-1)
    if (!last) console.log('– no devotions; skipped the devotion round trip')
    else {
      const set = await call('update_devotions', {devotions: [{number: last.number, subcode: 'mcp-check'}]})
      if (!(set.results as {ok: boolean}[])[0].ok) throw new Error('update_devotions did not edit it')
      await call('update_devotions', {devotions: [{number: last.number, subcode: last.subcode}]})
    }
  }
  await client.close()

  // Refresh: a new pair, and the old refresh token is spent.
  const old = provider.saved!
  const body = (refresh: string) =>
    new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refresh,
      client_id: provider.info!.client_id,
      client_secret: (provider.info as {client_secret?: string}).client_secret ?? '',
    })
  const refreshed = await fetch(`${base}/oauth/token`, {method: 'POST', body: body(old.refresh_token!)})
  if (!refreshed.ok) throw new Error(`refresh failed: ${refreshed.status} ${await refreshed.text()}`)
  console.log('✓ refresh token swapped for a new pair')
  const reused = await fetch(`${base}/oauth/token`, {method: 'POST', body: body(old.refresh_token!)})
  if (reused.status !== 400) throw new Error(`old refresh token still works: ${reused.status}`)
  console.log('✓ the old refresh token no longer works')
  console.log(`\nAll good. The Bot "mcp-check" now shows in ${base}/settings; switch it off there.`)
}

main().catch((error) => {
  console.error('✗', error)
  process.exit(1)
})
