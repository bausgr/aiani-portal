// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { getPayloadFromClientToken } from '@vercel/blob/client'
import { setup } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteArea as deleteAreaRow, deletePlace as deletePlaceRow } from '../../server/services/admin-content'
import { deletePhoto } from '../../server/services/photos'
import { hashPassword } from '../../server/utils/password'
import { prisma, resetDb } from './db'
import { Client } from './http'

const EMAIL = 'admin@example.test'
const PASSWORD = `pw-${randomUUID()}`
const HOST = 'teststore.public.blob.vercel-storage.com'
const blobUrl = (name: string) => `https://${HOST}/photos/${name}`

let counter = 0
const freshIp = () => `10.4.${Math.floor(++counter / 250)}.${(counter % 250) + 1}`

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

async function makeArea(slug = 'aiani') {
  return prisma.area.create({ data: { slug, nameEl: 'Αιανή', published: true } })
}
async function makePlace(areaId: string, slug = 'naos') {
  return prisma.place.create({ data: { areaId, slug, titleEl: 'Ναός', bodyEl: 'Κείμενο', section: 'SIGHTSEEING', published: true } })
}
async function addPhoto(owner: { placeId?: string; areaId?: string }, name: string, order = 0) {
  return prisma.photo.create({ data: { ...owner, url: blobUrl(name), width: 800, height: 600, order } })
}

