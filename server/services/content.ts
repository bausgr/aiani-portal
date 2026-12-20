import { z } from 'zod'
import { Prisma } from '../../generated/prisma/client'
import type {
  AreaDTO,
  FactDTO,
  LocalityDTO,
  PhotoDTO,
  PlaceCardDTO,
  PlaceDTO,
  SectionKey,
} from '../../shared/types'
import { hasEnglish, pick } from '../../shared/utils/lang'
import type { Lang } from '../../shared/utils/lang'
import { normalizeSearch } from '../../shared/utils/search'
import { areaHasEnglish } from '../../shared/utils/seo'
import { prisma } from '../utils/prisma'

const NEARBY_LIMIT = 6
const SEARCH_LIMIT = 50

/** Only published places inside published areas are ever visible to visitors. */
const visiblePlace = { published: true, area: { published: true } } satisfies Prisma.PlaceWhereInput

/** What a card needs to know about its area: link target and display name. */
const AREA_REF = { id: true, slug: true, nameEl: true, nameEn: true } satisfies Prisma.AreaSelect

const firstPhoto = { photos: { orderBy: { order: 'asc' }, take: 1 } } satisfies Prisma.PlaceInclude

interface PhotoRow {
  id: string
  url: string
  width: number
  height: number
  altEl: string | null
  altEn: string | null
  captionEl: string
  captionEn: string | null
}

function toPhoto(row: PhotoRow, fallbackAlt: string, lang: Lang): PhotoDTO {
  return {
    id: row.id,
    url: row.url,
    width: row.width,
    height: row.height,
    alt: pick(row.altEl || fallbackAlt, row.altEn, lang),
    caption: pick(row.captionEl, row.captionEn, lang),
  }
}

interface CardRow {
  slug: string
  section: SectionKey
  titleEl: string
  titleEn: string | null
  localityEl: string | null
  localityEn: string | null
  area: { slug: string; nameEl: string; nameEn: string | null }
  photos: PhotoRow[]
}

/** The settlements of an area's places, in order of first appearance; a filter only makes sense with two or more. */
function toLocalities(rows: Array<Pick<CardRow, 'localityEl' | 'localityEn'>>, lang: Lang): LocalityDTO[] {
  const found = new Map<string, LocalityDTO>()
  for (const row of rows) {
    if (!row.localityEl) continue
    const entry = found.get(row.localityEl)
    if (entry) entry.count += 1
    else found.set(row.localityEl, { key: row.localityEl, label: pick(row.localityEl, row.localityEn, lang), count: 1 })
  }
  return found.size >= 2 ? [...found.values()] : []
}

function toCard(row: CardRow, lang: Lang): PlaceCardDTO {
  const title = pick(row.titleEl, row.titleEn, lang)
  const first = row.photos[0]
  return {
    slug: row.slug,
    areaSlug: row.area.slug,
    areaName: pick(row.area.nameEl, row.area.nameEn, lang),
    section: row.section,
    locality: row.localityEl ? pick(row.localityEl, row.localityEn, lang) : null,
    localityKey: row.localityEl,
    title,
    cover: first ? toPhoto(first, title, lang) : null,
  }
}

const FactsSchema = z.array(
  z.object({
    labelEl: z.string(),
    labelEn: z.string().nullish(),
    valueEl: z.string(),
    valueEn: z.string().nullish(),
  }),
)

function toFacts(json: unknown, lang: Lang): FactDTO[] {
  const parsed = FactsSchema.safeParse(json)
  if (!parsed.success) return []
  return parsed.data.map((f) => ({
    label: pick(f.labelEl, f.labelEn, lang),
    value: pick(f.valueEl, f.valueEn, lang),
  }))
}

interface AreaRow {
  slug: string
  nameEl: string
  nameEn: string | null
  introEl: string
  introEn: string | null
  id: string
  panelPhoto: (PhotoRow & { areaId: string | null; place: { areaId: string; published: boolean } | null }) | null
}

/** The panorama photo is loaded with the place it belongs to, so it can be checked before it is shown. */
const panelPhotoInclude = {
  include: { place: { select: { areaId: true, published: true } } },
} satisfies Prisma.Area$panelPhotoArgs

/**
 * The panorama photo must be one of the area's own photos or a photo of a published place of that area.
 * A photo whose place was moved to another area or unpublished is never shown, whatever the link says.
 */
function usablePanelPhoto(row: AreaRow): PhotoRow | null {
  const photo = row.panelPhoto
  if (!photo) return null
  if (photo.areaId === row.id) return photo
  return photo.place && photo.place.areaId === row.id && photo.place.published ? photo : null
}

function toArea(row: AreaRow, placeCount: number, lang: Lang, localities: LocalityDTO[] = []): AreaDTO {
  const name = pick(row.nameEl, row.nameEn, lang)
  const panelPhoto = usablePanelPhoto(row)
  return {
    slug: row.slug,
    name,
    intro: pick(row.introEl, row.introEn, lang),
    panelPhoto: panelPhoto ? toPhoto(panelPhoto, name, lang) : null,
    placeCount,
    localities,
    hasEnglish: areaHasEnglish(row),
  }
}

