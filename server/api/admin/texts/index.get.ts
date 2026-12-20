import { listSiteTextsAdmin } from '../../../services/admin-content'
import { requireAdmin } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return { texts: await listSiteTextsAdmin() }
})
