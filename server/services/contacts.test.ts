import {describe, expect, it} from 'vitest'

import {matchContacts} from './contacts.js'

const contact = (id: string, firstName: string, lastName: string, ...phones: string[]) => ({
  id,
  firstName,
  lastName,
  phones: phones.map((value) => ({label: 'mobile', value})),
})

const person = (id: number, firstName: string | null, lastName: string | null, phoneNumber: string | null) => ({
  id,
  firstName,
  lastName,
  phoneNumber,
})

describe('matchContacts', () => {
  const people = [person(1, 'Lisa', 'Miller', '+15555550101'), person(2, 'Tom', null, '+15555550102')]

  it('marks a contact new, existing or different by its phone numbers', () => {
    const result = matchContacts(
      [
        contact('a', 'Ann', 'Lee', '(555) 555-0199'),
        contact('b', 'Lisa', 'Miller', '555-555-0101'),
        contact('c', 'Thomas', 'Smith', '555 555 0150', '555.555.0102'),
      ],
      new Set(),
      people,
    )

    expect(result.map((r) => [r.id, r.matchStatus, r.existingPersonId])).toEqual([
      ['a', 'new', undefined],
      ['b', 'exists', 1],
      ['c', 'differs', 2],
    ])
    expect(result[2].differences).toEqual([
      {field: 'firstName', contact: 'Thomas', existing: 'Tom'},
      {field: 'lastName', contact: 'Smith', existing: ''},
    ])
    expect(result[1].phones[0].normalized).toBe('+15555550101')
  })

  it('leaves out dismissed contacts and contacts without a phone number', () => {
    const result = matchContacts(
      [
        contact('a', 'Ann', 'Lee', '555-555-0199'),
        contact('b', 'No', 'Phone'),
        contact('c', 'Gone', 'Away', '5555550111'),
      ],
      new Set(['c']),
      people,
    )
    expect(result.map((r) => r.id)).toEqual(['a'])
  })
})
