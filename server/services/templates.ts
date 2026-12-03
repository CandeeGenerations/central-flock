import {desc, eq, sql} from 'drizzle-orm'

import {db, schema} from '../db/index.js'
import {badRequest, notFound} from '../lib/http-error.js'

// Templates. /api/templates (server/routes/templates.ts) and the Templates server functions
// (src/lib/server-fns/templates.functions.ts) both call these.

export interface TemplateInput {
  name?: string
  content?: string
  customVariables?: string | null
}

const TEMPLATE_NOT_FOUND = 'Template not found'

/** GET /api/templates */
export function listTemplates(search?: string) {
  let result = db.select().from(schema.templates).orderBy(desc(schema.templates.updatedAt)).all()

  if (search) {
    const term = search.toLowerCase()
    result = result.filter((t) => t.name.toLowerCase().includes(term) || t.content.toLowerCase().includes(term))
  }

  return result
}

/** GET /api/templates/:id */
export function getTemplate(id: number) {
  const template = db.select().from(schema.templates).where(eq(schema.templates.id, id)).get()
  if (!template) throw notFound(TEMPLATE_NOT_FOUND)
  return template
}

/** POST /api/templates */
export function createTemplate(input: TemplateInput) {
  const {name, content, customVariables} = input
  if (!name?.trim()) throw badRequest('Name is required')

  return db
    .insert(schema.templates)
    .values({
      name: name.trim(),
      content: content || '',
      customVariables: customVariables || null,
    })
    .returning()
    .get()
}

/** PUT /api/templates/:id: changes only the fields given. */
export function updateTemplate(id: number, input: TemplateInput) {
  const {name, content, customVariables} = input

  const template = db
    .update(schema.templates)
    .set({
      ...(name !== undefined ? {name: name.trim()} : {}),
      ...(content !== undefined ? {content} : {}),
      ...(customVariables !== undefined ? {customVariables: customVariables || null} : {}),
      updatedAt: sql`datetime('now')`,
    })
    .where(eq(schema.templates.id, id))
    .returning()
    .get()

  if (!template) throw notFound(TEMPLATE_NOT_FOUND)
  return template
}

/** POST /api/templates/:id/duplicate */
export function duplicateTemplate(id: number) {
  const original = getTemplate(id)
  return db
    .insert(schema.templates)
    .values({
      name: `${original.name} (copy)`,
      content: original.content,
      customVariables: original.customVariables,
    })
    .returning()
    .get()
}

/** POST /api/templates/delete */
export function deleteTemplates(ids: number[] | undefined): {success: boolean; deleted: number} {
  if (!ids || ids.length === 0) throw badRequest('No template IDs provided')
  for (const id of ids) {
    db.delete(schema.templates).where(eq(schema.templates.id, id)).run()
  }
  return {success: true, deleted: ids.length}
}
