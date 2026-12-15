import Database from 'better-sqlite3'
import {drizzle} from 'drizzle-orm/better-sqlite3'
import {migrate} from 'drizzle-orm/better-sqlite3/migrator'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

// Loads a copy of production into a sandbox at boot: the nightly rehearsal copy before cut-over,
// and staging afterwards (plans/railway-cutover.md, Phase 2). The copy is uploaded to
// <incoming>/central-flock.db (+ optional uploads.tar.gz) and swapped in before the DB opens.
//
// Only a sandbox may import. Anywhere else the files are left alone and the refusal is logged
// loudly, so a stray upload can never overwrite live data.

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const MIGRATIONS_FOLDER = path.join(__dirname, 'migrations')

export type ImportResult = 'none' | 'imported' | 'refused' | 'invalid'

export interface ImportOptions {
  dbPath: string
  incomingDir: string
  uploadsDir: string
  sandbox: boolean
  // Brings the copy up to this build's schema. Swappable for tests.
  runMigrations?: (dbPath: string) => void
}

function migrateCopy(dbPath: string): void {
  const conn = new Database(dbPath)
  try {
    migrate(drizzle(conn), {migrationsFolder: MIGRATIONS_FOLDER})
  } finally {
    conn.close()
  }
}

// Bots signed in to production must never work against a copy (plans/central-flock-mcp.md decision
// 13): drop every Bot, token and activity row from the copy, so Grok is only ever connected to production.
function clearBots(dbPath: string): void {
  const conn = new Database(dbPath)
  try {
    const has = conn.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'bots'").get()
    if (!has) return
    const hasActivity = conn.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'bot_activity'").get()
    if (hasActivity) conn.exec('DELETE FROM bot_activity;')
    conn.exec('DELETE FROM bot_tokens; DELETE FROM bots;')
  } finally {
    conn.close()
  }
}

// Passkeys are bound to production's domain, so they can't sign in to a copy anyway, and a
// half-used Sign-in Code must not carry over (ADR 0046). Staging gets its own after a code.
function clearSignIn(dbPath: string): void {
  const conn = new Database(dbPath)
  try {
    const has = conn.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'passkeys'").get()
    if (!has) return
    conn.exec('DELETE FROM passkeys; DELETE FROM sign_in_codes;')
  } finally {
    conn.close()
  }
}

// The sandbox's own sign-in: the Passkeys made on its domain and its session generation. They live
// only in the database a copy replaces, so they are read out before the swap and put back after it;
// otherwise every nightly refresh would drop staging's Passkeys and sign it out.
interface SandboxSignIn {
  passkeys: Record<string, unknown>[]
  sessionGeneration: number | null
}

function tableColumns(conn: Database.Database, table: string): string[] {
  return (conn.prepare(`PRAGMA table_info(${table})`).all() as {name: string}[]).map((c) => c.name)
}

function readSandboxSignIn(dbPath: string): SandboxSignIn | null {
  if (!fs.existsSync(dbPath)) return null
  try {
    const conn = new Database(dbPath, {readonly: true, fileMustExist: true})
    try {
      const passkeys = tableColumns(conn, 'passkeys').length
        ? (conn.prepare('SELECT * FROM passkeys').all() as Record<string, unknown>[])
        : []
      const state = tableColumns(conn, 'sign_in_state').length
        ? (conn.prepare('SELECT session_generation FROM sign_in_state WHERE id = 1').get() as
            {session_generation: number} | undefined)
        : undefined
      return {passkeys, sessionGeneration: state?.session_generation ?? null}
    } finally {
      conn.close()
    }
  } catch (error) {
    console.error(`Could not read the sandbox's Passkeys from ${dbPath}; staging will need a code`, error)
    return null
  }
}

function restoreSandboxSignIn(dbPath: string, saved: SandboxSignIn | null): void {
  if (!saved) return
  const conn = new Database(dbPath)
  try {
    const columns = tableColumns(conn, 'passkeys')
    if (columns.length && saved.passkeys.length) {
      // Only the columns both schemas share, in case the copy's build added or dropped one.
      const shared = columns.filter((c) => c in saved.passkeys[0])
      const insert = conn.prepare(
        `INSERT OR REPLACE INTO passkeys (${shared.join(', ')}) VALUES (${shared.map((c) => '@' + c).join(', ')})`,
      )
      conn.transaction(() => {
        for (const row of saved.passkeys) insert.run(Object.fromEntries(shared.map((c) => [c, row[c]])))
      })()
    }
    if (saved.sessionGeneration !== null && tableColumns(conn, 'sign_in_state').length) {
      conn
        .prepare(
          'INSERT INTO sign_in_state (id, session_generation) VALUES (1, ?) ' +
            'ON CONFLICT(id) DO UPDATE SET session_generation = excluded.session_generation',
        )
        .run(saved.sessionGeneration)
    }
  } finally {
    conn.close()
  }
}

function integrityOk(file: string): boolean {
  try {
    const conn = new Database(file, {readonly: true, fileMustExist: true})
    try {
      return conn.pragma('integrity_check', {simple: true}) === 'ok'
    } finally {
      conn.close()
    }
  } catch {
    return false
  }
}

export function importIncomingCopy(options: ImportOptions): ImportResult {
  const {dbPath, incomingDir, uploadsDir, sandbox, runMigrations = migrateCopy} = options
  const incomingDb = path.join(incomingDir, 'central-flock.db')
  const incomingUploads = path.join(incomingDir, 'uploads.tar.gz')
  if (!fs.existsSync(incomingDb)) return 'none'

  if (!sandbox) {
    console.error(
      `!!! ${incomingDb} exists but CENTRAL_FLOCK_SANDBOX is not 1 — refusing to replace the live database. ` +
        'Delete the file if it was not meant to be here.',
    )
    return 'refused'
  }

  // A WAL-mode copy grows -wal/-shm files the moment it is opened (the integrity check below does
  // that), and they'd stay behind after the move. Left there, the next night's copy would arrive
  // beside the previous night's files, which SQLite could treat as its own. Clear them each time.
  const removeSidecars = () => {
    for (const suffix of ['-wal', '-shm']) fs.rmSync(`${incomingDb}${suffix}`, {force: true})
  }
  removeSidecars()

  if (!integrityOk(incomingDb)) {
    console.error(`Incoming copy ${incomingDb} failed its integrity check; keeping the current database`)
    return 'invalid'
  }

  const sandboxSignIn = readSandboxSignIn(dbPath)
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${dbPath}${suffix}`, {force: true})
  fs.mkdirSync(path.dirname(dbPath), {recursive: true})
  fs.renameSync(incomingDb, dbPath)
  removeSidecars()
  runMigrations(dbPath)
  clearBots(dbPath)
  clearSignIn(dbPath)
  restoreSandboxSignIn(dbPath, sandboxSignIn)

  if (fs.existsSync(incomingUploads)) {
    fs.mkdirSync(uploadsDir, {recursive: true})
    for (const entry of fs.readdirSync(uploadsDir)) {
      fs.rmSync(path.join(uploadsDir, entry), {recursive: true, force: true})
    }
    const tar = spawnSync('tar', ['-xzf', incomingUploads, '-C', uploadsDir], {encoding: 'utf8'})
    if (tar.status !== 0) console.error(`Unpacking ${incomingUploads} failed: ${tar.stderr}`)
    fs.rmSync(incomingUploads, {force: true})
  }

  console.log(`Sandbox: imported the production copy from ${incomingDir}`)
  return 'imported'
}
