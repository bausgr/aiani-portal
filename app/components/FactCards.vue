<script setup lang="ts">
import type { FactDTO } from '#shared/types'

defineProps<{ facts: FactDTO[] }>()
</script>

<template>
  <dl v-if="facts.length" class="mt-6 grid grid-cols-2 gap-3 text-sm">
    <div v-for="fact in facts" :key="fact.label" class="rounded-xl bg-white p-4">
      <dt class="text-stone-600">{{ fact.label }}</dt>
      <dd class="mt-1 font-semibold">{{ fact.value }}</dd>
    </div>
  </dl>
</template>
