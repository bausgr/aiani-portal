<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

interface TextRow {
  key: string
  valueEl: string
  valueEn: string | null
}

const { t } = useI18n()
const api = useCsrfApi()
const describeError = useAdminErrors()
useHead({ title: () => t('admin.texts.title') })

const rows = ref<Array<{ key: string; valueEl: string; valueEn: string }>>([])
const loading = ref(true)
const message = ref('')
const error = ref('')

onMounted(async () => {
  try {
    const { texts } = await api<{ texts: TextRow[] }>('/api/admin/texts')
    rows.value = texts.map((row) => ({ key: row.key, valueEl: row.valueEl, valueEn: row.valueEn ?? '' }))
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
})

// Long texts get a multi-line box, short labels and numbers a single line
const isLong = (key: string) => key === 'home.intro'

async function save(row: { key: string; valueEl: string; valueEn: string }) {
  error.value = message.value = ''
  try {
    await api(`/api/admin/texts/${row.key}`, { method: 'PUT', body: { valueEl: row.valueEl, valueEn: row.valueEn } })
    message.value = t('admin.texts.saved', { name: t(`admin.texts.keys.${row.key}`) })
  } catch (e) {
    error.value = describeError(e)
  }
}

const bilingual = computed(() => ({
  greekLabel: t('admin.fields.greek'),
  englishLabel: t('admin.fields.english'),
  fallbackHint: t('admin.fields.englishHint'),
}))
</script>

<template>
  <div>
    <h1 class="font-serif text-3xl font-semibold">{{ t('admin.texts.title') }}</h1>
    <p class="mt-2 max-w-2xl text-stone-700">{{ t('admin.texts.intro') }}</p>

    <div aria-live="polite" class="mt-4 min-h-6">
      <p v-if="message" class="text-green-800">{{ message }}</p>
      <p v-if="error" role="alert" class="text-red-800">{{ error }}</p>
    </div>

    <p v-if="loading">{{ t('admin.loading') }}</p>
    <div v-else class="mt-4 max-w-4xl space-y-6">
      <form v-for="row in rows" :key="row.key" class="space-y-3 rounded-xl border border-stone-300 bg-white p-6 shadow-sm" @submit.prevent="save(row)">
        <AdminBilingualField
          :id="`text-${row.key.replace(/\./g, '-')}`"
          v-model:el="row.valueEl"
          v-model:en="row.valueEn"
          :label="t(`admin.texts.keys.${row.key}`)"
          :multiline="isLong(row.key)"
          :maxlength="5000"
          v-bind="bilingual"
        />
        <button type="submit" class="rounded-full bg-rust px-5 py-2 font-semibold text-white hover:bg-rust-dark">
          {{ t('admin.save') }}<span class="sr-only"> {{ t(`admin.texts.keys.${row.key}`) }}</span>
        </button>
      </form>
    </div>
  </div>
</template>