describe('photos', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe('upload token route', () => {
    const tokenRequest = (pathname = 'photos/naos.jpg') => ({
      type: 'blob.generate-client-token',
      payload: { pathname, clientPayload: null, multipart: false },
    })

    it('refuses callers without a session', async () => {
      const client = await newClient()
      expect((await client.fetch('/api/admin/upload', { method: 'POST', json: tokenRequest() })).status).toBe(401)
    })

    it('refuses a request without the CSRF token', async () => {
      const client = await adminClient()
      expect((await client.fetch('/api/admin/upload', { method: 'POST', json: tokenRequest(), csrf: false })).status).toBe(403)
    })

    it('gives an admin a token limited to JPEG, PNG and WebP, 12 MB, random names', async () => {
      const client = await adminClient()
      const res = await client.fetch('/api/admin/upload', { method: 'POST', json: tokenRequest() })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.type).toBe('blob.generate-client-token')
      const payload = getPayloadFromClientToken(body.clientToken)
      expect(payload.allowedContentTypes).toEqual(['image/jpeg', 'image/png', 'image/webp'])
      expect(payload.maximumSizeInBytes).toBe(12 * 1024 * 1024)
      expect(payload.addRandomSuffix).toBe(true)
    })

    it('refuses a bad file name, and any event other than a token request', async () => {
      const client = await adminClient()
      expect((await client.fetch('/api/admin/upload', { method: 'POST', json: tokenRequest('photos/x.svg') })).status).toBe(400)
      expect((await client.fetch('/api/admin/upload', { method: 'POST', json: tokenRequest('../x.jpg') })).status).toBe(400)
      const completed = { type: 'blob.upload-completed', payload: { blob: {}, tokenPayload: null } }
      expect((await client.fetch('/api/admin/upload', { method: 'POST', json: completed })).status).toBe(400)
      expect((await client.fetch('/api/admin/upload', { method: 'POST', json: {} })).status).toBe(400)
    })
  })

  describe('registering photos', () => {
    it('refuses every photo route without a session', async () => {
      const client = await newClient()
      const calls: Array<[string, string]> = [
        ['POST', '/api/admin/photos'],
        ['PATCH', '/api/admin/photos/abcdefghijk'],
        ['DELETE', '/api/admin/photos/abcdefghijk'],
        ['GET', '/api/admin/places/abcdefghijk/photos'],
        ['PUT', '/api/admin/places/abcdefghijk/photos/order'],
        ['GET', '/api/admin/areas/abcdefghijk/photos'],
        ['PUT', '/api/admin/areas/abcdefghijk/panel'],
      ]
      for (const [method, path] of calls) {
        const res = await client.fetch(path, { method, ...(method === 'GET' || method === 'DELETE' ? {} : { json: {} }) })
        expect(res.status, `${method} ${path}`).toBe(401)
      }
    })

    it('registers a photo of the own store at the end of the order and lists it', async () => {
      const client = await adminClient()
      const place = await makePlace((await makeArea()).id)
      const post = (name: string) =>
        client.fetch('/api/admin/photos', { method: 'POST', json: { placeId: place.id, url: blobUrl(name), width: 800, height: 600 } })
      expect((await post('a-1.jpg')).status).toBe(201)
      expect((await post('b-2.jpg')).status).toBe(201)
      const list = (await (await client.fetch(`/api/admin/places/${place.id}/photos`)).json()).photos as Array<{ url: string; order: number }>
      expect(list.map((p) => p.url)).toEqual([blobUrl('a-1.jpg'), blobUrl('b-2.jpg')])
      expect(list.map((p) => p.order)).toEqual([0, 1])
    })

    it('refuses a URL from another host, a look-alike, plain http and a duplicate', async () => {
      const client = await adminClient()
      const place = await makePlace((await makeArea()).id)
      const post = (url: string, extra: Record<string, unknown> = {}) =>
        client.fetch('/api/admin/photos', { method: 'POST', json: { placeId: place.id, url, width: 800, height: 600, ...extra } })
      expect((await post('https://evil.example/a.jpg')).status).toBe(400)
      expect((await post(`https://${HOST}.evil.example/a.jpg`)).status).toBe(400)
      expect((await post(`http://${HOST}/a.jpg`)).status).toBe(400)
      // The store's own host, but not under photos/
      expect((await post(`https://${HOST}/private/a.jpg`)).status).toBe(400)
      expect((await post(blobUrl('ok.jpg'))).status).toBe(201)
      expect((await post(blobUrl('ok.jpg'))).status).toBe(409)
      expect(await prisma.photo.count()).toBe(1)
    })

    it('needs exactly one owner, a real owner and sane sizes', async () => {
      const client = await adminClient()
      const area = await makeArea()
      const place = await makePlace(area.id)
      const post = (json: Record<string, unknown>) => client.fetch('/api/admin/photos', { method: 'POST', json: { url: blobUrl('x.jpg'), width: 800, height: 600, ...json } })
      expect((await post({})).status).toBe(400)
      expect((await post({ placeId: place.id, areaId: area.id })).status).toBe(400)
      expect((await post({ placeId: 'abcdefghijklmnop' })).status).toBe(400)
      expect((await post({ placeId: place.id, width: 0 })).status).toBe(400)
      expect((await post({ placeId: place.id, height: 99999 })).status).toBe(400)
      expect((await post({ placeId: place.id, role: 'x' })).status).toBe(400)
      expect((await post({ areaId: area.id })).status).toBe(201)
    })

    it('updates alt and captions in both languages, leaving omitted fields alone', async () => {
      const client = await adminClient()
      const photo = await addPhoto({ placeId: (await makePlace((await makeArea()).id)).id }, 'a.jpg')
      const res = await client.fetch(`/api/admin/photos/${photo.id}`, {
        method: 'PATCH',
        json: { altEl: 'Ναός', captionEl: 'Η είσοδος', captionEn: 'The entrance', altEn: '' },
      })
      expect(res.status).toBe(200)
      expect((await res.json()).photo).toMatchObject({ altEl: 'Ναός', altEn: null, captionEl: 'Η είσοδος', captionEn: 'The entrance' })
      const again = await client.fetch(`/api/admin/photos/${photo.id}`, { method: 'PATCH', json: { captionEn: 'Entrance' } })
      expect((await again.json()).photo).toMatchObject({ altEl: 'Ναός', captionEl: 'Η είσοδος', captionEn: 'Entrance' })
      expect((await client.fetch(`/api/admin/photos/${photo.id}`, { method: 'PATCH', json: {} })).status).toBe(400)
      expect((await client.fetch(`/api/admin/photos/${photo.id}`, { method: 'PATCH', json: { url: 'https://x.test/a.jpg' } })).status).toBe(400)
      expect((await client.fetch('/api/admin/photos/abcdefghijklmnop', { method: 'PATCH', json: { captionEl: 'x' } })).status).toBe(404)
    })
  })

  describe('ordering', () => {
    async function setupPlace() {
      const client = await adminClient()
      const place = await makePlace((await makeArea()).id)
      const photos = [
        await addPhoto({ placeId: place.id }, 'a.jpg', 0),
        await addPhoto({ placeId: place.id }, 'b.jpg', 1),
        await addPhoto({ placeId: place.id }, 'c.jpg', 2),
      ]
      return { client, place, photos }
    }

    it('applies a permutation of the place photo ids', async () => {
      const { client, place, photos } = await setupPlace()
      const ids = [photos[2]!.id, photos[0]!.id, photos[1]!.id]
      const res = await client.fetch(`/api/admin/places/${place.id}/photos/order`, { method: 'PUT', json: { ids } })
      expect(res.status).toBe(200)
      const list = (await (await client.fetch(`/api/admin/places/${place.id}/photos`)).json()).photos as Array<{ id: string }>
      expect(list.map((p) => p.id)).toEqual(ids)
    })

    it('refuses a missing, extra, repeated or foreign id and changes nothing', async () => {
      const { client, place, photos } = await setupPlace()
      const other = await addPhoto({ placeId: (await makePlace((await prisma.area.findFirstOrThrow()).id, 'other')).id }, 'z.jpg')
      const [a, b, c] = photos.map((p) => p.id) as [string, string, string]
      const put = (ids: string[]) => client.fetch(`/api/admin/places/${place.id}/photos/order`, { method: 'PUT', json: { ids } })
      expect((await put([a, b])).status).toBe(400)
      expect((await put([a, b, c, other.id])).status).toBe(400)
      expect((await put([a, b, other.id])).status).toBe(400)
      expect((await put([a, a, b])).status).toBe(400)
      expect((await put([])).status).toBe(400)
      expect((await prisma.photo.findMany({ where: { placeId: place.id }, orderBy: { order: 'asc' } })).map((p) => p.id)).toEqual([a, b, c])
    })

    it('answers 404 for an unknown place', async () => {
      const client = await adminClient()
      const res = await client.fetch('/api/admin/places/abcdefghijklmnop/photos/order', { method: 'PUT', json: { ids: ['abcdefghijklmnop'] } })
      expect(res.status).toBe(404)
    })
  })

  describe('area panorama photo', () => {
    it('accepts a photo of the area or of its places, refuses another area, and can be cleared', async () => {
      const client = await adminClient()
      const area = await makeArea()
      const otherArea = await makeArea('servia')
      const place = await makePlace(area.id)
      const own = await addPhoto({ areaId: area.id }, 'own.jpg')
      const ofPlace = await addPhoto({ placeId: place.id }, 'place.jpg')
      const foreign = await addPhoto({ areaId: otherArea.id }, 'foreign.jpg')
      const put = (photoId: string | null) => client.fetch(`/api/admin/areas/${area.id}/panel`, { method: 'PUT', json: { photoId } })

      expect((await put(own.id)).status).toBe(200)
      expect((await prisma.area.findUniqueOrThrow({ where: { id: area.id } })).panelPhotoId).toBe(own.id)
      expect((await put(ofPlace.id)).status).toBe(200)
      expect((await put(foreign.id)).status).toBe(400)
      expect((await prisma.area.findUniqueOrThrow({ where: { id: area.id } })).panelPhotoId).toBe(ofPlace.id)
      expect((await put(null)).status).toBe(200)
      expect((await prisma.area.findUniqueOrThrow({ where: { id: area.id } })).panelPhotoId).toBeNull()
    })
  })

  describe('panorama photo guard', () => {
    const publicPanel = async (client: Client) =>
      ((await (await client.fetch('/api/areas')).json()).areas as Array<{ slug: string; panelPhoto: { url: string } | null }>).find((a) => a.slug === 'aiani')

    it('is not shown while its place is unpublished, and returns when the place is published again', async () => {
      const client = await adminClient()
      const area = await makeArea()
      const place = await makePlace(area.id)
      const photo = await addPhoto({ placeId: place.id }, 'pano.jpg')
      await prisma.area.update({ where: { id: area.id }, data: { panelPhotoId: photo.id } })
      expect((await publicPanel(client))?.panelPhoto?.url).toBe(blobUrl('pano.jpg'))

      await prisma.place.update({ where: { id: place.id }, data: { published: false } })
      expect((await publicPanel(client))?.panelPhoto).toBeNull()

      await prisma.place.update({ where: { id: place.id }, data: { published: true } })
      expect((await publicPanel(client))?.panelPhoto?.url).toBe(blobUrl('pano.jpg'))
    })

    it('is not shown when the link points at a photo of another area', async () => {
      const client = await adminClient()
      const area = await makeArea()
      const otherPlace = await makePlace((await makeArea('servia')).id, 'elsewhere')
      const foreign = await addPhoto({ placeId: otherPlace.id }, 'foreign.jpg')
      await prisma.area.update({ where: { id: area.id }, data: { panelPhotoId: foreign.id } })
      expect((await publicPanel(client))?.panelPhoto).toBeNull()
    })

    it('is cleared when its place moves to another area', async () => {
      const client = await adminClient()
      const area = await makeArea()
      const target = await makeArea('servia')
      const place = await makePlace(area.id)
      const photo = await addPhoto({ placeId: place.id }, 'pano.jpg')
      await prisma.area.update({ where: { id: area.id }, data: { panelPhotoId: photo.id } })

      const res = await client.fetch(`/api/admin/places/${place.id}`, {
        method: 'PUT',
        json: { areaId: target.id, section: 'SIGHTSEEING', titleEl: 'Ναός', bodyEl: 'Κείμενο', published: true },
      })
      expect(res.status).toBe(200)
      expect((await prisma.area.findUniqueOrThrow({ where: { id: area.id } })).panelPhotoId).toBeNull()
      // The new area never had it as panorama
      expect((await prisma.area.findUniqueOrThrow({ where: { id: target.id } })).panelPhotoId).toBeNull()
    })
  })

  describe('deleting', () => {
    it('removes the row and calls Blob del exactly once with that file', async () => {
      const photo = await addPhoto({ placeId: (await makePlace((await makeArea()).id)).id }, 'gone.jpg')
      const del = vi.fn(async () => {})
      await deletePhoto(photo.id, { del }, HOST)
      expect(await prisma.photo.count()).toBe(0)
      expect(del).toHaveBeenCalledTimes(1)
      expect(del).toHaveBeenCalledWith([blobUrl('gone.jpg')])
    })

    it('clears the area panorama pointing at a deleted photo', async () => {
      const area = await makeArea()
      const photo = await addPhoto({ areaId: area.id }, 'pano.jpg')
      await prisma.area.update({ where: { id: area.id }, data: { panelPhotoId: photo.id } })
      await deletePhoto(photo.id, { del: async () => {} }, HOST)
      expect((await prisma.area.findUniqueOrThrow({ where: { id: area.id } })).panelPhotoId).toBeNull()
    })

    it('still deletes the row when Blob fails, and a missing photo is a 404', async () => {
      const photo = await addPhoto({ placeId: (await makePlace((await makeArea()).id)).id }, 'stuck.jpg')
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      await deletePhoto(photo.id, { del: async () => { throw new Error('offline') } }, HOST)
      warn.mockRestore()
      expect(await prisma.photo.count()).toBe(0)
      await expect(deletePhoto(photo.id, { del: async () => {} }, HOST)).rejects.toMatchObject({ statusCode: 404 })
    })

    it('deleting a place removes the Blob files of all its photos in one call', async () => {
      const place = await makePlace((await makeArea()).id)
      await addPhoto({ placeId: place.id }, 'a.jpg', 0)
      await addPhoto({ placeId: place.id }, 'b.jpg', 1)
      const del = vi.fn(async () => {})
      // The store is swapped to count calls; the photo URLs are on the test store, so both files are sent
      await deletePlaceRow(place.id, { del })
      expect(await prisma.photo.count()).toBe(0)
      expect(del).toHaveBeenCalledTimes(1)
      expect(new Set((del.mock.calls[0] as unknown as [string[]])[0])).toEqual(new Set([blobUrl('a.jpg'), blobUrl('b.jpg')]))
    })

    it('deleting an empty area removes the Blob files of its own photos', async () => {
      const area = await makeArea()
      await addPhoto({ areaId: area.id }, 'area.jpg')
      const del = vi.fn(async () => {})
      await deleteAreaRow(area.id, { del })
      expect(await prisma.area.count()).toBe(0)
      expect(del).toHaveBeenCalledWith([blobUrl('area.jpg')])
    })
  })
})
