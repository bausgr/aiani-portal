import { config } from 'dotenv'
import { defineConfig } from 'prisma/config'

// `.env` is the development database; set PRISMA_ENV=test to target the disposable test database in `.env.test`
config({ path: process.env.PRISMA_ENV === 'test' ? '.env.test' : '.env', quiet: true })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Direct (non-pooled) connection, used by `prisma migrate`
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
})
