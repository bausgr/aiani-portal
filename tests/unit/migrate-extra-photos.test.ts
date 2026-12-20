import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseInserts } from '../../scripts/migrate/parse-sql'
import { buildPlan, EXTRA_AREA_PHOTOS } from '../../scripts/migrate/plan'

const categories = parseInserts(readFileSync('tests/fixtures/jos_categories.sample.sql', 'utf8'), 'jos_categories')
const gallery = parseInserts(readFileSync('tests/fixtures/jos_easygallery.sample.sql', 'utf8'), 'jos_easygallery')
const wanted = EXTRA_AREA_PHOTOS[17]!

describe('hand-picked photos of Καμβούνια', () => {
  it('lists 22 distinct files', () => {
    expect(wanted).toHaveLength(22)
    expect(new Set(wanted).size).toBe(22)
  })

  it('attaches them to the area in order, the first one as its panorama', () => {
    const plan = buildPlan(categories, gallery, new Set(wanted), new Set(), EXTRA_AREA_PHOTOS)
    const extra = plan.photos.filter((p) => p.owner.kind === 'area' && p.owner.sourceId === 17)
    expect(extra.map((p) => p.file)).toEqual([...wanted])
    expect(extra.map((p) => p.order)).toEqual(extra.map((_, i) => i + 1))
    expect(plan.panels[17]).toBe(3047)
    expect(extra[0]!.altEl).toBe('Καμβούνια')
  })

  it('does not report them as unlinked files, and reports one that is missing', () => {
    const files = new Set(wanted.filter((f) => f !== '3050.jpg'))
    const plan = buildPlan(categories, gallery, files, new Set(), EXTRA_AREA_PHOTOS)
    expect(plan.gaps.filter((g) => g.kind === 'unlinked-file' && wanted.some((f) => g.subject.includes(f)))).toEqual([])
    expect(plan.gaps.some((g) => g.kind === 'missing-file' && g.detail.includes('3050.jpg'))).toBe(true)
    expect(plan.photos.filter((p) => p.owner.sourceId === 17 && p.owner.kind === 'area')).toHaveLength(21)
  })

  it('skips an unreadable file and says so', () => {
    const plan = buildPlan(categories, gallery, new Set(wanted), new Set(['3047.jpg']), EXTRA_AREA_PHOTOS)
    expect(plan.gaps.some((g) => g.kind === 'unreadable-file' && g.detail.includes('3047.jpg'))).toBe(true)
    expect(plan.panels[17]).toBe(3048)
  })
})
