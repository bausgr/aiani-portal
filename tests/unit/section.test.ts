import { describe, expect, it } from 'vitest'
import { parseSection, sectionQuery } from '../../shared/utils/section'

describe('parseSection', () => {
  it('accepts the two real sections', () => {
    expect(parseSection('SIGHTSEEING')).toBe('SIGHTSEEING')
    expect(parseSection('ENVIRONMENT')).toBe('ENVIRONMENT')
  })

  it('falls back to ALL for anything else', () => {
    for (const value of [undefined, null, '', 'sightseeing', 'ALL', 'nope', ['ENVIRONMENT'], ['ENVIRONMENT', 'SIGHTSEEING'], 5]) {
      expect(parseSection(value)).toBe('ALL')
    }
  })
})

describe('sectionQuery', () => {
  it('sets the section and keeps every other parameter', () => {
    expect(sectionQuery({ utm: 'x', section: 'SIGHTSEEING' }, 'ENVIRONMENT')).toEqual({ utm: 'x', section: 'ENVIRONMENT' })
  })

  it('removes the section for ALL and keeps the rest', () => {
    expect(sectionQuery({ utm: 'x', section: 'ENVIRONMENT' }, 'ALL')).toEqual({ utm: 'x' })
    expect(sectionQuery({ section: 'ENVIRONMENT' }, 'ALL')).toEqual({})
  })

  it('does not change the object it was given', () => {
    const query = { section: 'ENVIRONMENT' }
    sectionQuery(query, 'ALL')
    expect(query).toEqual({ section: 'ENVIRONMENT' })
  })
})
