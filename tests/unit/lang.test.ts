import { describe, expect, it } from 'vitest'
import { hasEnglish, pick } from '../../shared/utils/lang'

describe('pick', () => {
  it('falls back to Greek when the English value is empty, blank or missing', () => {
    expect(pick('Γεια', '', 'en')).toBe('Γεια')
    expect(pick('Γεια', '   ', 'en')).toBe('Γεια')
    expect(pick('Γεια', null, 'en')).toBe('Γεια')
    expect(pick('Γεια', undefined, 'en')).toBe('Γεια')
  })

  it('uses English when present and Greek for the el language', () => {
    expect(pick('Γεια', 'Hello', 'en')).toBe('Hello')
    expect(pick('Γεια', 'Hello', 'el')).toBe('Γεια')
  })
})

describe('hasEnglish', () => {
  it('needs both an English title and an English body', () => {
    expect(hasEnglish({ titleEn: 'a', bodyEn: 'b' })).toBe(true)
    expect(hasEnglish({ titleEn: 'a', bodyEn: '' })).toBe(false)
    expect(hasEnglish({ titleEn: '  ', bodyEn: 'b' })).toBe(false)
    expect(hasEnglish({ titleEn: null, bodyEn: undefined })).toBe(false)
  })
})
