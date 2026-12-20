import { z } from 'zod'
import { burnPasswordCheck, verifyPassword } from '../../utils/password'
import { issueSession } from '../../utils/auth'
import { prisma } from '../../utils/prisma'

const LoginBody = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  // Upper bound stops absurdly long inputs from being fed to argon2
  password: z.string().min(1).max(200),
})

export default defineEventHandler(async (event) => {
  const parsed = LoginBody.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid email or password format' })
  }
  const { email, password } = parsed.data

  const user = await prisma.user.findUnique({ where: { email } })
  const valid = user ? await verifyPassword(user.passwordHash, password) : (await burnPasswordCheck(password), false)

  // One message for unknown email, wrong password and inactive account
  if (!user || !valid || !user.active) {
    throw createError({ statusCode: 401, statusMessage: 'Invalid email or password' })
  }

  return { user: await issueSession(event, user) }
})
