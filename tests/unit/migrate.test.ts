import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildReport } from '../../scripts/migrate/report'
import { parseInserts, type GalleryRow } from '../../scripts/migrate/parse-sql'
import { buildPlan, readJpegSize } from '../../scripts/migrate/plan'

const categories = parseInserts(readFileSync('tests/fixtures/jos_categories.sample.sql', 'utf8'), 'jos_categories')
const gallery = parseInserts(readFileSync('tests/fixtures/jos_easygallery.sample.sql', 'utf8'), 'jos_easygallery')

// Files present for the sample rows; 5000.jpg (row 3302) is deliberately absent, and 9999.jpg is not used by any row
const FILES = new Set(['3279.jpg', '2937.jpg', '2938.JPG', '2939.jpg', '2950.jpg', '3167.jpg', '3168.jpg', '9999.jpg', '.DS_Store'])

describe('parseInserts', () => {
  it('returns every row with the right columns', () => {
    expect(categories).toHaveLength(9)
    expect(gallery).toHaveLength(11)
  })

  it("reads a row with a doubled quote and a line break as one row", () => {
    const row = gallery.find((g) => g.id === 2950)!
    expect(row.description).toBe("Ο 'Άγιος Δημήτριος' είναι ο πολιούχος.\nΗ γιορτή του είναι στις 26 Οκτωβρίου.")
    expect(row.descriptionEng).toBe('')
    expect(row.path).toBe('2950.jpg')
    expect(row.isDefault).toBe(true)
    expect(row.ordering).toBe(1)
  })

  it('reads backslash escapes, NULL and dumps whose INSERTs have no column list', () => {
    const sql = `CREATE TABLE \`jos_easygallery\` (
  \`id\` int(11) NOT NULL,
  \`cid\` int(11) NOT NULL,
  \`name\` varchar(255) NOT NULL,
  \`name_eng\` varchar(255) NOT NULL,
  \`description\` text NOT NULL,
  \`description_eng\` text NOT NULL,
  \`path\` varchar(255) NOT NULL,
  \`default\` tinyint(1) NOT NULL,
  \`ordering\` int(11) NOT NULL,
  \`state\` tinyint(1) NOT NULL
) ENGINE=MyISAM;
INSERT INTO \`jos_easygallery\` VALUES (1, 29, 'It\\'s', NULL, 'a\\nb', '', 'x.jpg', 0, 4, 1);
INSERT INTO \`jos_easygallery\` VALUES (2, 29, 'B', '', '', '', 'y.jpg', 1, 5, 1);`
    const rows = parseInserts(sql, 'jos_easygallery')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ id: 1, name: "It's", nameEng: '', description: 'a\nb', ordering: 4 })
    expect(rows[1]).toMatchObject({ id: 2, isDefault: true })
  })

  it('refuses a row with the wrong number of values', () => {
    const sql = "INSERT INTO `jos_easygallery` (`id`, `cid`) VALUES (1, 2, 3);"
    expect(() => parseInserts(sql, 'jos_easygallery')).toThrow(/expected 2/)
  })
})

