<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

interface AreaRow {
  id: string
  slug: string
  nameEl: string
  published: boolean
  placeCount: number
}

const { t } = useI18n()
const describeError = useAdminErrors()
const api = useCsrfApi()
useHead({ title: () => t('admin.areas.title') })

const areas = ref<AreaRow[]>([])
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    areas.value = (await api<{ areas: AreaRow[] }>('/api/admin/areas')).areas
  } catch (e) {
    error.value = describeError(e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-serif text-3xl font-semibold">{{ t('admin.areas.title') }}</h1>
      <NuxtLink to="/admin/areas/new" class="rounded-full bg-rust px-5 py-3 font-semibold text-white hover:bg-rust-dark">
        {{ t('admin.areas.new') }}
      </NuxtLink>
    </div>
    <p v-if="error" role="alert" class="mt-4 text-red-800">{{ error }}</p>
    <p v-if="loading" class="mt-6">{{ t('admin.loading') }}</p>
    <div v-else class="mt-6 overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm">
    <table class="w-full border-collapse text-left">
      <thead>
        <tr class="border-b border-stone-300 bg-stone-50">
          <th scope="col" class="p-3">{{ t('admin.areas.name') }}</th>
          <th scope="col" class="p-3">{{ t('admin.fields.slug') }}</th>
          <th scope="col" class="p-3">{{ t('admin.areas.places') }}</th>
          <th scope="col" class="p-3">{{ t('admin.fields.status') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="area in areas" :key="area.id" class="border-b border-stone-200">
          <th scope="row" class="p-3 font-medium">
            <NuxtLink :to="`/admin/areas/${area.id}`" class="text-rust underline">{{ area.nameEl }}</NuxtLink>
          </th>
          <td class="p-3">{{ area.slug }}</td>
          <td class="p-3">
            <NuxtLink :to="`/admin/places?areaId=${area.id}`" class="underline">{{ area.placeCount }}</NuxtLink>
          </td>
          <td class="p-3"><AdminStatusBadge :published="area.published" /></td>
        </tr>
      </tbody>
    </table>
    </div>
  </div>
</template>
