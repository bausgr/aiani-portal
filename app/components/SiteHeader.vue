<script setup lang="ts">
defineProps<{
  /** Localised path of the home page */
  homePath: string
  title: string
}>()
</script>

<template>
  <header class="mx-auto max-w-6xl px-4 pt-5">
    <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <NuxtLink
        :to="homePath"
        class="font-serif text-[1.7rem] italic leading-none whitespace-nowrap text-ink sm:text-5xl"
      >
        {{ title }}
      </NuxtLink>
      <slot name="toolbar" />
    </div>
    <slot />
  </header>
</template>
