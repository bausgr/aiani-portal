import { config } from 'dotenv'
import { seedDatabase } from './seed'

export default async function globalSetup(): Promise<void> {
  config({ path: '.env.test', quiet: true })
  await seedDatabase()
}
