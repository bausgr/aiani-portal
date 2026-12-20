<script setup lang="ts">
import { Search } from '@lucide/vue'
import { useId } from 'vue'
import type { PlaceCardDTO, SectionKey } from '#shared/types'
import PlaceGrid from './PlaceGrid.vue'

defineProps<{
  /** What the visitor searched for, already trimmed */
  query: string
  /** null while no search was made (empty query) */
  results: PlaceCardDTO[] | null
  /** "3 results", spoken when the results change */
  countLabel: string
  /** Language prefix such as "/el" */
  basePath: string
  labels: {
    title: string
    field: string
    placeholder: string
    submit: string
    prompt: string
    noResults: string
    hint: string
    sectionLabels: Record<SectionKey, string>
    noPhoto?: string
  }
}>()

const fieldId = useId()
</script>

<template>
  <div class="mt-8">
    <h1 class="font-serif text-3xl font-semibold leading-tight sm:text-4xl">{{ labels.title }}</h1>

    <form :action="`${basePath}/search`" method="get" class="mt-6 max-w-2xl">
      <label :for="fieldId" class="block text-sm font-semibold text-stone-700">{{ labels.field }}</label>
      <div class="mt-2 flex gap-2">
        <input
          :id="fieldId"
          type="search"
          name="q"
          maxlength="100"
          :value="query"
          :placeholder="labels.placeholder"
          class="min-w-0 flex-1 rounded-full border border-stone-400 bg-white px-5 py-3 text-base placeholder-stone-500"
        >
        <button
          type="submit"
          class="inline-flex items-center gap-2 rounded-full bg-rust px-5 py-3 font-semibold text-white hover:bg-rust-dark"
        >
          <Search class="h-5 w-5" aria-hidden="true" />
          {{ labels.submit }}
        </button>
      </div>
    </form>

    <p v-if="results === null" data-search-prompt class="mt-8 text-stone-700">{{ labels.prompt }}</p>

    <template v-else>
      <p data-count role="status" aria-live="polite" class="mt-8 font-semibold text-stone-800">{{ countLabel }}</p>
      <div v-if="!results.length" class="mt-3 text-stone-700">
        <p>{{ labels.noResults }}</p>
        <p class="mt-1 text-sm text-stone-600">{{ labels.hint }}</p>
      </div>
      <PlaceGrid
        v-else
        :places="results"
        section="ALL"
        :base-path="basePath"
        :section-labels="labels.sectionLabels"
        empty-label=""
        :no-photo-label="labels.noPhoto"
        heading-tag="h2"
      />
    </template>
  </div>
</template>
