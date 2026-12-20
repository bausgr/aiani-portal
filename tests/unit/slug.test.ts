import { describe, expect, it } from 'vitest'
import { slugify } from '../../shared/utils/slug'

describe('slugify', () => {
  it('transliterates Greek to Latin (ELOT 743 style)', () => {
    expect(slugify('Ναός Αγίου Δημητρίου')).toBe('naos-agiou-dimitriou')
    expect(slugify('Σέρβια')).toBe('servia')
    expect(slugify('Μουσείο Μακεδονικού Αγώνα')).toBe('mouseio-makedonikou-agona')
    expect(slugify('Πλατανόδασος «Γιαννούκα Βρύση»')).toBe('platanodasos-giannouka-vrysi')
  })

  it('is case- and accent-insensitive and handles capitals', () => {
    expect(slugify('ΑΙΑΝΗ')).toBe('aiani')
    expect(slugify('Αιανή')).toBe('aiani')
  })

  it('keeps Latin text and digits, collapses separators and trims', () => {
    expect(slugify('  Aiani -- Park 2!  ')).toBe('aiani-park-2')
  })

  it('returns an empty string when nothing usable remains', () => {
    expect(slugify('«»')).toBe('')
  })
})
