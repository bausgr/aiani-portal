<script setup lang="ts">
/** "Published" or "Draft", always as a word so the state never depends on colour alone. */
defineProps<{ published: boolean }>()
const { t } = useI18n()
</script>

<template>
  <span
    class="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold"
    :class="published ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-950'"
  >
    {{ published ? t('admin.fields.published') : t('admin.fields.draft') }}
  </span>
</template>
