<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

interface PlaceRow {
  id: string
  titleEl: string
  section: 'SIGHTSEEING' | 'ENVIRONMENT'
  areaId: string
  areaName: string
  published: boolean
  photoCount: number
}
interface AreaOption {
  id: string
  nameEl: string
}

const { t } = useI18n()
const route = useRoute()
const describeError = useAdminErrors()
const api = useCsrfApi()
useHead({ title: () => t('admin.places.title') })

const places = ref<PlaceRow[]>([])
const areas = ref<AreaOption[]>([])
const areaId = ref(typeof route.query.areaId === 'string' ? route.query.areaId : '')
const loading = ref(true)
const error = ref('')

// Only the newest request may fill the table: a slow answer for an earlier filter must not overwrite it
let latest = 0

async function load() {
  const mine = ++latest
  loading.value = true
  error.value = ''
  try {
    const result = (await api<{ places: PlaceRow[] }>('/api/admin/places', { query: areaId.value ? { areaId: areaId.value } : {} })).places
    if (mine === latest) places.value = result
  } catch (e) {
    if (mine === latest) error.value = describeError(e)
  } finally {
    if (mine === latest) loading.value = false
  }
}

onMounted(async () => {
  try {
    areas.value = (await api<{ areas: AreaOption[] }>('/api/admin/areas')).areas
  } catch (e) {
    error.value = describeError(e)
  }
  await load()
})

watch(areaId, load)
const newLink = computed(() => (areaId.value ? `/admin/places/new?areaId=${areaId.value}` : '/admin/places/new'))
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-serif text-3xl font-semibold">{{ t('admin.places.title') }}</h1>
      <NuxtLink :to="newLink" class="rounded-full bg-rust px-5 py-3 font-semibold text-white hover:bg-rust-dark">{{ t('admin.places.new') }}</NuxtLink>
    </div>

    <div class="mt-6">
      <label for="area-filter" class="block font-medium">{{ t('admin.places.filter') }}</label>
      <select id="area-filter" v-model="areaId" class="mt-1 rounded border border-stone-500 bg-white px-3 py-2">
        <option value="">{{ t('admin.places.allAreas') }}</option>
        <option v-for="area in areas" :key="area.id" :value="area.id">{{ area.nameEl }}</option>
      </select>
    </div>

    <p v-if="error" role="alert" class="mt-4 text-red-800">{{ error }}</p>
    <p v-if="loading" class="mt-6">{{ t('admin.loading') }}</p>
    <div v-else class="mt-6 overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm">
    <table class="w-full border-collapse text-left">
      <thead>
        <tr class="border-b border-stone-300 bg-stone-50">
          <th scope="col" class="p-3">{{ t('admin.places.name') }}</th>
          <th scope="col" class="p-3">{{ t('admin.places.area') }}</th>
          <th scope="col" class="p-3">{{ t('admin.places.section') }}</th>
          <th scope="col" class="p-3">{{ t('admin.places.photos') }}</th>
          <th scope="col" class="p-3">{{ t('admin.fields.status') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="place in places" :key="place.id" class="border-b border-stone-200">
          <th scope="row" class="p-3 font-medium">
            <NuxtLink :to="`/admin/places/${place.id}`" class="text-rust underline">{{ place.titleEl }}</NuxtLink>
          </th>
          <td class="p-3">{{ place.areaName }}</td>
          <td class="p-3">{{ t(`sections.${place.section}`) }}</td>
          <td class="p-3">{{ place.photoCount }}</td>
          <td class="p-3"><AdminStatusBadge :published="place.published" /></td>
        </tr>
      </tbody>
    </table>
    </div>
  </div>
</template>
