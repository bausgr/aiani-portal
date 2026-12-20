<script setup lang="ts">
import { resolveComponent } from 'vue'
import type { Component } from 'vue'

/** One number on the dashboard. The icon is decoration; the label carries the meaning. */
defineProps<{ label: string; value: number; icon: Component; to?: string }>()
const NuxtLink = resolveComponent('NuxtLink')
</script>

<template>
  <component :is="to ? NuxtLink : 'div'" :to="to" class="flex items-center gap-4 rounded-xl border border-stone-300 bg-white p-5 shadow-sm" :class="to ? 'hover:border-rust' : ''" data-stat>
    <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-rust-50 text-rust-dark">
      <component :is="icon" class="h-6 w-6" aria-hidden="true" />
    </span>
    <span>
      <span class="block text-3xl font-semibold tabular-nums text-ink" data-stat-value>{{ value }}</span>
      <span class="block text-sm text-stone-700">{{ label }}</span>
    </span>
  </component>
</template>
