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
  it("hides a calendar event whose title names one of the day's services", () => {
    const data = {
      days: [day],
      services: [{date: day, time: '11:00', name: 'Sunday Morning'} as WeekAheadService],
      events: [event('Sunday Morning Church', local(9, 30)), event('Preaching PM', local(9, 0))],
      calendarColors: {},
      scheduledMessages: [],
      celebrations: [],
    } as unknown as WeekAhead
    const items = groupByDay(data, '2026-12-12', '08:00').get(day) ?? []
    expect(items.map((i) => (i.kind === 'event' ? i.event.title : i.kind))).toEqual(['Preaching PM', 'service'])
  })
  it('keeps events when the service only has the placeholder name or the name is part of a word', () => {
    const data = {
      days: [day],
      services: [
        {date: day, time: null, name: 'Service'},
        {date: day, time: '19:00', name: 'Prayer'},
      ] as WeekAheadService[],
      events: [event('Memorial Service', local(10, 0)), event('Prayers-for-missions lunch', local(12, 0))],
      calendarColors: {},
      scheduledMessages: [],
      celebrations: [],
    } as unknown as WeekAhead
    const items = groupByDay(data, '2026-12-12', '08:00').get(day) ?? []
    expect(items.filter((i) => i.kind === 'event').map((i) => (i.kind === 'event' ? i.event.title : ''))).toEqual([
      'Memorial Service',
      'Prayers-for-missions lunch',
    ])
  })
})
