import {beforeAll, beforeEach, describe, expect, it, vi} from 'vitest'

import * as schema from '../db/schema.js'
import {type MemoryDb, openMemoryDb, schemaDdl} from '../test/memory-db.js'

const holder = vi.hoisted(() => ({db: null as unknown}))
vi.mock('../db/index.js', async () => ({
  get db() {
    return holder.db
  },
  schema: await vi.importActual('../db/schema.js'),
}))

const {addPin, listPins, normalizePinPath, removePin, renamePin, reorderPins} = await import('./pins.js')

let ddl: string[]
let db: MemoryDb
beforeAll(async () => {
  ddl = await schemaDdl()
})
beforeEach(() => {
  holder.db = db = openMemoryDb(ddl)
})

describe('pins', () => {
  it('pins pages at the end, keeping the search string', () => {
    addPin({path: '/people/4', label: 'Aaron Archer'})
    addPin({path: '/messages?tab=drafts', label: 'Drafts'})
    expect(listPins().map((p) => [p.path, p.label, p.position])).toEqual([
      ['/people/4', 'Aaron Archer', 0],
      ['/messages?tab=drafts', 'Drafts', 1],
    ])
  })

  it('returns the existing Pin when a page is pinned twice', () => {
    const a = addPin({path: '/nursery', label: 'Nursery'})
    const b = addPin({path: '/nursery', label: 'Other'})
    expect(b.id).toBe(a.id)
    expect(listPins()).toHaveLength(1)
  })

  it('refuses outside links and empty labels', () => {
    expect(() => normalizePinPath('https://example.com')).toThrow('A Pin must be a page of the app')
    expect(() => normalizePinPath('//example.com/x')).toThrow('A Pin must be a page of the app')
    expect(normalizePinPath('/calendar#today')).toBe('/calendar')
    expect(() => addPin({path: '/x', label: '  '})).toThrow('label is required')
  })

  it('renames, removes and reorders', () => {
    const a = addPin({path: '/a', label: 'A'})
    const b = addPin({path: '/b', label: 'B'})
    const c = addPin({path: '/c', label: 'C'})
    expect(renamePin(b.id, ' Bee ').label).toBe('Bee')
    expect(() => renamePin(999, 'x')).toThrow('Pin not found')
    expect(reorderPins([c.id, a.id]).map((p) => p.label)).toEqual(['C', 'A', 'Bee'])
    removePin(a.id)
    expect(listPins().map((p) => p.label)).toEqual(['C', 'Bee'])
    expect(db.select().from(schema.pins).all()).toHaveLength(2)
  })
})
