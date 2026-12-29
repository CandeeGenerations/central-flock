import {eq} from 'drizzle-orm'
import type {BetterSQLite3Database} from 'drizzle-orm/better-sqlite3'
import {gzipSync} from 'node:zlib'

import * as schema from './schema.js'

// Fake data for an empty database: PR test environments and local agent runs (ADR 0043). Never a
// copy of anyone real. Every phone number is in the fictional 555-0100–0199 range, so a leaked
// send could never reach a person.
//
// Written against the Drizzle schema on purpose: when a column it fills is renamed or removed,
// this stops compiling. A new table or feature should add rows here in the same change.
//
// Not seeded yet (pages open empty): hymns, music schedules, quotes, prayer sheets, Sunday School
// rolls and stats, workers' notes, fair booth, events story, sermons. Calendar Print has a few Events
// this month and next, no page details.

type Db = BetterSQLite3Database<typeof schema>

const FIRST = [
  'Aaron',
  'Abigail',
  'Benjamin',
  'Bethany',
  'Caleb',
  'Charity',
  'Daniel',
  'Deborah',
  'Elijah',
  'Esther',
  'Gideon',
  'Grace',
  'Hannah',
  'Isaac',
  'Joanna',
  'Jonah',
  'Lydia',
  'Micah',
  'Miriam',
  'Nathan',
  'Naomi',
  'Phoebe',
  'Priscilla',
  'Reuben',
  'Ruth',
  'Samuel',
  'Sarah',
  'Silas',
  'Tabitha',
  'Timothy',
]
const LAST = ['Archer', 'Baker', 'Carter', 'Dawson', 'Ellis', 'Fletcher', 'Garner', 'Hollis', 'Irwin', 'Jarvis']

const pad = (n: number) => String(n).padStart(2, '0')
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const sqlDateTime = (d: Date) => `${isoDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`

type MusicLineRoleSeed = (typeof schema.musicScheduleLines.$inferInsert)['role']

export function fakePhone(i: number): {e164: string; display: string} {
  const line = 100 + (i % 100) // 0100–0199
  return {e164: `+1202555${String(line).padStart(4, '0')}`, display: `(202) 555-${String(line).padStart(4, '0')}`}
}

function sundaysOfMonth(year: number, month0: number): string[] {
  const out: string[] = []
  const d = new Date(year, month0, 1)
  while (d.getMonth() === month0) {
    if (d.getDay() === 0) out.push(isoDate(d))
    d.setDate(d.getDate() + 1)
  }
  return out
}

export function isEmpty(db: Db): boolean {
  return db.select({id: schema.people.id}).from(schema.people).limit(1).all().length === 0
}

