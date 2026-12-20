import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

const PAGES = [
  { name: 'home', path: '/el' },
  { name: 'area', path: '/el/aiani' },
  { name: 'place', path: '/el/servia/limni-servion' },
  { name: 'search', path: '/el/search?q=%CE%BD%CE%B1%CE%BF%CF%82' },
  { name: 'english place', path: '/en/servia/limni-servion' },
  { name: 'admin login', path: '/admin/login' },
]

// Pages behind the sign-in (the seeded place and area have real ids, found through the lists)
const ADMIN_PAGES = [
  { name: 'admin start', path: '/admin' },
  { name: 'admin places list', path: '/admin/places' },
  { name: 'admin areas list', path: '/admin/areas' },
  { name: 'admin texts', path: '/admin/texts' },
  { name: 'admin users', path: '/admin/users' },
]

async function seriousViolations(page: Page): Promise<string[]> {
  await page.waitForLoadState('networkidle')
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  // Readable failure text: rule, impact and the first elements
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
}

const VIEWPORTS = [
  { name: '375px', width: 375, height: 812 },
  { name: '1280px', width: 1280, height: 800 },
]

for (const viewport of VIEWPORTS) {
  test.describe(`accessibility at ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    for (const entry of PAGES) {
      test(`${entry.name} has no serious or critical violations`, async ({ page }) => {
        await page.goto(entry.path)
        expect(await seriousViolations(page)).toEqual([])
      })
    }

    for (const entry of ADMIN_PAGES) {
      test(`${entry.name} has no serious or critical violations`, async ({ page }) => {
        await signIn(page)
        await page.goto(entry.path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        expect(await seriousViolations(page)).toEqual([])
      })
    }

    test('admin area editor has no serious or critical violations', async ({ page }) => {
      await signIn(page)
      await page.goto('/admin/areas')
      await page.getByRole('link', { name: 'Αιανή' }).first().click()
      await expect(page.locator('#area-slug')).toBeVisible()
      expect(await seriousViolations(page)).toEqual([])
    })

    test('admin place editor has no serious or critical violations', async ({ page }) => {
      await signIn(page)
      await page.goto('/admin/places')
      await page.getByRole('link', { name: 'Ναός Κοιμήσεως' }).first().click()
      await expect(page.locator('#place-title-el')).toBeVisible()
      expect(await seriousViolations(page)).toEqual([])
    })
  })
}
