import {describe, expect, it} from 'vitest'

import {
  type ChainRow,
  auditGuestReairs,
  buildDevotionAudit,
  chainAuditStatuses,
  chainHoldsTogether,
  chainInsertTargets,
  extendChainToRoot,
  planChainInsert,
  planChainRepairs,
  revisitIdsWithChainIssues,
} from './devotion-chain.js'

let nextId = 1
function row(number: number, date: string, devotionType: ChainRow['devotionType'], extra: Partial<ChainRow> = {}) {
  return {
    id: nextId++,
    number,
    date,
    devotionType,
    bibleReference: 'John 3:16',
    referencedDevotions: null,
    chainIgnores: null,
    ...extra,
  } satisfies ChainRow
}

describe('revisitIdsWithChainIssues', () => {
  it('flags a revisit whose chain misses an earlier devotion on the same verse', () => {
    const original = row(10, '2024-01-01', 'original')
    const earlier = row(20, '2024-06-01', 'revisit', {referencedDevotions: '[10]'})
    const later = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[10]'})
    expect(revisitIdsWithChainIssues([original, earlier, later])).toEqual([later.id])
  })

  it('accepts a complete chain, an ignored number, and other lineages', () => {
    const original = row(10, '2024-01-01', 'original')
    const earlier = row(20, '2024-06-01', 'revisit', {referencedDevotions: '[10]'})
    const complete = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[20,10]'})
    const ignoring = row(31, '2025-01-02', 'revisit', {referencedDevotions: '[10]', chainIgnores: '[20,30]'})
    // A different original on the same verse belongs to another lineage.
    const otherOriginal = row(5, '2023-01-01', 'original')
    expect(revisitIdsWithChainIssues([otherOriginal, original, earlier, complete, ignoring])).toEqual([])
  })

  it('ignores guests and devotions on other verses', () => {
    const guest = row(10, '2024-01-01', 'guest')
    const elsewhere = row(11, '2024-01-02', 'original', {bibleReference: 'Romans 8:28'})
    const revisit = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[]'})
    expect(revisitIdsWithChainIssues([guest, elsewhere, revisit])).toEqual([])
  })
})

describe('chainAuditStatuses', () => {
  it('marks revisits ok or issues and everything else null', () => {
    const original = row(10, '2024-01-01', 'original')
    const broken = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[]'})
    const fine = row(31, '2025-01-02', 'revisit', {referencedDevotions: '[30,10]'})
    const all = [original, broken, fine]
    expect(chainAuditStatuses(all, all).map((d) => d.chainAuditStatus)).toEqual([null, 'issues', 'ok'])
  })
})

describe('buildDevotionAudit', () => {
  it('reports gaps, duplicates and lineage problems', () => {
    const base = {
      subcode: null,
      guestSpeaker: null,
      guestNumber: null,
      songName: null,
      title: null,
      talkingPoints: null,
      youtubeDescription: null,
      facebookDescription: null,
      podcastDescription: null,
      produced: false,
      rendered: false,
      youtube: false,
      facebookInstagram: false,
      podcast: false,
      notes: null,
      flagged: false,
      createdAt: '',
      updatedAt: '',
    }
    const all = [
      {...base, ...row(1, '2024-01-01', 'original')},
      {...base, ...row(2, '2024-01-01', 'original', {bibleReference: null})},
      {...base, ...row(4, '2024-01-05', 'revisit', {referencedDevotions: '[99]'})},
      // Same verse as #1 with an empty chain: #1 is missing from it.
      {...base, ...row(5, '2024-01-06', 'revisit')},
    ]
    const audit = buildDevotionAudit(all, '2025-01-01')
    expect(audit.missingNumbers).toEqual([3])
    expect(audit.missingDates).toEqual([{after: '2024-01-01', before: '2024-01-05', days: 3}])
    expect(audit.duplicateDates.map((d) => d.date)).toEqual(['2024-01-01'])
    expect(audit.noReference.map((d) => d.number)).toEqual([2])
    expect(audit.chainLineageIssues.map((d) => d.issueType)).toEqual(['root-not-found'])
    expect(audit.brokenChains.map((d) => d.number)).toEqual([5])
    expect(audit.numberRange).toEqual({min: 1, max: 5})
  })
})

