import type {z} from 'zod'

/**
 * For a form that saves each field when it is left: the values whose own field passes the schema.
 * One field showing an error never holds back a good edit in another field.
 */
export function validFields<T extends Record<string, unknown>>(schema: z.ZodType<T>, values: T): Partial<T> {
  const result = schema.safeParse(values)
  if (result.success) return values
  const bad = new Set(result.error.issues.map((issue) => String(issue.path[0])))
  return Object.fromEntries(Object.entries(values).filter(([key]) => !bad.has(key))) as Partial<T>
}
