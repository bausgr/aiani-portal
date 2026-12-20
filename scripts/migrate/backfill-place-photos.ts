/**
 * Adds the hand-matched photos of places (EXTRA_PLACE_PHOTOS in plan.ts) to a database that was migrated before they
 * existed.
 *
 *   npx tsx --env-file=.env scripts/migrate/backfill-place-photos.ts <dumpFile> <photosDir> <fallbackPhotosDir> [--dry-run] [--i-am-sure]
 *
 *   --dry-run  only prints what would be uploaded and written; needs no Blob token
 *
 * A real run needs DATABASE_URL (or DIRECT_URL). With BLOB_READ_WRITE_TOKEN set the photos go to Vercel Blob; without it
 * (a purely local site) they are stored inside the database as data: addresses, which the local site shows as they are.
 * A place that already has as many photos as the plan gives it is left alone, so running it twice changes nothing the
 * second time. The photos are added after the place's own photos.
 */
import { readFileSync } from 'node:fs'
import { PrismaPg } from '@prisma/adapter-pg'
import { del, put } from '@vercel/blob'
import { PrismaClient } from '../../generated/prisma/client'
import { parseInserts } from './parse-sql'
import { buildPlan, EXTRA_AREA_PHOTOS, EXTRA_PLACE_PHOTOS } from './plan'
import { assertSafeTarget, blobPath, newRowId, scanPhotos } from './run'

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const iAmSure = args.includes('--i-am-sure')
  const [dumpFile, photosDir, fallbackDir] = args.filter((a) => !a.startsWith('--'))
  if (!dumpFile || !photosDir || !fallbackDir) {
    console.error('Usage: tsx scripts/migrate/backfill-place-photos.ts <dumpFile> <photosDir> <fallbackPhotosDir> [--dry-run] [--i-am-sure]')
    process.exitCode = 1
    return
  }

  const sql = readFileSync(dumpFile, 'utf8')
  const scan = scanPhotos([photosDir, fallbackDir])
  const plan = buildPlan(parseInserts(sql, 'jos_categories'), parseInserts(sql, 'jos_easygallery'), scan.names, scan.unreadable, EXTRA_AREA_PHOTOS, EXTRA_PLACE_PHOTOS)
  const areaSlug = new Map(plan.areas.map((a) => [a.sourceId, a.slug]))

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL (or DIRECT_URL) is not set')
  assertSafeTarget(connectionString, iAmSure)
  const useBlob = Boolean(process.env.BLOB_READ_WRITE_TOKEN)
  if (!dryRun) console.log(useBlob ? 'Photos go to Vercel Blob.' : 'No Blob token: photos are stored inside the database (local use only).')

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    for (const cid of Object.keys(EXTRA_PLACE_PHOTOS).map(Number)) {
      const planned = plan.places.find((p) => p.sourceId === cid)
      if (!planned) {
        console.log(`NOT IN PLAN place ${cid}`)
        continue
      }
      const slug = areaSlug.get(planned.areaSourceId)!
      const place = await prisma.place.findFirst({ where: { slug: planned.slug, area: { slug } }, include: { _count: { select: { photos: true } } } })
      if (!place) {
        console.log(`NOT FOUND  ${slug}/${planned.slug}`)
        continue
      }
      const all = plan.photos.filter((p) => p.owner.kind === 'place' && p.owner.sourceId === cid)
      const extras = new Set(EXTRA_PLACE_PHOTOS[cid]!.map((f) => f.toLowerCase()))
      const wanted = all.filter((p) => extras.has(p.file.toLowerCase()))
      if (place._count.photos >= all.length) {
        console.log(`KEPT       ${slug}/${planned.slug} already has ${place._count.photos} photo(s)`)
        continue
      }
      console.log(`${dryRun ? 'WOULD ADD ' : 'ADD       '} ${wanted.length} photos to ${slug}/${planned.slug} (${wanted.map((p) => p.file).join(', ')})`)
      if (dryRun || wanted.length === 0) continue

      // Only this place's uploads are removed again if it fails; earlier places are already saved
      const uploaded: string[] = []
      try {
        const rows = []
        for (const photo of wanted) {
          const file = scan.get(photo.file)!
          let url = `data:image/jpeg;base64,${file.bytes.toString('base64')}`
          if (useBlob) {
            const blob = await put(blobPath(photo.file), file.bytes, { access: 'public', addRandomSuffix: true, contentType: 'image/jpeg' })
            uploaded.push(blob.url)
            url = blob.url
          }
          rows.push({
            id: newRowId(),
            placeId: place.id,
            url,
            width: file.width,
            height: file.height,
            altEl: photo.altEl,
            altEn: photo.altEn,
            captionEl: photo.captionEl,
            captionEn: photo.captionEn,
            order: photo.order,
          })
        }
        await prisma.photo.createMany({ data: rows })
      } catch (error) {
        // Nothing half-done: the uploaded files go again
        if (uploaded.length) await del(uploaded).catch(() => undefined)
        throw error
      }
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
