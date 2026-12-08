/**
 * Read-only audit: runs every stored Scripture reference through the resolver the MCP overlap
 * check uses (server/lib/scripture-overlap.ts), and lists the ones it can't read. Revisits are
 * skipped, as the check skips them (plans/central-flock-mcp.md decision 6).
 *
 *   npx tsx scripts/reference-audit.ts path/to/central-flock.db
 *
 * Opens the database read-only, so it is safe on a copy of production (staging).
 */
import Database from 'better-sqlite3'

import {resolveForOverlap} from '../server/lib/scripture-overlap.js'

const file = process.argv[2]
if (!file) {
  console.error('Usage: npx tsx scripts/reference-audit.ts path/to/central-flock.db')
  process.exit(1)
}

const db = new Database(file, {readonly: true, fileMustExist: true})
const rows = [
  ...(db
    .prepare(
      `SELECT 'devotion #' || number AS source, bible_reference AS reference FROM devotions
       WHERE devotion_type != 'revisit' AND bible_reference IS NOT NULL AND trim(bible_reference) != ''`,
    )
    .all() as {source: string; reference: string}[]),
  ...(db
    .prepare(`SELECT 'pool passage ' || id AS source, bible_reference AS reference FROM generated_passages`)
    .all() as {
    source: string
    reference: string
  }[]),
]
db.close()

const failures = rows.flatMap((row) => {
  const result = resolveForOverlap(row.reference)
  return result.ok ? [] : [{...row, reason: result.reason, message: result.message}]
})
const changed = rows.filter((row) => {
  const result = resolveForOverlap(row.reference)
  return result.ok && result.value.canonical !== row.reference.trim()
}).length

console.log(
  `${rows.length} references; ${rows.length - failures.length} resolve (${changed} written differently from the canonical form).`,
)
if (failures.length) {
  console.log(`\n${failures.length} can't be read:`)
  for (const f of failures)
    console.log(`  ${f.source.padEnd(18)} ${JSON.stringify(f.reference).padEnd(36)} ${f.reason}: ${f.message}`)
}
