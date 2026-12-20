<script setup lang="ts">
import { ImageOff } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import type { PhotoDTO } from '#shared/types'

const MAX_THUMBS = 5

const props = defineProps<{
  photos: PhotoDTO[]
  /** Accessible name of the whole gallery */
  label: string
  empty: string
  /** Accessible name of the large photo's button (it opens the pop-up) */
  open: string
  /** Thumbnail name with an {n} placeholder, e.g. "Photo {n}" */
  thumb: string
}>()

const emit = defineEmits<{ open: [index: number]; select: [index: number] }>()

const active = ref(0)
// A refetch (e.g. after a language switch) returns new objects for the same photos: keep the chosen one then,
// and start again at the first photo only when the set of photos itself changed.
watch(
  () => props.photos.map((p) => p.id).join('|'),
  () => (active.value = 0),
)

// The page shows the caption of the chosen photo next to the other texts, so it has to know which one is chosen
watch(active, (index) => emit('select', index), { immediate: true })

const current = computed(() => props.photos[active.value])
const thumbs = computed(() => props.photos.slice(0, MAX_THUMBS))
const hiddenCount = computed(() => Math.max(0, props.photos.length - MAX_THUMBS))

/** The last thumbnail of a long gallery shows "+N"; the visible text has to be in its name too (WCAG 2.5.3). */
function thumbLabel(index: number): string {
  const label = props.thumb.replace('{n}', String(index + 1))
  return hiddenCount.value > 0 && index === MAX_THUMBS - 1 ? `${label}, +${hiddenCount.value}` : label
}

function choose(index: number): void {
  // The last thumbnail of a long gallery stands for "all the others": it opens the pop-up there
  if (hiddenCount.value > 0 && index === MAX_THUMBS - 1) emit('open', index)
  else active.value = index
}
</script>

<template>
  <section :aria-label="label">
    <div v-if="!current" data-placeholder class="grid aspect-[3/2] place-items-center rounded-2xl bg-stone-300 text-stone-600">
      <div class="flex flex-col items-center gap-2 p-6 text-center">
        <ImageOff class="h-10 w-10" aria-hidden="true" />
        <p>{{ empty }}</p>
      </div>
    </div>

    <template v-else>
      <figure data-gallery-main class="overflow-hidden rounded-2xl bg-stone-300 shadow-sm">
        <button type="button" class="block w-full cursor-zoom-in" :aria-label="open" @click="emit('open', active)">
          <img
            :src="current.url"
            :alt="current.alt"
            :width="current.width"
            :height="current.height"
            class="aspect-[3/2] w-full object-cover"
          >
        </button>
        <figcaption class="flex items-center justify-end bg-white px-4 py-2.5 text-sm text-stone-600">
          <span data-gallery-counter class="shrink-0">{{ active + 1 }} / {{ photos.length }}</span>
        </figcaption>
      </figure>

      <ul v-if="photos.length > 1" class="mt-3 grid grid-cols-5 gap-2">
        <li v-for="(photo, index) in thumbs" :key="photo.id">
          <button
            type="button"
            data-thumb
            class="relative block w-full overflow-hidden rounded-lg"
            :class="index === active ? 'ring-2 ring-rust' : 'opacity-80 hover:opacity-100'"
            :aria-label="thumbLabel(index)"
            :aria-current="index === active ? 'true' : undefined"
            @click="choose(index)"
          >
            <img :src="photo.url" alt="" loading="lazy" decoding="async" class="aspect-[4/3] w-full object-cover">
            <span
              v-if="hiddenCount > 0 && index === MAX_THUMBS - 1"
              class="absolute inset-0 grid place-items-center bg-stone-900/60 text-sm font-semibold text-white"
            >
              +{{ hiddenCount }}
            </span>
          </button>
        </li>
      </ul>
    </template>
  </section>
</template>
