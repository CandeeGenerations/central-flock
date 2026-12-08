import {describe, expect, it} from 'vitest'

import {copyName, groupExportFilename} from './groups.js'

describe('groups copyName', () => {
  it('appends " - Copy", then numbers from 2 while the name is taken', () => {
    expect(copyName('Choir', new Set(['Choir']))).toBe('Choir - Copy')
    expect(copyName('Choir', new Set(['Choir', 'Choir - Copy']))).toBe('Choir - Copy 2')
    expect(copyName('Choir', new Set(['Choir - Copy', 'Choir - Copy 2', 'Choir - Copy 3']))).toBe('Choir - Copy 4')
  })
})

describe('groups groupExportFilename', () => {
  it('keeps letters, digits, - and _, and turns runs of spaces into one -', () => {
    expect(groupExportFilename('Youth Group')).toBe('Youth-Group-export.csv')
    expect(groupExportFilename("Men's  Bible Study (Tue)")).toBe('Mens-Bible-Study-Tue-export.csv')
    expect(groupExportFilename('a_b-c')).toBe('a_b-c-export.csv')
  })
})
