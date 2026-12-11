import {z} from 'zod'

import {MAX_PASSAGES_PER_CALL, addPassagesForBot, passagePath} from '../services/passage-bots.js'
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
            'talking points. References are saved in canonical form. Answers each Passage in order: its ' +
            'id, reference, warnings and link, or the problem.',
          inputSchema: {
            passages: z
              .array(
                z.object({
                  reference: z.string().describe('The KJV reference, e.g. "Luke 2:25-26, 30-34".'),
                  title: z.string().describe('A short title.'),
                  talkingPoints: z.array(z.string()).describe('3 or 4 talking points, one per entry.'),
                  notes: z.string().optional().describe('Optional notes, e.g. the topic.'),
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
]
