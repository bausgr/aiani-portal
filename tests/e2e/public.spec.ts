import { expect, test } from './fixtures'

const LAKE = '/el/servia/limni-servion'

test.describe('public site', () => {
  test('home shows five area panels with Aiani first', async ({ page }) => {
    await page.goto('/el')
    const panels = page.getByRole('region', { name: 'Οι περιοχές' }).getByRole('link')
    await expect(panels).toHaveCount(5)
    await expect(panels.first()).toContainText('Αιανή')
    await expect(panels.nth(1)).toContainText('Σέρβια')
  })

  test('a thumbnail opens the pop-up, Escape closes it and focus returns to the thumbnail', async ({ page }) => {
    await page.goto(LAKE)
    // Seven photos: the fifth thumbnail stands for "all the others" and opens the pop-up
    const thumb = page.getByRole('button', { name: /^Φωτογραφία 5/ })
    await thumb.click()
    const dialog = page.locator('dialog[open]')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Κλείσιμο' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(thumb).toBeFocused()
  })

  test('the big photo opens the pop-up too', async ({ page }) => {
    await page.goto(LAKE)
    const opener = page.getByRole('button', { name: 'Μεγέθυνση φωτογραφίας' })
    await opener.click()
    await expect(page.locator('dialog[open]')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    await expect(opener).toBeFocused()
  })

  test('searching ΣΕΡΒΙΩΝ finds the Servia lake', async ({ page }) => {
    await page.goto('/el')
    const field = page.getByRole('search').getByRole('searchbox', { name: 'Αναζήτηση' })
    await field.fill('ΣΕΡΒΙΩΝ')
    await field.press('Enter')
    await expect(page).toHaveURL(/\/el\/search\?q=/)
    await expect(page.getByRole('link', { name: /Λίμνη Σερβίων/ }).first()).toBeVisible()
  })

  test('the print button calls window.print', async ({ page }) => {
    await page.goto(LAKE)
    await page.locator('[data-print]').click()
    expect(await page.evaluate(() => window.__prints)).toBe(1)
  })

  test('the mail link contains the address of the page', async ({ page }) => {
    await page.goto(LAKE)
    // The page also has a second mail link ("Στείλτε το"); this one is the toolbar button
    const mail = page.getByRole('link', { name: 'Αποστολή με e-mail' })
    // Keep the click from leaving the page for the mail program
    await mail.evaluate((el) => el.addEventListener('click', (event) => event.preventDefault()))
    await mail.click()
    const href = (await mail.getAttribute('href')) ?? ''
    expect(href.startsWith('mailto:?subject=')).toBe(true)
    expect(decodeURIComponent(href)).toContain(page.url())
  })

  test('the language switch stays on the same page', async ({ page }) => {
    await page.goto(LAKE)
    await page.locator('[data-lang-switch]').click()
    await expect(page).toHaveURL(/\/en\/servia\/limni-servion$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Servia Lake')
    await page.locator('[data-lang-switch]').click()
    await expect(page).toHaveURL(/\/el\/servia\/limni-servion$/)
  })

  test('an unknown address answers 404', async ({ page }) => {
    const response = await page.goto('/el/servia/den-yparchei')
    expect(response?.status()).toBe(404)
  })
})
