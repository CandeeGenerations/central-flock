import {describe, expect, it} from 'vitest'

import {BOT_AREA_IDS} from '../lib/bot-areas.js'
import {toolsFor} from './server.js'

// Each Bot sees only the tools in the Areas it was approved for (plans/central-flock-mcp.md decision 18).
describe('toolsFor', () => {
  it('offers only the tools in the approved Areas', () => {
    expect(toolsFor(['nursery:read'])).toEqual(['get_nursery_day'])
    expect(toolsFor(['devotions:read'])).toEqual(['get_scripture_history', 'check_scripture_references'])
    expect(toolsFor([])).toEqual([])
  })

  it('gives every Area at least one tool', () => {
    for (const area of BOT_AREA_IDS) expect(toolsFor([area]).length).toBeGreaterThan(0)
  })
})
