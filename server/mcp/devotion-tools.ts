import {z} from 'zod'

import {byBot} from '../lib/change-author.js'
import {
  MAX_DEVOTIONS_PER_EDIT,
  MAX_DEVOTIONS_PER_READ,
  MAX_SUBCODE_LENGTH,
  devotionPath,
  editDevotionsForBot,
  getDevotionsForBot,
} from '../services/devotion-bots.js'
import {isIsoDate} from '../services/nursery-day.js'
import {type Tool, compactJson, json} from './tool.js'

// Reading devotions (Devotions Area) and editing them (Devotions — edit Area), plans/central-flock-mcp.md
// decision 37. Every edit is one Change in Devotion History, worded with the Bot's name.

const isoDate = z.string().refine(isIsoDate, 'Use YYYY-MM-DD').optional()

export const DEVOTION_TOOLS: Tool[] = [
  {
    name: 'get_devotions',
    area: 'devotions:read',
    register: (server, context) =>
      server.registerTool(
        'get_devotions',
        {
          title: 'Read devotions',
          description:
            `Up to ${MAX_DEVOTIONS_PER_READ} devotions from the devotion log, by number or by date range, in ` +
            'number order: date, type, subcode, guest speaker and number, the devotions a revisit re-airs, ' +
            'Scripture, song, title, talking points, notes and a link. Numbers not in the log are listed ' +
            'in notFound.',
          inputSchema: {
            numbers: z.array(z.number().int()).max(MAX_DEVOTIONS_PER_READ).optional().describe('Devotion numbers.'),
            from: isoDate.describe('Only devotions on or after this date (YYYY-MM-DD).'),
            to: isoDate.describe('Only devotions on or before this date (YYYY-MM-DD).'),
          },
          annotations: {readOnlyHint: true},
        },
        async (query) => compactJson(getDevotionsForBot(context.origin, query)),
      ),
  },
  {
    name: 'update_devotions',
    area: 'devotions:edit',
    register: (server, context) =>
      server.registerTool(
        'update_devotions',
        {
          title: 'Edit devotions',
          description:
            `Edits up to ${MAX_DEVOTIONS_PER_EDIT} devotions in the devotion log, by number: their subcode, ` +
            'Scripture, title, talking points and notes. Leave a field out to keep it; null clears it. ' +
            'Notes are replaced, so send the whole text (read it first with get_devotions). Scripture is ' +
            "saved in canonical form; one that can't be read or isn't in the AKJV refuses that devotion, " +
            'while the rest still change. Number, date, type, speaker and the production checkboxes are ' +
            'not changed here. Each devotion edited is one Change in Devotion History, which Tyler can ' +
            'undo. Answers each in order: the fields that changed and a link, or the problem.',
          inputSchema: {
            devotions: z
              .array(
                z.object({
                  number: z.number().int().describe('The devotion number, e.g. 2412.'),
                  subcode: z
                    .string()
                    .max(MAX_SUBCODE_LENGTH)
                    .nullable()
                    .optional()
                    .describe('The subcode, e.g. "24" or "G-16"; null clears it.'),
                  reference: z.string().nullable().optional().describe('The KJV reference, e.g. "John 10:11".'),
                  title: z.string().nullable().optional().describe('The title.'),
                  talkingPoints: z
                    .array(z.string())
                    .max(8)
                    .nullable()
                    .optional()
                    .describe('The talking points, one per entry; null clears them.'),
                  notes: z.string().nullable().optional().describe('The whole notes text; null clears it.'),
                }),
              )
              .min(1)
              .max(MAX_DEVOTIONS_PER_EDIT),
          },
        },
        async ({devotions}) => {
          const result = byBot(context.bot.name, () => editDevotionsForBot(context.origin, devotions))
          for (const r of result.results) {
            if (!r.ok || r.changed.length === 0) continue
            context.recordChange('update_devotions', `Edited #${r.number}: ${r.changed.join(', ')}`, devotionPath(r.id))
          }
          return json(result)
        },
      ),
  },
]
