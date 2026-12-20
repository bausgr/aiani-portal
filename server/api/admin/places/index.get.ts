import { listPlacesAdmin } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { RowId } from '../../../validators/content'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const raw = getQuery(event).areaId
  // An optional ?areaId= filter; a malformed one is a 400, never a query
  const areaId = raw === undefined || raw === '' ? undefined : RowId.safeParse(raw)
  if (areaId && !areaId.success) throw createError({ statusCode: 400, statusMessage: 'Invalid input', data: { fields: ['areaId'] } })
  return { places: await listPlacesAdmin(areaId?.data) }
})
