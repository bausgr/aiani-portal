<script setup lang="ts">
import { Mountain } from '@lucide/vue'
import { computed } from 'vue'
import type { PlaceCardDTO, SectionKey } from '#shared/types'

const props = withDefaults(
  defineProps<{
    places: PlaceCardDTO[]
    section: 'ALL' | SectionKey
    /** Settlement key to show, or null for every settlement */
    locality?: string | null
    /** Language prefix such as "/el" */
    basePath: string
    sectionLabels: Record<SectionKey, string>
    emptyLabel: string
    headingTag?: 'h2' | 'h3'
    /** Caption shown on a card without a photo */
    noPhotoLabel?: string
  }>(),
  { headingTag: 'h3', locality: null, noPhotoLabel: '' },
)

const shown = computed(() =>
  props.places.filter(
    (p) => (props.section === 'ALL' || p.section === props.section) && (!props.locality || p.localityKey === props.locality),
  ),
)
</script>

<template>
  <ul v-if="shown.length" class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    <li v-for="place in shown" :key="`${place.areaSlug}/${place.slug}`">
      <NuxtLink
        :to="`${basePath}/${place.areaSlug}/${place.slug}`"
        class="group block overflow-hidden rounded-2xl bg-white shadow-sm focus:outline-none focus-visible:ring-4 focus-visible:ring-rust"
      >
        <img
          v-if="place.cover"
          :src="place.cover.url"
          alt=""
          :width="place.cover.width"
          :height="place.cover.height"
          loading="lazy"
          decoding="async"
          class="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        >
        <div v-else data-card-placeholder class="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-stone-300 text-stone-600">
          <Mountain class="h-10 w-10" aria-hidden="true" />
          <span v-if="noPhotoLabel" class="text-sm">{{ noPhotoLabel }}</span>
        </div>
        <div class="p-4">
          <component :is="headingTag" class="font-serif text-lg font-semibold">{{ place.title }}</component>
          <p class="mt-1 text-sm text-stone-600">{{ sectionLabels[place.section] }} · {{ place.areaName }}<template v-if="place.locality"> · {{ place.locality }}</template></p>
        </div>
      </NuxtLink>
    </li>
  </ul>
  <p v-else class="mt-8 text-stone-600">{{ emptyLabel }}</p>
</template>
