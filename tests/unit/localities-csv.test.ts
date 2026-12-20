import { describe, expect, it } from 'vitest'
import { onlyMultiSettlementAreas, parseCsv, readLocalities } from '../../scripts/migrate/localities'

const row = (el: string, en: string, cid: number) => ['1', '1', 'a', el, en, String(cid), 'name', 'name', 'd', 'd']

describe('parseCsv', () => {
  it('handles a BOM, quotes, doubled quotes, commas and line breaks inside fields', () => {
    const text = '\uFEFFa,"b, c","say ""hi""","line1\nline2"\r\nd,e,f,g\r\n'
    expect(parseCsv(text)).toEqual([
      ['a', 'b, c', 'say "hi"', 'line1\nline2'],
      ['d', 'e', 'f', 'g'],
    ])
  })

  it('drops blank lines and keeps a last row without a final newline', () => {
    expect(parseCsv('a,b\n\nc,d')).toEqual([['a', 'b'], ['c', 'd']])
  })
})

describe('readLocalities', () => {
  it('maps each category to its settlement', () => {
    const reading = readLocalities([row(' Χρώμιο ', 'Chromio', 29), row('Χρώμιο', 'Chromio', 29), row('Αιανή', '', 30)])
    expect(reading.byCategory.get(29)).toEqual({ el: 'Χρώμιο', en: 'Chromio' })
    expect(reading.byCategory.get(30)).toEqual({ el: 'Αιανή', en: null })
    expect(reading.conflicts).toEqual([])
  })

  it('skips a category whose rows disagree and ignores rows without a usable id or settlement', () => {
    const reading = readLocalities([row('Χρώμιο', 'Chromio', 29), row('Ροδιανή', 'Rodiani', 29), row('', '', 31), row('Αιανή', 'Eani', Number.NaN)])
    expect(reading.byCategory.size).toBe(0)
    expect(reading.conflicts).toEqual([29])
  })
})

describe('onlyMultiSettlementAreas', () => {
  const places = [
    { sourceId: 29, areaSourceId: 14 },
    { sourceId: 30, areaSourceId: 14 },
    { sourceId: 40, areaSourceId: 15 },
    { sourceId: 41, areaSourceId: 15 },
  ]

  it('keeps areas with two or more settlements and drops areas where it is only the area itself', () => {
    const byCategory = new Map([
      [29, { el: 'Χρώμιο', en: 'Chromio' }],
      [30, { el: 'Αιανή', en: null }],
      [40, { el: 'Σέρβια', en: 'Servia' }],
      [41, { el: 'Σέρβια', en: 'Servia' }],
    ])
    expect([...onlyMultiSettlementAreas(places, byCategory).keys()]).toEqual([29, 30])
  })
})
