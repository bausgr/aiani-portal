// @vitest-environment node
import { setup, url } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildSearchText } from '../../shared/utils/search'
import { prisma, resetDb } from './db'

describe('pages', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('redirects the bare address to the Greek site', async () => {
    const res = await fetch(url('/'), { redirect: 'manual' })
    expect([301, 302, 307, 308]).toContain(res.status)
    expect(new URL(res.headers.get('location')!, url('/')).pathname).toBe('/el')
  })

  it('renders the Greek layout with its toolbar and skip link', async () => {
    const res = await fetch(url('/el'))
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toMatch(/<html[^>]*lang="el"/)
    expect(html).toContain('Μετάβαση στο περιεχόμενο')
    expect(html).toContain('role="search"')
    expect(html).toContain('action="/el/search"')
    expect(html).toContain('data-print')
    expect(html).toMatch(/href="\/en"[^>]*data-lang-switch|data-lang-switch[^>]*href="\/en"/)
  })

  it('renders the English layout with English labels', async () => {
    const html = await (await fetch(url('/en'))).text()
    expect(html).toMatch(/<html[^>]*lang="en"/)
    expect(html).toContain('Skip to content')
    expect(html).toMatch(/action="\/en\/search"/)
  })

  it('lists only published areas in the navigation, in order, with links in the current language', async () => {
    await prisma.area.create({ data: { slug: 'servia', nameEl: 'Σέρβια', nameEn: 'Servia', order: 2, published: true } })
    await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή', nameEn: 'Aiani', order: 1, published: true } })
    await prisma.area.create({ data: { slug: 'draft', nameEl: 'Πρόχειρη', order: 3, published: false } })

    const el = await (await fetch(url('/el'))).text()
    expect(el).toContain('href="/el/aiani"')
    expect(el).toContain('href="/el/servia"')
    expect(el).not.toContain('href="/el/draft"')
    expect(el.indexOf('/el/aiani')).toBeLessThan(el.indexOf('/el/servia'))

    const en = await (await fetch(url('/en'))).text()
    expect(en).toContain('href="/en/aiani"')
    expect(en).toContain('>Aiani<')
  })

  describe('search page', () => {
    async function seedSearch() {
      const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή', nameEn: 'Aiani', order: 1, published: true } })
      await prisma.place.create({
        data: {
          areaId: area.id,
          slug: 'naos',
          titleEl: 'Ναός Αγίου Δημητρίου',
          titleEn: 'Church of Saint Demetrius',
          bodyEl: 'Περιγραφή',
          section: 'SIGHTSEEING',
          published: true,
          searchText: buildSearchText(['Ναός Αγίου Δημητρίου', 'Church of Saint Demetrius', 'Περιγραφή', null]),
        },
      })
    }

    it('finds a place, ignoring accents and case, and links to it', async () => {
      await seedSearch()
      const res = await fetch(url('/el/search?q=' + encodeURIComponent('ΝΑΟΣ')))
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(html).toContain('href="/el/aiani/naos"')
      expect(html).toContain('Ναός Αγίου Δημητρίου')
    })

    it('searches the English text on the English page', async () => {
      await seedSearch()
      const html = await (await fetch(url('/en/search?q=saint'))).text()
      expect(html).toContain('href="/en/aiani/naos"')
      expect(html).toContain('Church of Saint Demetrius')
    })

    it('says so when nothing matches', async () => {
      await seedSearch()
      const html = await (await fetch(url('/el/search?q=zzzzzz'))).text()
      expect(html).not.toContain('href="/el/aiani/naos"')
      expect(html).toContain('Δεν βρέθηκε')
    })

    it('shows the prompt and no results for an empty or missing query', async () => {
      await seedSearch()
      for (const query of ['', '?q=', '?q=%20%20']) {
        const res = await fetch(url(`/el/search${query}`))
        expect(res.status, query).toBe(200)
        const html = await res.text()
        expect(html, query).not.toContain('href="/el/aiani/naos"')
        expect(html, query).toContain('data-search-prompt')
      }
    })

    it('keeps search results out of search engines', async () => {
      const html = await (await fetch(url('/el/search?q=ναός'))).text()
      expect(html).toMatch(/<meta[^>]*name="robots"[^>]*content="noindex/)
    })

    it('survives a very long query and repeated parameters', async () => {
      await seedSearch()
      expect((await fetch(url('/el/search?q=' + 'α'.repeat(300)))).status).toBe(200)
      expect((await fetch(url('/el/search?q=ναός&q=φράγμα'))).status).toBe(200)
    })

    it('does not run the query as markup', async () => {
      const html = await (await fetch(url('/el/search?q=' + encodeURIComponent('<script>alert(1)</script>')))).text()
      expect(html).not.toContain('<script>alert(1)</script>')
    })
  })

  describe('area and place pages', () => {
    async function seed() {
      const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή', nameEn: 'Aiani', order: 1, published: true } })
      const make = (slug: string, titleEl: string, over: Record<string, unknown> = {}) =>
        prisma.place.create({
          data: { areaId: area.id, slug, titleEl, bodyEl: 'Περιγραφή', section: 'SIGHTSEEING', published: true, ...over },
        })
      await make('naos', 'Ναός Αγίου Δημητρίου', { titleEn: 'Church of Saint Demetrius', bodyEn: 'Description', lat: 40.2, lng: 21.9 })
      await make('dam', 'Φράγμα Ιλαρίωνα', { section: 'ENVIRONMENT' })
      await make('draft', 'Πρόχειρο μέρος', { published: false })
      await prisma.area.create({ data: { slug: 'hidden', nameEl: 'Κρυφή', published: false } })
    }

    it('lists the published places of an area, linking to their pages', async () => {
      await seed()
      const res = await fetch(url('/el/aiani'))
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(html).toContain('Ναός Αγίου Δημητρίου')
      expect(html).toContain('href="/el/aiani/naos"')
      expect(html).toContain('Φράγμα Ιλαρίωνα')
      expect(html).not.toContain('Πρόχειρο μέρος')
    })

    it('filters by ?section= and shows everything for a missing, unknown or repeated value', async () => {
      await seed()
      const env = await (await fetch(url('/el/aiani?section=ENVIRONMENT'))).text()
      expect(env).toContain('Φράγμα Ιλαρίωνα')
      expect(env).not.toContain('href="/el/aiani/naos"')

      for (const query of ['', '?section=nope', '?section=ENVIRONMENT&section=SIGHTSEEING']) {
        const html = await (await fetch(url(`/el/aiani${query}`))).text()
        expect(html, query).toContain('href="/el/aiani/naos"')
        expect(html, query).toContain('href="/el/aiani/dam"')
      }
    })

    it('answers 404 for an unknown or unpublished area', async () => {
      await seed()
      expect((await fetch(url('/el/nowhere'))).status).toBe(404)
      expect((await fetch(url('/el/hidden'))).status).toBe(404)
    })

    it('renders a place with its breadcrumb, facts-free text and a map link when it has coordinates', async () => {
      await seed()
      const res = await fetch(url('/el/aiani/naos'))
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(html).toContain('<h1')
      expect(html).toContain('Ναός Αγίου Δημητρίου')
      expect(html).toMatch(/aria-current="page"[^>]*>Ναός Αγίου Δημητρίου</)
      expect(html).toContain('href="/el/aiani?section=SIGHTSEEING"')
      expect(html).toContain('https://www.google.com/maps?q=40.2,21.9')
      expect(html).toContain('Δεν υπάρχουν φωτογραφίες')
    })

    it('leaves out the map link when the place has no coordinates', async () => {
      await seed()
      const html = await (await fetch(url('/el/aiani/dam'))).text()
      expect(html).not.toContain('google.com/maps')
    })

    it('shows the English text when it exists and falls back to Greek when it does not', async () => {
      await seed()
      const naos = await (await fetch(url('/en/aiani/naos'))).text()
      expect(naos).toContain('Church of Saint Demetrius')
      const dam = await (await fetch(url('/en/aiani/dam'))).text()
      expect(dam).toContain('Φράγμα Ιλαρίωνα')
    })

    it('answers 404 for an unknown or unpublished place, and for a place under another area', async () => {
      await seed()
      expect((await fetch(url('/el/aiani/draft'))).status).toBe(404)
      expect((await fetch(url('/el/aiani/missing'))).status).toBe(404)
      expect((await fetch(url('/el/hidden/naos'))).status).toBe(404)
    })
  })
})
