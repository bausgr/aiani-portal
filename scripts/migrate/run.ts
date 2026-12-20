/**
 * Migrates the legacy Aiani content (Joomla EasyGallery) into the new database and Vercel Blob.
 *
 *   npm run migrate -- <dumpFile> <photosDir> <fallbackPhotosDir> [--dry-run] [--i-am-sure] [--report <file>]
 *
 *   dumpFile           the full MySQL dump (aiani.sql); it holds the English columns the table exports lack
 *   photosDir          the 800px photos, e.g. "content by Vangelis/photo 800X600"
 *   fallbackPhotosDir  the same photos inside the Joomla install (images/stories/easygallery)
 *   --dry-run          only reads the files and writes the report; touches neither the database nor Blob
 *   --i-am-sure        needed when DATABASE_URL contains the word "production"
 *   --report <file>    where to write the report (default migration-report.md)
 *
 * A real run needs DATABASE_URL (or DIRECT_URL) and BLOB_READ_WRITE_TOKEN in the environment of this one command,
 * and refuses to run when the database already has areas, so a second run cannot duplicate the content.
 * All photos are uploaded first; the database rows are written in one transaction afterwards.
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { del, put } from '@vercel/blob'
import { PrismaClient } from '../../generated/prisma/client'
import { buildSearchText } from '../../shared/utils/search'
import { parseInserts } from './parse-sql'
import { buildPlan, EXTRA_AREA_PHOTOS, EXTRA_PLACE_PHOTOS, readJpegSize } from './plan'
import { buildReport } from './report'

interface Options {
  dumpFile: string
  photosDir: string
  fallbackDir: string
  dryRun: boolean
  iAmSure: boolean
  reportFile: string
}

export function parseArgs(argv: string[]): Options | string {
  const positional: string[] = []
  const options = { dryRun: false, iAmSure: false, reportFile: 'migration-report.md' }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--i-am-sure') options.iAmSure = true
    else if (arg === '--report') {
      const value = argv[++i]
      if (!value) return '--report needs a file name'
      options.reportFile = value
    } else if (arg.startsWith('--')) return `Unknown option ${arg}`
    else positional.push(arg)
  }
  if (positional.length !== 3) return 'Usage: npm run migrate -- <dumpFile> <photosDir> <fallbackPhotosDir> [--dry-run] [--i-am-sure] [--report <file>]'
  return { dumpFile: positional[0]!, photosDir: positional[1]!, fallbackDir: positional[2]!, ...options }
}

/** Lower-case name -> real name, for the files of one folder. */
function listFiles(dir: string): Map<string, string> {
  if (!existsSync(dir)) throw new Error(`Folder not found: ${dir}`)
  return new Map(readdirSync(dir).map((name) => [name.toLowerCase(), name]))
}

export interface PhotoScan {
  /** File names on disk, one spelling per name (the first folder wins) */
  names: Set<string>
  /** Lower-case names of .jpg files that are not readable JPEGs */
  unreadable: Set<string>
  /** Bytes and size of a readable photo, looked up by name in any case */
  get(name: string): { bytes: Buffer; width: number; height: number } | undefined
}

/** Reads every JPEG in the folders (first folder first) once, so unreadable files are known before the plan is made. */
export function scanPhotos(dirs: string[]): PhotoScan {
  const names = new Map<string, string>()
  const photos = new Map<string, { bytes: Buffer; width: number; height: number }>()
  const unreadable = new Set<string>()
  for (const dir of dirs) {
    for (const [lower, name] of listFiles(dir)) {
      if (!names.has(lower)) names.set(lower, name)
      // A readable copy in an earlier folder wins; an unreadable one gets another chance in the next folder
      if (photos.has(lower)) continue
      if (!/\.jpe?g$/i.test(name)) continue
      const bytes = readFileSync(join(dir, name))
      const size = readJpegSize(bytes)
      if (size) {
        photos.set(lower, { bytes, ...size })
        unreadable.delete(lower)
      } else if (!photos.has(lower)) {
        unreadable.add(lower)
      }
    }
  }
  return { names: new Set(names.values()), unreadable, get: (name) => photos.get(name.toLowerCase()) }
}

/** The "production" guard: a database address with that word needs --i-am-sure. */
export function assertSafeTarget(connectionString: string, iAmSure: boolean): void {
  if (/production/i.test(connectionString) && !iAmSure) {
    throw new Error('The database address contains "production". Run again with --i-am-sure if that is really the target.')
  }
}

/** A new row id in the shape the admin API accepts (lower-case letters and digits only, like the database's own cuids). */
export function newRowId(): string {
  return randomBytes(12).toString('hex')
}

