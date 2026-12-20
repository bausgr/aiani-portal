import { defineConfig, devices } from '@playwright/test'
import { config } from 'dotenv'

// The end-to-end tests use the same disposable database as the integration tests (.env.test, git-ignored).
// Values already set in the shell are kept. The file is read by dotenv only; nothing here prints it.
config({ path: '.env.test', quiet: true })

const PORT = 3100
const BASE_URL = `http://localhost:${PORT}`

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // One database, one server: tests run one after the other
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: BASE_URL, locale: 'el-GR', trace: 'retain-on-failure' },
  // PLAYWRIGHT_CHROMIUM_PATH (optional) points at an already installed Chromium; without it Playwright uses its own
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined } },
    },
  ],
  webServer: {
    // Serves the production build, so run `npm run build` first
    command: 'npm run preview',
    url: BASE_URL,
    // Never reuse a server that may point at another database
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...(process.env as Record<string, string>),
      PORT: String(PORT),
      NITRO_PORT: String(PORT),
      // A fake token: it only decides which photo addresses count as this site's own. No real store is reachable with it.
      BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_teststore_fakesecret0000000000',
    },
  },
})
