import {describe, expect, it} from 'vitest'

import {summarizeImport} from './csv-import.js'
import {parseCSV} from './csv-parser.js'

describe('csv-import summarizeImport', () => {
  it('flags phone numbers already present and lists the groups named, sorted', () => {
    const parsed = parseCSV(
      [
        'First Name,Last Name,Phone Number,Status,Groups',
        'Ann,Lee,(555) 555-0100,active,"Ushers, Choir"',
        'Bo,Ng,555-555-0101,dnc,Choir',
      ].join('\n'),
    )
    const summary = summarizeImport(parsed, new Set(['+15555550101']))
    expect(summary.totalPeople).toBe(2)
    expect(summary.duplicates).toBe(1)
    expect(summary.uniqueGroups).toEqual(['Choir', 'Ushers'])
    expect(summary.groupCount).toBe(2)
    expect(summary.people.map((p) => [p.phoneNumber, p.status, p.isDuplicate])).toEqual([
      ['+15555550100', 'active', false],
      ['+15555550101', 'do_not_contact', true],
    ])
  })
})
