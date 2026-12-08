import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import type {CallToolResult} from '@modelcontextprotocol/sdk/types.js'
import {z} from 'zod'

import type {BotArea} from '../lib/bot-areas.js'
import {isIsoDate, loadNurseryDay, nextSunday} from '../services/nursery-day.js'

// Central Flock's MCP server (plans/central-flock-mcp.md): one server at /mcp, its tools grouped by
// Area. A request carries a Bot's access token (server/start/oauth.ts checks it), and the server built
// for it offers only the tools in that token's Areas. No tool sends texts or messages.
//
// Stateless: every request gets a fresh server and transport, answered as plain JSON, so nothing is
// kept between requests and the one-replica rule (docs/conventions/schedulers.md) doesn't come into it.

interface Tool {
  name: string
  area: BotArea
  register: (server: McpServer) => void
}

const json = (value: unknown): CallToolResult => ({
  content: [{type: 'text', text: JSON.stringify(value, null, 2)}],
  structuredContent: value as Record<string, unknown>,
})

const TOOLS: Tool[] = [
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
]

/** The tool names a token with these Areas is offered. */
export function toolsFor(areas: BotArea[]): string[] {
  return TOOLS.filter((t) => areas.includes(t.area)).map((t) => t.name)
}

export function buildMcpServer(areas: BotArea[]): McpServer {
  const server = new McpServer(
    {
      name: 'central-flock',
      title: "Central Flock — the Shepherd's Assistant",
      version: process.env.npm_package_version ?? '0.0.0',
    },
    {
      instructions:
        'Central Flock is a church management app. These tools read its data; they never send texts or ' +
        'messages. You see only the areas you were approved for.',
    },
  )
  for (const tool of TOOLS) if (areas.includes(tool.area)) tool.register(server)
  return server
}

/** Answers one MCP request for a Bot with these Areas. */
export async function handleMcpRequest(request: Request, areas: BotArea[]): Promise<Response> {
  const server = buildMcpServer(areas)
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
