/**
 * Fills the description of places that have none, from the legacy spreadsheet export.
 *
 *   npx tsx --env-file=.env scripts/migrate/backfill-texts.ts <dumpFile> <csvFile> [--dry-run] [--i-am-sure]
 *
 *   dumpFile   the full MySQL dump (aiani.sql); it gives each place's slug the same way the migration did
 *   csvFile    the spreadsheet export (partal_aianis_new.csv); columns 6, 9 and 10 hold category id and the texts
 *   --dry-run  only prints what would change
 *
 * Places are matched by area slug and place slug. Only a place whose Greek description is empty is filled; a place
 * that already has text is never touched. Places whose rows carry different texts (per-photo captions) or have no
 * text at all are reported and left alone. Safe to run twice.
 */
import { readFileSync } from 'node:fs'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'
import { buildSearchText } from '../../shared/utils/search'
import { parseCsv } from './localities'
import { parseInserts } from './parse-sql'
import { buildPlan } from './plan'
import { assertSafeTarget } from './run'
import { readTexts } from './texts'

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const iAmSure = args.includes('--i-am-sure')
  const [dumpFile, csvFile] = args.filter((a) => !a.startsWith('--'))
  if (!dumpFile || !csvFile) {
    console.error('Usage: tsx scripts/migrate/backfill-texts.ts <dumpFile> <csvFile> [--dry-run] [--i-am-sure]')
    process.exitCode = 1
    return
  }

  const sql = readFileSync(dumpFile, 'utf8')
  const plan = buildPlan(parseInserts(sql, 'jos_categories'), parseInserts(sql, 'jos_easygallery'), new Set())
  const reading = readTexts(parseCsv(readFileSync(csvFile, 'utf8')))
  const areaSlug = new Map(plan.areas.map((a) => [a.sourceId, a.slug]))
  const placeIds = new Set(plan.places.map((p) => p.sourceId))
  console.log(`${reading.byCategory.size} categories have one description in the sheet.`)
  for (const cid of reading.conflicts.filter((c) => placeIds.has(c))) console.log(`SKIPPED    category ${cid}: its rows carry different texts`)
  for (const cid of reading.missing.filter((c) => placeIds.has(c))) console.log(`NO TEXT    category ${cid}: no description in the sheet`)

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL (or DIRECT_URL) is not set')
  assertSafeTarget(connectionString, iAmSure)

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  let changed = 0
  try {
    for (const place of plan.places) {
      const text = reading.byCategory.get(place.sourceId)
      if (!text) continue
      const slug = areaSlug.get(place.areaSourceId)!
      const row = await prisma.place.findFirst({ where: { slug: place.slug, area: { slug } }, include: { area: true } })
      if (!row) {
        console.log(`NOT FOUND  ${slug}/${place.slug}`)
        continue
      }
      if (row.bodyEl.trim()) continue
      console.log(`${dryRun ? 'WOULD SET ' : 'SET       '} ${slug}/${place.slug}${text.en ? '' : ' (no English)'}`)
      changed++
      if (dryRun) continue
      const bodyEn = row.bodyEn?.trim() ? row.bodyEn : text.en
      await prisma.place.update({
        where: { id: row.id },
        data: {
          bodyEl: text.el,
          bodyEn,
          searchText: buildSearchText([row.titleEl, row.titleEn, text.el, bodyEn, row.localityEl, row.localityEn, row.area.nameEl, row.area.nameEn]),
        },
      })
    }
  } finally {
    await prisma.$disconnect()
  }
  console.log(`${dryRun ? 'Would change' : 'Changed'} ${changed} places.`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
