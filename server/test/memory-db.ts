import Database from 'better-sqlite3'
import {generateSQLiteDrizzleJson, generateSQLiteMigration} from 'drizzle-kit/api'
import {drizzle} from 'drizzle-orm/better-sqlite3'

import * as schema from '../db/schema.js'

// An in-memory database built from the current Drizzle schema, for service tests that need real
// queries (old migrations don't replay from empty). A test file swaps it in for the unit-test stub:
//
//   const holder = vi.hoisted(() => ({db: null as unknown}))
//   vi.mock('../db/index.js', async () => ({
//     get db() { return holder.db },
//     schema: await vi.importActual('../db/schema.js'),
//   }))
//   beforeAll(async () => { ddl = await schemaDdl() })
//   beforeEach(() => { holder.db = db = openMemoryDb(ddl) })

export type MemoryDb = ReturnType<typeof drizzle<typeof schema>>

export async function schemaDdl(): Promise<string[]> {
  return generateSQLiteMigration(await generateSQLiteDrizzleJson({}), await generateSQLiteDrizzleJson(schema))
}

export function openMemoryDb(ddl: string[]): MemoryDb {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  for (const stmt of ddl) sqlite.exec(stmt)
  return drizzle(sqlite, {schema})
}
