import { listUsers } from '../../../services/users'
import { requireAdmin } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return { users: await listUsers() }
})
