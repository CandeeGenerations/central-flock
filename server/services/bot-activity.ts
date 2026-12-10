import {and, desc, eq, lt} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError} from '../lib/http-error.js'
import {type Page, type PageRequest, pageLimit, toPage} from '../lib/paged.js'

// A Bot's activity list (plans/central-flock-mcp.md decision 29): every change a Bot made through an
// MCP tool, in plain words with a link. MCP tools record their changes through the tool context
// (server/mcp/server.ts); reads are never recorded. Settings → the Shepherd's Assistant shows it.

export interface BotActivityEntry {
  id: number
  tool: string
  description: string
  link: string | null
  createdAt: string // UTC 'YYYY-MM-DD HH:MM:SS'
}

export function recordBotActivity(entry: {botId: string; tool: string; description: string; link?: string | null}) {
  db.insert(schema.botActivity)
    .values({botId: entry.botId, tool: entry.tool, description: entry.description, link: entry.link ?? null})
    .run()
}

/** One page of a Bot's activity, newest first. */
export function listBotActivity(botId: string, request: PageRequest = {}): Page<BotActivityEntry> {
  const bot = db.select({id: schema.bots.id}).from(schema.bots).where(eq(schema.bots.id, botId)).get()
  if (!bot) throw new HttpError(404, 'Bot not found')
  const limit = pageLimit(request.limit)
  const rows = db
    .select({
      id: schema.botActivity.id,
      tool: schema.botActivity.tool,
      description: schema.botActivity.description,
      link: schema.botActivity.link,
      createdAt: schema.botActivity.createdAt,
    })
    .from(schema.botActivity)
    .where(
      and(eq(schema.botActivity.botId, botId), request.cursor ? lt(schema.botActivity.id, request.cursor) : undefined),
    )
    .orderBy(desc(schema.botActivity.id))
    .limit(limit + 1)
    .all()
  return toPage(rows, limit)
}
