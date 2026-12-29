// The Areas a Bot can be approved for (CONTEXT.md → Area; plans/central-flock-mcp.md decision 18).
// Each is one checkbox on the consent screen and one OAuth scope. Reading and changing the same data
// are separate Areas, so approving one never implies the other. Every MCP tool names the one Area it
// needs, and is offered and run only for a token that has it.

export const BOT_AREAS = {
  'devotions:read': {
    label: 'Devotions',
    description:
      'Read the Scripture used in past devotions and the Passage Pool, check new references, and review draft devotion schedules',
  },
  'devotions:write': {
    label: 'Devotions — add Passages',
    description:
      'Add Passages to the Passage Pool, each checked against every earlier use of its verses, and set the day each is planned for and its subcode',
  },
  'devotions:edit': {
    label: 'Devotions — edit',
    description:
      'Change a devotion’s subcode, Scripture, title, talking points and notes (each one undoable in History)',
  },
  'nursery:read': {label: 'Nursery', description: 'Read the nursery schedule'},
  'calendar:read': {
    label: 'Calendar',
    description: 'Read the printed church calendar’s Events, to copy them to another calendar',
  },
  'calendar:write': {
    label: 'Calendar — change',
    description: 'Add, edit and delete Events on the printed church calendar (each one undoable in History)',
  },
  'prayer:read': {
    label: 'Prayer chains',
    description: 'See the prayer chain Drafts waiting to be sent',
  },
  'prayer:write': {
    label: 'Prayer chains — draft',
    description: 'Start and edit prayer chain Drafts; nothing is sent until you press Send',
  },
  'special-music:read': {
    label: 'Special Music',
    description: 'Read the Special Music Schedules: who sings what, and when',
  },
  'special-music:write': {
    label: 'Special Music — change',
    description: 'Switch two Specials on a Special Music Schedule, or replace one (each one undoable in History)',
  },
} as const satisfies Record<string, {label: string; description: string}>

export type BotArea = keyof typeof BOT_AREAS

export const BOT_AREA_IDS = Object.keys(BOT_AREAS) as BotArea[]

export function isBotArea(value: string): value is BotArea {
  return Object.hasOwn(BOT_AREAS, value)
}

/**
 * The Areas an OAuth `scope` asks for: its known Areas, in order, without repeats. No scope (or none
 * we know) asks for every Area; the consent screen still lets each be unticked.
 */
export function areasFromScope(scope: string | null | undefined): BotArea[] {
  const asked = (scope ?? '').split(/\s+/).filter(isBotArea)
  return asked.length ? BOT_AREA_IDS.filter((a) => asked.includes(a)) : [...BOT_AREA_IDS]
}
