import { CreateUserBody, createUser } from '../../../services/users'
import { requireAdmin } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const parsed = CreateUserBody.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid email, or password shorter than 12 characters' })
  }
  setResponseStatus(event, 201)
  return { user: await createUser(parsed.data) }
})
