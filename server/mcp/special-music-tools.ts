import {z} from 'zod'

import {byBot} from '../lib/change-author.js'
import {isIsoDate} from '../services/nursery-day.js'
import {
  type BotSpecialMusicWrite,
  getScheduleForBot,
  listSchedulesForBot,
  replaceCell,
  switchCells,
} from '../services/special-music-bots.js'
import {type Tool, compactJson, json} from './tool.js'

// The Special Music Areas (plans/central-flock-mcp.md decisions 22, 23 and 34): read a Special Music
// Schedule, and switch two of its cells or replace one. Each write is one Change in Special Music
// History, worded "(by <Bot>)", and a row in the Bot's activity list. No tool sends anything: the reply
// says whose dates changed, and Tyler re-sends their Recipient Copies.

const SCHEDULE = z
  .union([z.number().int().positive(), z.string().trim().min(1)])
  .describe('The schedule: its id, or its label as listed (e.g. "1st Quarter - 2027").')

const CELL = z.object({
  date: z.string().refine(isIsoDate, 'Use YYYY-MM-DD').describe('The Sunday (YYYY-MM-DD).'),
  service: z.string().trim().min(1).describe('The service as listed (e.g. "Sunday 11:00am"), or "AM" / "PM".'),
})

const CELL_SHAPE =
  'Each cell has its date, service, `empty`, and when filled its specialId, kind (solo, duet, trio, group, ' +
  'instrumental, other), `people` (personId and name), `guests` (names not in Central Flock), song, ' +
  'occasion, notes and status.'

const WRITE_SHAPE =
  'Answers each changed cell before and after, `affected` (people whose dates changed, with the cells they ' +
  'had and have now), `warnings` (Double Bookings: someone in the nursery at a service they now sing in; ' +
  'the change is made anyway, so tell Tyler), a `note` when the schedule is Final, and the schedule `link`. ' +
  'Tell Tyler who is affected and give him the link: he re-sends their copies himself. Undoable in ' +
  "Central Flock's Special Music History."

const record = (
  context: Parameters<Tool['register']>[1],
  tool: string,
  result: BotSpecialMusicWrite,
  words: string,
) => {
  if (result.changes.some((c) => JSON.stringify(c.before) !== JSON.stringify(c.after))) {
    context.recordChange(tool, `${words} on “${result.schedule.label}”`, `/special-music/${result.schedule.id}`)
  }
  return json(result)
}

const cellWords = (c: {date: string; service: string}) =>
  `${new Date(`${c.date}T00:00:00Z`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})} (${c.service})`

export const SPECIAL_MUSIC_TOOLS: Tool[] = [
  {
    name: 'get_special_music_schedules',
    area: 'special-music:read',
    register: (server, context) =>
      server.registerTool(
        'get_special_music_schedules',
        {
          title: 'Special Music Schedules',
          description:
            'Every Special Music Schedule, oldest first: id, label, the dates it covers (`from`, `to`), ' +
            'whether it is Final, and a link. Use the id or label with get_special_music_schedule.',
          annotations: {readOnlyHint: true},
        },
        async () => json(listSchedulesForBot(context.origin)),
      ),
  },
  {
    name: 'get_special_music_schedule',
    area: 'special-music:read',
    register: (server, context) =>
      server.registerTool(
        'get_special_music_schedule',
        {
          title: 'Who sings when on a Special Music Schedule',
          description:
            'One Special Music Schedule: every Sunday and service it covers, empty cells included. ' +
            CELL_SHAPE +
            ' Also answers the services and any Double Bookings as `warnings`.',
          inputSchema: {
            schedule: SCHEDULE.optional().describe(
              'The schedule: its id or label. Default: the one covering today, else the next.',
            ),
          },
          annotations: {readOnlyHint: true},
        },
        async ({schedule}) => compactJson(getScheduleForBot(context.origin, schedule)),
      ),
  },
  {
    name: 'switch_special_music',
    area: 'special-music:write',
    register: (server, context) =>
      server.registerTool(
        'switch_special_music',
        {
          title: 'Switch two Specials on a Special Music Schedule',
          description:
            'Two cells of one schedule trade everything they hold (kind, people, guests, song, notes); each ' +
            'keeps its date and service. Works across AM and PM. With one cell empty, the Special moves ' +
            'there. Only today and later. A Final schedule is changed in place and stays Final. ' +
            WRITE_SHAPE,
          inputSchema: {schedule: SCHEDULE, first: CELL, second: CELL},
        },
        async (input) =>
          record(
            context,
            'switch_special_music',
            byBot(context.bot.name, () => switchCells(context.origin, input)),
            `Switched ${cellWords(input.first)} and ${cellWords(input.second)}`,
          ),
      ),
  },
  {
    name: 'replace_special_music',
    area: 'special-music:write',
    register: (server, context) =>
      server.registerTool(
        'replace_special_music',
        {
          title: 'Replace a Special on a Special Music Schedule',
          description:
            'Changes what one cell holds; leave out what stays the same. `people` replaces its people (ids ' +
            'or names as listed; a name that matches more than one person is refused with the choices), ' +
            '`guests` its guest names, `song` its song (null clears it). Changing people or guests without ' +
            'a kind re-guesses solo, duet, trio or group from the count. An empty cell gets a new Special. ' +
            'Only today and later. A Final schedule is changed in place and stays Final. ' +
            WRITE_SHAPE,
          inputSchema: {
            schedule: SCHEDULE,
            cell: CELL,
            people: z
              .array(z.union([z.number().int().positive(), z.string().trim().min(1)]))
              .optional()
              .describe('Who sings: person ids or names. [] leaves only guests.'),
            guests: z.array(z.string()).optional().describe('Guest names, not people in Central Flock.'),
            song: z.string().nullable().optional().describe('The song title, or null to clear it.'),
            kind: z.enum(['solo', 'duet', 'trio', 'group', 'instrumental', 'other']).optional(),
            notes: z.string().nullable().optional().describe('Notes, or null to clear them.'),
          },
        },
        async (input) =>
          record(
            context,
            'replace_special_music',
            byBot(context.bot.name, () => replaceCell(context.origin, input)),
            `Replaced ${cellWords(input.cell)}`,
          ),
      ),
  },
]
