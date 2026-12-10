import {z} from 'zod'

import {
  type BotCalendarEvent,
  MAX_LOOKUP_IDS,
  createEventForBot,
  deleteEventForBot,
  listEventsForBot,
  lookupEventsForBot,
  updateEventForBot,
} from '../services/calendar-print-bots.js'
import {isIsoDate} from '../services/nursery-day.js'
import {type Tool, compactJson, json} from './tool.js'

// The Calendar Areas (plans/central-flock-mcp.md decisions 24, 25 and 28): read the printed church
// calendar's Events to copy them to another calendar, and add, edit or delete Events. Each change is
// one Change in Calendar Print's History, worded "(by <Bot>)", and a row in the Bot's activity list.

const isoDate = z.string().refine(isIsoDate, 'Use YYYY-MM-DD')

const EVENT_SHAPE =
  'Each Event has its id, date, the title as printed, `name` (no time, no `* `), `unconfirmed`, `bold`, ' +
  '`allDay`, the printed `time` and 24-hour `start`/`end` when the title gives one, a `link`, and a `stamp`.'

const appPath = (event: Pick<BotCalendarEvent, 'date'>) => `/calendar/print?month=${event.date.slice(0, 7)}`

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })

export const CALENDAR_TOOLS: Tool[] = [
  {
    name: 'get_calendar_events',
    area: 'calendar:read',
    register: (server, context) =>
      server.registerTool(
        'get_calendar_events',
        {
          title: 'Events on the printed church calendar',
          description:
            'Events on the printed church calendar (Calendar Print) from `from` to `to`, oldest first; ' +
            'defaults to today and the next 90 days, at most 400 days per call. ' +
            EVENT_SHAPE +
            ' Unconfirmed Events (titles starting `* `) are left out unless includeUnconfirmed is true. ' +
            'A multi-day happening is one Event per day. To copy Events to another calendar: put each ' +
            "Event's `stamp` in the copy's notes; next time, compare by stamp — add Events with no copy, " +
            "update a copy whose Event's date or title changed, and delete a copy whose Event is gone " +
            '(check with lookup_calendar_events first). Only ever delete copies that carry a stamp.',
          inputSchema: {
            from: isoDate.optional().describe('First day (YYYY-MM-DD). Default: today, Eastern time.'),
            to: isoDate.optional().describe('Last day (YYYY-MM-DD). Default: 90 days after `from`.'),
            includeUnconfirmed: z.boolean().optional().describe('Include Unconfirmed Events (default false).'),
          },
          annotations: {readOnlyHint: true},
        },
        async (input) => compactJson(listEventsForBot(context.origin, input)),
      ),
  },
  {
    name: 'lookup_calendar_events',
    area: 'calendar:read',
    register: (server, context) =>
      server.registerTool(
        'lookup_calendar_events',
        {
          title: 'Look up stamped Events',
          description:
            'Takes the Event ids from copies\' stamps ("Central Flock event 123 · …") and answers each with ' +
            'the Event as it is now, or `removed: true` when it has been deleted. Use it before deleting a ' +
            'copy: an Event moved outside the range you read is not gone. Up to ' +
            MAX_LOOKUP_IDS +
            ' ids per call.',
          inputSchema: {
            ids: z.array(z.number().int().positive()).min(1).max(MAX_LOOKUP_IDS).describe('Event ids.'),
          },
          annotations: {readOnlyHint: true},
        },
        async ({ids}) => compactJson(lookupEventsForBot(context.origin, ids)),
      ),
  },
  {
    name: 'create_calendar_event',
    area: 'calendar:write',
    register: (server, context) =>
      server.registerTool(
        'create_calendar_event',
        {
          title: 'Add an Event to the printed church calendar',
          description:
            'Adds one Event to Calendar Print. Any time goes in the title as the calendar prints it: the ' +
            'name, a blank line, then the time ("Men\'s Breakfast\\n\\n8 am"). A multi-day happening is one ' +
            "Event per day, each with the same title. Undoable in Central Flock's History. Answers the new " +
            'Event.',
          inputSchema: {
            date: isoDate.describe('The day (YYYY-MM-DD).'),
            title: z.string().trim().min(1).describe('The title as it should print.'),
            bold: z.boolean().optional().describe('Print it bold (default false).'),
            unconfirmed: z.boolean().optional().describe('Mark it unconfirmed with `* ` (default false).'),
          },
        },
        async (input) => {
          const event = createEventForBot(context.origin, context.bot.name, input)
          context.recordChange(
            'create_calendar_event',
            `Added “${event.name}” on ${shortDate(event.date)} to the printed calendar`,
            appPath(event),
          )
          return json(event)
        },
      ),
  },
  {
    name: 'update_calendar_event',
    area: 'calendar:write',
    register: (server, context) =>
      server.registerTool(
        'update_calendar_event',
        {
          title: 'Edit an Event on the printed church calendar',
          description:
            'Moves, renames, bolds or confirms one Event; leave out what stays the same. Moving it re-guesses ' +
            'how it repeats next year, as the editor does. `unconfirmed: false` confirms it (drops the `* `). ' +
            "Undoable in Central Flock's History. Answers the Event before and after.",
          inputSchema: {
            id: z.number().int().positive().describe('The Event id.'),
            date: isoDate.optional().describe('Move it to this day (YYYY-MM-DD).'),
            title: z.string().trim().min(1).optional().describe('The new title, as it should print.'),
            bold: z.boolean().optional(),
            unconfirmed: z.boolean().optional(),
          },
        },
        async (input) => {
          const {before, event} = updateEventForBot(context.origin, context.bot.name, input)
          const parts: string[] = []
          if (event.date !== before.date)
            parts.push(`moved it from ${shortDate(before.date)} to ${shortDate(event.date)}`)
          if (event.name !== before.name || event.time !== before.time) parts.push(`renamed it from “${before.name}”`)
          if (event.bold !== before.bold) parts.push(event.bold ? 'made it bold' : 'made it regular')
          if (event.unconfirmed !== before.unconfirmed)
            parts.push(event.unconfirmed ? 'marked it unconfirmed' : 'confirmed it')
          if (parts.length) {
            context.recordChange(
              'update_calendar_event',
              `Edited “${event.name}” on the printed calendar: ${parts.join('; ')}`,
              appPath(event),
            )
          }
          return json({before, event})
        },
      ),
  },
  {
    name: 'delete_calendar_event',
    area: 'calendar:write',
    register: (server, context) =>
      server.registerTool(
        'delete_calendar_event',
        {
          title: 'Delete an Event from the printed church calendar',
          description:
            "Deletes one Event. Undoable in Central Flock's History. Answers the Event as it was, so a copy " +
            'elsewhere can be removed too.',
          inputSchema: {id: z.number().int().positive().describe('The Event id.')},
          annotations: {destructiveHint: true},
        },
        async ({id}) => {
          const event = deleteEventForBot(context.origin, context.bot.name, id)
          context.recordChange(
            'delete_calendar_event',
            `Deleted “${event.name}” on ${shortDate(event.date)} from the printed calendar`,
            appPath(event),
          )
          return json({deleted: event})
        },
      ),
  },
]