export function seedDatabase(db: Db, today = new Date()): void {
  db.transaction((tx) => {
    // --- Service times (server/db/index.ts also seeds these on boot; repeated for tests) -------
    if (tx.select().from(schema.serviceTimes).all().length === 0) {
      tx.insert(schema.serviceTimes)
        .values([
          {name: 'Sunday 9:45am', dayOfWeek: 0, time: '09:45', sortOrder: 1},
          {name: 'Sunday 11:00am', dayOfWeek: 0, time: '11:00', sortOrder: 2},
          {name: 'Sunday 6:30pm', dayOfWeek: 0, time: '18:30', sortOrder: 3},
          {name: 'Wednesday 7:30pm', dayOfWeek: 3, time: '19:30', sortOrder: 4},
        ])
        .run()
    }
    const services = tx.select().from(schema.serviceTimes).all()
    const sunday11 = services.find((s) => s.time === '11:00') ?? services[0]
    const sunday945 = services.find((s) => s.time === '09:45') ?? services[0]
    const sunday630 = services.find((s) => s.time === '18:30') ?? services[0]

    // --- People -------------------------------------------------------------------------------
    const people = FIRST.map((firstName, i) => {
      const phone = fakePhone(i)
      return tx
        .insert(schema.people)
        .values({
          firstName,
          lastName: LAST[i % LAST.length],
          phoneNumber: phone.e164,
          phoneDisplay: phone.display,
          status: i === 28 ? 'inactive' : i === 29 ? 'do_not_contact' : 'active',
          birthMonth: (i % 12) + 1,
          birthDay: (i % 27) + 1,
          birthYear: 1960 + i,
          isPreacher: i === 0,
        })
        .returning()
        .get()
    })
    // A birthday today, so the Home birthday surfaces have something to show.
    tx.insert(schema.people)
      .values({
        firstName: 'Birthday',
        lastName: 'Today',
        phoneNumber: fakePhone(40).e164,
        phoneDisplay: fakePhone(40).display,
        birthMonth: today.getMonth() + 1,
        birthDay: today.getDate(),
      })
      .run()

    // --- Groups and households ----------------------------------------------------------------
    const groupDefs = [
      {name: 'Prayer Warriors', description: 'Prayer chain', members: people.slice(0, 15)},
      {name: 'Choir', description: null, members: people.slice(5, 17)},
      {name: 'Nursery Workers', description: null, members: people.slice(10, 18)},
      {name: 'Ushers', description: null, members: people.slice(18, 24)},
      {name: 'Youth Parents', description: null, members: people.slice(20, 28)},
    ]
    const groups = groupDefs.map((g) => {
      const row = tx.insert(schema.groups).values({name: g.name, description: g.description}).returning().get()
      tx.insert(schema.peopleGroups)
        .values(g.members.map((p) => ({personId: p.id, groupId: row.id})))
        .run()
      return row
    })
    for (let h = 0; h < 6; h++) {
      const household = tx
        .insert(schema.households)
        .values({name: `The ${LAST[h]} Family`})
        .returning()
        .get()
      const members = people.filter((_, i) => i % LAST.length === h).slice(0, 3)
      tx.insert(schema.householdMembers)
        .values(members.map((p) => ({householdId: household.id, personId: p.id})))
        .run()
    }

    // --- Templates and global variables -------------------------------------------------------
    const prayerChain = tx
      .insert(schema.templates)
      .values({
        name: 'Prayer Chain',
        content: 'Prayer Warriors, please pray for {{need}}. Thank you, {{firstName}}!',
        customVariables: JSON.stringify([{name: 'need', type: 'text'}]),
      })
      .returning()
      .get()
    tx.insert(schema.templates)
      .values([
        {name: 'Service Reminder', content: 'Hi {{firstName}}, see you Sunday at {{serviceTime}}!'},
        {name: 'Thank You', content: 'Thank you for serving, {{firstName}}.'},
      ])
      .run()
    tx.insert(schema.globalVariables)
      .values([
        {name: 'serviceTime', value: '11:00am'},
        {name: 'churchName', value: 'Example Baptist Church'},
      ])
      .run()

    // --- Messages: one sent, one scheduled, and a draft ---------------------------------------
    const prayer = groups[0]
    const prayerMembers = groupDefs[0].members
    const sentAt = new Date(today.getTime() - 3 * 86400_000)
    const sent = tx
      .insert(schema.messages)
      .values({
        content: 'Prayer Warriors, please pray for {{need}}. Thank you, {{firstName}}!',
        totalRecipients: prayerMembers.length,
        sentCount: prayerMembers.length - 1,
        failedCount: 1,
        status: 'completed',
        createdAt: sqlDateTime(sentAt),
        completedAt: sqlDateTime(sentAt),
      })
      .returning()
      .get()
    tx.insert(schema.messageGroups).values({messageId: sent.id, groupId: prayer.id}).run()
    tx.insert(schema.messageRecipients)
      .values(
        prayerMembers.map((p, i) => ({
          messageId: sent.id,
          personId: p.id,
          renderedContent: `Prayer Warriors, please pray for the Hollis family. Thank you, ${p.firstName}!`,
          status: i === 0 ? ('failed' as const) : ('sent' as const),
          errorMessage: i === 0 ? 'Seed data: example failure' : null,
          sentAt: i === 0 ? null : sqlDateTime(sentAt),
        })),
      )
      .run()

    const choir = groups[1]
    const choirMembers = groupDefs[1].members
    const scheduledFor = new Date(today.getTime() + 2 * 86400_000)
    const scheduled = tx
      .insert(schema.messages)
      .values({
        content: 'Hi {{firstName}}, choir practice is Wednesday at 6:30pm.',
        totalRecipients: choirMembers.length,
        status: 'scheduled',
        scheduledAt: scheduledFor.toISOString(),
      })
      .returning()
      .get()
    tx.insert(schema.messageGroups).values({messageId: scheduled.id, groupId: choir.id}).run()
    tx.insert(schema.messageRecipients)
      .values(
        choirMembers.map((p) => ({
          messageId: scheduled.id,
          personId: p.id,
          renderedContent: `Hi ${p.firstName}, choir practice is Wednesday at 6:30pm.`,
        })),
      )
      .run()

    const draft = tx
      .insert(schema.drafts)
      .values({
        name: 'Usher meeting',
        content: 'Hi {{firstName}}, quick usher meeting after the evening service.',
        createdAt: sqlDateTime(new Date(today.getTime() - 4 * 86400_000)),
      })
      .returning()
      .get()
    tx.insert(schema.draftGroups).values({draftId: draft.id, groupId: groups[3].id}).run()
    // A prayer chain Draft a Bot started (plans/central-flock-mcp.md decision 21): "from Grok" in Drafts.
    const botDraft = tx
      .insert(schema.drafts)
      .values({
        content: 'Prayer Warriors, please pray for {{need}}. Thank you, {{firstName}}!',
        templateState: JSON.stringify({
          templateId: prayerChain.id,
          customVarValues: {need: 'the Whitfield family as they travel this weekend'},
          dateValues: {},
          dateFormats: {},
        }),
        botName: 'Grok',
        createdAt: sqlDateTime(new Date(today.getTime() - 86400_000)),
      })
      .returning()
      .get()
    tx.insert(schema.draftGroups).values({draftId: botDraft.id, groupId: prayer.id}).run()
    tx.insert(schema.settings)
      .values([
        {key: 'prayerRequest.groupId', value: String(prayer.id)},
        {key: 'prayerRequest.templateId', value: String(prayerChain.id)},
      ])
      .onConflictDoNothing()
      .run()

    // --- Sign-in --------------------------------------------------------------------------------
    // A Passkey row so Settings → Sign-in shows its list. Its key is not real: it can't sign in, and
    // a PR environment has no login anyway.
    tx.insert(schema.passkeys)
      .values({
        id: 'seed-passkey',
        publicKey: 'c2VlZC1wYXNza2V5LW5vdC1hLXJlYWwta2V5',
        aaguid: 'fbfc3007-154e-4ecc-8c0b-6e020557d7bd',
        name: 'iCloud Keychain',
        createdAt: sqlDateTime(new Date(today.getTime() - 9 * 86400_000)),
        lastUsedAt: sqlDateTime(new Date(today.getTime() - 86400_000)),
      })
      .onConflictDoNothing()
      .run()

    // --- Devotions and the Passage Pool -------------------------------------------------------
    const refs = [
      'John 3:16',
      'Romans 8:28',
      'Psalm 23:1-3',
      'Proverbs 3:5-6',
      'Philippians 4:6-7',
      'Isaiah 40:31',
      'Matthew 6:33',
      'Hebrews 11:1',
      'James 1:2-4',
      '1 John 1:9',
      'Ephesians 2:8-9',
      'Joshua 1:9',
    ]
    const types = ['original', 'revisit', 'favorite', 'guest'] as const
    const devotionStart = new Date(today.getTime() - 20 * 86400_000)
    for (let i = 0; i < 24; i++) {
      const date = new Date(devotionStart.getTime() + i * 86400_000)
      const devotionType = types[i % types.length]
      tx.insert(schema.devotions)
        .values({
          date: isoDate(date),
          number: i < 5 ? 1000 + i : 1001 + i,
          devotionType,
          guestSpeaker: devotionType === 'guest' ? (i % 8 === 3 ? 'Tyler' : 'Gabe') : null,
          // #1010 is an empty-chain revisit matching two originals, so Fix chains asks which one it revisits.
          bibleReference: i === 13 || i === 17 ? refs[2] : i === 9 ? `${refs[0]}; ${refs[4]}` : refs[i % refs.length],
          // #1005 is skipped on purpose and this revisit points back at it, so the audit and the
          // Backfill page have a missing number with a known reference to show. #1018's chain stops
          // at revisit #1014, so the audit's Fix chains has a root and an earlier revisit to add.
          referencedDevotions: i === 21 ? '[1005]' : i === 13 ? '[1013]' : i === 17 ? '[1014]' : null,
          title: `Example devotion ${i < 5 ? 1000 + i : 1001 + i}`,
          talkingPoints: '- First point\n- Second point\n- Third point',
          produced: i < 18,
          youtube: i < 15,
        })
        .run()
    }
    // Ed's guest devotionals: #991 is marked as a re-air of #990, #992 airs the same verse a year
    // after #991 and #993's subcode names #991, so the audit suggests both as Possible Guest Re-airs.
    for (const [number, daysAgo, guestNumber, bibleReference, subcode, referencedDevotions] of [
      [990, 760, 1, 'Psalm 46:1', null, null],
      [991, 395, 2, 'Psalm 46:1', null, '[990]'],
      [992, 30, 3, 'Psalm 46:1', null, null],
      [993, 25, 4, 'Psalm 46:1-3', '#991', null],
    ] as const) {
      tx.insert(schema.devotions)
        .values({
          date: isoDate(new Date(today.getTime() - daysAgo * 86400_000)),
          number,
          devotionType: 'guest',
          guestSpeaker: 'Ed',
          guestNumber,
          bibleReference,
          subcode,
          referencedDevotions,
          title: `Example devotion ${number}`,
          produced: true,
          youtube: true,
        })
        .run()
    }
    // Devotion History (plans/central-flock-mcp.md decision 37): one Bot edit of Ed's #993, so the
    // History slide-over has an entry to undo.
    const edited = tx.select().from(schema.devotions).where(eq(schema.devotions.number, 993)).get()!
    tx.update(schema.devotions).set({notes: 'Re-air of #991'}).where(eq(schema.devotions.id, edited.id)).run()
    tx.insert(schema.devotionChanges)
      .values({
        description: 'Edited #993: notes (by Grok)',
        rows: gzipSync(JSON.stringify([{id: edited.id, before: edited, after: {...edited, notes: 'Re-air of #991'}}])),
      })
      .run()
    tx.insert(schema.generatedPassages)
      .values(
        [
          ['Strength for the Weary', 'Isaiah 40:29-31', true],
          ['Peace That Guards the Heart', 'Philippians 4:7', false],
          ['Rooted in Love', 'Ephesians 3:17-19', false],
          ['The Shepherd Who Restores', 'Psalm 23:3', false],
          ['Faith That Endures', 'Hebrews 12:1-2', false],
        ].map(([title, bibleReference, recorded]) => ({
          title: title as string,
          bibleReference: bibleReference as string,
          talkingPoints: '- A seed talking point\n- Another seed point\n- A closing seed point',
          recorded: recorded as boolean,
        })),
      )
      .run()
    // Two from a Bot (plans/central-flock-mcp.md decision 11): one clean, one whose talking points
    // repeat an earlier use, so the pool and the scan picker show the source and warning badges.
    tx.insert(schema.generatedPassages)
      .values([
        {
          title: 'The Shepherd Who Stays',
          bibleReference: 'John 10:11-14',
          talkingPoints:
            '- A hireling runs from the wolf\n- Jesus stays when danger comes\n- His care costs him everything',
          source: 'grok',
          // Long on purpose: the pool's Title column has to wrap and clamp it, not spill across the row.
          notes:
            'Planned for a Tuesday in the seed month. Big idea: the Good Shepherd does not leave when the wolf comes, ' +
            'because the sheep are his own. Context: John 10, after the man born blind is cast out. Tie-in: a ' +
            'midweek service on caring for one another. Doctrine check: confirm the wording before quoting.',
          // A planned day shows in the pool's Planned For column and steers scan auto-fill.
          plannedDate: isoDate(new Date(today.getTime() + 7 * 86400_000)),
        },
        {
          title: 'A Strength Renewed',
          bibleReference: 'Isaiah 40:31',
          talkingPoints: '- A seed talking point\n- Another seed point\n- A closing seed point',
          source: 'grok',
          warnings: JSON.stringify([
            {
              kind: 'similar-points',
              earlier: 'Pool Passage #1',
              earlierTitle: 'Strength for the Weary',
              earlierPoints: '- A seed talking point\n- Another seed point\n- A closing seed point',
              sharedVerses: 'Isaiah 40:31',
              reason: 'They share key words: seed, talking, point, closing.',
              method: 'word-overlap',
            },
          ]),
        },
      ])
      .run()

    // A draft devotion schedule (a scanned sheet saved on the Scan page, not imported), for the Saved
    // Drafts list and the Bots' get_devotion_schedule_draft. #1029 should be #1028, so its review has
    // a numbering issue to show.
    const draftStart = new Date(today.getTime() + 4 * 86400_000)
    const draftDay = (i: number) => new Date(draftStart.getTime() + i * 86400_000)
    tx.insert(schema.scanDrafts)
      .values({
        month: draftStart.toLocaleString('en-US', {month: 'long'}),
        year: draftStart.getFullYear(),
        data: JSON.stringify({
          devotions: [
            {number: 1025, devotionType: 'original', songName: 'Seed Song', subcode: 'G'},
            {number: 1026, devotionType: 'revisit', referencedDevotions: [1001], bibleReference: refs[1]},
            {
              number: 1027,
              devotionType: 'guest',
              guestSpeaker: 'Tyler',
              subcode: '24',
              generatedTitle: 'The Shepherd Who Stays',
              generatedBibleReference: 'John 10:11-14',
              generatedTalkingPoints: '- A hireling runs from the wolf\n- Jesus stays when danger comes',
            },
            {number: 1029, devotionType: 'favorite', bibleReference: refs[3]},
          ].map((d, i) => ({
            date: isoDate(draftDay(i)),
            dayOfWeek: draftDay(i).toLocaleString('en-US', {weekday: 'short'}).toUpperCase(),
            subcode: null,
            guestSpeaker: null,
            guestNumber: null,
            referencedDevotions: [],
            bibleReference: null,
            songName: null,
            ...d,
          })),
        }),
      })
      .run()

    // --- Nursery: workers and this month's schedule ------------------------------------------
    const nurseryPeople = groupDefs[2].members
    const workers = nurseryPeople.map((p) =>
      tx.insert(schema.nurseryWorkers).values({personId: p.id}).returning().get(),
    )
    for (const w of workers) {
      tx.insert(schema.nurseryWorkerServices).values({workerId: w.id, serviceTimeId: sunday11.id}).run()
    }
    const year = today.getFullYear()
    const month0 = today.getMonth()
    const nurserySchedule = tx
      .insert(schema.schedules)
      .values({
        scheduleType: 'nursery',
        scopeKind: 'monthly',
        month: month0 + 1,
        year,
        scopeLabel: today.toLocaleString('en-US', {month: 'long', year: 'numeric'}),
      })
      .returning()
      .get()
    sundaysOfMonth(year, month0).forEach((date, i) => {
      for (const slot of [1, 2]) {
        tx.insert(schema.nurseryAssignments)
          .values({
            scheduleId: nurserySchedule.id,
            date,
            serviceTimeId: sunday11.id,
            slot,
            workerId: workers[(i * 2 + slot) % workers.length].id,
          })
          .run()
      }
    })

    // --- Special music -----------------------------------------------------------------------
    // A Special Music Schedule over this month's Sundays: a date-range view over the Specials below
    // (ADR 0006), where their History controls and the Bots' switch and replace show.
    const sundays = sundaysOfMonth(year, month0)
    tx.insert(schema.schedules)
      .values({
        scheduleType: 'special_music',
        scopeKind: 'date_range',
        scopeStart: sundays[0],
        scopeEnd: sundays.at(-1)!,
        scopeLabel: today.toLocaleString('en-US', {month: 'long', year: 'numeric'}),
      })
      .run()
    sundaysOfMonth(year, month0)
      .slice(0, 3)
      .forEach((date, i) => {
        const sm = tx
          .insert(schema.specialMusic)
          .values({
            date,
            serviceTimeId: i === 2 ? sunday630.id : sunday11.id,
            songTitle: ['Great Is Thy Faithfulness', 'It Is Well', 'Amazing Grace'][i],
            type: i === 0 ? 'solo' : 'duet',
            status: date < isoDate(today) ? 'performed' : 'will_perform',
          })
          .returning()
          .get()
        const performers = people.slice(5 + i * 2, 5 + i * 2 + (i === 0 ? 1 : 2)).map((p, ordering) => ({
          personId: p.id,
          ordering,
          displayFirstNameOnly: null,
          displayName: null,
        }))
        tx.insert(schema.specialMusicPerformers)
          .values(performers.map((p) => ({...p, specialMusicId: sm.id})))
          .run()
        // Special Music History (docs/adr/0047): one Change, the second Special's song swapped in, so
        // the History slide-over has an entry and Undo puts the old song back.
        if (i === 1) {
          const day = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
          })
          const after = {row: sm, performers}
          const before = {row: {...sm, songTitle: 'Victory in Jesus'}, performers}
          tx.insert(schema.specialMusicChanges)
            .values({
              description: `Edited “Victory in Jesus” on ${day} (${sunday11.name})`,
              rows: gzipSync(JSON.stringify([{id: sm.id, before, after}])),
            })
            .run()
        }
      })

    // --- Attendance: the last six Sundays ----------------------------------------------------
    const recorder = tx
      .insert(schema.recorders)
      .values({name: 'Example Usher', token: 'seed-recorder-token'})
      .returning()
      .get()
    for (let w = 1; w <= 6; w++) {
      const d = new Date(today)
      d.setDate(d.getDate() - d.getDay() - 7 * (w - 1))
      for (const svc of [sunday945, sunday11, sunday630]) {
        tx.insert(schema.serviceRecords)
          .values({
            serviceTimeId: svc.id,
            serviceDate: isoDate(d),
            attendance: 60 + ((w * 17 + svc.id * 7) % 50),
            streaming: 10 + ((w * 5 + svc.id) % 15),
            latestRecorderId: recorder.id,
            latestRecorderName: recorder.name,
          })
          .onConflictDoNothing()
          .run()
      }
    }

    // --- RSVP ---------------------------------------------------------------------------------
    const rsvp = tx
      .insert(schema.rsvpLists)
      .values({
        name: 'Fellowship Dinner',
        standaloneTitle: 'Fellowship Dinner',
        standaloneDate: isoDate(new Date(today.getTime() + 10 * 86400_000)),
        standaloneTime: '17:00',
      })
      .returning()
      .get()
    tx.insert(schema.rsvpEntries)
      .values(
        people.slice(0, 10).map((p, i) => ({
          rsvpListId: rsvp.id,
          personId: p.id,
          status: (['yes', 'no', 'maybe', 'no_response'] as const)[i % 4],
          headcount: i % 4 === 0 ? 2 : null,
          publicToken: `seed-rsvp-${p.id}`,
        })),
      )
      .run()

    // One Bot signed in through MCP (Settings → the Shepherd's Assistant), used yesterday.
    tx.insert(schema.bots)
      .values({
        id: 'seed-bot',
        name: 'Grok',
        redirectUris: JSON.stringify(['https://example.com/oauth/callback']),
        areas: JSON.stringify(['devotions:read', 'nursery:read']),
        createdAt: new Date(today.getTime() - 7 * 86400_000).toISOString(),
        approvedAt: new Date(today.getTime() - 7 * 86400_000).toISOString(),
        lastUsedAt: new Date(today.getTime() - 86400_000).toISOString(),
      })
      .run()

    // A few Calendar Print Events this month and next, timed, all-day, bold and Unconfirmed, so the
    // printed calendar and the Bots' calendar tools have something to show.
    const printEvents: {offset: number; title: string; style: 'bold' | 'regular'}[] = [
      {offset: 3, title: 'Fellowship Dinner\n\n6 pm', style: 'bold'},
      {offset: 8, title: 'Ladies’ Bible Study / 10:30 am', style: 'regular'},
      {offset: 12, title: '* Youth Saturation\n\n10 am - 2 pm', style: 'regular'},
      {offset: 20, title: 'Church Workday', style: 'regular'},
      {offset: 15, title: 'Men’s Breakfast\n& Work Day\n\n8 am', style: 'bold'},
      {offset: 34, title: 'Missions Conference\n\n7 pm', style: 'bold'},
    ]
    const pageIds = new Map<string, number>()
    for (const e of printEvents) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + e.offset)
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`
      let pageId = pageIds.get(key)
      if (pageId === undefined) {
        pageId = tx
          .insert(schema.calendarPrintPages)
          .values({year: d.getFullYear(), month: d.getMonth() + 1})
          .returning({id: schema.calendarPrintPages.id})
          .get().id
        pageIds.set(key, pageId)
      }
      tx.insert(schema.calendarPrintEvents)
        .values({pageId, date: isoDate(d), title: e.title, style: e.style, repeatRule: JSON.stringify({kind: 'none'})})
        .run()
    }

    // Its activity list (Settings → the Shepherd's Assistant → Activity): enough changes to need a
    // second page, so loading more as you scroll can be tried.
    const sqlTime = (d: Date) => d.toISOString().slice(0, 19).replace('T', ' ')
    tx.insert(schema.botActivity)
      .values(
        Array.from({length: 60}, (_, i) => ({
          botId: 'seed-bot',
          tool: 'add_passages',
          description: `Added Passage “Seed passage ${i + 1}” to the Passage Pool`,
          link: '/devotions/passages',
          createdAt: sqlTime(new Date(today.getTime() - (60 - i) * 3600_000)),
        })),
      )
      .run()

    // --- Upcoming Events (Calendar) ----------------------------------------------------------
    // Two church calendars and a synced copy of their events over the next two months: timed,
    // all-day, multi-day and weekly recurring, so the Upcoming Events page, Home's Week Ahead and the
    // RSVP event picker have something to show. A sandbox never syncs, so these rows stay put.
    tx.insert(schema.settings)
      .values([
        {key: 'churchCalendarNames', value: JSON.stringify(['Church', 'Youth'])},
        {key: 'calendarColors', value: JSON.stringify({Church: '#3B82F6', Youth: '#F97316'})},
        {key: 'calendarLastSyncedAt', value: new Date(today.getTime() - 12 * 60_000).toISOString()},
      ])
      .onConflictDoNothing()
      .run()
    const at = (dayOffset: number, hour: number, minute = 0) =>
      new Date(today.getFullYear(), today.getMonth(), today.getDate() + dayOffset, hour, minute)
    const seedCalendarEvents: {
      uid: string
      title: string
      start: Date
      end: Date
      allDay?: boolean
      location?: string
      calendar: 'Church' | 'Youth'
      recurring?: boolean
    }[] = [
      {
        uid: 'seed-cal-dinner',
        title: 'Fellowship Dinner',
        start: at(3, 18),
        end: at(3, 20),
        location: 'Fellowship Hall',
        calendar: 'Church',
      },
      {
        uid: 'seed-cal-bible-study',
        title: 'Ladies’ Bible Study',
        start: at(8, 10, 30),
        end: at(8, 12),
        location: 'Room 104',
        calendar: 'Church',
      },
      {
        uid: 'seed-cal-saturation',
        title: 'Youth Saturation',
        start: at(12, 10),
        end: at(12, 14),
        location: 'Meet at the church',
        calendar: 'Youth',
      },
      {
        uid: 'seed-cal-pastor-out',
        title: 'Pastor out',
        start: at(5, 0),
        end: at(7, 0),
        allDay: true,
        calendar: 'Church',
      },
      {
        uid: 'seed-cal-workday',
        title: 'Church Workday',
        start: at(20, 0),
        end: at(21, 0),
        allDay: true,
        calendar: 'Church',
      },
      {
        uid: 'seed-cal-lock-in',
        title: 'Youth Lock-in',
        start: at(16, 19),
        end: at(17, 7),
        location: 'Gym',
        calendar: 'Youth',
      },
      {
        uid: 'seed-cal-missions',
        title: 'Missions Conference',
        start: at(34, 19),
        end: at(34, 21),
        location: 'Auditorium',
        calendar: 'Church',
      },
      {
        uid: 'seed-cal-deacons',
        title: 'Deacons’ Meeting',
        start: at(10, 19),
        end: at(10, 20, 30),
        location: 'Library',
        calendar: 'Church',
      },
    ]
    for (let week = 0; week < 9; week++) {
      const offset = ((3 - today.getDay() + 7) % 7) + week * 7
      seedCalendarEvents.push({
        uid: 'seed-cal-midweek',
        title: 'Midweek Prayer',
        start: at(offset, 19),
        end: at(offset, 20),
        location: 'Auditorium',
        calendar: 'Church',
        recurring: true,
      })
    }
    tx.insert(schema.calendarEvents)
      .values(
        seedCalendarEvents.map((e) => ({
          eventUid: e.uid,
          title: e.title,
          startDate: e.start.toISOString(),
          endDate: e.end.toISOString(),
          allDay: e.allDay ?? false,
          location: e.location ?? null,
          calendarName: e.calendar,
          recurring: e.recurring ?? false,
        })),
      )
      .onConflictDoNothing()
      .run()

    // Event Types come from migration 0075 (the starting set). One hand pick: Church Workday is Fellowship
    // House though its title says neither.
    const fellowshipType = tx
      .select({id: schema.eventTypes.id})
      .from(schema.eventTypes)
      .where(eq(schema.eventTypes.name, 'Fellowship House'))
      .get()
    if (fellowshipType) {
      tx.insert(schema.calendarEventTypePicks)
        .values({eventUid: 'seed-cal-workday', eventTypeId: fellowshipType.id})
        .onConflictDoNothing()
        .run()
    }

    // --- Week Ahead (Home) ------------------------------------------------------------------
    // The 11:00 service has a nursery, and the coming week has a Music Schedule, so Home's Week Ahead
    // shows songs, a Special and nursery together on Sunday (CONTEXT.md → Week Ahead).
    tx.insert(schema.nurseryServiceConfig)
      .values({serviceTimeId: sunday11.id, workerCount: 2})
      .onConflictDoNothing()
      .run()
    const comingSunday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + ((7 - today.getDay()) % 7))
    const weekStart = isoDate(comingSunday)
    const weekLabelText = `Week of ${comingSunday.toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'})}`
    const msSchedule = tx
      .insert(schema.schedules)
      .values({
        scheduleType: 'music_schedule',
        scopeKind: 'date_range',
        scopeStart: weekStart,
        scopeEnd: isoDate(new Date(comingSunday.getFullYear(), comingSunday.getMonth(), comingSunday.getDate() + 6)),
        scopeLabel: weekLabelText,
      })
      .returning()
      .get()
    const msWeek = tx.insert(schema.musicSchedules).values({scheduleId: msSchedule.id, weekStart}).returning().get()
    const weekSongs: Record<number, [MusicLineRoleSeed, string][]> = {
      [sunday945.id]: [['opening', 'Jesus Loves Me']],
      [sunday11.id]: [
        ['opening', 'Holy, Holy, Holy'],
        ['choir', 'It Is Well with My Soul'],
        ['congregational', 'Blessed Assurance'],
        ['invitation', 'Just As I Am'],
      ],
      [sunday630.id]: [
        ['opening', 'To God Be the Glory'],
        ['congregational', 'Victory in Jesus'],
      ],
    }
    services
      .filter((st) => st.active && (st.dayOfWeek === 0 || st.dayOfWeek === 3))
      .forEach((st, i) => {
        const date = new Date(
          comingSunday.getFullYear(),
          comingSunday.getMonth(),
          comingSunday.getDate() + st.dayOfWeek,
        )
        const svc = tx
          .insert(schema.musicScheduleServices)
          .values({musicScheduleId: msWeek.id, serviceTimeId: st.id, date: isoDate(date), sortOrder: i})
          .returning()
          .get()
        const songs = weekSongs[st.id] ?? [['congregational', 'Great Is Thy Faithfulness']]
        tx.insert(schema.musicScheduleLines)
          .values(
            songs.map(([role, title], j) => ({
              serviceId: svc.id,
              kind: 'song' as const,
              role,
              freeSongTitle: title,
              sortOrder: j,
            })),
          )
          .run()
      })

    // Fill America: a campaign in progress whose first week has passed, with households linked to
    // contacts and a mix of reported, zero and blank cells, so Text Non-Reporters has people to list.
    const faStart = new Date(today)
    faStart.setDate(faStart.getDate() - ((faStart.getDay() + 1) % 7) - 7) // the Saturday before last
    const faWeeks = [0, 1, 2].map((i) => {
      const d = new Date(faStart)
      d.setDate(d.getDate() + 7 * i)
      return isoDate(d)
    })
    const faCampaign = tx
      .insert(schema.fillAmericaCampaigns)
      .values({
        title: 'Fill America',
        startDate: faWeeks[0],
        endDate: faWeeks[2],
        season: 'winter',
        doorHangerGoal: 500,
      })
      .returning()
      .get()
    const faWeekRows = faWeeks.map((weekDate, i) =>
      tx
        .insert(schema.fillAmericaCampaignWeeks)
        .values({campaignId: faCampaign.id, weekNo: i + 1, weekDate, doorHangers: i < 2 ? 60 + 15 * i : null})
        .returning()
        .get(),
    )
    // Week 1 and 2 tracts per household; null is a blank cell (not reported).
    const faHouseholds: {name: string; size: number; contacts: number[]; tracts: (number | null)[]}[] = [
      {name: 'Archers', size: 4, contacts: [0, 10, 20], tracts: [120, 95]},
      {name: 'Bakers', size: 3, contacts: [1, 11], tracts: [80, null]},
      {name: 'Carters', size: 2, contacts: [2], tracts: [null, null]},
      {name: 'Dawsons', size: 5, contacts: [3, 13], tracts: [150, 0]},
      {name: 'Ellis', size: 1, contacts: [4], tracts: [40, null]},
      {name: 'Fletchers', size: 2, contacts: [], tracts: [null, null]},
    ]
    faHouseholds.forEach((h, i) => {
      const household = tx.insert(schema.fillAmericaHouseholds).values({name: h.name, sortOrder: i}).returning().get()
      if (h.contacts.length > 0) {
        tx.insert(schema.fillAmericaHouseholdContacts)
          .values(h.contacts.map((p) => ({householdId: household.id, personId: people[p].id})))
          .run()
      }
      const entry = tx
        .insert(schema.fillAmericaRosterEntries)
        .values({campaignId: faCampaign.id, householdId: household.id, size: h.size, goal: 300, sortOrder: i})
        .returning()
        .get()
      h.tracts.forEach((tracts, w) => {
        if (tracts === null) return
        tx.insert(schema.fillAmericaTractReports)
          .values({rosterEntryId: entry.id, weekId: faWeekRows[w].id, tracts})
          .run()
      })
    })

    // Pins (Home): migration 0071 adds the five starting ones; add a record and a filtered list, so
    // Home shows the kinds of page a Pin can be.
    const pinCount = tx.select().from(schema.pins).all().length
    tx.insert(schema.pins)
      .values([
        {path: `/groups/${groups[0].id}`, label: groups[0].name, position: pinCount},
        {path: '/messages?tab=drafts', label: 'Message Drafts', position: pinCount + 1},
      ])
      .onConflictDoNothing()
      .run()
  })
}
