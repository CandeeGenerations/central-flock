import {z} from 'zod'

import {isPlannedDate} from '../lib/planned-date.js'
import {MAX_PASSAGES_PER_CALL, addPassagesForBot, passagePath, setPlannedDatesForBot} from '../services/passage-bots.js'
import {type Tool, json} from './tool.js'

// The Devotions — add Passages Area (plans/central-flock-mcp.md decisions 7–11 and 15): a Bot adds the
// Passages it agreed with Tyler to the Passage Pool. Each one it adds is a row in its activity list.
// No History: a bad Passage is simply deleted (decision 33).

export const PASSAGE_TOOLS: Tool[] = [
  {
    name: 'add_passages',
    area: 'devotions:write',
    register: (server, context) =>
      server.registerTool(
        'add_passages',
        {
          title: 'Add Passages to the Passage Pool',
          description:
            `Adds up to ${MAX_PASSAGES_PER_CALL} Passages (a KJV reference, a title and 3–4 talking points) ` +
            'to the Passage Pool, ready to pick for a devotion straight away. Send the final, agreed ' +
            'versions: check them first with check_scripture_references. A reused verse is fine. When ' +
            'the verse overlaps an earlier use whose talking points are similar, the Passage is still ' +
            'added, with a warning naming that use; rewrite the points if you can. Refused, while the ' +
            "rest still go in: a reference that can't be read or isn't in the AKJV, no title, or not 3–4 " +
            'talking points. References are saved in canonical form. Give each its plannedDate (the day it ' +
            "was written for): scanning a devotion schedule puts it on that day's devotion first. " +
            'Answers each Passage in order: its id, reference, planned date, warnings and link, or the problem.',
          inputSchema: {
            passages: z
              .array(
                z.object({
                  reference: z.string().describe('The KJV reference, e.g. "Luke 2:25-26, 30-34".'),
                  title: z.string().describe('A short title.'),
                  talkingPoints: z.array(z.string()).describe('3 or 4 talking points, one per entry.'),
                  notes: z.string().optional().describe('Optional notes, e.g. the topic.'),
                  plannedDate: z
                    .string()
                    .refine(isPlannedDate, 'Use YYYY-MM-DD')
                    .optional()
                    .describe(
                      'The day it was written for (YYYY-MM-DD). Without one, a "Planned for Tue Jan 19, 2027" ' +
                        'line in the notes counts.',
                    ),
                }),
              )
              .min(1)
              .max(MAX_PASSAGES_PER_CALL),
          },
        },
        async ({passages}) => {
          const result = await addPassagesForBot(context.origin, passages)
          for (const r of result.results) {
            if (!r.ok) continue
            const warned = r.warnings.length ? ' (talking points like an earlier use)' : ''
            context.recordChange(
              'add_passages',
              `Added “${r.title}” (${r.reference}) to the Passage Pool${warned}`,
              passagePath(r.id),
            )
          }
          return json(result)
        },
      ),
  },
  {
    name: 'set_passage_planned_dates',
    area: 'devotions:write',
    register: (server, context) =>
      server.registerTool(
        'set_passage_planned_dates',
        {
          title: 'Set the day Passages are planned for',
          description:
            `Sets or clears the planned date of up to ${MAX_PASSAGES_PER_CALL} Passages still in the Passage ` +
            'Pool. Scanning a devotion schedule puts a Passage on its planned day first, and never uses it ' +
            "for an earlier day. Find ids and current dates with get_scripture_history (the pool's " +
            'passageId and plannedDate). A Passage already given to a devotion is refused, while the rest ' +
            'still change. Answers each in order: its id, title and planned date, or the problem.',
          inputSchema: {
            passages: z
              .array(
                z.object({
                  passageId: z.number().int().describe('The Pool Passage id.'),
                  plannedDate: z
                    .string()
                    .refine(isPlannedDate, 'Use YYYY-MM-DD')
                    .nullable()
                    .describe('The day it is for (YYYY-MM-DD), or null to clear it.'),
                }),
              )
              .min(1)
              .max(MAX_PASSAGES_PER_CALL),
          },
        },
        async ({passages}) => {
          const result = setPlannedDatesForBot(passages)
          for (const r of result.results) {
            if (!r.ok) continue
            context.recordChange(
              'set_passage_planned_dates',
              r.plannedDate ? `Planned “${r.title}” for ${r.plannedDate}` : `Cleared the planned date of “${r.title}”`,
              passagePath(r.id),
            )
          }
          return json(result)
        },
      ),
  },
]
