import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'
import { buildSearchText } from '../../shared/utils/search'
import { hashPassword } from '../../server/utils/password'

/** Test-only sign-in for the seeded administrator. These values exist nowhere else. */
export const ADMIN_EMAIL = 'admin@aiani.test'
export const ADMIN_PASSWORD = 'e2e-only-password-1'

/** Photo addresses on the fake store of the test Blob token; the tests answer requests to this host themselves. */
export const BLOB_HOST = 'teststore.public.blob.vercel-storage.com'
const photoUrl = (name: string) => `https://${BLOB_HOST}/photos/${name}.jpg`

/** Refuses to wipe anything but a disposable database (same rule as the integration tests). */
export function assertTestDatabase(): string {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set. Point it at a disposable local test database.')
  const { hostname, pathname } = new URL(url)
  const dbName = pathname.replace('/', '')
  const localDevOk = process.env.AIANI_LOCAL_TEST_DB === '1' && ['localhost', '127.0.0.1'].includes(hostname)
  if (!dbName.endsWith('_test') && !localDevOk) {
    throw new Error(`Refusing to reset "${dbName}": name must end with _test, or set AIANI_LOCAL_TEST_DB=1 for a localhost database.`)
  }
  return url
}

const AREAS = [
  { slug: 'aiani', nameEl: 'Αιανή', nameEn: 'Aiani' },
  { slug: 'servia', nameEl: 'Σέρβια', nameEn: 'Servia' },
  { slug: 'velvento', nameEl: 'Βελβεντό', nameEn: 'Velvento' },
  { slug: 'kamvounia', nameEl: 'Καμβούνια', nameEn: 'Kamvounia' },
  { slug: 'livadero', nameEl: 'Λιβαδερό', nameEn: 'Livadero' },
]

/** Wipes the test database and fills it with a small, known site. */
export async function seedDatabase(): Promise<void> {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: assertTestDatabase() }) })
  try {
    await prisma.$executeRawUnsafe('TRUNCATE TABLE "RefreshToken","Photo","Place","Area","SiteText","User" RESTART IDENTITY CASCADE')
    await prisma.user.create({ data: { email: ADMIN_EMAIL, passwordHash: await hashPassword(ADMIN_PASSWORD) } })

    const areas = new Map<string, string>()
    for (const [index, area] of AREAS.entries()) {
      const row = await prisma.area.create({
        data: {
          slug: area.slug,
          nameEl: area.nameEl,
          nameEn: area.nameEn,
          introEl: area.slug === 'aiani' ? 'Η Αιανή βρίσκεται στους πρόποδες του Βούρινου.' : '',
          introEn: area.slug === 'aiani' ? 'Aiani lies at the foot of Mount Vourinos.' : null,
          order: index + 1,
          published: true,
        },
      })
      areas.set(area.slug, row.id)
      const photo = await prisma.photo.create({
        data: { areaId: row.id, url: photoUrl(`area-${area.slug}`), width: 800, height: 533, altEl: area.nameEl, captionEl: '', order: 1 },
      })
      await prisma.area.update({ where: { id: row.id }, data: { panelPhotoId: photo.id } })
    }

    const places = [
      {
        area: 'aiani', section: 'SIGHTSEEING' as const, slug: 'naos-koimiseos', titleEl: 'Ναός Κοιμήσεως', titleEn: 'Temple of the Assumption', locality: { el: 'Αιανή', en: 'Eani' },
        bodyEl: 'Ο ναός χτίστηκε το 1910 στο κέντρο της Αιανής.', bodyEn: 'The temple was built in 1910 in the centre of Aiani.', photos: 2,
      },
      {
        area: 'aiani', section: 'ENVIRONMENT' as const, slug: 'parko-aianis', titleEl: 'Πάρκο Αιανής', titleEn: 'Aiani Park', locality: { el: 'Χρώμιο', en: 'Chromio' },
        bodyEl: 'Ένα μικρό πάρκο με πλατάνια.', bodyEn: null, photos: 1,
      },
      {
        area: 'servia', section: 'ENVIRONMENT' as const, slug: 'limni-servion', titleEl: 'Λίμνη Σερβίων', titleEn: 'Servia Lake',
        bodyEl: 'Η λίμνη των Σερβίων σχηματίστηκε από το φράγμα του Αλιάκμονα.', bodyEn: 'Servia Lake was formed by the dam on the Aliakmon.', photos: 7,
      },
      {
        area: 'servia', section: 'SIGHTSEEING' as const, slug: 'kastro-servion', titleEl: 'Κάστρο Σερβίων', titleEn: 'Servia Castle',
        bodyEl: 'Το βυζαντινό κάστρο δεσπόζει της πόλης.', bodyEn: 'The Byzantine castle overlooks the town.', photos: 1,
      },
    ]
    for (const [index, place] of places.entries()) {
      const area = AREAS.find((a) => a.slug === place.area)!
      const row = await prisma.place.create({
        data: {
          areaId: areas.get(place.area)!,
          section: place.section,
          slug: place.slug,
          titleEl: place.titleEl,
          titleEn: place.titleEn,
          bodyEl: place.bodyEl,
          bodyEn: place.bodyEn,
          localityEl: place.locality?.el ?? null,
          localityEn: place.locality?.en ?? null,
          order: index + 1,
          published: true,
          searchText: buildSearchText([place.titleEl, place.titleEn, place.bodyEl, place.bodyEn, place.locality?.el, place.locality?.en, area.nameEl, area.nameEn]),
        },
      })
      await prisma.photo.createMany({
        data: Array.from({ length: place.photos }, (_, n) => ({
          placeId: row.id,
          url: photoUrl(`${place.slug}-${n + 1}`),
          width: 800,
          height: 533,
          altEl: `${place.titleEl} ${n + 1}`,
          altEn: `${place.titleEn} ${n + 1}`,
          captionEl: `Λεζάντα ${n + 1}`,
          order: n + 1,
        })),
      })
    }
  } finally {
    await prisma.$disconnect()
  }
}
