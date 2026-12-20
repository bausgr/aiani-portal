import { createError, getQuery } from 'h3'
import type { H3Event } from 'h3'
import { z } from 'zod'
import type { Lang } from '../../shared/utils/lang'

const LangQuery = z.enum(['el', 'en']).default('el')

/** Reads ?lang= (default el); anything else is a 400. */
export function parseLang(event: H3Event): Lang {
  const parsed = LangQuery.safeParse(getQuery(event).lang)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid lang' })
  return parsed.data
}

const SLUG = /^[a-z0-9-]{1,120}$/

/** A slug that can never match anything is a 404, not a database query. */
export function requireSlug(value: string | undefined): string {
  if (!value || !SLUG.test(value)) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return value
}
