import {describe, expect, it} from 'vitest'

import {ARMED_FOR_MS, SECOND_PRESS_AFTER_MS, pressResult} from './use-double-check'

describe('pressResult', () => {
  it('arms on the first press', () => {
    expect(pressResult(null, 1000)).toBe('arm')
  })

  it('ignores a second press inside the double-click window', () => {
    expect(pressResult(1000, 1000 + SECOND_PRESS_AFTER_MS - 1)).toBe('ignore')
  })

  it('confirms a second press after the window and before it disarms', () => {
    expect(pressResult(1000, 1000 + SECOND_PRESS_AFTER_MS)).toBe('confirm')
    expect(pressResult(1000, 1000 + ARMED_FOR_MS - 1)).toBe('confirm')
  })

  it('arms again when the armed time has run out', () => {
    expect(pressResult(1000, 1000 + ARMED_FOR_MS)).toBe('arm')
  })
})
