import { describe, expect, it } from 'vitest'
import { buildSearchText, normalizeSearch } from '../../shared/utils/search'

describe('normalizeSearch', () => {
  it('ignores case and accents', () => {
    expect(normalizeSearch('ΣΕΡΒΊΩΝ')).toBe(normalizeSearch('σερβιων'))
    expect(normalizeSearch('Αιανή')).toBe('αιανη')
  })

  it('treats final sigma like sigma', () => {
    expect(normalizeSearch('Σερβίους')).toBe(normalizeSearch('ΣΕΡΒΙΟΥΣ'))
    expect(normalizeSearch('ς')).toBe('σ')
  })

  it('collapses whitespace and trims', () => {
    expect(normalizeSearch('  Ναός   Αγίου \n Νικολάου ')).toBe('ναοσ αγιου νικολαου')
  })
})

describe('buildSearchText', () => {
  it('joins normalised non-empty parts and skips null, undefined and blanks', () => {
    expect(buildSearchText(['Ναός', null, undefined, '  ', 'Temple'])).toBe('ναοσ temple')
  })
})
