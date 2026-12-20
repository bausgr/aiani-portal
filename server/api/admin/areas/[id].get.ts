import { getAreaAdmin } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'
import { parseId } from '../../../utils/validate'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return { area: await getAreaAdmin(parseId(event)) }
})
