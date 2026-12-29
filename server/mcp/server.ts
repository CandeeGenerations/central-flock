import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import {z} from 'zod'

import type {BotArea} from '../lib/bot-areas.js'
import type {BotGrant} from '../services/bots.js'
import {isIsoDate, loadNurseryDay, nextSunday} from '../services/nursery-day.js'
import {MAX_CHECK_REFERENCES, checkScriptureReferences, scriptureHistory} from '../services/scripture-history.js'
import {CALENDAR_TOOLS} from './calendar-tools.js'
import {DEVOTION_TOOLS} from './devotion-tools.js'
import {PASSAGE_TOOLS} from './passage-tools.js'
import {PRAYER_TOOLS} from './prayer-tools.js'
import {SCHEDULE_DRAFT_TOOLS} from './schedule-draft-tools.js'
import {SPECIAL_MUSIC_TOOLS} from './special-music-tools.js'
import {type Tool, compactJson, json, toolContext} from './tool.js'

export {toolContext} from './tool.js'

// Central Flock's MCP server (plans/central-flock-mcp.md): one server at /mcp, its tools grouped by
// Area. A request carries a Bot's access token (server/start/oauth.ts checks it), and the server built
// for it offers only the tools in that token's Areas. No tool sends texts or messages.
//
// Stateless: every request gets a fresh server and transport, answered as plain JSON, so nothing is
// kept between requests and the one-replica rule (docs/conventions/schedulers.md) doesn't come into it.

const isoDate = z.string().refine(isIsoDate, 'Use YYYY-MM-DD').optional()

const TOOLS: Tool[] = [
  {
    name: 'get_scripture_history',
    area: 'devotions:read',
    register: (server) =>
      server.registerTool(
        'get_scripture_history',
        {
          title: 'Scripture used in past devotions',
          description:
            'Every Scripture reference used in a numbered devotion (oldest first), then every Passage in the ' +
            'Passage Pool, used or not. Revisits are left out, since they repeat an earlier devotion. Each ' +
            'devotion has its number, date, type and title; type "guest" devotions name their speaker ' +
            '(Tyler\'s own are speaker "Tyler"); "original" and "favorite" are the pastor\'s song devotions. ' +
            'Talking points are not included: use check_scripture_references to see what was said about ' +
            'the verses you plan to use.',
          inputSchema: {
            speaker: z.string().optional().describe('Only this guest speaker, e.g. "Tyler".'),
            type: z.enum(['original', 'favorite', 'guest']).optional().describe('Only this devotion type.'),
            from: isoDate.describe('Only devotions on or after this date (YYYY-MM-DD).'),
            to: isoDate.describe('Only devotions on or before this date (YYYY-MM-DD).'),
            includePool: z.boolean().optional().describe('List the Passage Pool too (default true).'),
          },
          annotations: {readOnlyHint: true},
        },
        async (filters) => compactJson(scriptureHistory(filters)),
      ),
  },
  {
    name: 'check_scripture_references',
    area: 'devotions:read',
    register: (server) =>
      server.registerTool(
        'check_scripture_references',
        {
          title: 'Check references against past devotions',
          description:
            'Checks up to ' +
            MAX_CHECK_REFERENCES +
            ' candidate KJV references against every past devotion (revisits left out) and the Passage ' +
            'Pool. References are compared verse by verse, so "Luke 2:25-26, 30-34" overlaps "Luke 2:30". ' +
            'For each candidate: its canonical form; `overlaps`, the earlier uses sharing a verse, each with ' +
            'its talking points so new points can say something different; and `sameChapter`, earlier uses ' +
            'in the same chapter with no verse in common. Reusing a verse is fine; repeating its talking ' +
            'points is what to avoid. A reference that does not exist in the AKJV says why.',
          inputSchema: {
            references: z
              .array(z.string().min(1))
              .min(1)
              .max(MAX_CHECK_REFERENCES)
              .describe('Candidate references, e.g. ["John 10:11", "Psalm 23"].'),
          },
          annotations: {readOnlyHint: true},
        },
        async ({references}) => json(checkScriptureReferences(references)),
      ),
  },
  ...SCHEDULE_DRAFT_TOOLS,
  ...DEVOTION_TOOLS,
  {
    name: 'get_nursery_day',
    area: 'nursery:read',
    register: (server) =>
      server.registerTool(
        'get_nursery_day',
        {
          title: 'Nursery schedule for a day',
          description:
            'Who is working in the nursery on one day: each service, its time and the workers assigned, ' +
            'plus any slot nobody fills. Defaults to the coming Sunday (Eastern time). `schedule.status` ' +
            'is "draft" while the month is still being planned.',
          inputSchema: {
            date: z.string().optional().describe('The day, as YYYY-MM-DD. Leave it out for the coming Sunday.'),
          },
          annotations: {readOnlyHint: true},
        },
        async ({date}) => {
          const day = date?.trim()
          if (day && !isIsoDate(day)) {
            return {isError: true, content: [{type: 'text', text: 'date must be YYYY-MM-DD'}]}
          }
          return json(loadNurseryDay(day || nextSunday(new Date())))
        },
      ),
  },
  ...PASSAGE_TOOLS,
  ...CALENDAR_TOOLS,
  ...PRAYER_TOOLS,
  ...SPECIAL_MUSIC_TOOLS,
]

/** The tool names a token with these Areas is offered. */
export function toolsFor(areas: BotArea[]): string[] {
  return TOOLS.filter((t) => areas.includes(t.area)).map((t) => t.name)
}

export function buildMcpServer(grant: BotGrant, origin = ''): McpServer {
  const server = new McpServer(
    {
      name: 'central-flock',
      title: "Central Flock — the Shepherd's Assistant",
      version: process.env.npm_package_version ?? '0.0.0',
    },
    {
      instructions:
        'Central Flock is a church management app. These tools read its data, and some change it; none ' +
        'sends texts or messages. You see only the areas you were approved for. Every change you make ' +
        'is listed in your activity in Central Flock, and calendar, Special Music and devotion changes can be undone in its History. ' +
        'Prayer chains are only ever Drafts: hand Tyler the link so he can review one and press Send.',
    },
  )
  const context = toolContext(grant, origin)
  for (const tool of TOOLS) if (grant.areas.includes(tool.area)) tool.register(server, context)
  return server
}

/** Answers one MCP request for a Bot, with the tools its token's Areas allow. */
export async function handleMcpRequest(request: Request, grant: BotGrant, origin = ''): Promise<Response> {
  const server = buildMcpServer(grant, origin)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    return await transport.handleRequest(request)
  } finally {
    void server.close()
  }
}
