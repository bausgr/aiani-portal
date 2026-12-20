import { createError } from 'h3'
import { z } from 'zod'
import { Prisma } from '../../generated/prisma/client'
import { buildSearchText } from '../../shared/utils/search'
import { slugify } from '../../shared/utils/slug'
import { RESERVED_AREA_SLUGS } from '../validators/content'
import type { AreaInput, PlaceInput, SiteTextInput } from '../validators/content'
import { blobStore, deleteBlobsQuietly } from '../utils/blob'
import type { BlobStore } from '../utils/blob'
import { prisma } from '../utils/prisma'
import { HOME_TEXT_KEYS } from './texts'

const notFound = () => createError({ statusCode: 404, statusMessage: 'Not found' })

const reservedAreaSlugs = new Set<string>(RESERVED_AREA_SLUGS)

/**
 * The wanted slug, or the first free `slug-2`, `slug-3`... when it is taken.
 * A blank wish becomes a slug generated from the Greek title.
 */
async function freeSlug(wanted: string | null, fallbackFrom: string, taken: (slug: string) => Promise<boolean>): Promise<string> {
  const base = wanted || slugify(fallbackFrom) || 'item'
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`
    if (!(await taken(candidate))) return candidate
  }
  throw createError({ statusCode: 409, statusMessage: 'Could not find a free slug' })
}

/**
 * Two admins saving the same slug at the same moment can both pass the free-slug check; the database's unique index
 * then refuses the second one. Trying again picks the next free slug instead of ending in a server error.
 */
async function retryOnSlugClash<T>(attempt: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await attempt()
    } catch (error) {
      const clash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!clash || n >= 3) throw error
    }
  }
}

// ---------------------------------------------------------------- areas

const areaSelect = {
  id: true,
  slug: true,
  nameEl: true,
  nameEn: true,
  introEl: true,
  introEn: true,
  order: true,
  published: true,
  panelPhotoId: true,
  _count: { select: { places: true } },
} satisfies Prisma.AreaSelect

type AreaRow = Prisma.AreaGetPayload<{ select: typeof areaSelect }>

function toAdminArea({ _count, ...row }: AreaRow) {
  return { ...row, placeCount: _count.places }
}

export async function listAreasAdmin() {
  const rows = await prisma.area.findMany({ select: areaSelect, orderBy: [{ order: 'asc' }, { nameEl: 'asc' }] })
  return rows.map(toAdminArea)
}

export async function getAreaAdmin(id: string) {
  const row = await prisma.area.findUnique({ where: { id }, select: areaSelect })
  if (!row) throw notFound()
  return toAdminArea(row)
}

function areaSlugTaker(exceptId?: string) {
  return async (slug: string) =>
    reservedAreaSlugs.has(slug) ||
    (await prisma.area.count({ where: { slug, ...(exceptId ? { id: { not: exceptId } } : {}) } })) > 0
}

function checkExplicitAreaSlug(slug: string | null) {
  if (slug && reservedAreaSlugs.has(slug)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid input', data: { fields: ['slug'] } })
  }
}

export async function createArea(input: AreaInput) {
  checkExplicitAreaSlug(input.slug)
  return retryOnSlugClash(async () => {
    const slug = await freeSlug(input.slug, input.nameEl, areaSlugTaker())
    const row = await prisma.area.create({
      data: {
        slug,
        nameEl: input.nameEl,
        nameEn: input.nameEn,
        introEl: input.introEl,
        introEn: input.introEn,
        order: input.order,
        published: input.published,
      },
      select: areaSelect,
    })
    return toAdminArea(row)
  })
}

/** Search text of a place: its own texts plus the names of its area. */
function placeSearchText(
  input: Pick<PlaceInput, 'titleEl' | 'titleEn' | 'bodyEl' | 'bodyEn' | 'localityEl' | 'localityEn'>,
  area: { nameEl: string; nameEn: string | null },
): string {
  return buildSearchText([
    input.titleEl,
    input.titleEn,
    input.bodyEl,
    input.bodyEn,
    input.localityEl,
    input.localityEn,
    area.nameEl,
    area.nameEn,
  ])
}

export async function updateArea(id: string, input: AreaInput) {
  const existing = await prisma.area.findUnique({ where: { id }, select: { id: true, slug: true, nameEl: true, nameEn: true } })
  if (!existing) throw notFound()
  checkExplicitAreaSlug(input.slug)
  const renamed = existing.nameEl !== input.nameEl || existing.nameEn !== input.nameEn
  const row = await retryOnSlugClash(async () => {
    // A blank slug keeps the current one; a given one is checked for clashes
    const slug = input.slug ? await freeSlug(input.slug, input.nameEl, areaSlugTaker(id)) : existing.slug
    return prisma.$transaction(async (tx) => {
      const updated = await tx.area.update({
        where: { id },
        data: {
          slug,
          nameEl: input.nameEl,
          nameEn: input.nameEn,
          introEl: input.introEl,
          introEn: input.introEn,
          order: input.order,
          published: input.published,
        },
        select: areaSelect,
      })
      if (renamed) {
        // The area names are part of every place's search text
        const places = await tx.place.findMany({ where: { areaId: id }, select: { id: true, titleEl: true, titleEn: true, bodyEl: true, bodyEn: true, localityEl: true, localityEn: true } })
        for (const place of places) {
          await tx.place.update({ where: { id: place.id }, data: { searchText: placeSearchText(place, updated) } })
        }
      }
      return updated
    })
  })
  return toAdminArea(row)
}

export async function deleteArea(id: string, store: BlobStore = blobStore): Promise<void> {
  const area = await prisma.area.findUnique({
    where: { id },
    select: { _count: { select: { places: true } }, photos: { select: { url: true } } },
  })
  if (!area) throw notFound()
  if (area._count.places > 0) {
    throw createError({ statusCode: 409, statusMessage: 'This area still has places. Move or delete them first.' })
  }
  // The area's own Photo rows go with it (database cascade); their Blob files are removed afterwards
  await prisma.area.delete({ where: { id } })
  await deleteBlobsQuietly(area.photos.map((photo) => photo.url), store)
}

// ---------------------------------------------------------------- places

const placeSelect = {
  id: true,
  areaId: true,
  section: true,
  slug: true,
  titleEl: true,
  titleEn: true,
  bodyEl: true,
  bodyEn: true,
  localityEl: true,
  localityEn: true,
  lat: true,
  lng: true,
  facts: true,
  order: true,
  published: true,
  area: { select: { nameEl: true, slug: true } },
  _count: { select: { photos: true } },
} satisfies Prisma.PlaceSelect

type PlaceRow = Prisma.PlaceGetPayload<{ select: typeof placeSelect }>

const FactsStored = z.array(
  z.object({ labelEl: z.string(), labelEn: z.string().nullish(), valueEl: z.string(), valueEn: z.string().nullish() }),
)

function toAdminPlace({ _count, area, facts, ...row }: PlaceRow) {
  const parsed = FactsStored.safeParse(facts)
  return {
    ...row,
    facts: parsed.success ? parsed.data.map((f) => ({ ...f, labelEn: f.labelEn ?? null, valueEn: f.valueEn ?? null })) : [],
    areaName: area.nameEl,
    areaSlug: area.slug,
    photoCount: _count.photos,
  }
}

export async function listPlacesAdmin(areaId?: string) {
  const rows = await prisma.place.findMany({
    where: areaId ? { areaId } : {},
    select: placeSelect,
    orderBy: [{ area: { order: 'asc' } }, { section: 'asc' }, { order: 'asc' }, { titleEl: 'asc' }],
  })
  return rows.map(toAdminPlace)
}

export async function getPlaceAdmin(id: string) {
  const row = await prisma.place.findUnique({ where: { id }, select: placeSelect })
  if (!row) throw notFound()
  return toAdminPlace(row)
}

async function requireArea(areaId: string) {
  const area = await prisma.area.findUnique({ where: { id: areaId }, select: { nameEl: true, nameEn: true } })
  if (!area) throw createError({ statusCode: 400, statusMessage: 'Invalid input', data: { fields: ['areaId'] } })
  return area
}

function placeData(input: PlaceInput, slug: string, area: { nameEl: string; nameEn: string | null }) {
  return {
    areaId: input.areaId,
    section: input.section,
    slug,
    titleEl: input.titleEl,
    titleEn: input.titleEn,
    bodyEl: input.bodyEl,
    bodyEn: input.bodyEn,
    localityEl: input.localityEl,
    localityEn: input.localityEn,
    lat: input.lat,
    lng: input.lng,
    facts: input.facts.length ? input.facts : Prisma.JsonNull,
    order: input.order,
    published: input.published,
    searchText: placeSearchText(input, area),
  } satisfies Prisma.PlaceUncheckedCreateInput
}

const placeSlugTaker = (areaId: string, exceptId?: string) => async (slug: string) =>
  (await prisma.place.count({ where: { areaId, slug, ...(exceptId ? { id: { not: exceptId } } : {}) } })) > 0

export async function createPlace(input: PlaceInput) {
  const area = await requireArea(input.areaId)
  return retryOnSlugClash(async () => {
    const slug = await freeSlug(input.slug, input.titleEl, placeSlugTaker(input.areaId))
    const row = await prisma.place.create({ data: placeData(input, slug, area), select: placeSelect })
    return toAdminPlace(row)
  })
}

export async function updatePlace(id: string, input: PlaceInput) {
  const existing = await prisma.place.findUnique({ where: { id }, select: { slug: true, areaId: true } })
  if (!existing) throw notFound()
  const area = await requireArea(input.areaId)
  return retryOnSlugClash(async () => {
    // A blank slug keeps the current one, unless the place moves to an area where that slug is taken
    const slug = await freeSlug(input.slug ?? existing.slug, input.titleEl, placeSlugTaker(input.areaId, id))
    const row = await prisma.place.update({ where: { id }, data: placeData(input, slug, area), select: placeSelect })
    // A photo of this place cannot stay the home panorama of the area it just left
    // (an unpublished place is handled when reading: its photos are never shown while it is a draft)
    if (existing.areaId !== input.areaId) {
      await prisma.area.updateMany({ where: { id: existing.areaId, panelPhoto: { placeId: id } }, data: { panelPhotoId: null } })
    }
    return toAdminPlace(row)
  })
}

/** Deletes the place and, by the database cascade, its Photo rows; their Blob files are removed afterwards. */
export async function deletePlace(id: string, store: BlobStore = blobStore): Promise<void> {
  const place = await prisma.place.findUnique({ where: { id }, select: { photos: { select: { url: true } } } })
  if (!place) throw notFound()
  await prisma.place.delete({ where: { id } })
  await deleteBlobsQuietly(place.photos.map((photo) => photo.url), store)
}

// ---------------------------------------------------------------- site texts

export type SiteTextKey = (typeof HOME_TEXT_KEYS)[number]

export function isSiteTextKey(key: string | undefined): key is SiteTextKey {
  return (HOME_TEXT_KEYS as readonly string[]).includes(key ?? '')
}

/** Every editable text, in a fixed order, empty when it has not been saved yet. */
export async function listSiteTextsAdmin() {
  const rows = await prisma.siteText.findMany({ where: { key: { in: [...HOME_TEXT_KEYS] } } })
  const byKey = new Map(rows.map((row) => [row.key, row]))
  return HOME_TEXT_KEYS.map((key) => ({
    key,
    valueEl: byKey.get(key)?.valueEl ?? '',
    valueEn: byKey.get(key)?.valueEn ?? null,
  }))
}

export async function saveSiteText(key: SiteTextKey, input: SiteTextInput) {
  const row = await prisma.siteText.upsert({
    where: { key },
    create: { key, valueEl: input.valueEl, valueEn: input.valueEn },
    update: { valueEl: input.valueEl, valueEn: input.valueEn },
  })
  return { key: row.key, valueEl: row.valueEl, valueEn: row.valueEn }
}
