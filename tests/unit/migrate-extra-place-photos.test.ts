import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseInserts } from '../../scripts/migrate/parse-sql'
import { buildPlan, EXTRA_PLACE_PHOTOS } from '../../scripts/migrate/plan'

const categories = parseInserts(readFileSync('tests/fixtures/jos_categories.sample.sql', 'utf8'), 'jos_categories')
const gallery = parseInserts(readFileSync('tests/fixtures/jos_easygallery.sample.sql', 'utf8'), 'jos_easygallery')

describe('hand-matched photos of places', () => {
  it('lists 18 distinct files, none twice across places', () => {
    const all = Object.values(EXTRA_PLACE_PHOTOS).flat()
    expect(all).toHaveLength(18)
    expect(new Set(all).size).toBe(18)
  })

  it('adds them to a place after its own photos, in order, with the place title as alt text', () => {
    const extra = { 39: ['9001.jpg', '9002.jpg'] }
    const files = new Set(['9001.jpg', '9002.jpg'])
    const plain = buildPlan(categories, gallery, files)
    const plan = buildPlan(categories, gallery, files, new Set(), {}, extra)
    const own = plain.photos.filter((p) => p.owner.kind === 'place' && p.owner.sourceId === 39)
    const added = plan.photos.filter((p) => p.owner.kind === 'place' && p.owner.sourceId === 39 && p.file.startsWith('900'))
    expect(added.map((p) => p.file)).toEqual(['9001.jpg', '9002.jpg'])
    const lastOrder = own.reduce((max, p) => Math.max(max, p.order), 0)
    expect(added.map((p) => p.order)).toEqual([lastOrder + 1, lastOrder + 2])
    expect(added[0]!.altEl).toBe(plan.places.find((p) => p.sourceId === 39)!.titleEl)
    expect(plan.gaps.some((g) => g.kind === 'unlinked-file' && g.subject.includes('9001'))).toBe(false)
  })

  it('reports a missing or unreadable file and skips it', () => {
    const extra = { 39: ['9001.jpg', '9002.jpg'] }
    const plan = buildPlan(categories, gallery, new Set(['9002.jpg']), new Set(['9002.jpg']), {}, extra)
    expect(plan.gaps.some((g) => g.kind === 'missing-file' && g.detail.includes('9001.jpg'))).toBe(true)
    expect(plan.gaps.some((g) => g.kind === 'unreadable-file' && g.detail.includes('9002.jpg'))).toBe(true)
    expect(plan.photos.some((p) => p.file.startsWith('900'))).toBe(false)
  })

  it('stops a place without photos from being reported as photoless once it gets one', () => {
    const extra = { 30: ['9001.jpg'] }
    const plan = buildPlan(categories, gallery, new Set(['9001.jpg']), new Set(), {}, extra)
    expect(plan.gaps.some((g) => g.kind === 'place-no-photo' && g.subject.startsWith('place 30 '))).toBe(false)
  })
})
