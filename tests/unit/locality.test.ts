import { describe, expect, it } from 'vitest'
import { localityQuery, parseLocality } from '../../shared/utils/locality'

describe('parseLocality', () => {
  it('returns the trimmed value', () => {
    expect(parseLocality(' Χρώμιο ')).toBe('Χρώμιο')
  })

  it('takes the first of repeated values', () => {
    expect(parseLocality(['Ροδιανή', 'Χρώμιο'])).toBe('Ροδιανή')
  })

  it('means "all" for anything blank or not text', () => {
    for (const value of [undefined, null, '', '   ', [], 5, {}]) expect(parseLocality(value)).toBeNull()
  })

  it('cuts absurdly long values', () => {
    expect(parseLocality('x'.repeat(500))).toHaveLength(100)
  })
})

describe('localityQuery', () => {
  it('sets the settlement and keeps every other parameter', () => {
    expect(localityQuery({ section: 'ENVIRONMENT', locality: 'Αιανή' }, 'Χρώμιο')).toEqual({ section: 'ENVIRONMENT', locality: 'Χρώμιο' })
  })

  it('removes the parameter for "all"', () => {
    expect(localityQuery({ section: 'ENVIRONMENT', locality: 'Αιανή' }, null)).toEqual({ section: 'ENVIRONMENT' })
  })
})
