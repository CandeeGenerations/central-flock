import {z} from 'zod'

import {getScheduleDraftForBot, listScheduleDraftsForBot} from '../services/scan-draft-bots.js'
import {type Tool, compactJson, json} from './tool.js'

// Draft devotion schedules (Devotions Area, reading only): the monthly sheets saved as drafts on the
// Scan page and not imported yet, so a Bot can look one over before Tyler imports it.

export const SCHEDULE_DRAFT_TOOLS: Tool[] = [
  {
    name: 'list_devotion_schedule_drafts',
    area: 'devotions:read',
    register: (server, context) =>
      server.registerTool(
        'list_devotion_schedule_drafts',
        {
          title: 'Draft devotion schedules',
          description:
            'The draft devotion schedules: monthly sheets scanned on the Scan page and saved, not imported ' +
            'into the devotion log yet. Newest first, each with its id, month, year, how many devotions it ' +
            'holds, the first and last devotion number, and a link. Read one with get_devotion_schedule_draft.',
          inputSchema: {},
          annotations: {readOnlyHint: true},
        },
        async () => json(listScheduleDraftsForBot(context.origin)),
      ),
  },
  {
    name: 'get_devotion_schedule_draft',
    area: 'devotions:read',
    register: (server, context) =>
      server.registerTool(
        'get_devotion_schedule_draft',
        {
          title: 'Review a draft devotion schedule',
          description:
            "One draft devotion schedule (the newest without an id), in devotion order: each day's number, " +
            'date, weekday as written on the sheet, type (original, favorite, guest or revisit), subcode, ' +
            'guest speaker and guest number, the devotions a revisit re-airs, Scripture, song, the Passage ' +
            'given to it (title and talking points), notes, and whether that number is already in the log ' +
            '(importing overwrites it). `issues` are the date and numbering problems the Scan page shows. ' +
            'Reading only: Tyler fixes and imports the draft on the Scan page (the link). To check its ' +
            'Scripture against past devotions, use check_scripture_references.',
          inputSchema: {
            id: z.number().int().optional().describe('The draft id from list_devotion_schedule_drafts.'),
          },
          annotations: {readOnlyHint: true},
        },
        async ({id}) => {
          const draft = getScheduleDraftForBot(context.origin, id)
          if (!draft) {
            const text = id == null ? 'There are no draft devotion schedules.' : `There is no draft with id ${id}.`
            return {isError: true, content: [{type: 'text', text}]}
          }
          return compactJson(draft)
        },
      ),
  },
]
