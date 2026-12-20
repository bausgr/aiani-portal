import { serializeJsonLd } from '#shared/utils/seo'

export interface PageSeoInput {
  title: string
  description: string
  /** Absolute image address for social previews */
  image?: string | null
  /** English title and body both exist for this page */
  hasEnglish: boolean
  /** Path without the language prefix: '' for the home page, '/aiani', '/aiani/naos' */
  path: string
  noindex?: boolean
  /** schema.org data written into a ld+json script */
  jsonLd?: Record<string, unknown> | null
}

/**
 * Title, description, canonical, Open Graph, hreflang and robots for one page.
 * An English page without English text shows the Greek text, so it is `noindex` and points its canonical at the Greek page.
 */
export function usePageSeo(source: MaybeRefOrGetter<PageSeoInput>): void {
  const { locale, t } = useI18n()
  // Null without a valid SITE_URL outside development: then no absolute URLs are written at all
  const base = useSiteUrl()

  const state = computed(() => {
    const input = toValue(source)
    const url = (lang: string) => `${base}/${lang}${input.path}`
    const fallbackOnly = locale.value === 'en' && !input.hasEnglish
    const links: Array<{ rel: 'canonical'; href: string } | { rel: 'alternate'; hreflang: string; href: string }> = []
    if (base) {
      links.push(
        { rel: 'canonical', href: fallbackOnly ? url('el') : url(locale.value) },
        { rel: 'alternate', hreflang: 'el', href: url('el') },
        { rel: 'alternate', hreflang: 'x-default', href: url('el') },
      )
      if (input.hasEnglish) links.push({ rel: 'alternate', hreflang: 'en', href: url('en') })
    }
    return {
      input,
      pageUrl: base ? url(locale.value) : undefined,
      links,
      noindex: Boolean(input.noindex) || fallbackOnly,
    }
  })

  useHead({
    title: () => state.value.input.title,
    link: () => state.value.links,
    meta: () => [{ name: 'robots', content: state.value.noindex ? 'noindex, follow' : 'index, follow' }],
    script: () =>
      state.value.input.jsonLd
        ? [{ type: 'application/ld+json', innerHTML: serializeJsonLd(state.value.input.jsonLd) }]
        : [],
  })

  useSeoMeta({
    description: () => state.value.input.description,
    ogType: 'website',
    ogTitle: () => state.value.input.title,
    ogDescription: () => state.value.input.description,
    ogUrl: () => state.value.pageUrl,
    ogSiteName: () => t('site.title'),
    ogLocale: () => (locale.value === 'en' ? 'en_GB' : 'el_GR'),
    ogImage: () => state.value.input.image ?? undefined,
    twitterCard: () => (state.value.input.image ? 'summary_large_image' : 'summary'),
  })
}
