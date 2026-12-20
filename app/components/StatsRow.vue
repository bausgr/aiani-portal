<script setup lang="ts">
import { computed } from 'vue'

export interface Stat {
  label: string
  value: string
}

const props = defineProps<{ stats: Stat[] }>()

/** A figure without a label or value would only confuse; leave it out. */
const visible = computed(() => props.stats.filter((s) => s.label.trim() && s.value.trim()))
</script>

<template>
  <dl v-if="visible.length" class="grid grid-cols-2 gap-4">
    <div v-for="stat in visible" :key="stat.label" class="rounded-xl bg-white p-5 shadow-sm">
      <dt class="text-sm text-stone-600">{{ stat.label }}</dt>
      <dd class="font-serif text-3xl font-semibold text-rust">{{ stat.value }}</dd>
    </div>
  </dl>
</template>
