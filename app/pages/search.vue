<script setup lang="ts">
const MAX_QUERY = 100

const { t, locale } = useI18n()
const route = useRoute()

// `?q=` may be missing, empty, repeated (an array) or longer than the API accepts
const query = computed(() => {
  const raw = Array.isArray(route.query.q) ? route.query.q[0] : route.query.q
  return (raw ?? '').trim().slice(0, MAX_QUERY)
})

const { data } = await useFetch('/api/search', {
  query: { q: query, lang: locale },
  // An empty query is answered by the page itself, without asking the server
  immediate: query.value !== '',
  watch: [query, locale],
})

const results = computed(() => (query.value === '' ? null : (data.value?.results ?? [])))

// Search result pages are not worth indexing
usePageSeo(() => ({
  title: `${t('search.title')} | ${t('site.title')}`,
  description: t('search.prompt'),
  hasEnglish: true,
  path: '/search',
  noindex: true,
}))
</script>

<template>
  <SearchPanel
    :query="query"
    :results="results"
    :count-label="t('search.count', results?.length ?? 0)"
    :base-path="`/${locale}`"
    :labels="{
      title: t('search.title'),
      field: t('search.field'),
      placeholder: t('search.placeholder'),
      submit: t('search.submit'),
      prompt: t('search.prompt'),
      noResults: t('search.noResults'),
      hint: t('search.hint'),
      sectionLabels: { SIGHTSEEING: t('sections.SIGHTSEEING'), ENVIRONMENT: t('sections.ENVIRONMENT') },
      noPhoto: t('place.noPhotos'),
    }"
  />
</template>
