<script setup lang="ts">
export interface AreaNavItem {
  slug: string
  name: string
  /** Localised path of the area page */
  to: string
}

defineProps<{
  items: AreaNavItem[]
  activeSlug: string | null
  label: string
}>()
</script>

<template>
  <nav :aria-label="label" class="mt-5 overflow-x-auto rounded-t-2xl bg-rust" data-print-hide>
    <ul class="flex min-w-max text-sm font-semibold tracking-wide sm:min-w-0">
      <li v-for="item in items" :key="item.slug" class="flex-1">
        <NuxtLink
          :to="item.to"
          :aria-current="item.slug === activeSlug ? 'page' : undefined"
          class="block px-6 py-5 text-center uppercase"
          :class="
            item.slug === activeSlug
              ? 'bg-rust-dark text-white shadow-[inset_0_-4px_0_0_var(--color-stone-page)]'
              : 'text-white/95 hover:bg-white/10'
          "
        >
          {{ item.name }}
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