export function blobPath(file: string): string {
  const safe = file.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]/, 'p$&')
  return `photos/${safe}`
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2))
  if (typeof parsed === 'string') {
    console.error(parsed)
    process.exitCode = 1
    return
  }

  const sql = readFileSync(parsed.dumpFile, 'utf8')
  const categories = parseInserts(sql, 'jos_categories')
  const gallery = parseInserts(sql, 'jos_easygallery')
  const scan = scanPhotos([parsed.photosDir, parsed.fallbackDir])

  const plan = buildPlan(categories, gallery, scan.names, scan.unreadable, EXTRA_AREA_PHOTOS, EXTRA_PLACE_PHOTOS)
  writeFileSync(parsed.reportFile, buildReport(plan, parsed.dryRun), 'utf8')
  console.log(`${plan.areas.length} areas, ${plan.places.length} places, ${plan.photos.length} photos, ${plan.gaps.length} gaps. Report: ${parsed.reportFile}`)
  if (parsed.dryRun) return

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL (or DIRECT_URL) is not set')
  if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('BLOB_READ_WRITE_TOKEN is not set')
  assertSafeTarget(connectionString, parsed.iAmSure)

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  const uploaded: string[] = []
  try {
    if ((await prisma.area.count()) > 0) throw new Error('The database already has areas; the migration only runs on an empty content database.')

    // 1. Photos to Blob, one at a time; on any failure the files already uploaded are removed again
    const urls = new Map<number, string>()
    try {
      for (const photo of plan.photos) {
        const blob = await put(blobPath(photo.file), scan.get(photo.file)!.bytes, { access: 'public', addRandomSuffix: true, contentType: 'image/jpeg' })
        uploaded.push(blob.url)
        urls.set(photo.sourceId, blob.url)
        if (uploaded.length % 25 === 0) console.log(`Uploaded ${uploaded.length}/${plan.photos.length}`)
      }
    } catch (error) {
      if (uploaded.length) await del(uploaded).catch(() => undefined)
      throw error
    }

    // 2. Database rows, all or nothing
    const areaIds = new Map(plan.areas.map((a) => [a.sourceId, newRowId()]))
    const placeIds = new Map(plan.places.map((p) => [p.sourceId, newRowId()]))
    const photoIds = new Map(plan.photos.map((p) => [p.sourceId, newRowId()]))
    try {
      await prisma.$transaction(
        async (tx) => {
          for (const area of plan.areas) {
            await tx.area.create({
              data: {
                id: areaIds.get(area.sourceId)!,
                slug: area.slug,
                nameEl: area.nameEl,
                nameEn: area.nameEn,
                introEl: area.introEl,
                introEn: area.introEn,
                order: area.order,
                published: area.published,
              },
            })
          }
          const areaOf = new Map(plan.areas.map((a) => [a.sourceId, a]))
          for (const place of plan.places) {
            const area = areaOf.get(place.areaSourceId)!
            await tx.place.create({
              data: {
                id: placeIds.get(place.sourceId)!,
                areaId: areaIds.get(place.areaSourceId)!,
                section: place.section,
                slug: place.slug,
                titleEl: place.titleEl,
                titleEn: place.titleEn,
                bodyEl: place.bodyEl,
                bodyEn: place.bodyEn,
                order: place.order,
                published: place.published,
                searchText: buildSearchText([place.titleEl, place.titleEn, place.bodyEl, place.bodyEn, area.nameEl, area.nameEn]),
              },
            })
          }
          await tx.photo.createMany({
            data: plan.photos.map((photo) => ({
              id: photoIds.get(photo.sourceId)!,
              placeId: photo.owner.kind === 'place' ? placeIds.get(photo.owner.sourceId)! : null,
              areaId: photo.owner.kind === 'area' ? areaIds.get(photo.owner.sourceId)! : null,
              url: urls.get(photo.sourceId)!,
              width: scan.get(photo.file)!.width,
              height: scan.get(photo.file)!.height,
              altEl: photo.altEl,
              altEn: photo.altEn,
              captionEl: photo.captionEl,
              captionEn: photo.captionEn,
              order: photo.order,
            })),
          })
          for (const [areaSourceId, photoSourceId] of Object.entries(plan.panels)) {
            await tx.area.update({
              where: { id: areaIds.get(Number(areaSourceId))! },
              data: { panelPhotoId: photoIds.get(photoSourceId)! },
            })
          }
        },
        { timeout: 120_000, maxWait: 10_000 },
      )
    } catch (error) {
      await del(uploaded).catch(() => undefined)
      throw error
    }
    console.log(`Done: ${plan.areas.length} areas, ${plan.places.length} places, ${plan.photos.length} photos.`)
  } finally {
    await prisma.$disconnect()
  }
}

// Only when this file is the one that was started: not when the tests or another script import it
if (!process.env.VITEST && /[\\/]run\.[cm]?[jt]s$/.test(process.argv[1] ?? '')) {
  try {
    await main()
  } catch (error) {
    // Only the message: connection strings never appear in what is printed
    console.error(error instanceof Error ? error.message : 'Migration failed')
    process.exitCode = 1
  }
}
