<script setup lang="ts">
import { buildAttractionJsonLd, summarize } from '#shared/utils/seo'
import type { Crumb } from '~/components/BreadcrumbNav.vue'

const { t, locale } = useI18n()
const route = useRoute()

const { data, error } = await useFetch(
  () => `/api/places/${String(route.params.areaSlug)}/${String(route.params.placeSlug)}`,
  { query: { lang: locale }, watch: [locale] },
)
if (!data.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: error.value?.statusMessage ?? 'Not found',
    fatal: true,
  })
}

const place = computed(() => data.value!.place)
const prefix = computed(() => `/${locale.value}`)
const sectionLabel = computed(() => t(`sections.${place.value.section}`))
// Read once in setup: composables cannot be called later from inside the SEO getter.
// Null without a valid SITE_URL (outside development); then the e-mail gets the path only, never a Host-header address.
const siteBase = useSiteUrl()
const pageUrl = computed(() => `${siteBase ?? ''}${route.fullPath}`)

const crumbs = computed<Crumb[]>(() => [
  { label: place.value.areaName, to: `${prefix.value}/${place.value.areaSlug}` },
  { label: sectionLabel.value, to: `${prefix.value}/${place.value.areaSlug}?section=${place.value.section}` },
  { label: place.value.title },
])

// Index of the photo shown in the pop-up; null while it is closed
const lightbox = ref<number | null>(null)

// Index of the photo chosen in the gallery
const activePhoto = ref(0)
const splitParagraphs = (text: string) => text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
const captionParagraphs = computed(() => splitParagraphs(place.value.photos[activePhoto.value]?.caption ?? ''))

const paragraphs = computed(() => splitParagraphs(place.value.body))

const description = computed(() => summarize(place.value.body || place.value.areaName))

usePageSeo(() => ({
  title: `${place.value.title} – ${place.value.areaName} | ${t('site.title')}`,
  description: description.value,
  image: place.value.cover?.url,
  hasEnglish: place.value.hasEnglish,
  path: `/${place.value.areaSlug}/${place.value.slug}`,
  jsonLd: buildAttractionJsonLd({
    name: place.value.title,
    description: description.value,
    url: siteBase ? `${siteBase}/${locale.value}/${place.value.areaSlug}/${place.value.slug}` : null,
    image: place.value.cover?.url,
    lat: place.value.lat,
    lng: place.value.lng,
  }),
}))
</script>

<template>
  <div>
    <BreadcrumbNav :items="crumbs" :label="t('place.breadcrumb')" />

    <article class="mt-6 grid gap-8 lg:grid-cols-12">
      <div class="lg:col-span-7">
        <PhotoGallery
          :photos="place.photos"
          :label="t('place.gallery')"
          :empty="t('place.noPhotos')"
          :open="t('place.openPhoto')"
          :thumb="t('place.photoN', { n: '{n}' })"
          @open="lightbox = $event"
          @select="activePhoto = $event"
        />
        <PhotoLightbox
          v-model="lightbox"
          :photos="place.photos"
          :labels="{
            dialog: t('lightbox.dialog'),
            close: t('lightbox.close'),
            previous: t('lightbox.previous'),
            next: t('lightbox.next'),
            failed: t('lightbox.failed'),
          }"
        />
      </div>

      <div class="lg:col-span-5">
        <p class="text-xs font-semibold uppercase tracking-[.18em] text-rust">{{ sectionLabel }} · {{ place.areaName }}<template v-if="place.locality"> · {{ place.locality }}</template></p>
        <h1 class="mt-2 font-serif text-3xl font-semibold leading-tight sm:text-4xl">{{ place.title }}</h1>
        <!-- The caption of the photo on the left, in the same style as the rest of the text -->
        <p v-for="(paragraph, index) in captionParagraphs" :key="`caption-${activePhoto}-${index}`" data-caption class="mt-5 whitespace-pre-line text-lg leading-relaxed text-stone-700">{{ paragraph }}</p>
        <p v-for="(paragraph, index) in paragraphs" :key="index" class="mt-5 whitespace-pre-line text-lg leading-relaxed text-stone-700">{{ paragraph }}</p>
        <FactCards :facts="place.facts" />
        <PlaceActions
          :lat="place.lat"
          :lng="place.lng"
          :title="place.title"
          :url="pageUrl"
          :labels="{ map: t('place.map'), mail: t('place.mail') }"
        />
      </div>
    </article>

    <section v-if="place.nearby.length" class="mt-14" aria-labelledby="nearby-title">
      <h2 id="nearby-title" class="font-serif text-2xl font-semibold">{{ t('place.nearby') }}</h2>
      <PlaceGrid
        :places="place.nearby"
        section="ALL"
        :base-path="prefix"
        :section-labels="{ SIGHTSEEING: t('sections.SIGHTSEEING'), ENVIRONMENT: t('sections.ENVIRONMENT') }"
        :empty-label="''"
        :no-photo-label="t('place.noPhotos')"
      />
    </section>
  </div>
</template>
