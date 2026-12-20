import { test as base, expect, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_PASSWORD, BLOB_HOST } from './seed'

/** A flat picture standing in for every photo, so no real image or network is needed. */
const PLACEHOLDER = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="533" viewBox="0 0 800 533"><rect width="800" height="533" fill="#7a5c3e"/></svg>`

declare global {
  interface Window {
    __prints: number
  }
}

/**
 * Every test gets: its own fake visitor address (the server's rate limit counts per address, and all tests share one
 * machine), photos answered locally, the Blob upload API of vercel.com answered locally, and window.print counted.
 */
export const test = base.extend<{ mocks: undefined }>({
  mocks: [
    async ({ context, page }, use) => {
      const part = () => Math.floor(Math.random() * 250) + 1
      await context.setExtraHTTPHeaders({ 'x-forwarded-for': `10.${part()}.${part()}.${part()}` })

      await context.route(`https://${BLOB_HOST}/**`, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PLACEHOLDER }))

      await context.route('https://vercel.com/api/blob**', async (route) => {
        const request = route.request()
        const headers = request.headers()
        const cors = {
          'access-control-allow-origin': headers.origin ?? '*',
          'access-control-allow-headers': headers['access-control-request-headers'] ?? '*',
          'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS',
        }
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
        const pathname = new URL(request.url()).searchParams.get('pathname') ?? 'photos/upload.png'
        const url = `https://${BLOB_HOST}/${pathname}`
        return route.fulfill({
          status: 200,
          headers: cors,
          contentType: 'application/json',
          body: JSON.stringify({ url, downloadUrl: `${url}?download=1`, pathname, contentType: 'image/png', contentDisposition: 'inline', etag: '"e2e"' }),
        })
      })

      await page.addInitScript(() => {
        window.__prints = 0
        window.print = () => {
          window.__prints++
        }
      })
      await use(undefined)
    },
    { auto: true },
  ],
})

export { expect }

/** Signs in through the login page and waits for the admin start page. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/admin/login')
  await page.getByLabel('Email').fill(ADMIN_EMAIL)
  await page.getByLabel('Κωδικός').fill(ADMIN_PASSWORD)
  await page.getByRole('button', { name: 'Σύνδεση' }).click()
  await expect(page).toHaveURL(/\/admin$/)
}
