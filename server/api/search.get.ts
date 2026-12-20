import { z } from 'zod'
import { searchPlaces } from '../services/content'
import { parseLang } from '../utils/request'

const Query = z.object({ q: z.string().max(100).default('') })

export default defineEventHandler(async (event) => {
  const lang = parseLang(event)
  const parsed = Query.safeParse({ q: getQuery(event).q ?? '' })
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid query' })
  return { results: await searchPlaces(parsed.data.q, lang) }
})
