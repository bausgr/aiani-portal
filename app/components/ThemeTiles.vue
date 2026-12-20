<script setup lang="ts">
import { Landmark, Leaf } from '@lucide/vue'
import type { PhotoDTO, SectionKey } from '#shared/types'

export interface ThemeTile {
  key: SectionKey
  /** Small caption above the title, e.g. "Sightseeing" */
  label: string
  title: string
  to: string
  photo: PhotoDTO | null
}

defineProps<{ tiles: ThemeTile[]; label: string; noPhotoLabel?: string }>()
</script>

<template>
  <section :aria-label="label" class="mt-14 grid gap-5 sm:grid-cols-2">
    <NuxtLink
      v-for="tile in tiles"
      :key="tile.key"
      :to="tile.to"
      class="group relative flex min-h-[16rem] items-end overflow-hidden rounded-2xl bg-rust-dark focus:outline-none focus-visible:ring-4 focus-visible:ring-rust"
    >
      <img
        v-if="tile.photo"
        :src="tile.photo.url"
        alt=""
        :width="tile.photo.width"
        :height="tile.photo.height"
        loading="lazy"
        decoding="async"
        class="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      >
      <span v-else-if="noPhotoLabel" data-no-photo class="absolute right-4 top-4 rounded bg-stone-900/60 px-2 py-1 text-xs text-white">{{ noPhotoLabel }}</span>
      <div class="absolute inset-0 bg-linear-to-t from-stone-900/90 to-transparent" />
      <div class="relative p-6 text-white">
        <span class="inline-flex items-center gap-2 text-sm uppercase tracking-widest text-white/85">
          <Landmark v-if="tile.key === 'SIGHTSEEING'" class="h-5 w-5" aria-hidden="true" />
          <Leaf v-else class="h-5 w-5" aria-hidden="true" />
          {{ tile.label }}
        </span>
        <h2 class="mt-1 font-serif text-2xl font-semibold">{{ tile.title }}</h2>
      </div>
    </NuxtLink>
  </section>
</template>
