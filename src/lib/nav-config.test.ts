import {describe, expect, it} from 'vitest'

import {findActiveGroup, isChildActive, navGroups} from './nav-config'

const group = (id: string) => navGroups.find((g) => g.id === id)!
const child = (id: string, to: string) => group(id).children.find((c) => c.to === to)!

describe('isChildActive', () => {
  it('lights Calendar Print, not Upcoming, on /calendar/print', () => {
    const calendar = group('calendar')
    expect(isChildActive(child('calendar', '/calendar'), '/calendar/print', calendar.children)).toBe(false)
    const docs = navGroups.find((g) => g.children.some((c) => c.to === '/calendar/print'))!
    expect(isChildActive(child(docs.id, '/calendar/print'), '/calendar/print', docs.children)).toBe(true)
    expect(findActiveGroup('/calendar/print')?.id).toBe(docs.id)
  })

  it('still lights Upcoming on /calendar and its other sub-pages', () => {
    const calendar = group('calendar')
    expect(isChildActive(child('calendar', '/calendar'), '/calendar', calendar.children)).toBe(true)
    expect(findActiveGroup('/calendar')?.id).toBe('calendar')
  })
})
