import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma, resetDb } from './db'

beforeEach(async () => {
  await resetDb()
})

afterAll(async () => {
  await prisma.$disconnect()
})

const photo = (order: number) => ({
  url: `https://blob.example/p${order}.jpg`,
  width: 800,
  height: 533,
  order,
})

describe('schema', () => {
  it('stores an area with a place and photos ordered by `order`', async () => {
    const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή', order: 1 } })
    const place = await prisma.place.create({
      data: {
        areaId: area.id,
        section: 'ENVIRONMENT',
        slug: 'naos-agiou-dimitriou',
        titleEl: 'Ναός Αγίου Δημητρίου',
        photos: { create: [photo(2), photo(1)] },
      },
      include: { photos: { orderBy: { order: 'asc' } } },
    })
    expect(place.photos.map((p) => p.order)).toEqual([1, 2])
    expect(place.published).toBe(false)
    expect(place.searchText).toBe('')
  })

  it('rejects a duplicate slug within the same area', async () => {
    const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή' } })
    const data = { areaId: area.id, section: 'SIGHTSEEING' as const, slug: 'x', titleEl: 'Χ' }
    await prisma.place.create({ data })
    await expect(prisma.place.create({ data })).rejects.toThrow()
  })

  it('allows the same place slug in different areas', async () => {
    const a = await prisma.area.create({ data: { slug: 'a', nameEl: 'Α' } })
    const b = await prisma.area.create({ data: { slug: 'b', nameEl: 'Β' } })
    const base = { section: 'SIGHTSEEING' as const, slug: 'church', titleEl: 'Εκκλησία' }
    await prisma.place.create({ data: { ...base, areaId: a.id } })
    await expect(prisma.place.create({ data: { ...base, areaId: b.id } })).resolves.toBeTruthy()
  })

  it('refuses to delete an area that still has places', async () => {
    const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή' } })
    await prisma.place.create({
      data: { areaId: area.id, section: 'SIGHTSEEING', slug: 'p', titleEl: 'Π' },
    })
    await expect(prisma.area.delete({ where: { id: area.id } })).rejects.toThrow()
  })

  it('deletes photos with their place and clears the area panel photo', async () => {
    const area = await prisma.area.create({ data: { slug: 'aiani', nameEl: 'Αιανή' } })
    const panel = await prisma.photo.create({ data: { ...photo(1), areaId: area.id } })
    await prisma.area.update({ where: { id: area.id }, data: { panelPhotoId: panel.id } })
    await prisma.photo.delete({ where: { id: panel.id } })
    const after = await prisma.area.findUniqueOrThrow({ where: { id: area.id } })
    expect(after.panelPhotoId).toBeNull()

    const place = await prisma.place.create({
      data: { areaId: area.id, section: 'SIGHTSEEING', slug: 'p', titleEl: 'Π', photos: { create: [photo(1)] } },
    })
    await prisma.place.delete({ where: { id: place.id } })
    expect(await prisma.photo.count({ where: { placeId: place.id } })).toBe(0)
  })

  it('keeps emails unique and defaults the role to ADMIN', async () => {
    const user = await prisma.user.create({ data: { email: 'a@b.gr', passwordHash: 'x' } })
    expect(user.role).toBe('ADMIN')
    expect(user.active).toBe(true)
    await expect(prisma.user.create({ data: { email: 'a@b.gr', passwordHash: 'y' } })).rejects.toThrow()
  })
})
