// @vitest-environment node
import { setup, url } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma, resetDb } from './db'

describe('seo', async () => {
  // The built test server only trusts an https SITE_URL (never the Host header), so give it one explicitly
  await setup({
    rootDir: '.',
    setupTimeout: 600_000,
    nuxtConfig: { runtimeConfig: { public: { siteUrl: 'https://aiani.example' } } },
  })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function seed() {
    const area = await prisma.area.create({
      data: { slug: 'aiani', nameEl: 'Αιανή', nameEn: 'Aiani', introEl: 'Εισαγωγή', introEn: 'Intro', order: 1, published: true },
    })
    const draftArea = await prisma.area.create({ data: { slug: 'draft-area', nameEl: 'Πρόχειρη', order: 2, published: false } })
    const make = (areaId: string, slug: string, over: Record<string, unknown> = {}) =>
      prisma.place.create({
        data: { areaId, slug, titleEl: `Τίτλος ${slug}`, bodyEl: 'Περιγραφή', section: 'SIGHTSEEING', published: true, ...over },
      })
    await make(area.id, 'translated', { titleEn: 'Title', bodyEn: 'Body', lat: 40.2, lng: 21.9 })
    await make(area.id, 'greek-only')
    await make(area.id, 'unpublished', { published: false, titleEn: 'Hidden', bodyEn: 'Hidden' })
    await make(draftArea.id, 'in-draft-area')
  }

  it('sitemap lists published pages and English URLs only with English text', async () => {
    await seed()
    const res = await fetch(url('/sitemap.xml'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('xml')
    const xml = await res.text()
    expect(xml).toContain('/el/aiani</loc>')
    expect(xml).toContain('/en/aiani</loc>')
    expect(xml).toContain('/el/aiani/translated</loc>')
    expect(xml).toContain('/en/aiani/translated</loc>')
    expect(xml).toContain('/el/aiani/greek-only</loc>')
    expect(xml).not.toContain('/en/aiani/greek-only')
    expect(xml).not.toContain('unpublished')
    expect(xml).not.toContain('draft-area')
    expect(xml).not.toContain('in-draft-area')
  })

  it('robots.txt blocks admin and api', async () => {
    const txt = await (await fetch(url('/robots.txt'))).text()
    expect(txt).toContain('Disallow: /admin')
    expect(txt).toContain('Disallow: /el/admin')
    expect(txt).toContain('Disallow: /en/admin')
    expect(txt).toContain('Disallow: /api')
    expect(txt).toContain('Sitemap: https://aiani.example/sitemap.xml')
  })

  it('the real admin login page answers 200 with X-Robots-Tag and a robots meta tag, without a language prefix', async () => {
    const res = await fetch(url('/admin/login'))
    expect(res.status).toBe(200)
    expect(res.headers.get('x-robots-tag')).toContain('noindex')
    const html = await res.text()
    expect(html).toMatch(/name="robots"[^>]+content="noindex/)
    expect(html).toContain('type="password"')
  })

  // Should the admin ever be served under a language prefix, the same header applies
  it.each(['/el/admin/login', '/en/admin/login'])('%s answers with X-Robots-Tag noindex', async (path) => {
    const res = await fetch(url(path))
    expect(res.headers.get('x-robots-tag')).toContain('noindex')
  })

  it('canonical and sitemap use SITE_URL, never the request Host header', async () => {
    await seed()
    const res = await fetch(url('/el/aiani/translated'), { headers: { 'x-forwarded-host': 'evil.test' } })
    const html = await res.text()
    expect(html).toMatch(/<link[^>]+rel="canonical"[^>]+href="https:\/\/aiani\.example\/el\/aiani\/translated"/)
    expect(html).not.toContain('evil.test')
    const sitemap = await (await fetch(url('/sitemap.xml'), { headers: { host: 'evil.test' } })).text()
    expect(sitemap).toContain('https://aiani.example/el/aiani</loc>')
    expect(sitemap).not.toContain('evil.test')
  })

  it('a translated place page has canonical, hreflang, Open Graph and JSON-LD with geo but no image', async () => {
    await seed()
    const html = await (await fetch(url('/en/aiani/translated'))).text()
    expect(html).toMatch(/<link[^>]+rel="canonical"[^>]+href="[^"]+\/en\/aiani\/translated"/)
    expect(html).toMatch(/hreflang="el"/)
    expect(html).toMatch(/hreflang="en"/)
    expect(html).toContain('property="og:title"')
    expect(html).not.toMatch(/content="noindex/)
    const ld = html.match(/<script[^>]+application\/ld\+json[^>]*>([^<]+)<\/script>/)
    expect(ld).not.toBeNull()
    const data = JSON.parse(ld![1]!)
    expect(data['@type']).toBe('TouristAttraction')
    expect(data.geo).toEqual({ '@type': 'GeoCoordinates', latitude: 40.2, longitude: 21.9 })
    expect(data).not.toHaveProperty('image')
  })

  it('JSON-LD has no geo without coordinates', async () => {
    await seed()
    const html = await (await fetch(url('/el/aiani/greek-only'))).text()
    const ld = html.match(/<script[^>]+application\/ld\+json[^>]*>([^<]+)<\/script>/)
    expect(ld).not.toBeNull()
    expect(JSON.parse(ld![1]!)).not.toHaveProperty('geo')
  })

  it('an English page without English text is noindex, has no en alternate and points at the Greek page', async () => {
    await seed()
    const html = await (await fetch(url('/en/aiani/greek-only'))).text()
    expect(html).toMatch(/name="robots"[^>]+content="noindex/)
    expect(html).not.toMatch(/hreflang="en"/)
    expect(html).toMatch(/<link[^>]+rel="canonical"[^>]+href="[^"]+\/el\/aiani\/greek-only"/)
  })

  it('the search page is noindex', async () => {
    const html = await (await fetch(url('/el/search?q=x'))).text()
    expect(html).toMatch(/name="robots"[^>]+content="noindex/)
  })
})
