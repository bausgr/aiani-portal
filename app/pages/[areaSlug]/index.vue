<script setup lang="ts">
import { parseSection, sectionQuery, type SectionFilter } from '#shared/utils/section'
import { localityQuery, parseLocality } from '#shared/utils/locality'
import { summarize } from '#shared/utils/seo'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

const areaSlug = computed(() => String(route.params.areaSlug))
const { data, error } = await useFetch(() => `/api/areas/${areaSlug.value}`, {
  query: { lang: locale },
  watch: [locale],
})
if (!data.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage ?? 'Not found',
    fatal: true,
  })
}

const area = computed(() => data.value!.area)
const prefix = computed(() => `/${locale.value}`)

// The chosen section lives in the address (?section=...) so a filtered view can be shared
const section = computed<SectionFilter>({
  get: () => parseSection(route.query.section),
  set: (value) => {
    router.replace({ query: sectionQuery(route.query, value) })
  },
})

// The chosen settlement lives in the address too (?locality=...); a value this area does not have shows everything
const locality = computed<string | null>({
  get: () => {
    const wanted = parseLocality(route.query.locality)
    return wanted && area.value.localities.some((l) => l.key === wanted) ? wanted : null
  },
  set: (value) => {
    router.replace({ query: localityQuery(route.query, value) })
  },
})

// The count on each settlement button follows the chosen section, so it matches the cards shown
const localityOptions = computed(() =>
  area.value.localities.map((l) => ({
    ...l,
    count: area.value.places.filter((p) => p.localityKey === l.key && (section.value === 'ALL' || p.section === section.value)).length,
  })),
)

const intro = computed(() => area.value.intro.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean))

usePageSeo(() => ({
  title: `${area.value.name} | ${t('site.title')}`,
  description: summarize(area.value.intro || t('site.tagline')),
  image: area.value.panelPhoto?.url,
  hasEnglish: area.value.hasEnglish,
  path: `/${area.value.slug}`,
}))
</script>

<template>
  <div>
    <SectionTabs
      v-model:section="section"
      :label="t('area.sections')"
      :labels="{ ALL: t('area.all'), SIGHTSEEING: t('sections.SIGHTSEEING'), ENVIRONMENT: t('sections.ENVIRONMENT') }"
    />
    <LocalityFilter
      v-if="area.localities.length"
      v-model:locality="locality"
      :localities="localityOptions"
      :label="t('area.localities')"
      :all-label="t('area.allLocalities')"
    />

    <header class="mt-8 max-w-3xl">
      <p class="text-xs font-semibold uppercase tracking-[.18em] text-rust">{{ t('site.tagline') }}</p>
      <h1 class="mt-2 font-serif text-3xl font-semibold leading-tight sm:text-4xl">{{ area.name }}</h1>
      <p v-for="(paragraph, index) in intro" :key="index" class="mt-5 text-lg leading-relaxed text-stone-700">{{ paragraph }}</p>
    </header>

    <PlaceGrid
      :places="area.places"
      :section="section"
      :locality="locality"
      :base-path="prefix"
      :section-labels="{ SIGHTSEEING: t('sections.SIGHTSEEING'), ENVIRONMENT: t('sections.ENVIRONMENT') }"
      :empty-label="t('area.empty')"
      :no-photo-label="t('place.noPhotos')"
      heading-tag="h2"
    />
  </div>
</template>
