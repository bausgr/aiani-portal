<script setup lang="ts">
export interface Crumb {
  label: string
  /** Omitted on the last crumb, which is the current page */
  to?: string
}

defineProps<{ items: Crumb[]; label: string }>()
</script>

<template>
  <nav :aria-label="label" class="mt-5 flex flex-wrap items-center gap-2 text-sm text-stone-600">
    <template v-for="(item, index) in items" :key="index">
      <span v-if="index > 0" data-separator aria-hidden="true">/</span>
      <NuxtLink v-if="item.to" :to="item.to" class="underline-offset-4 hover:text-rust hover:underline">{{ item.label }}</NuxtLink>
      <span v-else aria-current="page" class="font-medium text-ink">{{ item.label }}</span>
    </template>
  </nav>
</template>
