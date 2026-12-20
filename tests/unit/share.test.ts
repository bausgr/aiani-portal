import { describe, expect, it } from 'vitest'
import { mailtoHref } from '../../shared/utils/share'

describe('mailtoHref', () => {
  it('puts the title in the subject and the title plus URL in the body, encoded', () => {
    expect(mailtoHref('A & B', 'https://x.gr/el/a')).toBe(
      'mailto:?subject=A%20%26%20B&body=A%20%26%20B%0Ahttps%3A%2F%2Fx.gr%2Fel%2Fa',
    )
  })

  it('encodes Greek titles', () => {
    const href = mailtoHref('Αιανή', 'https://x.gr/el')
    expect(href.startsWith('mailto:?subject=')).toBe(true)
    expect(decodeURIComponent(href.split('&body=')[1]!)).toBe('Αιανή\nhttps://x.gr/el')
  })
})
