import {desc, eq, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {HttpError, badRequest, notFound} from '../lib/http-error.js'

// Global variables ({{name}} values every message can use). /api/global-variables
// (server/routes/global-variables.ts) and the server functions
// (src/lib/server-fns/global-variables.functions.ts) both call these.

const VAR_NAME_REGEX = /^[a-zA-Z][a-zA-Z0-9]*$/
const RESERVED_NAMES = new Set(['firstName', 'lastName', 'fullName'])
const VARIABLE_NOT_FOUND = 'Global variable not found'

/** Why a (trimmed, non-empty) variable name can't be used, or null when it can. */
export function variableNameProblem(trimmed: string): string | null {
  if (!VAR_NAME_REGEX.test(trimmed)) return 'Name must be alphanumeric and start with a letter'
  if (RESERVED_NAMES.has(trimmed)) return `"${trimmed}" is a reserved variable name`
  return null
}

/** GET /api/global-variables */
export function listGlobalVariables(search?: string) {
  let result = db.select().from(schema.globalVariables).orderBy(desc(schema.globalVariables.updatedAt)).all()

  if (search) {
    const term = search.toLowerCase()
    result = result.filter((v) => v.name.toLowerCase().includes(term) || v.value.toLowerCase().includes(term))
  }

  return result
}

/** GET /api/global-variables/:id */
export function getGlobalVariable(id: number) {
  const variable = db.select().from(schema.globalVariables).where(eq(schema.globalVariables.id, id)).get()
  if (!variable) throw notFound(VARIABLE_NOT_FOUND)
  return variable
}

/** POST /api/global-variables */
export function createGlobalVariable(input: {name?: string; value?: string | null}) {
  const {name, value} = input
  if (!name?.trim()) throw badRequest('Name is required')
  const problem = variableNameProblem(name.trim())
  if (problem) throw badRequest(problem)
  if (value === undefined || value === null) throw badRequest('Value is required')

  const existing = db.select().from(schema.globalVariables).where(eq(schema.globalVariables.name, name.trim())).get()
  if (existing) throw new HttpError(409, `Variable "${name.trim()}" already exists`)

  return db
    .insert(schema.globalVariables)
    .values({
      name: name.trim(),
      value,
    })
    .returning()
    .get()
}

/** PUT /api/global-variables/:id: changes only the fields given. */
export function updateGlobalVariable(id: number, input: {name?: string; value?: string}) {
  const {name, value} = input

  if (name !== undefined) {
    if (!name.trim()) throw badRequest('Name cannot be empty')
    const problem = variableNameProblem(name.trim())
    if (problem) throw badRequest(problem)
  }

  const variable = db
    .update(schema.globalVariables)
    .set({
      ...(name !== undefined ? {name: name.trim()} : {}),
      ...(value !== undefined ? {value} : {}),
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.globalVariables.id, id))
    .returning()
    .get()

  if (!variable) throw notFound(VARIABLE_NOT_FOUND)
  return variable
}

/** POST /api/global-variables/delete */
export function deleteGlobalVariables(ids: number[] | undefined): {success: boolean; deleted: number} {
  if (!ids || ids.length === 0) throw badRequest('No variable IDs provided')
  for (const id of ids) {
    db.delete(schema.globalVariables).where(eq(schema.globalVariables.id, id)).run()
  }
  return {success: true, deleted: ids.length}
}
