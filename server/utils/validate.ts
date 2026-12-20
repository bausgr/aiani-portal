import { createError, getRouterParam, readBody } from 'h3'
import type { H3Event } from 'h3'
import type { z } from 'zod'
import { RowId } from '../validators/content'

/** Reads the JSON body and parses it with a Zod schema. A failure is a 400 that names the bad fields, never the values. */
export async function parseBody<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.output<T>> {
  const parsed = schema.safeParse(await readBody(event))
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.') || '(body)'))]
    throw createError({ statusCode: 400, statusMessage: 'Invalid input', data: { fields } })
  }
  return parsed.data
}

/** The `:id` route parameter; a malformed id is a 404. */
export function parseId(event: H3Event, name = 'id'): string {
  const parsed = RowId.safeParse(getRouterParam(event, name))
  if (!parsed.success) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return parsed.data
}
