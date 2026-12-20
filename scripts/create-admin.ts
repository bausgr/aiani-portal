/**
 * Creates (or resets the password of) an admin account.
 *
 *   $env:ADMIN_EMAIL = '...'; $env:ADMIN_PASSWORD = '...'; npm run create-admin
 *
 * Values come from the environment of this one command and are never stored in a file.
 * DATABASE_URL must point at the database to change (local or disposable unless you mean otherwise).
 */
import { PrismaPg } from '@prisma/adapter-pg'
import { z } from 'zod'
import { PrismaClient } from '../generated/prisma/client'
import { hashPassword } from '../server/utils/password'

const Input = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(12, 'password must be at least 12 characters').max(200),
})

async function main(): Promise<void> {
  const parsed = Input.safeParse({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
  if (!parsed.success) {
    console.error(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'))
    process.exitCode = 1
    return
  }
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL (or DIRECT_URL) is not set')
    process.exitCode = 1
    return
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    const { email, password } = parsed.data
    const passwordHash = await hashPassword(password)
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      await prisma.user.update({ where: { id: existing.id }, data: { passwordHash, active: true } })
      // Old sessions must not survive a password reset
      await prisma.refreshToken.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } })
      console.log(`Updated admin ${email} (existing sessions revoked)`)
    } else {
      await prisma.user.create({ data: { email, passwordHash } })
      console.log(`Created admin ${email}`)
    }
  } finally {
    await prisma.$disconnect()
  }
}

await main()
