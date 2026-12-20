<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import type { PhotoDTO } from '#shared/types'

export interface PanoramaItem {
  slug: string
  name: string
  /** Localised path of the area page */
  to: string
  photo: PhotoDTO | null
  /** e.g. "12 points of interest" */
  caption: string
  /** Short introduction, shown on the featured (first) panel only */
  intro: string
}

defineProps<{
  items: PanoramaItem[]
  /** Accessible name of the whole region */
  label: string
  exploreLabel: string
  featuredLabel: string
  noPhotoLabel?: string
}>()
</script>

<template>
  <section :aria-label="label" class="panels mt-4 flex flex-col gap-3 md:h-[34rem] md:flex-row">
    <NuxtLink
      v-for="(item, index) in items"
      :key="item.slug"
      :to="item.to"
      class="panel group relative overflow-hidden rounded-xl bg-rust-dark focus:outline-none focus-visible:ring-4 focus-visible:ring-rust"
      :class="index === 0 ? 'wide h-56 flex-1 md:h-auto md:flex-[2.4]' : 'h-40 flex-1 md:h-auto'"
    >
      <img
        v-if="item.photo"
        :src="item.photo.url"
        alt=""
        :width="item.photo.width"
        :height="item.photo.height"
        :loading="index === 0 ? 'eager' : 'lazy'"
        :fetchpriority="index === 0 ? 'high' : 'auto'"
        decoding="async"
        class="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      >
      <span v-else-if="noPhotoLabel" data-no-photo class="absolute right-3 top-3 rounded bg-stone-900/60 px-2 py-1 text-xs text-white">{{ noPhotoLabel }}</span>
      <div class="absolute inset-0 bg-linear-to-t from-stone-900/85 via-stone-900/10 to-transparent" />
      <div class="absolute bottom-0 p-5 text-white">
        <p v-if="index === 0" class="text-xs uppercase tracking-[.2em] text-white/80">{{ featuredLabel }}</p>
        <h2 class="font-serif font-semibold" :class="index === 0 ? 'text-3xl' : 'text-2xl'">{{ item.name }}</h2>
        <template v-if="index === 0">
          <p
            v-if="item.intro"
            class="mt-1 line-clamp-3 max-w-xs text-sm text-white/90 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none [@media(hover:hover)_and_(min-width:48rem)]:opacity-0"
          >
            {{ item.intro }}
          </p>
          <span class="mt-3 inline-flex items-center gap-2 text-sm font-semibold">
            {{ exploreLabel }}
            <ArrowRight class="h-5 w-5" aria-hidden="true" />
          </span>
        </template>
        <p v-else class="text-sm text-white/85">{{ item.caption }}</p>
      </div>
    </NuxtLink>
  </section>
</template>

<style scoped>
.panel {
  transition: flex-grow 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
}

/* On wide screens the hovered or focused panel grows and the others shrink evenly */
@media (min-width: 768px) {
  .panels:hover .panel,
  .panels:focus-within .panel {
    flex-grow: 1;
  }
  .panels .panel:hover,
  .panels .panel:focus-within {
    flex-grow: 3.2;
  }
}

@media (prefers-reduced-motion: reduce) {
  .panel {
    transition: none;
  }
}
</style>
