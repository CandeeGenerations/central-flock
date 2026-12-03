import {describe, expect, it} from 'vitest'

import {
  type MergeEntryRow,
  type MergeListMeta,
  buildCounts,
  computeDefaultKeep,
  entryUpdateFields,
  eventLabel,
  sameEvent,
  validateMergeIds,
} from './rsvp.js'

function entry(fields: Partial<MergeEntryRow>): MergeEntryRow {
  return {
    id: 1,
    rsvpListId: 1,
    personId: 1,
    status: 'no_response',
    headcount: null,
    note: null,
    respondedAt: null,
    firstName: 'Test',
    lastName: 'Person',
    ...fields,
  }
}

function meta(fields: Partial<MergeListMeta>): MergeListMeta {
  return {
    id: 1,
    name: 'List',
    calendarEventUid: null,
    calendarEventTitle: null,
    calendarEventStartDate: null,
    standaloneTitle: null,
    standaloneDate: null,
    standaloneTime: null,
    ...fields,
  }
}

describe('rsvp buildCounts', () => {
  it('counts headcounts (blank = 1) per status, with yes as the expected attendees', () => {
    const counts = buildCounts([
      {rsvpListId: 1, status: 'yes', headcount: 3},
      {rsvpListId: 1, status: 'yes', headcount: null},
      {rsvpListId: 1, status: 'maybe', headcount: 2},
      {rsvpListId: 1, status: 'no_response', headcount: null},
      {rsvpListId: 2, status: 'no', headcount: null},
    ])
    expect(counts.get(1)).toEqual({yes: 4, no: 0, maybe: 2, no_response: 1, total: 7, expectedAttendees: 4})
    expect(counts.get(2)).toEqual({yes: 0, no: 1, maybe: 0, no_response: 0, total: 1, expectedAttendees: 0})
  })
})

describe('rsvp entryUpdateFields', () => {
  it('stamps respondedAt when an entry leaves no_response, and defaults a yes headcount to 1', () => {
    expect(entryUpdateFields({status: 'no_response', headcount: null}, {status: 'yes'})).toEqual({
      status: 'yes',
      respondedAt: 'now',
      headcount: 1,
    })
  })

  it('keeps an existing headcount and an explicit one', () => {
    expect(entryUpdateFields({status: 'no', headcount: 4}, {status: 'maybe'})).toEqual({status: 'maybe'})
    expect(entryUpdateFields({status: 'no', headcount: null}, {status: 'yes', headcount: null})).toEqual({
      status: 'yes',
      headcount: null,
    })
  })

  it('passes a note or headcount on without touching the status', () => {
    expect(entryUpdateFields({status: 'yes', headcount: 2}, {note: 'late', headcount: 5})).toEqual({
      note: 'late',
      headcount: 5,
    })
  })
})

describe('rsvp merge rules', () => {
  it('keeps the most filled-in entry, the target on a tie, then the lowest source list', () => {
    const target = entry({id: 1, rsvpListId: 10})
    const answered = entry({id: 2, rsvpListId: 20, status: 'yes'})
    expect(computeDefaultKeep(target, [answered])).toEqual({kind: 'source', sourceListId: 20})
    expect(computeDefaultKeep(target, [entry({id: 3, rsvpListId: 20})])).toEqual({kind: 'target'})
    expect(
      computeDefaultKeep(null, [entry({id: 4, rsvpListId: 30, note: 'x'}), entry({id: 5, rsvpListId: 20, note: 'y'})]),
    ).toEqual({kind: 'source', sourceListId: 20})
  })

  it('validates the ids the way the route answered them', () => {
    expect(validateMergeIds(NaN, [2])).toBe('targetId is required')
    expect(validateMergeIds(1, [])).toBe('sourceIds must be a non-empty array')
    expect(validateMergeIds(1, [1])).toBe('targetId cannot be in sourceIds')
    expect(validateMergeIds(1, [2, 2])).toBe('sourceIds contains duplicates')
    expect(validateMergeIds(1, [2, 3])).toBeNull()
  })

  it('matches events by calendar uid, or by standalone title and date', () => {
    expect(sameEvent(meta({calendarEventUid: 'a'}), meta({calendarEventUid: 'a'}))).toBe(true)
    expect(sameEvent(meta({calendarEventUid: 'a'}), meta({calendarEventUid: null}))).toBe(false)
    expect(
      sameEvent(
        meta({standaloneTitle: 'Picnic', standaloneDate: '2026-06-01'}),
        meta({standaloneTitle: 'Picnic', standaloneDate: '2026-06-01'}),
      ),
    ).toBe(true)
  })

  it('labels an event with its title and date', () => {
    expect(eventLabel(meta({calendarEventTitle: 'Picnic', calendarEventStartDate: '2026-06-01T14:00:00Z'}))).toBe(
      'Picnic — 2026-06-01',
    )
    expect(eventLabel(meta({name: 'Plain'}))).toBe('Plain')
  })
})
