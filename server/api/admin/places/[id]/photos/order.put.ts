import { reorderPlacePhotos } from '../../../../../services/photos'
import { requireAdmin } from '../../../../../utils/auth'
import { parseBody, parseId } from '../../../../../utils/validate'
import { photoOrderInput } from '../../../../../validators/photos'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = parseId(event)
  const { ids } = await parseBody(event, photoOrderInput)
  await reorderPlacePhotos(id, ids)
  return { ok: true }
})
