import { describe, expect, it } from 'vitest'
import { readTexts } from '../../scripts/migrate/texts'

// photo, area, group, village el, village en, category id, title el, title en, text el, text en
const row = (cid: string, el: string, en: string) => ['1', '5', 'b', 'Λιβαδερό', 'Livadero', cid, 'Τίτλος', 'Title', el, en]

describe('readTexts', () => {
  it('takes the one description all rows of a category share', () => {
    const reading = readTexts([row('80', ' Χτίστηκε το 1965. ', 'Built in 1965.'), row('80', 'Χτίστηκε το 1965.', 'Built in 1965.')])
    expect(reading.byCategory.get(80)).toEqual({ el: 'Χτίστηκε το 1965.', en: 'Built in 1965.' })
    expect(reading.conflicts).toEqual([])
    expect(reading.missing).toEqual([])
  })

  it('keeps the English text null when only Greek exists', () => {
    expect(readTexts([row('81', 'Κείμενο', '')]).byCategory.get(81)).toEqual({ el: 'Κείμενο', en: null })
  })

  it('reports categories whose rows differ, and uses none of their texts', () => {
    const reading = readTexts([row('55', 'Α', 'A'), row('55', 'Β', 'B')])
    expect(reading.conflicts).toEqual([55])
    expect(reading.byCategory.has(55)).toBe(false)
  })

  it('reports categories without any Greek description, even when another row has text', () => {
    const reading = readTexts([row('17', '', ''), row('17', '  ', ''), row('18', 'Κείμενο', 'Text')])
    expect(reading.missing).toEqual([17])
    expect(reading.byCategory.has(17)).toBe(false)
    expect(reading.byCategory.has(18)).toBe(true)
  })

  it('ignores rows without a numeric category id', () => {
    const reading = readTexts([row('', 'Κείμενο', 'Text'), row('abc', 'Κείμενο', 'Text')])
    expect(reading.byCategory.size).toBe(0)
    expect(reading.missing).toEqual([])
  })
})
