import {describe, expect, it} from 'vitest'

import {parseEventTitle} from './calendar-event-title.js'

describe('parseEventTitle', () => {
  it('reads a time on its own line, as the printed calendar writes it', () => {
    expect(parseEventTitle('Church Family Thanksgiving Dinner\n\n4 pm')).toEqual({
      name: 'Church Family Thanksgiving Dinner',
      unconfirmed: false,
      timeText: '4 pm',
      start: '16:00',
      end: null,
    })
  })

  it('reads a time after a slash, and a range', () => {
    expect(parseEventTitle('Fellowship House Bible Study / 10:30 am')).toMatchObject({
      name: 'Fellowship House Bible Study',
      start: '10:30',
      end: null,
    })
    expect(parseEventTitle('* Kids & Youth Extravaganza\n\n10 am - 2 pm')).toEqual({
      name: 'Kids & Youth Extravaganza',
      unconfirmed: true,
      timeText: '10 am - 2 pm',
      start: '10:00',
      end: '14:00',
    })
  })

  it('takes am or pm from the end when the start has none, and handles noon and midnight', () => {
    expect(parseEventTitle('Prayer Breakfast\n10 - 11 am')).toMatchObject({start: '10:00', end: '11:00'})
    // …unless that would start after it ends: a range across noon starts in the morning.
    expect(parseEventTitle('Lunch\n11 - 1 pm')).toMatchObject({start: '11:00', end: '13:00'})
    expect(parseEventTitle('Lunch\n11:30 - 12:30 pm')).toMatchObject({start: '11:30', end: '12:30'})
    expect(parseEventTitle('Service\n6 - 7:30 pm')).toMatchObject({start: '18:00', end: '19:30'})
    expect(parseEventTitle('Picnic\n12 pm')).toMatchObject({start: '12:00'})
    expect(parseEventTitle('Watch Night\n12:00 a.m.')).toMatchObject({start: '00:00', timeText: '12:00 am'})
  })

  it('is all-day when the title gives no time, and joins a name split over lines', () => {
    expect(parseEventTitle('Business\nMeeting')).toEqual({
      name: 'Business Meeting',
      unconfirmed: false,
      timeText: null,
      start: null,
      end: null,
    })
    // A number in the name is not a time.
    expect(parseEventTitle('63rd Church Anniversary')).toMatchObject({name: '63rd Church Anniversary', start: null})
  })
})
