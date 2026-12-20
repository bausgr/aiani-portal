import { hasEnglish } from './lang'
import type { Lang } from './lang'

const DESCRIPTION_MAX = 160

/** One-line page description: whitespace collapsed, cut at a word boundary with an ellipsis. */
export function summarize(text: string, max = DESCRIPTION_MAX): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`
}

/** Site URL without a trailing slash. */
export function cleanSiteUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

/**
 * The address used in canonical links, sitemap and robots.txt. A configured SITE_URL must be https with no path.
 * Without a valid one, only development may fall back to the request origin: in production that origin comes
 * from the Host header, which a visitor can influence, so the result is null and callers leave absolute URLs out.
 */
export function resolveSiteUrl(configured: string, requestOrigin: string, allowRequestOrigin: boolean): string | null {
  const value = cleanSiteUrl(configured)
  if (/^https:\/\/[^/\s?#]+$/i.test(value)) return value
  return allowRequestOrigin ? cleanSiteUrl(requestOrigin) : null
}

export interface AttractionInput {
  name: string
  description: string
  url?: string | null
  image?: string | null
  lat?: number | null
  lng?: number | null
}

/** schema.org TouristAttraction. `image` and `geo` appear only when there is real data for them. */
export function buildAttractionJsonLd(input: AttractionInput): Record<string, unknown> {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'TouristAttraction',
    name: input.name,
    description: input.description,
  }
  if (input.url) data.url = input.url
  if (input.image) data.image = input.image
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    data.geo = { '@type': 'GeoCoordinates', latitude: input.lat, longitude: input.lng }
  }
  return data
}

/** JSON for a <script type="application/ld+json"> tag: `<` is escaped so text can never close the tag. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export interface SitemapPage {
  /** Path without the language prefix: '' (home), '/aiani' or '/aiani/naos' */
  path: string
  hasEnglish: boolean
}

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Greek URL for every page; English URL (and the alternate links) only when English text exists. */
export function buildSitemapXml(siteUrl: string, pages: SitemapPage[]): string {
  const base = cleanSiteUrl(siteUrl)
  const loc = (lang: Lang, path: string) => escapeXml(`${base}/${lang}${path}`)
  const entries: string[] = []
  for (const page of pages) {
    const alternates = page.hasEnglish
      ? [
          `<xhtml:link rel="alternate" hreflang="el" href="${loc('el', page.path)}"/>`,
          `<xhtml:link rel="alternate" hreflang="en" href="${loc('en', page.path)}"/>`,
        ]
      : []
    const langs: Lang[] = page.hasEnglish ? ['el', 'en'] : ['el']
    for (const lang of langs) {
      entries.push(`<url><loc>${loc(lang, page.path)}</loc>${alternates.join('')}</url>`)
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`
}

/** Admin lives at /admin and, because pages are language-prefixed, possibly at /el/admin and /en/admin. */
export function buildRobotsTxt(siteUrl: string | null): string {
  const rules = 'User-agent: *\nDisallow: /admin\nDisallow: /el/admin\nDisallow: /en/admin\nDisallow: /api\n'
  return siteUrl ? `${rules}\nSitemap: ${cleanSiteUrl(siteUrl)}/sitemap.xml\n` : rules
}

/** Area counts as translated when its English name and intro both exist (same rule as places). */
export function areaHasEnglish(area: { nameEn?: string | null; introEn?: string | null }): boolean {
  return hasEnglish({ titleEn: area.nameEn, bodyEn: area.introEn })
}
