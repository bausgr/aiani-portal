import { requireAdmin } from '../../utils/auth'

// Smallest possible protected route; proves the admin guard works end to end.
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return { ok: true }
})
