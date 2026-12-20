<script setup lang="ts">
import { computed } from 'vue'

/** Published places and photos per area as plain bars. Every bar has its number printed next to it. */
export interface AreaBarRow {
  id: string
  nameEl: string
  publishedPlaces: number
  photos: number
}

const props = defineProps<{ rows: AreaBarRow[]; placesLabel: string; photosLabel: string }>()

const max = computed(() => Math.max(1, ...props.rows.flatMap((row) => [row.publishedPlaces, row.photos])))
const width = (value: number) => `${Math.round((value / max.value) * 100)}%`
</script>

<template>
  <div>
    <ul class="space-y-5">
      <li v-for="row in rows" :key="row.id" data-chart-row>
        <p class="font-medium">{{ row.nameEl }}</p>
        <div class="mt-2 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5">
          <div class="h-3 overflow-hidden rounded-full bg-stone-200" aria-hidden="true">
            <div class="h-full rounded-full bg-rust" :style="{ width: width(row.publishedPlaces) }" />
          </div>
          <p class="min-w-24 text-sm tabular-nums text-stone-700"><span class="font-semibold text-ink">{{ row.publishedPlaces }}</span> {{ placesLabel }}</p>
          <div class="h-3 overflow-hidden rounded-full bg-stone-200" aria-hidden="true">
            <div class="h-full rounded-full bg-stone-600" :style="{ width: width(row.photos) }" />
          </div>
          <p class="min-w-24 text-sm tabular-nums text-stone-700"><span class="font-semibold text-ink">{{ row.photos }}</span> {{ photosLabel }}</p>
        </div>
      </li>
    </ul>
  </div>
</template>
