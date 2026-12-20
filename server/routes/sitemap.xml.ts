import { buildSitemapXml } from '../../shared/utils/seo'
import { listSitemapPages } from '../services/seo'
import { getSiteUrl } from '../utils/site-url'

export default defineEventHandler(async (event) => {
  const siteUrl = getSiteUrl(event)
  // A sitemap needs absolute URLs; without a valid SITE_URL there is nothing trustworthy to publish
  if (!siteUrl) throw createError({ statusCode: 503, statusMessage: 'SITE_URL is not configured' })
  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'public, max-age=0, s-maxage=3600')
  return buildSitemapXml(siteUrl, await listSitemapPages())
})
