import { listAreasAdmin } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return { areas: await listAreasAdmin() }
})
