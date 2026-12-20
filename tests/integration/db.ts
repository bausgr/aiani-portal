import { prisma } from '../../server/utils/prisma'

/**
 * Guard: integration tests wipe data, so they only run against a database whose name ends in `_test`.
 * DATABASE_URL is provided by the environment (never read from a committed file).
 */
export function assertTestDatabase(): void {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set. Point it at a disposable local test database.')
  const { hostname, pathname } = new URL(url)
  const dbName = pathname.replace('/', '')
  // `prisma dev` databases are always called "template1"; allow them only on localhost with an explicit opt-in.
  const localDevOk = process.env.AIANI_LOCAL_TEST_DB === '1' && ['localhost', '127.0.0.1'].includes(hostname)
  if (!dbName.endsWith('_test') && !localDevOk) {
    throw new Error(
      `Refusing to run integration tests against "${dbName}": name must end with _test, or set AIANI_LOCAL_TEST_DB=1 for a localhost database.`,
    )
  }
}

export async function resetDb(): Promise<void> {
  assertTestDatabase()
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "RefreshToken","Photo","Place","Area","SiteText","User" RESTART IDENTITY CASCADE',
  )
}

export { prisma }
