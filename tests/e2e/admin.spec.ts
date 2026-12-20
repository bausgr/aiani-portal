import { crc32, deflateSync } from 'node:zlib'
import { ADMIN_EMAIL } from './seed'
import { expect, signIn, test } from './fixtures'

// A real 1x1 PNG built here (correct checksums), small but decodable by the browser
function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}
const header = Buffer.alloc(13)
header.writeUInt32BE(1, 0)
header.writeUInt32BE(1, 4)
header.set([8, 6, 0, 0, 0], 8) // 8 bit RGBA
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', header),
  chunk('IDAT', deflateSync(Buffer.from([0, 120, 90, 60, 255]))),
  chunk('IEND', Buffer.alloc(0)),
])

const PUBLIC_URL = '/el/aiani/e2e-place'

test.describe('admin', () => {
  test('a wrong password is refused and the admin pages need a session', async ({ page }) => {
    await page.goto('/admin/login')
    await page.getByLabel('Email').fill(ADMIN_EMAIL)
    await page.getByLabel('Κωδικός').fill('not-the-password')
    await page.getByRole('button', { name: 'Σύνδεση' }).click()
    await expect(page.getByRole('alert')).toContainText('Λάθος email ή κωδικός')

    await page.goto('/admin/places')
    await expect(page).toHaveURL(/\/admin\/login/)
  })

  // Runs before the test that adds a place, so the numbers are those of the seeded site
  test('the dashboard shows the totals, the five areas and the latest places', async ({ page }) => {
    await signIn(page)
    await expect(page.getByRole('heading', { name: 'Πίνακας διαχείρισης', level: 1 })).toBeVisible()

    const stats = page.locator('[data-stat]')
    await expect(stats).toHaveCount(4)
    // Areas, published places, drafts, photos (5 area photos plus 11 place photos)
    await expect(page.locator('[data-stat-value]')).toHaveText(['5', '4', '0', '16'])

    await expect(page.locator('[data-chart-row]')).toHaveCount(5)
    await expect(page.locator('[data-attention="drafts"]')).toContainText('Όλα εντάξει')
    await expect(page.locator('[data-recent]')).toHaveCount(4)
    await expect(page.locator('[data-recent]').first()).toContainText('Δημοσιευμένο')

    // The sidebar marks the current page
    await expect(page.getByRole('link', { name: 'Πίνακας' })).toHaveAttribute('aria-current', 'page')
  })

  test('the place editor has no duplicate element ids (each dialog names itself)', async ({ page }) => {
    await signIn(page)
    await page.locator('[data-recent] a').first().click()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const duplicates = await page.evaluate(() => {
      const seen = new Set<string>()
      const dup: string[] = []
      for (const el of document.querySelectorAll('[id]')) {
        if (seen.has(el.id)) dup.push(el.id)
        seen.add(el.id)
      }
      return dup
    })
    expect(duplicates).toEqual([])
  })

  test('on a phone the menu opens, traps nothing, and Escape closes it and returns focus', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await signIn(page)
    const toggle = page.getByRole('button', { name: 'Άνοιγμα μενού' })
    const sidebar = page.locator('#admin-sidebar')
    // Closed: out of sight and out of the tab order
    await expect(sidebar).toBeHidden()

    await toggle.click()
    await expect(sidebar).toBeVisible()
    await expect(page.getByRole('button', { name: 'Κλείσιμο μενού' })).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(sidebar).toBeHidden()
    await expect(toggle).toBeFocused()

    // Choosing a page closes the menu
    await toggle.click()
    await sidebar.getByRole('link', { name: 'Σημεία' }).click()
    await expect(page).toHaveURL(/\/admin\/places$/)
    await expect(sidebar).toBeHidden()
  })

  test('create a place with a photo, see it public, unpublish it and get 404', async ({ page }) => {
    await signIn(page)

    await test.step('create the place', async () => {
      await page.goto('/admin/places/new')
      await expect(page.locator('#place-area')).toBeVisible()
      await page.locator('#place-area').selectOption({ label: 'Αιανή' })
      await page.locator('#place-title-el').fill('Δοκιμαστικό σημείο')
      await page.locator('#place-title-en').fill('Test place')
      await page.locator('#place-body-el').fill('Κείμενο για τον έλεγχο.')
      await page.locator('#place-slug').fill('e2e-place')
      await page.getByRole('checkbox', { name: 'Δημοσιευμένο' }).check()
      await page.getByRole('button', { name: 'Αποθήκευση' }).click()
      await expect(page).toHaveURL(/\/admin\/places\?areaId=/)
    })

    await test.step('upload a photo (Blob answered locally)', async () => {
      await page.getByRole('link', { name: 'Δοκιμαστικό σημείο' }).click()
      await expect(page.getByRole('heading', { name: 'Φωτογραφίες', level: 2 })).toBeVisible()
      await page.locator('#photo-input').setInputFiles({ name: 'E2E Photo.png', mimeType: 'image/png', buffer: PNG })
      await expect(page.getByText('Έτοιμο')).toBeVisible()
      await expect(page.getByText('Φωτογραφία 1 από 1')).toBeVisible()
    })

    await test.step('it is public with its photo', async () => {
      const response = await page.goto(PUBLIC_URL)
      expect(response?.status()).toBe(200)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Δοκιμαστικό σημείο')
      await expect(page.locator('[data-gallery-main] img')).toBeVisible()
    })

    await test.step('unpublish it', async () => {
      await page.goto('/admin/places')
      await page.getByRole('link', { name: 'Δοκιμαστικό σημείο' }).click()
      await page.getByRole('checkbox', { name: 'Δημοσιευμένο' }).uncheck()
      await page.getByRole('button', { name: 'Αποθήκευση' }).click()
      await expect(page.getByText('Αποθηκεύτηκε.')).toBeVisible()
    })

    await test.step('the public page is gone', async () => {
      const response = await page.goto(PUBLIC_URL)
      expect(response?.status()).toBe(404)
    })
  })

  test('the session is renewed when the access token has expired', async ({ page, context }) => {
    await signIn(page)
    // Drop the short-lived access cookie; the refresh cookie is still there
    await context.clearCookies({ name: 'access' })
    await page.goto('/admin/places')
    await expect(page).toHaveURL(/\/admin\/places$/)
    await expect(page.getByRole('heading', { name: 'Σημεία', level: 1 })).toBeVisible()
  })
})
