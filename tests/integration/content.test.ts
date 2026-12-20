// @vitest-environment node
import { setup, url } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { getArea, getHomeCounts, getPlace, getThemeCovers, listAreas, searchPlaces } from '../../server/services/content'
import { getSiteTexts } from '../../server/services/texts'
import { buildSearchText } from '../../shared/utils/search'
import { prisma, resetDb } from './db'

type Section = 'SIGHTSEEING' | 'ENVIRONMENT'

async function makeArea(slug: string, nameEl: string, over: { published?: boolean; nameEn?: string | null; order?: number } = {}) {
  return prisma.area.create({
    data: { slug, nameEl, nameEn: over.nameEn ?? null, order: over.order ?? 0, published: over.published ?? true },
  })
}

async function makePlace(
  areaId: string,
  slug: string,
  titleEl: string,
  over: {
    published?: boolean
    section?: Section
    titleEn?: string | null
    bodyEl?: string
    bodyEn?: string | null
    localityEl?: string | null
    localityEn?: string | null
    photos?: number
    order?: number
  } = {},
) {
  const titleEn = over.titleEn ?? null
  return prisma.place.create({
    data: {
      areaId,
      slug,
      titleEl,
      titleEn,
      bodyEl: over.bodyEl ?? 'Κείμενο',
      bodyEn: over.bodyEn ?? null,
      localityEl: over.localityEl ?? null,
      localityEn: over.localityEn ?? null,
      section: over.section ?? 'SIGHTSEEING',
      published: over.published ?? true,
      order: over.order ?? 0,
      searchText: buildSearchText([titleEl, titleEn, over.bodyEl ?? 'Κείμενο', over.bodyEn, over.localityEl, over.localityEn]),
      photos: {
        create: Array.from({ length: over.photos ?? 0 }, (_, i) => ({
          url: `https://blob.example/${slug}-${i}.jpg`,
          width: 800,
          height: 533,
          order: i + 1,
        })),
      },
    },
  })
}

