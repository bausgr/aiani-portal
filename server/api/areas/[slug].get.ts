import { getArea } from '../../services/content'
import { parseLang, requireSlug } from '../../utils/request'

export default defineEventHandler(async (event) => {
  const slug = requireSlug(getRouterParam(event, 'slug'))
  const area = await getArea(slug, parseLang(event))
  if (!area) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return { area }
})
