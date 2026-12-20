import { getRequestURL } from 'h3'
import type { H3Event } from 'h3'
import { resolveSiteUrl } from '../../shared/utils/seo'

/** Public site address from SITE_URL (https). Only in development does it fall back to the request origin; otherwise null. */
export function getSiteUrl(event: H3Event): string | null {
  const configured = useRuntimeConfig(event).public.siteUrl
  return resolveSiteUrl(typeof configured === 'string' ? configured : '', getRequestURL(event).origin, import.meta.dev)
}
