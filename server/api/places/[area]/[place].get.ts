import { getPlace } from '../../../services/content'
import { parseLang, requireSlug } from '../../../utils/request'

export default defineEventHandler(async (event) => {
  const areaSlug = requireSlug(getRouterParam(event, 'area'))
  const placeSlug = requireSlug(getRouterParam(event, 'place'))
  const place = await getPlace(areaSlug, placeSlug, parseLang(event))
  if (!place) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  return { place }
})