export async function listAreas(lang: Lang): Promise<AreaDTO[]> {
  const rows = await prisma.area.findMany({
    where: { published: true },
    orderBy: [{ order: 'asc' }, { nameEl: 'asc' }],
    include: {
      panelPhoto: panelPhotoInclude,
      _count: { select: { places: { where: { published: true } } } },
    },
  })
  return rows.map((row) => toArea(row, row._count.places, lang))
}

export async function getArea(
  slug: string,
  lang: Lang,
): Promise<(AreaDTO & { places: PlaceCardDTO[] }) | null> {
  const row = await prisma.area.findFirst({
    where: { slug, published: true },
    include: {
      panelPhoto: panelPhotoInclude,
      places: {
        where: { published: true },
        orderBy: [{ order: 'asc' }, { titleEl: 'asc' }],
        include: { area: { select: AREA_REF }, ...firstPhoto },
      },
    },
  })
  if (!row) return null
  const places = row.places.map((p) => toCard(p, lang))
  return { ...toArea(row, places.length, lang, toLocalities(row.places, lang)), places }
}

export async function getPlace(
  areaSlug: string,
  placeSlug: string,
  lang: Lang,
): Promise<(PlaceDTO & { nearby: PlaceCardDTO[] }) | null> {
  const row = await prisma.place.findFirst({
    where: { slug: placeSlug, ...visiblePlace, area: { slug: areaSlug, published: true } },
    include: {
      area: { select: AREA_REF },
      photos: { orderBy: { order: 'asc' } },
    },
  })
  if (!row) return null

  const nearbyRows = await prisma.place.findMany({
    where: { ...visiblePlace, areaId: row.area.id, id: { not: row.id } },
    orderBy: [{ order: 'asc' }, { titleEl: 'asc' }],
    take: NEARBY_LIMIT,
    include: { area: { select: AREA_REF }, ...firstPhoto },
  })

  const title = pick(row.titleEl, row.titleEn, lang)
  const photos = row.photos.map((p) => toPhoto(p, title, lang))
  return {
    slug: row.slug,
    areaSlug: row.area.slug,
    areaName: pick(row.area.nameEl, row.area.nameEn, lang),
    section: row.section,
    locality: row.localityEl ? pick(row.localityEl, row.localityEn, lang) : null,
    localityKey: row.localityEl,
    title,
    cover: photos[0] ?? null,
    body: pick(row.bodyEl, row.bodyEn, lang),
    facts: toFacts(row.facts, lang),
    lat: row.lat,
    lng: row.lng,
    photos,
    hasEnglish: hasEnglish(row),
    nearby: nearbyRows.map((p) => toCard(p, lang)),
  }
}

/**
 * Matches against the pre-normalised `searchText` column. `strpos` is used instead of LIKE so
 * a visitor typing % or _ gets those literal characters, never a wildcard.
 */
export async function searchPlaces(q: string, lang: Lang): Promise<PlaceCardDTO[]> {
  const needle = normalizeSearch(q)
  if (!needle) return []

  const hits = await prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
    SELECT p."id"
    FROM "Place" p
    JOIN "Area" a ON a."id" = p."areaId"
    WHERE p."published" AND a."published" AND strpos(p."searchText", ${needle}) > 0
    ORDER BY a."order", p."order", p."titleEl"
    LIMIT ${SEARCH_LIMIT}`)
  if (!hits.length) return []

  const rows = await prisma.place.findMany({
    where: { id: { in: hits.map((h) => h.id) } },
    include: { area: { select: AREA_REF }, ...firstPhoto },
  })
  const byId = new Map(rows.map((r) => [r.id, r]))
  return hits.flatMap((h) => {
    const row = byId.get(h.id)
    return row ? [toCard(row, lang)] : []
  })
}

/** The first published photo (area order, then place order, then photo order) of each theme, for the home tiles. */
export async function getThemeCovers(lang: Lang): Promise<Record<SectionKey, PhotoDTO | null>> {
  const find = async (section: SectionKey): Promise<PhotoDTO | null> => {
    const row = await prisma.photo.findFirst({
      where: { place: { ...visiblePlace, section } },
      orderBy: [{ place: { area: { order: 'asc' } } }, { place: { order: 'asc' } }, { order: 'asc' }],
      include: { place: { select: { titleEl: true, titleEn: true } } },
    })
    return row ? toPhoto(row, pick(row.place!.titleEl, row.place!.titleEn, lang), lang) : null
  }
  const [SIGHTSEEING, ENVIRONMENT] = await Promise.all([find('SIGHTSEEING'), find('ENVIRONMENT')])
  return { SIGHTSEEING, ENVIRONMENT }
}

export async function getHomeCounts(): Promise<{ areas: number; places: number; photos: number }> {
  const [areas, places, photos] = await Promise.all([
    prisma.area.count({ where: { published: true } }),
    prisma.place.count({ where: visiblePlace }),
    prisma.photo.count({ where: { place: visiblePlace } }),
  ])
  return { areas, places, photos }
}
