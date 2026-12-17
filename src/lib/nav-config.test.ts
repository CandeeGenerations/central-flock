import {describe, expect, it} from 'vitest'

import {findActiveGroup, isChildActive, navGroups} from './nav-config'

const group = (id: string) => navGroups.find((g) => g.id === id)!

describe('isChildActive', () => {
  it('lights up only Calendar Print, not Calendar > Upcoming, on /calendar/print', () => {
    expect(isChildActive('/calendar', '/calendar/print', group('calendar').children)).toBe(false)
    expect(findActiveGroup('/calendar/print')?.id).not.toBe('calendar')
  })

  it('still lights up Upcoming on /calendar', () => {
    expect(isChildActive('/calendar', '/calendar', group('calendar').children)).toBe(true)
    expect(findActiveGroup('/calendar')?.id).toBe('calendar')
  })
})
