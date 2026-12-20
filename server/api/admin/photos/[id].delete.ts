import { deletePhoto } from '../../../services/photos'
import { requireAdmin } from '../../../utils/auth'
import { parseId } from '../../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  await deletePhoto(parseId(event))
  return { ok: true }
})
