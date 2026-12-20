<script setup lang="ts">
const { t, locale } = useI18n()
const switchLocalePath = useSwitchLocalePath()

// The module only prefixes paths of routes that already exist, so build localised paths directly.
const localePath = (path: string) => `/${locale.value}${path === '/' ? '' : path}`

useHead({ htmlAttrs: { lang: () => locale.value } })
const route = useRoute()
// Read once in setup; null without a valid SITE_URL (outside development), then the e-mail gets the path only
const siteBase = useSiteUrl()

const { data } = await useFetch('/api/areas', { query: { lang: locale }, key: 'nav-areas', watch: [locale] })

const navItems = computed(() =>
  (data.value?.areas ?? []).map((area) => ({
    slug: area.slug,
    name: area.name,
    to: localePath(`/${area.slug}`),
  })),
)

// /el/aiani/... -> "aiani"
const activeSlug = computed(() => route.path.split('/')[2] || null)

const toolbarProps = computed(() => ({
  lang: locale.value,
  title: t('site.title'),
  url: `${siteBase ?? ''}${route.fullPath}`,
  searchPath: localePath('/search'),
  switchPath: switchLocalePath(locale.value === 'el' ? 'en' : 'el'),
  labels: {
    search: t('toolbar.search'),
    searchPlaceholder: t('toolbar.searchPlaceholder'),
    print: t('toolbar.print'),
    mail: t('toolbar.mail'),
    switchLang: t('toolbar.switchLang'),
  },
}))
</script>

<template>
  <div class="min-h-screen">
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3"
      data-print-hide
    >
      {{ t('site.skip') }}
    </a>
    <SiteHeader :home-path="localePath('/')" :title="t('site.title')">
      <template #toolbar>
        <SiteToolbar v-bind="toolbarProps" />
      </template>
      <AreaNav :items="navItems" :active-slug="activeSlug" :label="t('nav.areas')" />
    </SiteHeader>
    <main id="main" class="mx-auto max-w-6xl px-4 pb-16 focus:outline-none" tabindex="-1">
      <slot />
    </main>
    <SiteFooter :text="t('footer.rights')" />
  </div>
</template>
