import type {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import type {CallToolResult} from '@modelcontextprotocol/sdk/types.js'

import type {BotArea} from '../lib/bot-areas.js'
import {recordBotActivity} from '../services/bot-activity.js'
import type {BotGrant} from '../services/bots.js'

// What every MCP tool is made of (server/mcp/server.ts registers them).

/**
 * What a tool knows about the Bot calling it. A tool that changes anything calls `recordChange` once
 * per change, in plain words with an app path, so it shows in the Bot's activity list (decision 29),
 * and words History Changes with `bot.name` ("… (by Grok)"). Reads record nothing. `origin` is the
 * address the Bot reached Central Flock on, for the links a tool hands back.
 */
export interface ToolContext {
  bot: {id: string; name: string}
  origin: string
  recordChange: (tool: string, description: string, link?: string | null) => void
}

export interface Tool {
  name: string
  area: BotArea
  register: (server: McpServer, context: ToolContext) => void
}

export function toolContext(grant: Pick<BotGrant, 'botId' | 'botName'>, origin = ''): ToolContext {
  return {
    bot: {id: grant.botId, name: grant.botName},
    origin,
    recordChange: (tool, description, link) => recordBotActivity({botId: grant.botId, tool, description, link}),
  }
}

export const json = (value: unknown): CallToolResult => ({
  content: [{type: 'text', text: JSON.stringify(value, null, 2)}],
  structuredContent: value as Record<string, unknown>,
})

// Compact JSON for long lists: whitespace would roughly double them.
export const compactJson = (value: unknown): CallToolResult => ({
  content: [{type: 'text', text: JSON.stringify(value)}],
  structuredContent: value as Record<string, unknown>,
})
