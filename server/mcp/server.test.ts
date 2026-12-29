import {describe, expect, it} from 'vitest'

import {BOT_AREA_IDS} from '../lib/bot-areas.js'
import {toolsFor} from './server.js'

// Each Bot sees only the tools in the Areas it was approved for (plans/central-flock-mcp.md decision 18).
describe('toolsFor', () => {
  it('offers only the tools in the approved Areas', () => {
    expect(toolsFor(['nursery:read'])).toEqual(['get_nursery_day'])
    expect(toolsFor(['devotions:write'])).toEqual(['add_passages', 'set_passage_planned_dates', 'set_passage_subcodes'])
    expect(toolsFor(['devotions:read'])).toEqual([
      'get_scripture_history',
      'check_scripture_references',
      'list_devotion_schedule_drafts',
      'get_devotion_schedule_draft',
      'get_devotions',
    ])
    expect(toolsFor(['devotions:edit'])).toEqual(['update_devotions'])
    expect(toolsFor(['calendar:read'])).toEqual(['get_calendar_events', 'lookup_calendar_events'])
    expect(toolsFor(['calendar:write'])).toEqual([
      'create_calendar_event',
      'update_calendar_event',
      'delete_calendar_event',
    ])
    expect(toolsFor(['prayer:read'])).toEqual(['get_prayer_chain_drafts'])
    expect(toolsFor(['prayer:write'])).toEqual([
      'get_prayer_chain_template',
      'create_prayer_chain_draft',
      'update_prayer_chain_draft',
    ])
    expect(toolsFor(['special-music:read'])).toEqual(['get_special_music_schedules', 'get_special_music_schedule'])
    expect(toolsFor(['special-music:write'])).toEqual(['switch_special_music', 'replace_special_music'])
    expect(toolsFor([])).toEqual([])
  })

  it('gives every Area at least one tool', () => {
    for (const area of BOT_AREA_IDS) expect(toolsFor([area]).length).toBeGreaterThan(0)
  })
})
