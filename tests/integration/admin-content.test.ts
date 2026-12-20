// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { setup } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { hashPassword } from '../../server/utils/password'
import { normalizeSearch } from '../../shared/utils/search'
import { prisma, resetDb } from './db'
import { Client } from './http'

const EMAIL = 'admin@example.test'
const PASSWORD = `pw-${randomUUID()}`

let counter = 0
const freshIp = () => `10.3.${Math.floor(++counter / 250)}.${(counter % 250) + 1}`

async function newClient(): Promise<Client> {
  const client = new Client(freshIp())
  await client.primeCsrf()
  return client
}

async function adminClient(): Promise<Client> {
  await prisma.user.create({ data: { email: EMAIL, passwordHash: await hashPassword(PASSWORD) } })
  const client = await newClient()
  expect((await client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: PASSWORD } })).status).toBe(200)
  return client
}

const areaBody = (over: Record<string, unknown> = {}) => ({ nameEl: 'Σέρβια', nameEn: 'Servia', published: true, ...over })
const placeBody = (areaId: string, over: Record<string, unknown> = {}) => ({
  areaId,
  section: 'SIGHTSEEING',
  titleEl: 'Ναός Αγίου Δημητρίου',
  bodyEl: 'Περιγραφή του ναού',
  published: true,
  ...over,
})