describe('chain edits', () => {
  it('reads chain-insert targets from numbers or a single number', () => {
    expect(chainInsertTargets({numbers: ['5', 5, 0, -1, 'x', 7]})).toEqual([5, 7])
    expect(chainInsertTargets({number: '12'})).toEqual([12])
    expect(chainInsertTargets({})).toEqual([])
  })

  it('inserts by date and cascades into later revisits in the chain', () => {
    const original = row(10, '2024-01-01', 'original')
    const middle = row(20, '2024-06-01', 'revisit', {referencedDevotions: '[10]'})
    const inserted = row(15, '2024-03-01', 'revisit', {referencedDevotions: '[10]'})
    const current = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[20,10]'})
    const updates = planChainInsert(current, [15], [inserted], [middle, original], [original, middle, inserted])
    expect(updates).toEqual([
      {id: current.id, chain: [20, 15, 10]},
      {id: middle.id, chain: [15, 10]},
    ])
  })

  it('extends a chain that ends at a revisit down to the original', () => {
    const byNum = new Map(
      [row(10, '2024-01-01', 'original'), row(20, '2024-06-01', 'revisit', {referencedDevotions: '[10]'})].map((d) => [
        d.number,
        d,
      ]),
    )
    expect(extendChainToRoot([20], byNum)).toEqual({newChain: [20, 10], resolved: true})
    expect(extendChainToRoot([99], byNum)).toEqual({newChain: [99], resolved: false})
  })
})

