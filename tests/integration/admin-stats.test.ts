// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { setup } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { hashPassword } from '../../server/utils/password'
import { prisma, resetDb } from './db'
import { Client } from './http'

const EMAIL = 'admin@example.test'
const PASSWORD = `pw-${randomUUID()}`

let counter = 0
const freshIp = () => `10.5.${Math.floor(++counter / 250)}.${(counter % 250) + 1}`

async function adminClient(): Promise<Client> {
  await prisma.user.create({ data: { email: EMAIL, passwordHash: await hashPassword(PASSWORD) } })
  const client = new Client(freshIp())
  await client.primeCsrf()
  expect((await client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: PASSWORD } })).status).toBe(200)
  return client
}

const photo = (over: Record<string, unknown>) => ({ url: `https://example.test/${randomUUID()}.jpg`, width: 800, height: 533, ...over })

describe('admin dashboard numbers', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('refuses the route without a session', async () => {
    const client = new Client(freshIp())
    await client.primeCsrf()
    expect((await client.fetch('/api/admin/stats')).status).toBe(401)
  })

  it('answers with zeros and empty lists on an empty database', async () => {
    const client = await adminClient()
    const res = await client.fetch('/api/admin/stats')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      totals: { areas: 0, publishedPlaces: 0, draftPlaces: 0, photos: 0 },
      perArea: [],
      attention: {
        drafts: { count: 0, items: [] },
        missingEnglish: { count: 0, items: [] },
        noPhoto: { count: 0, items: [] },
      },
      recent: [],
    })
  })

  it('counts places, photos and the three attention lists', async () => {
    const aiani = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή', order: 1, published: true } })
    const servia = await prisma.area.create({ data: { slug: 'servia', nameEl: 'Σέρβια', order: 2, published: true } })
    const place = (areaId: string, slug: string, over: Record<string, unknown> = {}) =>
      prisma.place.create({
        data: { areaId, section: 'SIGHTSEEING', slug, titleEl: `Τίτλος ${slug}`, titleEn: `Title ${slug}`, bodyEl: 'Κείμενο', bodyEn: 'Text', published: true, ...over },
      })

    const complete = await place(aiani.id, 'complete')
    const draft = await place(aiani.id, 'draft', { published: false })
    const noEnglishTitle = await place(servia.id, 'no-title', { titleEn: null })
    const noEnglishBody = await place(servia.id, 'no-body', { bodyEn: '' })
    const bare = await place(servia.id, 'bare', { bodyEl: '', bodyEn: null })
    await prisma.photo.createMany({
      data: [
        photo({ placeId: complete.id, order: 1 }),
        photo({ placeId: complete.id, order: 2 }),
        photo({ placeId: draft.id, order: 1 }),
        photo({ placeId: noEnglishTitle.id, order: 1 }),
        photo({ placeId: noEnglishBody.id, order: 1 }),
        photo({ areaId: servia.id, order: 1 }),
      ],
    })

    const stats = await (await (await adminClient()).fetch('/api/admin/stats')).json()

    expect(stats.totals).toEqual({ areas: 2, publishedPlaces: 4, draftPlaces: 1, photos: 6 })
    expect(stats.perArea).toEqual([
      { id: aiani.id, nameEl: 'Αιανή', publishedPlaces: 1, draftPlaces: 1, photos: 3 },
      { id: servia.id, nameEl: 'Σέρβια', publishedPlaces: 3, draftPlaces: 0, photos: 3 },
    ])
    expect(stats.attention.drafts.items.map((i: { id: string }) => i.id)).toEqual([draft.id])
    // A page without an English title, or with Greek text but no English text; a place with no text at all is complete
    expect(stats.attention.missingEnglish.items.map((i: { id: string }) => i.id).sort()).toEqual([noEnglishBody.id, noEnglishTitle.id].sort())
    expect(stats.attention.noPhoto.items.map((i: { id: string }) => i.id)).toEqual([bare.id])
    expect(stats.attention.noPhoto.items[0]).toMatchObject({ titleEl: 'Τίτλος bare', areaName: 'Σέρβια' })
    expect(stats.recent).toHaveLength(5)
    expect(stats.recent[0]).toHaveProperty('updatedAt')
  })

  it('caps each list at 8 entries but still counts them all', async () => {
    const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή', published: true } })
    await prisma.place.createMany({
      data: Array.from({ length: 11 }, (_, n) => ({
        areaId: area.id, section: 'SIGHTSEEING' as const, slug: `draft-${n}`, titleEl: `Πρόχειρο ${n}`, published: false,
      })),
    })
    const stats = await (await (await adminClient()).fetch('/api/admin/stats')).json()
    expect(stats.attention.drafts.count).toBe(11)
    expect(stats.attention.drafts.items).toHaveLength(8)
    expect(stats.recent).toHaveLength(8)
  })
})
