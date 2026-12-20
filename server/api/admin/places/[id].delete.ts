import { deletePlace } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseId } from '../../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  await deletePlace(parseId(event))
  return { ok: true }
})