describe('content', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe('visibility', () => {
    it('hides unpublished areas and their places everywhere', async () => {
      const hidden = await makeArea('hidden', 'Κρυφή', { published: false })
      await makePlace(hidden.id, 'p', 'Μέρος σε κρυφή περιοχή')
      expect(await listAreas('el')).toEqual([])
      expect(await getArea('hidden', 'el')).toBeNull()
      expect(await getPlace('hidden', 'p', 'el')).toBeNull()
      expect(await searchPlaces('Μέρος', 'el')).toEqual([])
      expect((await fetch(url('/api/areas/hidden'))).status).toBe(404)
      expect((await fetch(url('/api/places/hidden/p'))).status).toBe(404)
    })

    it('hides unpublished places but keeps their published siblings', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'visible', 'Ορατό')
      await makePlace(area.id, 'draft', 'Πρόχειρο', { published: false })
      const found = await getArea('aiani', 'el')
      expect(found?.places.map((p) => p.slug)).toEqual(['visible'])
      expect(found?.placeCount).toBe(1)
      expect(await getPlace('aiani', 'draft', 'el')).toBeNull()
      expect(await searchPlaces('Πρόχειρο', 'el')).toEqual([])
      expect((await fetch(url('/api/places/aiani/draft'))).status).toBe(404)
    })

    it('answers 404 for unknown slugs', async () => {
      expect((await fetch(url('/api/areas/nope'))).status).toBe(404)
      expect((await fetch(url('/api/places/nope/nope'))).status).toBe(404)
    })
  })

  describe('shape', () => {
    it('gives a place without photos a null cover', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'bare', 'Χωρίς φωτογραφίες')
      const place = await getPlace('aiani', 'bare', 'el')
      expect(place?.cover).toBeNull()
      expect(place?.photos).toEqual([])
    })

    it('orders photos, uses the first as cover and falls back to the title for alt text', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'museum', 'Μουσείο', { photos: 3 })
      const place = await getPlace('aiani', 'museum', 'el')
      expect(place?.photos.map((p) => p.url.slice(-6))).toEqual(['-0.jpg', '-1.jpg', '-2.jpg'])
      expect(place?.cover?.url).toBe(place?.photos[0]?.url)
      expect(place?.photos[0]?.alt).toBe('Μουσείο')
    })

    it('carries the area name on places and on their cards, in the requested language', async () => {
      const area = await makeArea('aiani', 'Αιανή', { nameEn: 'Aiani' })
      await makePlace(area.id, 'a', 'Α')
      await makePlace(area.id, 'b', 'Β')
      const place = await getPlace('aiani', 'a', 'en')
      expect(place?.areaName).toBe('Aiani')
      expect(place?.nearby[0]?.areaName).toBe('Aiani')
      expect((await getArea('aiani', 'el'))?.places[0]?.areaName).toBe('Αιανή')
      expect((await searchPlaces('Β', 'en'))[0]?.areaName).toBe('Aiani')
    })

    it('excludes the place itself from nearby, and unpublished or other-area places too', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      const other = await makeArea('servia', 'Σέρβια')
      await makePlace(area.id, 'a', 'Α')
      await makePlace(area.id, 'b', 'Β')
      await makePlace(area.id, 'c', 'Γ', { published: false })
      await makePlace(other.id, 'd', 'Δ')
      const place = await getPlace('aiani', 'a', 'el')
      expect(place?.nearby.map((p) => p.slug)).toEqual(['b'])
    })

    it('counts published content for the home page', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makeArea('draft', 'Πρόχειρη', { published: false })
      await makePlace(area.id, 'a', 'Α', { photos: 2 })
      await makePlace(area.id, 'b', 'Β', { published: false, photos: 5 })
      expect(await getHomeCounts()).toEqual({ areas: 1, places: 1, photos: 2 })
    })
  })

  describe('settlements', () => {
    it('lists the settlements of an area with counts, only when there are two or more', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'a', 'Α', { localityEl: 'Χρώμιο', localityEn: 'Chromio' })
      await makePlace(area.id, 'b', 'Β', { localityEl: 'Χρώμιο', localityEn: 'Chromio' })
      expect((await getArea('aiani', 'el'))?.localities).toEqual([])
      await makePlace(area.id, 'c', 'Γ', { localityEl: 'Ροδιανή', localityEn: null })
      await makePlace(area.id, 'd', 'Δ', { published: false, localityEl: 'Κερασιά' })
      expect((await getArea('aiani', 'el'))?.localities).toEqual([
        { key: 'Χρώμιο', label: 'Χρώμιο', count: 2 },
        { key: 'Ροδιανή', label: 'Ροδιανή', count: 1 },
      ])
      const english = await getArea('aiani', 'en')
      expect(english?.localities.map((l) => l.label)).toEqual(['Chromio', 'Ροδιανή'])
    })

    it('puts the settlement on cards and places and makes it searchable', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'a', 'Μουσείο', { localityEl: 'Χρώμιο', localityEn: 'Chromio' })
      await makePlace(area.id, 'b', 'Πάρκο')
      expect((await getPlace('aiani', 'a', 'en'))?.locality).toBe('Chromio')
      expect((await getPlace('aiani', 'b', 'el'))?.localityKey).toBeNull()
      const hits = await searchPlaces('χρωμιο', 'el')
      expect(hits.map((h) => h.title)).toEqual(['Μουσείο'])
    })
  })

  describe('language', () => {
    it('falls back to Greek when the English title is empty', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'p', 'Ελληνικός τίτλος', { titleEn: '', bodyEl: 'Ελληνικό κείμενο' })
      const place = await getPlace('aiani', 'p', 'en')
      expect(place?.title).toBe('Ελληνικός τίτλος')
      expect(place?.body).toBe('Ελληνικό κείμενο')
      expect(place?.hasEnglish).toBe(false)
    })

    it('returns English when it exists and Greek for the el language', async () => {
      const area = await makeArea('aiani', 'Αιανή', { nameEn: 'Aiani' })
      await makePlace(area.id, 'p', 'Ελληνικός', { titleEn: 'English title', bodyEn: 'English body' })
      const en = await getPlace('aiani', 'p', 'en')
      expect(en?.title).toBe('English title')
      expect(en?.hasEnglish).toBe(true)
      expect((await getPlace('aiani', 'p', 'el'))?.title).toBe('Ελληνικός')
      expect((await getArea('aiani', 'en'))?.name).toBe('Aiani')
    })

    it('treats an English place with a title but no body as not translated', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'p', 'Ελληνικός', { titleEn: 'English title', bodyEn: null })
      expect((await getPlace('aiani', 'p', 'en'))?.hasEnglish).toBe(false)
    })
  })

  describe('search', () => {
    it('ignores case, accents and final sigma', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      const aiani = await makePlace(area.id, 'museum', 'Αρχαιολογικό Μουσείο Αιανής')
      const servia = await makePlace(area.id, 'castle', 'Κάστρο Σερβίων')
      const ids = (rows: { slug: string }[]) => rows.map((r) => r.slug)
      const expectOnly = async (q: string, slug: string) => expect(ids(await searchPlaces(q, 'el'))).toEqual([slug])
      await expectOnly('ΑΙΑΝΗΣ', aiani.slug)
      await expectOnly('αιανησ', aiani.slug)
      await expectOnly('Σερβίων', servia.slug)
      await expectOnly('σερβιων', servia.slug)
    })

    it('returns nothing for an empty or blank query', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'p', 'Α')
      expect(await searchPlaces('', 'el')).toEqual([])
      expect(await searchPlaces('   ', 'el')).toEqual([])
    })

    it('treats % and _ as plain characters, not wildcards', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'p', 'Κάτι')
      expect(await searchPlaces('%', 'el')).toEqual([])
      expect(await searchPlaces('_', 'el')).toEqual([])
    })

    it('returns at most 50 results', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      for (let i = 0; i < 55; i++) await makePlace(area.id, `p${i}`, `Εκκλησία ${i}`)
      expect(await searchPlaces('εκκλησια', 'el')).toHaveLength(50)
    })
  })

  describe('site texts', () => {
    it('returns only the requested keys, in the requested language, with Greek fallback', async () => {
      await prisma.siteText.createMany({
        data: [
          { key: 'home.title', valueEl: 'Ελληνικός τίτλος', valueEn: 'English title' },
          { key: 'home.intro', valueEl: 'Ελληνική εισαγωγή', valueEn: null },
          { key: 'other.key', valueEl: 'Άλλο', valueEn: 'Other' },
        ],
      })
      const keys = ['home.title', 'home.intro', 'home.missing']
      expect(await getSiteTexts(keys, 'el')).toEqual({ 'home.title': 'Ελληνικός τίτλος', 'home.intro': 'Ελληνική εισαγωγή' })
      expect(await getSiteTexts(keys, 'en')).toEqual({ 'home.title': 'English title', 'home.intro': 'Ελληνική εισαγωγή' })
    })

    it('returns an empty object for no keys', async () => {
      expect(await getSiteTexts([], 'el')).toEqual({})
    })
  })

  describe('theme covers', () => {
    it('picks the first published photo of each section, ignoring drafts and other sections', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'draft', 'Πρόχειρο', { section: 'SIGHTSEEING', photos: 1, published: false })
      await makePlace(area.id, 'church', 'Ναός', { section: 'SIGHTSEEING', photos: 2, order: 1 })
      await makePlace(area.id, 'later', 'Άλλο', { section: 'SIGHTSEEING', photos: 1, order: 2 })
      const covers = await getThemeCovers('el')
      expect(covers.SIGHTSEEING?.url).toBe('https://blob.example/church-0.jpg')
      expect(covers.ENVIRONMENT).toBeNull()
    })
  })

  describe('routes', () => {
    it('serves the home data and rejects an invalid lang', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'p', 'Α', { photos: 1 })
      const home = await fetch(url('/api/home?lang=el'))
      expect(home.status).toBe(200)
      const body = await home.json()
      expect(body.counts).toEqual({ areas: 1, places: 1, photos: 1 })
      expect(body.areas.map((a: { slug: string }) => a.slug)).toEqual(['aiani'])
      expect(body.texts).toEqual({})
      expect(body.themes).toEqual({ SIGHTSEEING: expect.objectContaining({ url: expect.any(String) }), ENVIRONMENT: null })
      expect((await fetch(url('/api/areas?lang=fr'))).status).toBe(400)
    })

    it('serves search results over HTTP', async () => {
      const area = await makeArea('aiani', 'Αιανή')
      await makePlace(area.id, 'museum', 'Μουσείο')
      const res = await fetch(url('/api/search?q=%CE%9C%CE%BF%CF%85%CF%83%CE%B5%CE%AF%CE%BF&lang=el'))
      expect(res.status).toBe(200)
      expect((await res.json()).results.map((r: { slug: string }) => r.slug)).toEqual(['museum'])
    })
  })
})
