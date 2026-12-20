/**
 * Sets the settlement (village) of places that were migrated before the field existed, or right after a fresh migration.
 *
 *   npx tsx --env-file=.env scripts/migrate/backfill-localities.ts <dumpFile> <csvFile> [--dry-run] [--i-am-sure]
 *
 *   dumpFile   the full MySQL dump (aiani.sql); it gives each place's slug the same way the migration did
 *   csvFile    the spreadsheet export (partal_aianis.csv); columns 4, 5 and 6 hold settlement el/en and category id
 *   --dry-run  only prints what would change
 *
 * Places are matched by area slug and place slug. A place that is not found, or already has a different
 * settlement typed in the admin, is left alone and reported. Safe to run twice.
 */
import { readFileSync } from 'node:fs'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../generated/prisma/client'
import { buildSearchText } from '../../shared/utils/search'
import { onlyMultiSettlementAreas, parseCsv, readLocalities } from './localities'
import { parseInserts } from './parse-sql'
import { buildPlan } from './plan'

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const iAmSure = args.includes('--i-am-sure')
  const [dumpFile, csvFile] = args.filter((a) => !a.startsWith('--'))
  if (!dumpFile || !csvFile) {
    console.error('Usage: tsx scripts/migrate/backfill-localities.ts <dumpFile> <csvFile> [--dry-run] [--i-am-sure]')
    process.exitCode = 1
    return
  }

  const sql = readFileSync(dumpFile, 'utf8')
  const plan = buildPlan(parseInserts(sql, 'jos_categories'), parseInserts(sql, 'jos_easygallery'), new Set())
  const reading = readLocalities(parseCsv(readFileSync(csvFile, 'utf8')))
  const wanted = onlyMultiSettlementAreas(plan.places, reading.byCategory)
  const areaSlug = new Map(plan.areas.map((a) => [a.sourceId, a.slug]))
  console.log(`${wanted.size} places get a settlement; ${reading.conflicts.length} categories have conflicting settlements and are skipped.`)

  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL (or DIRECT_URL) is not set')
  if (/production/i.test(connectionString) && !iAmSure) {
    throw new Error('The database address contains "production". Run again with --i-am-sure if that is really the target.')
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  let changed = 0
  try {
    for (const place of plan.places) {
      const locality = wanted.get(place.sourceId)
      if (!locality) continue
      const slug = areaSlug.get(place.areaSourceId)!
      const row = await prisma.place.findFirst({ where: { slug: place.slug, area: { slug } }, include: { area: true } })
      if (!row) {
        console.log(`NOT FOUND  ${slug}/${place.slug}`)
        continue
      }
      if (row.localityEl && row.localityEl !== locality.el) {
        console.log(`KEPT       ${slug}/${place.slug} already has "${row.localityEl}"`)
        continue
      }
      if (row.localityEl === locality.el && row.localityEn === locality.en) continue
      console.log(`${dryRun ? 'WOULD SET ' : 'SET       '} ${slug}/${place.slug} -> ${locality.el}${locality.en ? ` / ${locality.en}` : ''}`)
      changed++
      if (dryRun) continue
      await prisma.place.update({
        where: { id: row.id },
        data: {
          localityEl: locality.el,
          localityEn: locality.en,
          searchText: buildSearchText([row.titleEl, row.titleEn, row.bodyEl, row.bodyEn, locality.el, locality.en, row.area.nameEl, row.area.nameEn]),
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