describe('admin content', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  async function createArea(client: Client, over: Record<string, unknown> = {}) {
    const res = await client.fetch('/api/admin/areas', { method: 'POST', json: areaBody(over) })
    expect(res.status).toBe(201)
    return (await res.json()).area as { id: string; slug: string }
  }

  it('refuses every content route without a session', async () => {
    const client = await newClient()
    const calls: Array<[string, string]> = [
      ['GET', '/api/admin/areas'],
      ['POST', '/api/admin/areas'],
      ['GET', '/api/admin/areas/abcdefghijk'],
      ['PUT', '/api/admin/areas/abcdefghijk'],
      ['DELETE', '/api/admin/areas/abcdefghijk'],
      ['GET', '/api/admin/places'],
      ['POST', '/api/admin/places'],
      ['GET', '/api/admin/places/abcdefghijk'],
      ['PUT', '/api/admin/places/abcdefghijk'],
      ['DELETE', '/api/admin/places/abcdefghijk'],
      ['GET', '/api/admin/texts'],
      ['PUT', '/api/admin/texts/home.title'],
    ]
    for (const [method, path] of calls) {
      const res = await client.fetch(path, { method, ...(method === 'GET' || method === 'DELETE' ? {} : { json: {} }) })
      expect(res.status, `${method} ${path}`).toBe(401)
    }
  })

  describe('areas', () => {
    it('creates an area with a generated slug and lists it, drafts included', async () => {
      const client = await adminClient()
      const area = await createArea(client, { published: false })
      expect(area.slug).toBe('servia')
      const list = await (await client.fetch('/api/admin/areas')).json()
      expect(list.areas).toHaveLength(1)
      expect(list.areas[0]).toMatchObject({ slug: 'servia', published: false, placeCount: 0 })
    })

    it('gives a duplicate slug a -2 suffix', async () => {
      const client = await adminClient()
      await createArea(client)
      expect((await createArea(client)).slug).toBe('servia-2')
      expect((await createArea(client, { slug: 'servia' })).slug).toBe('servia-3')
    })

    it('refuses a reserved slug and never auto-generates one', async () => {
      const client = await adminClient()
      const res = await client.fetch('/api/admin/areas', { method: 'POST', json: areaBody({ slug: 'search' }) })
      expect(res.status).toBe(400)
      // "Search" as a Greek-less name would slug to "search": it gets a suffix instead
      expect((await createArea(client, { nameEl: 'Search', nameEn: null })).slug).toBe('search-2')
      expect((await createArea(client, { nameEl: 'Admin', nameEn: null })).slug).toBe('admin-2')
    })

    it('rejects a malformed slug, an empty name and unknown fields with 400', async () => {
      const client = await adminClient()
      const post = (json: unknown) => client.fetch('/api/admin/areas', { method: 'POST', json })
      expect((await post(areaBody({ slug: 'Bad Slug!' }))).status).toBe(400)
      expect((await post(areaBody({ nameEl: '  ' }))).status).toBe(400)
      expect((await post({ ...areaBody(), isAdmin: true })).status).toBe(400)
    })

    it('updates an area, keeps its slug when blank, and refreshes the search text of its places', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const place = (await (await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(area.id) })).json()).place
      const res = await client.fetch(`/api/admin/areas/${area.id}`, { method: 'PUT', json: areaBody({ nameEl: 'Εορδαία', nameEn: 'Eordaia' }) })
      expect(res.status).toBe(200)
      expect((await res.json()).area.slug).toBe('servia')
      const row = await prisma.place.findUniqueOrThrow({ where: { id: place.id } })
      expect(row.searchText).toContain('εορδαια')
      expect(row.searchText).not.toContain('σερβια')
    })

    it('stores a place settlement, turns a blank one into null and adds it to the search text', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const res = await client.fetch('/api/admin/places', {
        method: 'POST',
        json: placeBody(area.id, { localityEl: ' Χρώμιο ', localityEn: 'Chromio' }),
      })
      expect(res.status).toBe(201)
      const place = (await res.json()).place
      expect(place.localityEl).toBe('Χρώμιο')
      expect((await prisma.place.findUniqueOrThrow({ where: { id: place.id } })).searchText).toContain('chromio')
      const cleared = await client.fetch(`/api/admin/places/${place.id}`, {
        method: 'PUT',
        json: placeBody(area.id, { localityEl: '  ', localityEn: '' }),
      })
      expect((await cleared.json()).place.localityEl).toBeNull()
    })

    it('deleting an area that has places returns 409, an empty one is deleted', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(area.id) })
      expect((await client.fetch(`/api/admin/areas/${area.id}`, { method: 'DELETE' })).status).toBe(409)
      expect(await prisma.area.count()).toBe(1)

      const empty = await createArea(client, { nameEl: 'Κενή', nameEn: null })
      expect((await client.fetch(`/api/admin/areas/${empty.id}`, { method: 'DELETE' })).status).toBe(200)
      expect(await prisma.area.count()).toBe(1)
    })

    it('answers 404 for an unknown or malformed id', async () => {
      const client = await adminClient()
      expect((await client.fetch('/api/admin/areas/abcdefghijklmnop')).status).toBe(404)
      expect((await client.fetch('/api/admin/areas/not%20an%20id')).status).toBe(404)
    })
  })

  describe('places', () => {
    it('stores a normalised searchText that matches the search helper', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const res = await client.fetch('/api/admin/places', {
        method: 'POST',
        json: placeBody(area.id, { titleEl: 'Μουσείο', bodyEl: 'Κείμενο για τη Σέρβια', titleEn: 'Museum', bodyEn: 'Text' }),
      })
      expect(res.status).toBe(201)
      const row = await prisma.place.findFirstOrThrow()
      expect(row.searchText).toContain(normalizeSearch('ΣΕΡΒΙΩΝ').slice(0, 5))
      expect(row.searchText).toContain(normalizeSearch('σερβια'))
      expect(row.searchText).toContain('museum')
      expect(row.searchText).toBe(row.searchText.toLowerCase())
    })

    it('rejects lat without lng (and the reverse) and out-of-range coordinates', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const post = (over: Record<string, unknown>) => client.fetch('/api/admin/places', { method: 'POST', json: placeBody(area.id, over) })
      expect((await post({ lat: 40.2 })).status).toBe(400)
      expect((await post({ lng: 21.9 })).status).toBe(400)
      expect((await post({ lat: 91, lng: 21.9 })).status).toBe(400)
      expect((await post({ lat: 40.2, lng: 181 })).status).toBe(400)
      expect((await post({ lat: 40.2, lng: 21.9 })).status).toBe(201)
      expect((await post({ lat: '', lng: '', titleEl: 'Χωρίς χάρτη' })).status).toBe(201)
      expect(await prisma.place.count()).toBe(2)
    })

    it('gives a duplicate slug in the same area a -2 suffix but not in another area', async () => {
      const client = await adminClient()
      const a = await createArea(client)
      const b = await createArea(client, { nameEl: 'Βελβεντό', nameEn: null })
      const make = async (areaId: string) =>
        (await (await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(areaId) })).json()).place.slug as string
      expect(await make(a.id)).toBe('naos-agiou-dimitriou')
      expect(await make(a.id)).toBe('naos-agiou-dimitriou-2')
      expect(await make(b.id)).toBe('naos-agiou-dimitriou')
    })

    it('saves and returns facts, and rejects a fact without a value', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const facts = [{ labelEl: 'Έτος', labelEn: 'Year', valueEl: '1850', valueEn: null }]
      const res = await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(area.id, { facts }) })
      expect(res.status).toBe(201)
      expect((await res.json()).place.facts).toEqual(facts)
      const bad = await client.fetch('/api/admin/places', {
        method: 'POST',
        json: placeBody(area.id, { facts: [{ labelEl: 'Έτος', valueEl: '' }] }),
      })
      expect(bad.status).toBe(400)
    })

    it('refuses an unknown area and unknown fields', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const post = (json: unknown) => client.fetch('/api/admin/places', { method: 'POST', json })
      expect((await post(placeBody('abcdefghijklmnop'))).status).toBe(400)
      expect((await post({ ...placeBody(area.id), searchText: 'spam' })).status).toBe(400)
    })

    it('unpublishing removes the place from the public API, publishing brings it back', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const place = (await (await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(area.id) })).json()).place
      const publicUrl = `/api/places/${area.slug}/${place.slug}`
      expect((await client.fetch(publicUrl)).status).toBe(200)

      expect((await client.fetch(`/api/admin/places/${place.id}`, { method: 'PUT', json: placeBody(area.id, { published: false }) })).status).toBe(200)
      expect((await client.fetch(publicUrl)).status).toBe(404)
      expect(((await (await client.fetch('/api/search?q=%CE%BD%CE%B1%CE%BF%CF%82')).json()).results as unknown[]).length).toBe(0)

      expect((await client.fetch(`/api/admin/places/${place.id}`, { method: 'PUT', json: placeBody(area.id, { published: true }) })).status).toBe(200)
      expect((await client.fetch(publicUrl)).status).toBe(200)
    })

    it('moves a place to another area and keeps its slug when blank', async () => {
      const client = await adminClient()
      const a = await createArea(client)
      const b = await createArea(client, { nameEl: 'Βελβεντό', nameEn: null })
      const place = (await (await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(a.id) })).json()).place
      const res = await client.fetch(`/api/admin/places/${place.id}`, { method: 'PUT', json: placeBody(b.id, { titleEl: 'Άλλος τίτλος' }) })
      expect(res.status).toBe(200)
      const moved = (await res.json()).place
      expect(moved.areaId).toBe(b.id)
      expect(moved.slug).toBe(place.slug)
    })

    it('deletes a place together with its photo rows', async () => {
      const client = await adminClient()
      const area = await createArea(client)
      const place = (await (await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(area.id) })).json()).place
      await prisma.photo.create({ data: { placeId: place.id, url: 'https://blob.example/a.jpg', width: 800, height: 600 } })
      expect((await client.fetch(`/api/admin/places/${place.id}`, { method: 'DELETE' })).status).toBe(200)
      expect(await prisma.place.count()).toBe(0)
      expect(await prisma.photo.count()).toBe(0)
      expect((await client.fetch(`/api/admin/places/${place.id}`, { method: 'DELETE' })).status).toBe(404)
    })

    it('filters the list by area and rejects a malformed filter', async () => {
      const client = await adminClient()
      const a = await createArea(client)
      const b = await createArea(client, { nameEl: 'Βελβεντό', nameEn: null })
      await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(a.id) })
      await client.fetch('/api/admin/places', { method: 'POST', json: placeBody(b.id) })
      expect((await (await client.fetch(`/api/admin/places?areaId=${a.id}`)).json()).places).toHaveLength(1)
      expect((await (await client.fetch('/api/admin/places')).json()).places).toHaveLength(2)
      expect((await client.fetch('/api/admin/places?areaId=%27%20OR%201=1')).status).toBe(400)
    })
  })

  describe('site texts', () => {
    it('lists all editable texts, empty at first, and saves one with an English fallback', async () => {
      const client = await adminClient()
      const list = (await (await client.fetch('/api/admin/texts')).json()).texts as Array<{ key: string; valueEl: string }>
      expect(list.map((t) => t.key)).toContain('home.intro')
      expect(list.every((t) => t.valueEl === '')).toBe(true)

      const res = await client.fetch('/api/admin/texts/home.intro', { method: 'PUT', json: { valueEl: 'Καλώς ήρθατε', valueEn: '' } })
      expect(res.status).toBe(200)
      expect((await res.json()).text).toMatchObject({ key: 'home.intro', valueEl: 'Καλώς ήρθατε', valueEn: null })
      const home = await (await client.fetch('/api/home?lang=en')).json()
      expect(home.texts['home.intro']).toBe('Καλώς ήρθατε')
    })

    it('answers 404 for a key that is not editable', async () => {
      const client = await adminClient()
      expect((await client.fetch('/api/admin/texts/not.a.key', { method: 'PUT', json: { valueEl: 'x' } })).status).toBe(404)
      expect(await prisma.siteText.count()).toBe(0)
    })
  })
})
