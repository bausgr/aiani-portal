<script setup lang="ts">
defineProps<{ text: string }>()
</script>

<template>
  <footer class="bg-rust text-white" data-print-hide>
    <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm">
      <p>{{ text }}</p>
    </div>
  </footer>
</template>