describe('buildPlan', () => {
  const plan = buildPlan(categories, gallery, FILES)

  it('plans the five areas in order with their slugs', () => {
    expect(plan.areas.map((a) => [a.sourceId, a.nameEl, a.slug])).toEqual([
      [14, 'Αιανή', 'aiani'],
      [15, 'Σέρβια', 'servia'],
      [16, 'Βελβεντό', 'velvento'],
      [17, 'Καμβούνια', 'kamvounia'],
      [18, 'Λιβαδερό', 'livadero'],
    ])
  })

  it('puts place 29 under Aiani as SIGHTSEEING and place 39 as ENVIRONMENT', () => {
    const p29 = plan.places.find((p) => p.sourceId === 29)!
    const p39 = plan.places.find((p) => p.sourceId === 39)!
    expect([p29.areaSourceId, p29.section]).toEqual([14, 'SIGHTSEEING'])
    expect([p39.areaSourceId, p39.section]).toEqual([14, 'ENVIRONMENT'])
    expect(plan.places.find((p) => p.sourceId === 46)).toMatchObject({ areaSourceId: 15, section: 'SIGHTSEEING', order: 33 })
  })

  it('uses the shared text as the body and leaves the captions empty', () => {
    const place = plan.places.find((p) => p.sourceId === 29)!
    expect(place.bodyEl).toBe('Ο ναός χτίστηκε το 1910.')
    expect(place.bodyEn).toBe('The temple was built in 1910.')
    expect(plan.photos.filter((p) => p.owner.sourceId === 29).every((p) => p.captionEl === '' && p.captionEn === null)).toBe(true)
  })

  it('gives a place whose rows differ an empty body and one caption per photo', () => {
    const place = plan.places.find((p) => p.sourceId === 46)!
    expect(place.bodyEl).toBe('')
    expect(place.bodyEn).toBeNull()
    expect(plan.photos.filter((p) => p.owner.sourceId === 46).map((p) => [p.captionEl, p.captionEn])).toEqual([
      ['Κείμενο Α', 'Text A'],
      ['Κείμενο Β', 'Text B'],
    ])
  })

  it('does the same for a place with 46 differing descriptions', () => {
    const rows: GalleryRow[] = Array.from({ length: 46 }, (_, i) => ({
      id: 5000 + i, cid: 29, name: 'Ναός', nameEng: '', description: `Περιγραφή ${i}`, descriptionEng: '', path: `${i}.jpg`, isDefault: false, ordering: i + 1, state: 1,
    }))
    const many = buildPlan(categories, rows, new Set(rows.map((r) => r.path)))
    const place = many.places.find((p) => p.sourceId === 29)!
    expect(place.bodyEl).toBe('')
    expect(many.photos).toHaveLength(46)
    expect(new Set(many.photos.map((p) => p.captionEl)).size).toBe(46)
  })

  it('matches file names ignoring case and keeps the name on disk', () => {
    expect(plan.photos.find((p) => p.sourceId === 2938)!.file).toBe('2938.JPG')
    const lower = buildPlan(categories, gallery, new Set(['2938.jpg']))
    expect(lower.photos.map((p) => p.file)).toEqual(['2938.jpg'])
  })

  it('skips a row whose file is absent and reports it as missing-file', () => {
    expect(plan.photos.some((p) => p.sourceId === 3302)).toBe(false)
    expect(plan.gaps).toContainEqual(expect.objectContaining({ kind: 'missing-file', subject: expect.stringContaining('3302') }))
  })

  it('reports a row with the path ".jpg" as empty-path', () => {
    expect(plan.photos.some((p) => p.sourceId === 3301)).toBe(false)
    expect(plan.gaps).toContainEqual(expect.objectContaining({ kind: 'empty-path', subject: expect.stringContaining('3301') }))
  })

  it('reports rows of category 58 as orphan-category once, with their count', () => {
    const orphans = plan.gaps.filter((g) => g.kind === 'orphan-category')
    expect(orphans).toHaveLength(1)
    expect(orphans[0]!.subject).toContain('58')
    expect(orphans[0]!.detail).toContain('2 gallery row')
    expect(plan.photos.some((p) => p.owner.sourceId === 58)).toBe(false)
  })

  it('reports unlinked image files but not other files', () => {
    const unlinked = plan.gaps.filter((g) => g.kind === 'unlinked-file').map((g) => g.subject)
    expect(unlinked).toEqual(['file 9999.jpg'])
  })

  it('publishes a place without any photo too, and still reports it as a gap', () => {
    expect(plan.places.find((p) => p.sourceId === 30)!.published).toBe(true)
    expect(plan.places.every((p) => p.published)).toBe(true)
    expect(plan.gaps.some((g) => g.kind === 'place-no-photo' && g.subject.startsWith('place 30 '))).toBe(true)
    const lost = buildPlan(categories, gallery, new Set(['2950.jpg']), new Set(['2950.jpg']))
    expect(lost.places.find((p) => p.sourceId === 39)!.published).toBe(true)
  })

  it('reports places without photo or English text and areas without an intro', () => {
    const kinds = (kind: string) => plan.gaps.filter((g) => g.kind === kind).map((g) => g.subject)
    expect(kinds('place-no-photo')).toEqual([expect.stringContaining('place 30')])
    expect(kinds('place-no-text')).toContain('place 30 Ιερός Ναός Αγίου Νικολάου')
    expect(kinds('place-no-english')).toEqual(expect.arrayContaining([expect.stringContaining('place 30'), expect.stringContaining('place 39')]))
    expect(kinds('area-no-intro')).toHaveLength(5)
  })

  it('reports places that share the same Greek text', () => {
    const doubled = gallery.map((g) => (g.cid === 39 ? { ...g, description: 'Ο ναός χτίστηκε το 1910.' } : g))
    const result = buildPlan(categories, doubled, FILES)
    expect(result.gaps).toContainEqual(expect.objectContaining({ kind: 'duplicate-description', subject: 'place 29, place 39' }))
  })

  it('keeps the old ordering and picks the default row as the area panorama', () => {
    expect(plan.photos.filter((p) => p.owner.sourceId === 29).map((p) => p.order)).toEqual([1, 2, 3])
    expect(plan.panels).toEqual({ 14: 3279 })
  })

  it('makes place slugs unique within an area', () => {
    const twin = [...categories, { ...categories.find((c) => c.id === 29)!, id: 87 }]
    const result = buildPlan(twin, [], new Set())
    expect(result.places.filter((p) => p.areaSourceId === 14 && p.titleEl.startsWith('Ναός Κοιμήσεως')).map((p) => p.slug)).toEqual([
      'naos-koimiseos-tis-theotokou',
      'naos-koimiseos-tis-theotokou-2',
    ])
  })
})

describe('readJpegSize', () => {
  // SOI, APP0 (length 4), SOF0 (length 11): precision 8, height 533, width 800
  const jpeg = Uint8Array.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x02, 0x15, 0x03, 0x20, 0x01, 0x01, 0x11, 0x00,
  ])
  it('reads width and height from the frame header', () => {
    expect(readJpegSize(jpeg)).toEqual({ width: 800, height: 533 })
  })
  it('returns null for something that is not a JPEG', () => {
    expect(readJpegSize(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0]))).toBeNull()
    expect(readJpegSize(new Uint8Array())).toBeNull()
  })
})

describe('buildReport', () => {
  it('lists totals and every gap grouped by kind', () => {
    const plan = buildPlan(categories, gallery, FILES)
    const report = buildReport(plan, true)
    expect(report).toContain('Dry run')
    expect(report).toContain('- Areas: 5')
    expect(report).toContain('### missing-file (1)')
    expect(report).toContain('### orphan-category (1)')
  })
})
