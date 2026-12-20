import { requireAdmin } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  return { user: await requireAdmin(event) }
})
