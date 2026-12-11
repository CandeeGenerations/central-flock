import type {WeekAhead, WeekAheadService} from '@/lib/api'
import {describe, expect, it} from 'vitest'

import {groupByDay} from './week-ahead'

const day = '2026-12-13'
const local = (h: number, m: number) => new Date(2026, 11, 13, h, m).toISOString()
const event = (title: string, startDate: string, allDay = false) => ({
  id: title,
  title,
  startDate,
  allDay,
  location: null,
  calendarName: 'Church',
  recurring: true,
})

describe('groupByDay', () => {
  it('hides a calendar event that starts at a service on the same day', () => {
    const data = {
      days: [day],
      services: [{date: day, time: '18:30', name: 'Sunday Evening'} as WeekAheadService],
      events: [event('Sunday Evening Church', local(18, 30)), event('Choir practice', local(17, 0))],
      calendarColors: {},
      scheduledMessages: [],
      celebrations: [],
    } as unknown as WeekAhead
    const items = groupByDay(data, '2026-12-12', '12:00').get(day) ?? []
    expect(items.map((i) => (i.kind === 'event' ? i.event.title : i.kind))).toEqual(['Choir practice', 'service'])
  })
})