describe('planChainRepairs', () => {
  const today = '2026-12-15'
  const chainOf = (plan: ReturnType<typeof planChainRepairs>, number: number) =>
    plan.repairs.find((r) => r.number === number)?.newChain

  it('adds an earlier sibling revisit of the same original', () => {
    const original = row(10, '2024-01-01', 'original')
    const first = row(20, '2024-06-01', 'revisit', {referencedDevotions: '[10]', bibleReference: 'Romans 8:28'})
    const second = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[10]', bibleReference: 'Romans 8:29'})
    const plan = planChainRepairs([original, first, second], today)
    expect(chainOf(plan, 30)).toEqual([20, 10])
    expect(plan.repairs.find((r) => r.number === 30)?.added).toEqual([
      {number: 20, date: '2024-06-01', reason: 'sibling'},
    ])
    expect(plan.repairs).toHaveLength(1)
  })

  it("extends a chain that ends at a revisit, then picks up that root's siblings", () => {
    const original = row(10, '2024-01-01', 'original')
    const a = row(20, '2024-03-01', 'revisit', {referencedDevotions: '[10]'})
    const b = row(25, '2024-06-01', 'revisit', {referencedDevotions: '[20,10]'})
    const c = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[20]'})
    const plan = planChainRepairs([original, a, b, c], today)
    expect(chainOf(plan, 30)).toEqual([25, 20, 10])
    const reasons = plan.repairs.find((r) => r.number === 30)?.added.map((x) => [x.number, x.reason])
    expect(reasons).toEqual([
      [25, 'sibling'],
      [10, 'root'],
    ])
  })

  it('clears every chain issue the audit reports', () => {
    const original = row(10, '2024-01-01', 'original')
    const a = row(20, '2024-03-01', 'revisit', {referencedDevotions: '[10]'})
    const b = row(25, '2024-06-01', 'revisit', {referencedDevotions: '[]'})
    const c = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[20]'})
    const all = [original, a, b, c]
    const plan = planChainRepairs(all, today)
    const fixed = all.map((d) => {
      const repair = plan.repairs.find((r) => r.id === d.id)
      return repair ? {...d, referencedDevotions: JSON.stringify(repair.newChain)} : d
    })
    const asRows = (rows: ChainRow[]) =>
      rows.map(
        (d) =>
          ({...d, guestSpeaker: null, guestNumber: null}) as unknown as Parameters<
            typeof buildDevotionAudit
          >[0][number],
      )
    const before = buildDevotionAudit(asRows(all), today)
    const after = buildDevotionAudit(asRows(fixed), today)
    expect(before.brokenChains.length + before.chainLineageIssues.length).toBeGreaterThan(0)
    expect(after.brokenChains).toEqual([])
    expect(after.chainLineageIssues).toEqual([])
  })

  it('never adds an ignored number or a future devotion', () => {
    const original = row(10, '2024-01-01', 'original')
    const ignored = row(20, '2024-06-01', 'revisit', {referencedDevotions: '[10]'})
    const future = row(30, '2027-01-01', 'revisit', {referencedDevotions: '[10]'})
    const later = row(40, '2027-02-01', 'revisit', {referencedDevotions: '[10]', chainIgnores: '[20]'})
    const plan = planChainRepairs([original, ignored, future, later], today)
    expect(chainOf(plan, 40)).toBeUndefined()
  })

  it('keeps ignored numbers out of a root walk, but still reaches the original', () => {
    const original = row(10, '2024-01-01', 'original')
    const a = row(20, '2024-03-01', 'revisit', {referencedDevotions: '[10]'})
    const b = row(30, '2024-06-01', 'revisit', {referencedDevotions: '[20,10]', bibleReference: 'Romans 8:28'})
    const c = row(40, '2025-01-01', 'revisit', {referencedDevotions: '[30]', chainIgnores: '[20]'})
    expect(chainOf(planChainRepairs([original, a, b, c], today), 40)).toEqual([30, 10])
  })

  it('seeds an empty chain only when its verse matches share one original', () => {
    const original = row(10, '2024-01-01', 'original')
    const empty = row(30, '2025-01-01', 'revisit', {referencedDevotions: null})
    expect(chainOf(planChainRepairs([original, empty], today), 30)).toEqual([10])

    const otherOriginal = row(5, '2023-01-01', 'original')
    const ambiguous = planChainRepairs([otherOriginal, original, empty], today)
    expect(chainOf(ambiguous, 30)).toBeUndefined()
    expect(ambiguous.skipped.map((s) => [s.number, s.choices])).toEqual([[30, [5, 10]]])
  })

  it('never adds an empty-chain revisit to another chain, and says what it waits on', () => {
    const a = row(5, '2023-01-01', 'original')
    const b = row(10, '2024-01-01', 'original')
    const unknown = row(20, '2024-06-01', 'revisit', {referencedDevotions: null})
    const later = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[10]'})
    const plan = planChainRepairs([a, b, unknown, later], today)
    expect(chainOf(plan, 30)).toBeUndefined()
    expect(plan.skipped.find((s) => s.number === 30)?.waitingOn).toBe(20)
    expect(plan.skipped.find((s) => s.number === 20)?.choices).toEqual([5, 10])
  })

  it('leaves a chain whose root does not exist', () => {
    const revisit = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[999]'})
    const plan = planChainRepairs([revisit], today)
    expect(plan.repairs).toEqual([])
    expect(plan.skipped[0].reason).toMatch(/#999/)
  })

  it('skip-lists an empty-chain revisit others wait on, even with nothing to pick', () => {
    const original = row(10, '2024-01-01', 'original', {bibleReference: 'Romans 8:28'})
    const unknown = row(20, '2024-06-01', 'revisit', {referencedDevotions: null, bibleReference: 'John 3:16'})
    const later = row(30, '2025-01-01', 'revisit', {
      referencedDevotions: '[10]',
      bibleReference: 'Romans 8:28; John 3:16',
    })
    const plan = planChainRepairs([original, unknown, later], today)
    expect(plan.skipped.map((s) => s.number).toSorted()).toEqual([20, 30])
    expect(plan.skipped.find((s) => s.number === 20)?.choices).toBeUndefined()
  })

  it('does not offer a partial root walk for a chain it leaves for a person', () => {
    const unknown = row(15, '2024-01-01', 'revisit', {referencedDevotions: null, bibleReference: 'Romans 8:28'})
    const mid = row(20, '2024-06-01', 'revisit', {referencedDevotions: '[15,999]', bibleReference: 'Romans 8:28'})
    const later = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[20]', bibleReference: 'Romans 8:28'})
    const plan = planChainRepairs([unknown, mid, later], today)
    expect(chainOf(plan, 30)).toBeUndefined()
    expect(plan.skipped.map((s) => s.number)).toContain(30)
  })

  it('does not rewrite a chain just to reorder it', () => {
    const original = row(10, '2024-01-01', 'original')
    const a = row(20, '2024-03-01', 'revisit', {referencedDevotions: '[10]'})
    const b = row(30, '2025-01-01', 'revisit', {referencedDevotions: '[10,20]'})
    expect(planChainRepairs([original, a, b], today).repairs).toEqual([])
  })
})

describe('chainHoldsTogether', () => {
  const byNum = (rows: ChainRow[]) => new Map(rows.map((d) => [d.number, d]))
  const o = row(10, '2024-01-01', 'original')
  const r = row(20, '2024-03-01', 'revisit', {referencedDevotions: '[10]'})
  const sUnfixed = row(25, '2024-06-01', 'revisit', {referencedDevotions: '[20]'})
  const sFixed = {...sUnfixed, referencedDevotions: '[20,10]'}

  it('accepts a chain whose revisits all end at its original', () => {
    expect(chainHoldsTogether([25, 20, 10], byNum([o, r, sFixed]))).toBe(true)
  })

  it('refuses one that leans on a revisit whose own fix was not written', () => {
    expect(chainHoldsTogether([25, 20, 10], byNum([o, r, sUnfixed]))).toBe(false)
  })

  it('refuses one that ends at a revisit or a missing number', () => {
    expect(chainHoldsTogether([20], byNum([o, r]))).toBe(false)
    expect(chainHoldsTogether([99], byNum([o]))).toBe(false)
  })
})

describe('auditGuestReairs', () => {
  function guest(number: number, date: string, guestSpeaker: string, extra: Partial<Record<string, unknown>> = {}) {
    return {
      ...row(number, date, 'guest'),
      guestSpeaker,
      guestNumber: number,
      subcode: null as string | null,
      talkingPoints: null as string | null,
      bibleReference: 'Psalm 46:1' as string | null,
      ...extra,
    }
  }

  it('suggests the nearest earlier airing of the same verse by the same speaker, with its chain', () => {
    const first = guest(1, '2023-01-10', 'Ed')
    const second = guest(2, '2024-01-08', 'Ed', {referencedDevotions: '[1]'})
    const third = guest(3, '2025-01-12', 'Ed')
    const {possibleGuestReairs, guestReairIssues} = auditGuestReairs([first, second, third])
    expect(guestReairIssues).toEqual([])
    expect(possibleGuestReairs.map((p) => [p.number, p.candidate.number, p.reason, p.proposedChain])).toEqual([
      [3, 2, 'same-verse', [2, 1]],
    ])
  })

  it('needs the same speaker and the same verses, at any gap', () => {
    const rows = [
      guest(1, '2023-01-10', 'Ed'),
      guest(2, '2024-01-10', 'Gabe'), // another speaker
      guest(3, '2024-01-11', 'Ed', {bibleReference: 'Psalm 46:1-2'}), // more verses
      {...row(5, '2022-01-10', 'original'), guestSpeaker: null, guestNumber: null, subcode: null, talkingPoints: null},
    ]
    expect(auditGuestReairs(rows).possibleGuestReairs).toEqual([])
    const soon = guest(4, '2023-01-12', 'Ed')
    const found = auditGuestReairs([...rows, soon]).possibleGuestReairs
    expect(found.map((p) => [p.number, p.candidate.number, p.daysLater])).toEqual([[4, 1, 2]])
  })

  it('follows a subcode naming the earlier airing, and leaves out dismissed ones', () => {
    const first = guest(1, '2022-03-01', 'Tyler', {bibleReference: 'John 1:1'})
    const named = guest(2, '2024-07-01', 'Tyler', {subcode: '#1', bibleReference: 'John 1:1-2'})
    const dismissed = guest(3, '2023-03-02', 'Tyler', {bibleReference: 'John 1:1', chainIgnores: '[1]'})
    const {possibleGuestReairs} = auditGuestReairs([first, named, dismissed])
    expect(possibleGuestReairs.map((p) => [p.number, p.candidate.number, p.reason])).toEqual([[2, 1, 'subcode']])
  })

  it('never suggests a devotional with AI talking points', () => {
    const first = guest(1, '2025-01-01', 'Tyler')
    const fresh = guest(2, '2026-01-01', 'Tyler', {talkingPoints: '- A point'})
    expect(auditGuestReairs([first, fresh]).possibleGuestReairs).toEqual([])
  })

  it('prefers an earlier airing with the same subcode over a nearer one', () => {
    const series = guest(1, '2025-10-23', 'Tyler', {bibleReference: 'Psalm 27:14', subcode: '24'})
    const other = guest(2, '2026-06-23', 'Tyler', {bibleReference: 'Psalm 27:14', subcode: '008 - BR'})
    const reair = guest(3, '2026-10-15', 'Tyler', {bibleReference: 'Psalm 27:14', subcode: '24'})
    const plain = guest(4, '2026-11-01', 'Tyler', {bibleReference: 'Psalm 27:14'})
    const found = auditGuestReairs([series, other, reair, plain]).possibleGuestReairs
    expect(found.map((p) => [p.number, p.candidate.number, p.reason])).toEqual([
      [4, 3, 'same-verse'],
      [3, 1, 'same-subcode'],
      [2, 1, 'same-verse'],
    ])
  })

  it('reports re-air chains that point at the wrong devotionals', () => {
    const o = {
      ...row(1, '2022-01-01', 'original'),
      guestSpeaker: null,
      guestNumber: null,
      subcode: null,
      talkingPoints: null,
    }
    const a = guest(2, '2022-02-01', 'Ed')
    const b = guest(3, '2023-02-01', 'Ed', {referencedDevotions: '[2]'})
    const rows = [
      o,
      a,
      b,
      guest(10, '2024-01-01', 'Ed', {referencedDevotions: '[99]'}),
      guest(11, '2024-01-02', 'Ed', {referencedDevotions: '[1]'}),
      guest(12, '2024-01-03', 'Ed', {referencedDevotions: '[2,3]'}),
      guest(13, '2024-01-04', 'Ed', {referencedDevotions: '[3]'}),
      guest(14, '2024-01-05', 'Ed', {referencedDevotions: '[2]', bibleReference: 'John 3:16'}),
      guest(15, '2024-01-06', 'Ed', {referencedDevotions: '[3,2]'}),
    ]
    const issues = auditGuestReairs(rows).guestReairIssues.map((i) => [i.number, i.issueType])
    expect(issues).toEqual([
      [14, 'verse-mismatch'],
      [13, 'root-is-reair'],
      [12, 'out-of-order'],
      [11, 'not-same-speaker'],
      [10, 'not-found'],
    ])
  })

  it('counts both lists as audit issues', () => {
    const base = {
      subcode: null,
      guestSpeaker: 'Ed',
      guestNumber: 1,
      songName: null,
      title: null,
      talkingPoints: null,
      youtubeDescription: null,
      facebookDescription: null,
      podcastDescription: null,
      produced: false,
      rendered: false,
      youtube: false,
      facebookInstagram: false,
      podcast: false,
      notes: null,
      flagged: false,
      createdAt: '',
      updatedAt: '',
    }
    const all = [
      {...base, ...row(1, '2024-01-01', 'guest')},
      {...base, ...row(2, '2024-01-02', 'guest', {referencedDevotions: '[99]'}), guestNumber: 2},
    ]
    const audit = buildDevotionAudit(all, '2025-01-01')
    expect(audit.guestReairIssues.map((i) => i.number)).toEqual([2])
    expect(audit.issueCount).toBe(1)
  })
})
