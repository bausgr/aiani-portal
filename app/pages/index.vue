<script setup lang="ts">
import { summarize } from '#shared/utils/seo'
import type { PanoramaItem } from '~/components/HomePanorama.vue'
import type { Stat } from '~/components/StatsRow.vue'
import type { ThemeTile } from '~/components/ThemeTiles.vue'

const { t, locale } = useI18n()
const { data } = await useFetch('/api/home', { query: { lang: locale }, key: 'home', watch: [locale] })

const prefix = computed(() => `/${locale.value}`)
const texts = computed(() => data.value?.texts ?? {})

const title = computed(() => texts.value['home.title'] || t('site.title'))

const panoramaItems = computed<PanoramaItem[]>(() =>
  (data.value?.areas ?? []).map((area, index) => ({
    slug: area.slug,
    name: area.name,
    to: `${prefix.value}/${area.slug}`,
    photo: area.panelPhoto,
    caption: t('home.places', area.placeCount),
    intro: index === 0 ? area.intro : '',
  })),
)

const stats = computed<Stat[]>(() => [
  { label: texts.value['home.stat1.label'] ?? '', value: texts.value['home.stat1.value'] ?? '' },
  { label: texts.value['home.stat2.label'] ?? '', value: texts.value['home.stat2.value'] ?? '' },
  { label: t('home.stats.places'), value: String(data.value?.counts.places ?? 0) },
  { label: t('home.stats.photos'), value: String(data.value?.counts.photos ?? 0) },
])

const tiles = computed<ThemeTile[]>(() => {
  const first = data.value?.areas[0]?.slug
  const to = (section: string) => (first ? `${prefix.value}/${first}?section=${section}` : prefix.value)
  return [
    {
      key: 'SIGHTSEEING',
      label: t('home.sightseeing.label'),
      title: t('home.sightseeing.title'),
      to: to('SIGHTSEEING'),
      photo: data.value?.themes.SIGHTSEEING ?? null,
    },
    {
      key: 'ENVIRONMENT',
      label: t('home.environment.label'),
      title: t('home.environment.title'),
      to: to('ENVIRONMENT'),
      photo: data.value?.themes.ENVIRONMENT ?? null,
    },
  ]
})

usePageSeo(() => ({
  title: `${title.value} – ${t('site.tagline')}`,
  description: summarize(texts.value['home.intro'] || t('site.tagline')),
  image: data.value?.areas[0]?.panelPhoto?.url,
  hasEnglish: true,
  path: '',
}))
</script>

<template>
  <div>
    <HomePanorama
      :items="panoramaItems"
      :label="t('home.panoramaLabel')"
      :explore-label="t('home.explore')"
      :featured-label="t('home.featured')"
      :no-photo-label="t('place.noPhotos')"
    />

    <section class="mt-14 grid items-start gap-10 md:grid-cols-5">
      <div class="md:col-span-3">
        <p class="text-xs font-semibold uppercase tracking-[.18em] text-rust">{{ t('site.tagline') }}</p>
        <h1 class="mt-2 font-serif text-3xl font-semibold leading-tight sm:text-4xl">{{ title }}</h1>
        <p v-if="texts['home.intro']" class="mt-5 text-lg leading-relaxed text-stone-700">{{ texts['home.intro'] }}</p>
      </div>
      <div class="md:col-span-2">
        <StatsRow :stats="stats" />
      </div>
    </section>

    <ThemeTiles :tiles="tiles" :label="t('home.themesLabel')" :no-photo-label="t('place.noPhotos')" />
  </div>
</template>
