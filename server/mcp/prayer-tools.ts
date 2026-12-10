import {z} from 'zod'

import {
  type BotPrayerDraft,
  createPrayerChainDraft,
  draftPath,
  listPrayerChainDrafts,
  prayerChainSetup,
  updatePrayerChainDraft,
} from '../services/prayer-chain-bots.js'
import {type Tool, json} from './tool.js'

// The Prayer chain Areas (plans/central-flock-mcp.md decisions 21, 26 and 27): list the prayer chain
// Drafts waiting to be sent, and start or edit them. Never a send, a scheduled message or a delete:
// Tyler opens each Draft's link, reviews it and presses Send.

const DRAFT_SHAPE =
  'Each Draft has its id, `text` (the message with blanks filled; {{firstName}} and the like are filled ' +
  'per person when sent), `blanks` filled so far, `unfilled` blanks, `sendAt` (a suggested send time, ' +
  'Eastern, never sent on its own), `from` (the Bot that last started or edited it, null if Tyler did) ' +
  'and a `link` that opens it in Central Flock.'

const SEND_AT = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Use YYYY-MM-DDTHH:mm')
  .describe('Suggested send time, Eastern (YYYY-MM-DDTHH:mm). Only a suggestion: Tyler still presses Send.')

const BLANKS = z
  .record(z.string(), z.string())
  .describe('Values for the template’s blanks by name (dates as YYYY-MM-DD). Leave out any you can’t fill.')

const excerpt = (draft: BotPrayerDraft) => {
  const text = (draft.name || draft.text).replace(/\s+/g, ' ').trim()
  return text.length > 60 ? `${text.slice(0, 57)}…` : text
}

export const PRAYER_TOOLS: Tool[] = [
  {
    name: 'get_prayer_chain_drafts',
    area: 'prayer:read',
    register: (server, context) =>
      server.registerTool(
        'get_prayer_chain_drafts',
        {
          title: 'Prayer chain Drafts waiting to be sent',
          description:
            'The Drafts addressed to the prayer chain group (the Prayer Request group in Settings) that have ' +
            'not been sent yet, including ones Tyler started; soonest suggested send time first. ' +
            DRAFT_SHAPE +
            ' Also answers the group (with its member count) and the template.',
          annotations: {readOnlyHint: true},
        },
        async () => json(listPrayerChainDrafts(context.origin)),
      ),
  },
  {
    name: 'get_prayer_chain_template',
    area: 'prayer:write',
    register: (server) =>
      server.registerTool(
        'get_prayer_chain_template',
        {
          title: 'The prayer chain template and its blanks',
          description:
            'The Prayer Chain template a new prayer chain Draft uses: its fixed wording and the blanks to ' +
            'fill (each a name and a type, text or date), plus the group it goes to. Read it before ' +
            'create_prayer_chain_draft so you know which blanks to ask for.',
          annotations: {readOnlyHint: true},
        },
        async () => json(prayerChainSetup()),
      ),
  },
  {
    name: 'create_prayer_chain_draft',
    area: 'prayer:write',
    register: (server, context) =>
      server.registerTool(
        'create_prayer_chain_draft',
        {
          title: 'Start a prayer chain Draft',
          description:
            'Starts a Draft to the prayer chain group with the Prayer Chain template. Nothing is sent: give ' +
            'Tyler the `link` so he can review it and press Send. Fill the template’s blanks (see ' +
            'get_prayer_chain_template); its wording is never rewritten. Only when the template has no ' +
            'blanks, give the whole message as `text`. Blanks left out stay empty for Tyler to fill. ' +
            'Answers the Draft.',
          inputSchema: {
            blanks: BLANKS.optional(),
            text: z.string().optional().describe('The whole message, only when the template has no blanks.'),
            sendAt: SEND_AT.optional(),
            name: z.string().optional().describe('A short name for the Drafts list (optional).'),
          },
        },
        async (input) => {
          const draft = createPrayerChainDraft(context.origin, context.bot.name, input)
          context.recordChange(
            'create_prayer_chain_draft',
            `Started a prayer chain Draft: “${excerpt(draft)}”`,
            draftPath(draft.id),
          )
          return json(draft)
        },
      ),
  },
  {
    name: 'update_prayer_chain_draft',
    area: 'prayer:write',
    register: (server, context) =>
      server.registerTool(
        'update_prayer_chain_draft',
        {
          title: 'Edit a prayer chain Draft',
          description:
            'Edits one waiting prayer chain Draft (from get_prayer_chain_drafts): fill or change blanks, ' +
            'move or clear its suggested send time, or rename it; leave out what stays the same. `text` ' +
            'replaces the message only when its template has no blanks. Its group and template stay put, ' +
            'and nothing is sent. Answers the Draft before and after.',
          inputSchema: {
            id: z.number().int().positive().describe('The Draft id.'),
            blanks: BLANKS.optional(),
            text: z.string().optional().describe('The whole message, only when its template has no blanks.'),
            sendAt: SEND_AT.nullable().optional().describe('New suggested send time, or null to clear it.'),
            name: z.string().nullable().optional().describe('New name, or null to clear it.'),
          },
        },
        async ({id, ...input}) => {
          const result = updatePrayerChainDraft(context.origin, context.bot.name, id, input)
          context.recordChange(
            'update_prayer_chain_draft',
            `Edited the prayer chain Draft “${excerpt(result.draft)}”`,
            draftPath(id),
          )
          return json(result)
        },
      ),
  },
]
