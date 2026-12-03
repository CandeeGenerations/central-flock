import {describe, expect, it} from 'vitest'

import {
  type ChainRow,
  buildDevotionAudit,
  chainAuditStatuses,
  chainInsertTargets,
  extendChainToRoot,
  planChainInsert,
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
