import {describe, expect, it} from 'vitest'

import {buildPeopleCsv, clusterSimilarPhones, phonesAreSimilar, toggledStatus, validateMonthDay} from './people.js'

describe('people phonesAreSimilar', () => {
  it('matches numbers of the same length one or two digits apart', () => {
    expect(phonesAreSimilar('+15555550100', '+15555550101')).toBe(true)
    expect(phonesAreSimilar('+15555550100', '+15555550111')).toBe(true)
  })

  it('rejects identical numbers, three digits apart, or different lengths', () => {
    expect(phonesAreSimilar('+15555550100', '+15555550100')).toBe(false)
    expect(phonesAreSimilar('+15555550100', '+15555550012')).toBe(false)
    expect(phonesAreSimilar('+15555550100', '+1555555010')).toBe(false)
  })
})

describe('people clusterSimilarPhones', () => {
  it('joins transitive matches into one cluster and skips people without a phone', () => {
    const people = [
      {id: 1, phoneNumber: '+15555550100'},
      {id: 2, phoneNumber: '+15555550101'},
      {id: 3, phoneNumber: '+15555550111'},
      {id: 4, phoneNumber: null},
      {id: 5, phoneNumber: '+15555559999'},
    ]
    expect(clusterSimilarPhones(people).map((c) => c.map((p) => p.id).sort())).toEqual([[1, 2, 3]])
  })

  it('merges two existing clusters when a later pair links them', () => {
    // Digit strings stand in for phone numbers: 1–3 and 2–4 pair up first, then 3–4 joins the two.
    const people = [
      {id: 1, phoneNumber: '000000'},
      {id: 2, phoneNumber: '111111'},
      {id: 3, phoneNumber: '000011'},
      {id: 4, phoneNumber: '001111'},
    ]
    const clusters = clusterSimilarPhones(people)
    expect(clusters).toHaveLength(1)
    expect(clusters[0].map((p) => p.id).sort()).toEqual([1, 2, 3, 4])
  })
})

describe('people buildPeopleCsv', () => {
  it('writes the header, prefers the display phone, lists groups and quotes what needs it', () => {
    const csv = buildPeopleCsv(
      [
        {
          id: 1,
          firstName: 'Ann',
          lastName: 'Lee',
          phoneNumber: '+15555550100',
          phoneDisplay: '(555) 555-0100',
          status: 'active',
        },
        {
          id: 2,
          firstName: 'Bo "B"',
          lastName: null,
          phoneNumber: '+15555550101',
          phoneDisplay: null,
          status: 'inactive',
        },
        {id: 3, firstName: null, lastName: 'Ng', phoneNumber: null, phoneDisplay: null, status: 'do_not_contact'},
      ],
      new Map([[1, ['Choir', 'Ushers']]]),
    )
    expect(csv.split('\n')).toEqual([
      'First Name,Last Name,Phone Number,Status,Groups',
      'Ann,Lee,(555) 555-0100,active,"Choir, Ushers"',
      '"Bo ""B""",,+15555550101,inactive,',
      ',Ng,,do_not_contact,',
    ])
  })
})

describe('people validateMonthDay', () => {
  it('accepts both or neither', () => {
    expect(validateMonthDay(null, null, 'Birth')).toBeNull()
    expect(validateMonthDay(2, 29, 'Birth')).toBeNull()
  })

  it('needs the other half', () => {
    expect(validateMonthDay(3, null, 'Birth')).toBe('Birth day is required when month is set')
    expect(validateMonthDay(null, 3, 'Anniversary')).toBe('Anniversary month is required when day is set')
  })

  it('checks the month and the days in it', () => {
    expect(validateMonthDay(13, 1, 'Birth')).toBe('Birth month must be 1-12')
    expect(validateMonthDay(4, 31, 'Birth')).toBe('Birth day must be 1-30 for month 4')
    expect(validateMonthDay(2, 0, 'Anniversary')).toBe('Anniversary day must be 1-29 for month 2')
  })
})

describe('people toggledStatus', () => {
  it('swaps active and inactive and leaves do-not-contact alone', () => {
    expect(toggledStatus('active')).toBe('inactive')
    expect(toggledStatus('inactive')).toBe('active')
    expect(toggledStatus('do_not_contact')).toBe('do_not_contact')
  })
})
