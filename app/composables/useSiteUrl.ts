import { resolveSiteUrl } from '#shared/utils/seo'

/** Public site address from SITE_URL (https); null when it is missing outside development. Call it in setup. */
export function useSiteUrl(): string | null {
  const configured = useRuntimeConfig().public.siteUrl
  return resolveSiteUrl(typeof configured === 'string' ? configured : '', useRequestURL().origin, import.meta.dev)
}
