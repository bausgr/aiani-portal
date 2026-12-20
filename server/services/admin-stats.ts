import type { Prisma } from '../../generated/prisma/client'
import { prisma } from '../utils/prisma'

/** How many entries each "needs attention" list shows; the count above it is always the full number. */
const LIST_SIZE = 8
const RECENT_SIZE = 8

const blank = (field: 'titleEn' | 'bodyEn'): Prisma.PlaceWhereInput => ({ OR: [{ [field]: null }, { [field]: '' }] })

/** A published English page needs both an English title and an English text, the same rule as the hreflang links. */
const missingEnglish: Prisma.PlaceWhereInput = { OR: [blank('titleEn'), { AND: [{ bodyEl: { not: '' } }, blank('bodyEn')] }] }
const noPhoto: Prisma.PlaceWhereInput = { photos: { none: {} } }

const listSelect = { id: true, titleEl: true, area: { select: { nameEl: true } } } as const

type Listed = { id: string; titleEl: string; area: { nameEl: string } }
const toItem = (p: Listed) => ({ id: p.id, titleEl: p.titleEl, areaName: p.area.nameEl })

export interface AttentionList {
  count: number
  items: Array<{ id: string; titleEl: string; areaName: string }>
}

export interface DashboardStats {
  totals: { areas: number; publishedPlaces: number; draftPlaces: number; photos: number }
  perArea: Array<{ id: string; nameEl: string; publishedPlaces: number; draftPlaces: number; photos: number }>
  attention: { drafts: AttentionList; missingEnglish: AttentionList; noPhoto: AttentionList }
  recent: Array<{ id: string; titleEl: string; areaName: string; published: boolean; updatedAt: string }>
}

async function attention(where: Prisma.PlaceWhereInput): Promise<AttentionList> {
  const [count, rows] = await Promise.all([
    prisma.place.count({ where }),
    prisma.place.findMany({ where, select: listSelect, orderBy: { updatedAt: 'desc' }, take: LIST_SIZE }),
  ])
  return { count, items: rows.map(toItem) }
}

/** Read-only numbers for the admin dashboard. */
export async function getDashboardStats(): Promise<DashboardStats> {
  const [areaRows, photoCount, publishedCount, draftCount, drafts, english, photoless, recent] = await Promise.all([
    prisma.area.findMany({
      orderBy: [{ order: 'asc' }, { nameEl: 'asc' }],
      select: {
        id: true,
        nameEl: true,
        places: { select: { published: true, _count: { select: { photos: true } } } },
        _count: { select: { photos: true } },
      },
    }),
    prisma.photo.count(),
    prisma.place.count({ where: { published: true } }),
    prisma.place.count({ where: { published: false } }),
    attention({ published: false }),
    attention({ published: true, ...missingEnglish }),
    attention({ published: true, ...noPhoto }),
    prisma.place.findMany({ select: { ...listSelect, published: true, updatedAt: true }, orderBy: { updatedAt: 'desc' }, take: RECENT_SIZE }),
  ])

  return {
    totals: { areas: areaRows.length, publishedPlaces: publishedCount, draftPlaces: draftCount, photos: photoCount },
    perArea: areaRows.map((area) => ({
      id: area.id,
      nameEl: area.nameEl,
      publishedPlaces: area.places.filter((p) => p.published).length,
      draftPlaces: area.places.filter((p) => !p.published).length,
      // The area's own photos plus those of its places
      photos: area._count.photos + area.places.reduce((sum, p) => sum + p._count.photos, 0),
    })),
    attention: { drafts, missingEnglish: english, noPhoto: photoless },
    recent: recent.map((p) => ({ ...toItem(p), published: p.published, updatedAt: p.updatedAt.toISOString() })),
  }
}
