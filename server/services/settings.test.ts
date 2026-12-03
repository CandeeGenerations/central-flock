import {describe, expect, it, vi} from 'vitest'

import {settingValueProblem} from './settings.js'

// settings.ts migrates a legacy model setting when it loads: give it an empty table.
vi.mock('../db/index.js', async () => {
  const schema = await vi.importActual('../db/schema.js')
  const query = {from: () => query, where: () => query, get: () => undefined}
  return {db: {select: () => query}, sqlite: {}, schema}
})

describe('settingValueProblem', () => {
  it('requires a string, and a non-empty one except for the settings that may be cleared', () => {
    expect(settingValueProblem('birthdaySendTime', undefined)).toBe('value is required')
    expect(settingValueProblem('birthdaySendTime', 7)).toBe('value is required')
    expect(settingValueProblem('birthdaySendTime', '')).toBe('value is required')
    expect(settingValueProblem('webhookUrl', '')).toBeNull()
    expect(settingValueProblem('churchCalendarNames', '')).toBeNull()
  })

  it('checks the AI model, send times and pre-notify days', () => {
    expect(settingValueProblem('defaultAiModel', 'gpt')).toMatch(/^Invalid value for defaultAiModel\. Must be one of: /)
    expect(settingValueProblem('birthdaySendTime', '7:00')).toBe('birthdaySendTime must be in HH:MM format')
    expect(settingValueProblem('anniversarySendTime', '07:30')).toBeNull()
    expect(settingValueProblem('anniversaryPreNotifyDays', '3, 7')).toBeNull()
    expect(settingValueProblem('birthdayPreNotifyDays', '3,5')).toBe(
      'birthdayPreNotifyDays must be comma-separated values of 3, 7, 10',
    )
    expect(settingValueProblem('somethingElse', 'anything')).toBeNull()
  })
})
