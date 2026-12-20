import { describe, expect, it } from 'vitest'
import {
  areaHasEnglish,
  buildAttractionJsonLd,
  buildRobotsTxt,
  buildSitemapXml,
  resolveSiteUrl,
  serializeJsonLd,
  summarize,
} from '../../shared/utils/seo'

describe('buildAttractionJsonLd', () => {
  const base = { name: 'Ναός', description: 'Περιγραφή', url: 'https://x.gr/el/aiani/naos' }

  it('leaves out url when there is no trusted site address', () => {
    expect(buildAttractionJsonLd({ ...base, url: null })).not.toHaveProperty('url')
  })

  it('has no geo without coordinates and no image without photos', () => {
    const data = buildAttractionJsonLd({ ...base, image: null, lat: null, lng: null })
    expect(data['@type']).toBe('TouristAttraction')
    expect(data).not.toHaveProperty('geo')
    expect(data).not.toHaveProperty('image')
  })

  it('needs both coordinates for geo, and keeps a 0 coordinate', () => {
    expect(buildAttractionJsonLd({ ...base, lat: 40.1, lng: null })).not.toHaveProperty('geo')
    expect(buildAttractionJsonLd({ ...base, lat: 0, lng: 0 })).toHaveProperty('geo')
  })

  it('adds image and geo when present', () => {
    const data = buildAttractionJsonLd({ ...base, image: 'https://b.example/a.jpg', lat: 40.1, lng: 22.2 })
    expect(data.image).toBe('https://b.example/a.jpg')
    expect(data.geo).toEqual({ '@type': 'GeoCoordinates', latitude: 40.1, longitude: 22.2 })
  })

  it('escapes < so text cannot close the script tag', () => {
    const json = serializeJsonLd(buildAttractionJsonLd({ ...base, name: '</script><b>' }))
    expect(json).not.toContain('<')
    expect(JSON.parse(json).name).toBe('</script><b>')
  })
})

describe('buildSitemapXml', () => {
  it('lists English URLs only for pages with English text', () => {
    const xml = buildSitemapXml('https://x.gr/', [
      { path: '', hasEnglish: true },
      { path: '/aiani/a', hasEnglish: false },
    ])
    expect(xml).toContain('<loc>https://x.gr/el</loc>')
    expect(xml).toContain('<loc>https://x.gr/en</loc>')
    expect(xml).toContain('<loc>https://x.gr/el/aiani/a</loc>')
    expect(xml).not.toContain('https://x.gr/en/aiani/a')
  })
})

describe('buildRobotsTxt', () => {
  it('blocks admin (also under a language prefix) and api and points to the sitemap', () => {
    const txt = buildRobotsTxt('https://x.gr/')
    expect(txt).toContain('Disallow: /admin')
    expect(txt).toContain('Disallow: /el/admin')
    expect(txt).toContain('Disallow: /en/admin')
    expect(txt).toContain('Disallow: /api')
    expect(txt).toContain('Sitemap: https://x.gr/sitemap.xml')
  })

  it('leaves the Sitemap line out without a site address', () => {
    expect(buildRobotsTxt(null)).not.toContain('Sitemap')
  })
})

describe('resolveSiteUrl', () => {
  it('uses a valid https SITE_URL and trims the trailing slash', () => {
    expect(resolveSiteUrl('https://x.gr/', 'http://evil.test', false)).toBe('https://x.gr')
  })

  it('never trusts the request origin outside development', () => {
    expect(resolveSiteUrl('', 'http://evil.test', false)).toBeNull()
    expect(resolveSiteUrl('http://x.gr', 'http://evil.test', false)).toBeNull()
    expect(resolveSiteUrl('https://x.gr/path', 'http://evil.test', false)).toBeNull()
  })

  it('falls back to the request origin in development only', () => {
    expect(resolveSiteUrl('', 'http://localhost:3000', true)).toBe('http://localhost:3000')
  })
})

describe('summarize', () => {
  it('collapses whitespace and cuts long text at a word with an ellipsis', () => {
    expect(summarize('a  b\n\nc')).toBe('a b c')
    const out = summarize('λέξη '.repeat(100), 50)
    expect(out.length).toBeLessThanOrEqual(50)
    expect(out.endsWith('…')).toBe(true)
  })
})

describe('areaHasEnglish', () => {
  it('needs both name and intro', () => {
    expect(areaHasEnglish({ nameEn: 'Aiani', introEn: '' })).toBe(false)
    expect(areaHasEnglish({ nameEn: 'Aiani', introEn: 'Text' })).toBe(true)
  })
})
