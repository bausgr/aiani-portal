<script setup lang="ts">
import { Landmark, Leaf } from '@lucide/vue'

type Section = 'ALL' | 'SIGHTSEEING' | 'ENVIRONMENT'

const section = defineModel<Section>('section', { required: true })

defineProps<{
  labels: Record<Section, string>
  /** Accessible name of the group of buttons */
  label: string
}>()

const order: Section[] = ['ALL', 'SIGHTSEEING', 'ENVIRONMENT']
</script>

<template>
  <div role="group" :aria-label="label" class="mt-5 flex flex-wrap items-center gap-2 text-sm font-semibold" data-print-hide>
    <button
      v-for="key in order"
      :key="key"
      type="button"
      :aria-pressed="section === key"
      class="inline-flex items-center gap-2 rounded-full px-4 py-2 transition"
      :class="section === key ? 'bg-rust text-white' : 'bg-white text-stone-700 hover:bg-white/70'"
      @click="section = key"
    >
      <Landmark v-if="key === 'SIGHTSEEING'" class="h-4 w-4" aria-hidden="true" />
      <Leaf v-else-if="key === 'ENVIRONMENT'" class="h-4 w-4" aria-hidden="true" />
      {{ labels[key] }}
    </button>
  </div>
</template>
