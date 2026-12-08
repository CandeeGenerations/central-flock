import {describe, expect, it} from 'vitest'

import {resolveReference} from './bible-text.js'
import {type ResolvedReference, compareReferences, findOverlaps, resolveForOverlap} from './scripture-overlap.js'

function resolved(reference: string): ResolvedReference {
  const result = resolveForOverlap(reference)
  if (!result.ok) throw new Error(`${reference}: ${result.message}`)
  return result.value
}

describe('resolveReference: hand-typed forms', () => {
  it.each([
    ['John 10:11, 30', 'John 10:11, 30', 2],
    ['Luke 2:25-26, 30-34', 'Luke 2:25-26, 30-34', 7],
    ['Psalm 23', 'Psalm 23', 6],
    ['Ps. 23:1-3', 'Psalm 23:1-3', 3],
    ['Psalms 119:105', 'Psalm 119:105', 1],
    ['I John 1:9', '1 John 1:9', 1],
    ['*John 3:16', 'John 3:16', 1],
    ['Philippians 4:13.', 'Philippians 4:13', 1],
    ['John 3:16 & 17', 'John 3:16, 17', 2],
    ['John 3:16 and 18', 'John 3:16, 18', 2],
    ['John 3:16/ 1 John 4:9', 'John 3:16; 1 John 4:9', 2],
    ['Jude 3', 'Jude 1:3', 1],
    ['Jude 20-21', 'Jude 1:20-21', 2],
    ['Jude 1', 'Jude 1', 25],
    ['Jude 1-3', 'Jude 1:1-3', 3],
    ['Philemon 1', 'Philemon 1', 25],
    ['Genesis 1:1-2:3', 'Genesis 1:1-2:3', 34],
    ['Romans 8:28 (KJV)', 'Romans 8:28', 1],
  ])('%s → %s', (input, canonical, count) => {
    const result = resolveReference(input)
    expect(result).toMatchObject({ok: true, canonical})
    expect(result.ok && result.verses.length).toBe(count)
  })

  it('still refuses what does not exist', () => {
    expect(resolveReference('Psalm 151:1')).toMatchObject({ok: false, reason: 'no-such-chapter'})
    expect(resolveReference('John 3:40')).toMatchObject({ok: false, reason: 'no-such-verse'})
    expect(resolveReference('Hezekiah 1:1')).toMatchObject({ok: false, reason: 'unknown-book'})
  })
})

describe('compareReferences', () => {
  it('overlaps on any shared verse, however each is written', () => {
    expect(compareReferences(resolved('Luke 2:25-26, 30-34'), resolved('Luke 2:30'))).toEqual({
      kind: 'overlap',
      shared: 'Luke 2:30',
    })
    expect(compareReferences(resolved('John 10:11, 30'), resolved('Jn 10:28-30'))).toEqual({
      kind: 'overlap',
      shared: 'John 10:30',
    })
  })

  it('treats a whole chapter as every verse in it', () => {
    expect(compareReferences(resolved('Jude 20-21'), resolved('Jude 1'))).toEqual({
      kind: 'overlap',
      shared: 'Jude 1:20-21',
    })
    expect(compareReferences(resolved('Psalm 23:4'), resolved('Psalm 23'))).toEqual({
      kind: 'overlap',
      shared: 'Psalm 23:4',
    })
  })

  it('warns on the same chapter with no shared verse, and ignores other chapters', () => {
    expect(compareReferences(resolved('Luke 2:1'), resolved('Luke 2:25-26'))).toEqual({
      kind: 'same-chapter',
      chapter: 'Luke 2',
    })
    expect(compareReferences(resolved('Luke 3:1'), resolved('Luke 2:25-26'))).toBeNull()
    expect(compareReferences(resolved('Psalm 23:5'), resolved('Ps 23:4-6'))).toEqual({
      kind: 'overlap',
      shared: 'Psalm 23:5',
    })
    expect(compareReferences(resolved('Psalm 119:105'), resolved('Psalm 119:1'))).toEqual({
      kind: 'same-chapter',
      chapter: 'Psalm 119',
    })
  })
})

describe('findOverlaps', () => {
  it('lists overlaps before same-chapter warnings, with what the caller attached', () => {
    const earlier = [
      {id: 1, resolved: resolved('John 3:1-2')},
      {id: 2, resolved: resolved('Romans 8:28')},
      {id: 3, resolved: resolved('John 3:16-17')},
    ]
    expect(findOverlaps(resolved('John 3:16'), earlier).map((u) => [u.id, u.overlap.kind])).toEqual([
      [3, 'overlap'],
      [1, 'same-chapter'],
    ])
  })
})
