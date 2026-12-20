import { createError } from 'h3'
import { z } from 'zod'
import { Prisma } from '../../generated/prisma/client'
import { hashPassword } from '../utils/password'
import { prisma } from '../utils/prisma'

const Email = z.string().trim().toLowerCase().pipe(z.email().max(254))
// Upper bound stops absurdly long inputs from being fed to argon2
const Password = z.string().min(12).max(200)

export const CreateUserBody = z.object({ email: Email, password: Password }).strict()

export const UpdateUserBody = z
  .object({ active: z.boolean().optional(), password: Password.optional() })
  .strict()
  .refine((value) => value.active !== undefined || value.password !== undefined, { message: 'Nothing to change' })

/** Row ids are cuids; anything else can never match and is a 404 without a query. */
export const UserId = z.string().regex(/^[a-z0-9]{10,40}$/)

/** Only these fields ever leave the server: never the password hash. */
const publicUser = { id: true, email: true, role: true, active: true, createdAt: true } satisfies Prisma.UserSelect

export async function listUsers() {
  return prisma.user.findMany({ select: publicUser, orderBy: { createdAt: 'asc' } })
}

export async function createUser(input: z.infer<typeof CreateUserBody>) {
  const passwordHash = await hashPassword(input.password)
  try {
    return await prisma.user.create({
      data: { email: input.email, passwordHash, role: 'ADMIN' },
      select: publicUser,
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw createError({ statusCode: 409, statusMessage: 'This email is already in use' })
    }
    throw error
  }
}

/**
 * Deactivating an account or resetting its password revokes all of its refresh tokens, so no old session survives.
 * An administrator cannot deactivate their own account.
 */
export async function updateUser(actingUserId: string, id: string, input: z.infer<typeof UpdateUserBody>) {
  if (input.active === false && id === actingUserId) {
    throw createError({ statusCode: 400, statusMessage: 'You cannot deactivate your own account' })
  }
  const existing = await prisma.user.findUnique({ where: { id }, select: { id: true } })
  if (!existing) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const data: Prisma.UserUpdateInput = {}
  if (input.active !== undefined) data.active = input.active
  if (input.password !== undefined) data.passwordHash = await hashPassword(input.password)

  const revoke = input.active === false || input.password !== undefined
  const [user] = await prisma.$transaction([
    prisma.user.update({ where: { id }, data, select: publicUser }),
    ...(revoke
      ? [prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })]
      : []),
  ])
  return user
}
