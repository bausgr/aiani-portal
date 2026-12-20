import { UpdateUserBody, UserId, updateUser } from '../../../services/users'
import { requireAdmin } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  const admin = await requireAdmin(event)
  const id = UserId.safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  const parsed = UpdateUserBody.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid change, or password shorter than 12 characters' })
  }
  return { user: await updateUser(admin.id, id.data, parsed.data) }
})
