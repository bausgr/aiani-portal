import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RowId } from '../../server/validators/content'
import { assertSafeTarget, blobPath, newRowId, parseArgs, scanPhotos } from '../../scripts/migrate/run'
import { buildPlan } from '../../scripts/migrate/plan'
import { parseInserts } from '../../scripts/migrate/parse-sql'

// SOI, APP0, SOF0: 800 x 533
const JPEG = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
  0xff, 0xc0, 0x00, 0x0b, 0x08, 0x02, 0x15, 0x03, 0x20, 0x01, 0x01, 0x11, 0x00,
])

describe('parseArgs', () => {
  it('reads the three folders and the flags', () => {
    expect(parseArgs(['a.sql', 'one', 'two', '--dry-run', '--report', 'r.md'])).toEqual({
      dumpFile: 'a.sql', photosDir: 'one', fallbackDir: 'two', dryRun: true, iAmSure: false, reportFile: 'r.md',
    })
    expect(parseArgs(['a.sql', 'one', 'two', '--i-am-sure'])).toMatchObject({ dryRun: false, iAmSure: true, reportFile: 'migration-report.md' })
  })

  it('returns a message instead of options when the arguments are wrong', () => {
    expect(parseArgs(['a.sql', 'one'])).toMatch(/Usage/)
    expect(parseArgs(['a.sql', 'one', 'two', '--nope'])).toMatch(/Unknown option/)
    expect(parseArgs(['a.sql', 'one', 'two', '--report'])).toMatch(/--report/)
  })
})

describe('assertSafeTarget', () => {
  it('refuses an address containing "production" unless confirmed', () => {
    expect(() => assertSafeTarget('postgres://u@host/aiani-production', false)).toThrow(/--i-am-sure/)
    expect(() => assertSafeTarget('postgres://u@HOST/Production', false)).toThrow()
    expect(() => assertSafeTarget('postgres://u@host/aiani-production', true)).not.toThrow()
    expect(() => assertSafeTarget('postgres://u@host/aiani-preview', false)).not.toThrow()
  })

  it('does not put the address in its message', () => {
    try {
      assertSafeTarget('postgres://user:secret@host/production', false)
    } catch (error) {
      expect((error as Error).message).not.toContain('secret')
    }
  })
})

describe('newRowId', () => {
  it('makes ids the admin API accepts, and no two alike', () => {
    const ids = Array.from({ length: 500 }, () => newRowId())
    expect(ids.every((id) => RowId.safeParse(id).success)).toBe(true)
    expect(new Set(ids).size).toBe(500)
  })
})

describe('blobPath', () => {
  it('stays under photos/ with a safe lower-case name', () => {
    expect(blobPath('3279.JPG')).toBe('photos/3279.jpg')
    expect(blobPath('my photo (1).jpg')).toBe('photos/my-photo-1-.jpg')
    expect(blobPath('.jpg')).toBe('photos/p.jpg')
  })
})

describe('scanPhotos', () => {
  let root: string
  let first: string
  let second: string

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'aiani-scan-'))
    first = join(root, 'first')
    second = join(root, 'second')
    mkdirSync(first)
    mkdirSync(second)
    writeFileSync(join(first, '1.JPG'), JPEG)
    writeFileSync(join(first, 'broken.jpg'), 'not an image')
    writeFileSync(join(first, '.DS_Store'), 'x')
    // Same name in other case, and a readable copy of the broken file
    writeFileSync(join(second, '1.jpg'), JPEG)
    writeFileSync(join(second, 'broken.jpg'), JPEG)
    writeFileSync(join(second, '2.jpg'), JPEG)
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it('lists each name once, keeping the spelling of the first folder', () => {
    const scan = scanPhotos([first, second])
    expect([...scan.names].sort()).toEqual(['.DS_Store', '1.JPG', '2.jpg', 'broken.jpg'])
  })

  it('reads sizes and finds a photo by name in any case', () => {
    const scan = scanPhotos([first, second])
    expect(scan.get('1.jpg')).toMatchObject({ width: 800, height: 533 })
    expect(scan.get('2.JPG')).toMatchObject({ width: 800, height: 533 })
    expect(scan.get('missing.jpg')).toBeUndefined()
  })

  it('uses the readable copy from the fallback folder when the first one is broken', () => {
    const scan = scanPhotos([first, second])
    expect(scan.unreadable.size).toBe(0)
    expect(scan.get('broken.jpg')).toBeDefined()
  })

  it('reports a file that is unreadable everywhere, and the plan skips its rows', () => {
    const scan = scanPhotos([first])
    expect([...scan.unreadable]).toEqual(['broken.jpg'])
    expect(scan.get('broken.jpg')).toBeUndefined()

    const categories = parseInserts(readFileSync('tests/fixtures/jos_categories.sample.sql', 'utf8'), 'jos_categories')
    const gallery = parseInserts(readFileSync('tests/fixtures/jos_easygallery.sample.sql', 'utf8'), 'jos_easygallery')
    // Place 39's only photo (2950.jpg) is unreadable: it is reported as such and the place counts as having no photo
    const plan = buildPlan(categories, gallery, new Set(['2950.jpg']), new Set(['2950.jpg']))
    expect(plan.gaps).toContainEqual(expect.objectContaining({ kind: 'unreadable-file', subject: expect.stringContaining('2950') }))
    expect(plan.gaps.filter((g) => g.kind === 'place-no-photo').map((g) => g.subject)).toContainEqual(expect.stringContaining('place 39'))
    expect(plan.gaps.some((g) => g.kind === 'missing-file' && g.subject.includes('2950'))).toBe(false)
    expect(plan.photos.some((p) => p.sourceId === 2950)).toBe(false)
  })

  it('does not call a file unlinked when the folders spell its name differently', () => {
    const categories = parseInserts(readFileSync('tests/fixtures/jos_categories.sample.sql', 'utf8'), 'jos_categories')
    const gallery = parseInserts(readFileSync('tests/fixtures/jos_easygallery.sample.sql', 'utf8'), 'jos_easygallery')
    const plan = buildPlan(categories, gallery, new Set(['2938.JPG', '2938.jpg']))
    expect(plan.gaps.filter((g) => g.kind === 'unlinked-file')).toEqual([])
  })
})
