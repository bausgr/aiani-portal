import { hasEnglish } from '../../shared/utils/lang'
import { areaHasEnglish } from '../../shared/utils/seo'
import type { SitemapPage } from '../../shared/utils/seo'
import { prisma } from '../utils/prisma'

/** Every published page (home, areas, places) with its translation flag, in a stable order. */
export async function listSitemapPages(): Promise<SitemapPage[]> {
  const areas = await prisma.area.findMany({
    where: { published: true },
    orderBy: [{ order: 'asc' }, { nameEl: 'asc' }],
    select: {
      slug: true,
      nameEn: true,
      introEn: true,
      places: {
        where: { published: true },
        orderBy: [{ order: 'asc' }, { titleEl: 'asc' }],
        select: { slug: true, titleEn: true, bodyEn: true },
      },
    },
  })

  const pages: SitemapPage[] = [{ path: '', hasEnglish: true }]
  for (const area of areas) {
    pages.push({ path: `/${area.slug}`, hasEnglish: areaHasEnglish(area) })
    for (const place of area.places) {
      pages.push({ path: `/${area.slug}/${place.slug}`, hasEnglish: hasEnglish(place) })
    }
  }
  return pages
}
