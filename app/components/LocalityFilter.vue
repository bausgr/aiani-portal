<script setup lang="ts">
import { MapPin } from '@lucide/vue'
import type { LocalityDTO } from '#shared/types'

/** The chosen settlement key, or null for all of them */
const locality = defineModel<string | null>('locality', { required: true })

defineProps<{
  localities: LocalityDTO[]
  /** Accessible name of the group of buttons */
  label: string
  allLabel: string
}>()
</script>

<template>
  <div role="group" :aria-label="label" class="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold" data-print-hide>
    <span class="inline-flex items-center gap-1.5 pr-1 text-stone-600">
      <MapPin class="h-4 w-4" aria-hidden="true" />
      {{ label }}
    </span>
    <button
      type="button"
      :aria-pressed="locality === null"
      class="rounded-full px-4 py-2 transition"
      :class="locality === null ? 'bg-rust text-white' : 'bg-white text-stone-700 hover:bg-white/70'"
      @click="locality = null"
    >
      {{ allLabel }}
    </button>
    <button
      v-for="item in localities"
      :key="item.key"
      type="button"
      :aria-pressed="locality === item.key"
      class="rounded-full px-4 py-2 transition"
      :class="locality === item.key ? 'bg-rust text-white' : 'bg-white text-stone-700 hover:bg-white/70'"
      @click="locality = item.key"
    >
      {{ item.label }} <span class="font-normal opacity-80">({{ item.count }})</span>
    </button>
  </div>
</template>
