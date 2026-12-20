<script setup lang="ts">
import type { FactRow } from '~/components/admin/FactsEditor.vue'
import type { AdminPhoto } from '~/components/admin/PhotoList.vue'

definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

interface AreaOption {
  id: string
  nameEl: string
}
interface PlaceDetail {
  areaId: string
  section: 'SIGHTSEEING' | 'ENVIRONMENT'
  slug: string
  titleEl: string
  titleEn: string | null
  bodyEl: string
  bodyEn: string | null
  localityEl: string | null
  localityEn: string | null
  lat: number | null
  lng: number | null
  facts: Array<{ labelEl: string; labelEn: string | null; valueEl: string; valueEn: string | null }>
  order: number
  published: boolean
  photoCount: number
}

const { t } = useI18n()
const route = useRoute()
const api = useCsrfApi()
const describeError = useAdminErrors()

const id = computed(() => String(route.params.id))
const isNew = computed(() => id.value === 'new')
useHead({ title: () => (isNew.value ? t('admin.places.new') : t('admin.places.edit')) })

const areas = ref<AreaOption[]>([])
const form = reactive({
  areaId: typeof route.query.areaId === 'string' ? route.query.areaId : '',
  section: 'SIGHTSEEING' as 'SIGHTSEEING' | 'ENVIRONMENT',
  slug: '',
  titleEl: '',
  titleEn: '',
  bodyEl: '',
  bodyEn: '',
  localityEl: '',
  localityEn: '',
  lat: '' as number | '',
  lng: '' as number | '',
  order: 0,
  published: false,
})
const facts = ref<FactRow[]>([])
const photoCount = ref(0)
const photos = ref<AdminPhoto[]>([])
// The area the place is saved in (not the unsaved choice in the form) and that area's panorama photo
const savedAreaId = ref('')
const panelPhotoId = ref<string | null>(null)

async function loadPhotos() {
  try {
    photos.value = (await api<{ photos: AdminPhoto[] }>(`/api/admin/places/${id.value}/photos`)).photos
    photoCount.value = photos.value.length
    const { area } = await api<{ area: { panelPhotoId: string | null } }>(`/api/admin/areas/${savedAreaId.value}`)
    panelPhotoId.value = area.panelPhotoId
  } catch (e) {
    error.value = describeError(e)
  }
}
const loading = ref(true)
const error = ref('')
// A form that could not load its data stays hidden, so empty fields cannot be saved over the real record
const loadFailed = ref(false)
const saved = ref('')
const confirmDelete = ref(false)

onMounted(async () => {
  try {
    areas.value = (await api<{ areas: AreaOption[] }>('/api/admin/areas')).areas
    if (isNew.value && !form.areaId) form.areaId = areas.value[0]?.id ?? ''
    if (!isNew.value) {
      const { place } = await api<{ place: PlaceDetail }>(`/api/admin/places/${id.value}`)
      Object.assign(form, {
        areaId: place.areaId,
        section: place.section,
        slug: place.slug,
        titleEl: place.titleEl,
        titleEn: place.titleEn ?? '',
        bodyEl: place.bodyEl,
        bodyEn: place.bodyEn ?? '',
        localityEl: place.localityEl ?? '',
        localityEn: place.localityEn ?? '',
        lat: place.lat ?? '',
        lng: place.lng ?? '',
        order: place.order,
        published: place.published,
      })
      facts.value = place.facts.map((f) => ({ labelEl: f.labelEl, labelEn: f.labelEn ?? '', valueEl: f.valueEl, valueEn: f.valueEn ?? '' }))
      photoCount.value = place.photoCount
      savedAreaId.value = place.areaId
      await loadPhotos()
    }
  } catch (e) {
    error.value = describeError(e)
    loadFailed.value = true
  } finally {
    loading.value = false
  }
})

async function save() {
  error.value = saved.value = ''
  // Latitude and longitude go together; the server refuses one without the other
  if ((form.lat === '') !== (form.lng === '')) {
    error.value = t('admin.places.coordinatesTogether')
    return
  }
  const body = { ...form, facts: facts.value }
  try {
    if (isNew.value) {
      await api('/api/admin/places', { method: 'POST', body })
      await navigateTo(`/admin/places?areaId=${form.areaId}`)
    } else {
      const res = await api<{ place: { slug: string } }>(`/api/admin/places/${id.value}`, { method: 'PUT', body })
      form.slug = res.place.slug
      saved.value = t('admin.saved')
      // A move to another area changes which panorama the photos can be offered for
      if (savedAreaId.value !== form.areaId) {
        savedAreaId.value = form.areaId
        await loadPhotos()
      }
    }
  } catch (e) {
    error.value = describeError(e)
  }
}

async function remove() {
  error.value = ''
  try {
    await api(`/api/admin/places/${id.value}`, { method: 'DELETE' })
    await navigateTo(`/admin/places?areaId=${form.areaId}`)
  } catch (e) {
    error.value = describeError(e)
  }
}

const bilingual = computed(() => ({
  greekLabel: t('admin.fields.greek'),
  englishLabel: t('admin.fields.english'),
  fallbackHint: t('admin.fields.englishHint'),
}))
const factLabels = computed(() => ({
  labelEl: t('admin.places.factLabelEl'),
  labelEn: t('admin.places.factLabelEn'),
  valueEl: t('admin.places.factValueEl'),
  valueEn: t('admin.places.factValueEn'),
  add: t('admin.places.addFact'),
  remove: t('admin.places.removeFact'),
  empty: t('admin.places.noFacts'),
}))
const inputClass = 'mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2'
</script>

<template>
  <div>
    <p><NuxtLink to="/admin/places" class="text-rust underline">{{ t('admin.places.title') }}</NuxtLink></p>
    <h1 class="mt-2 font-serif text-3xl font-semibold">{{ isNew ? t('admin.places.new') : t('admin.places.edit') }}</h1>

    <div aria-live="polite" class="mt-4 min-h-6">
      <p v-if="saved" class="text-green-800">{{ saved }}</p>
      <p v-if="error" role="alert" class="text-red-800">{{ error }}</p>
    </div>

    <p v-if="loading">{{ t('admin.loading') }}</p>
    <form v-else-if="!loadFailed" class="mt-4 max-w-4xl space-y-6 rounded-xl border border-stone-300 bg-white p-6 shadow-sm" @submit.prevent="save">
      <div class="grid gap-4 md:grid-cols-2">
        <div>
          <label for="place-area" class="block font-medium">{{ t('admin.places.area') }}</label>
          <select id="place-area" v-model="form.areaId" required :class="inputClass">
            <option v-for="area in areas" :key="area.id" :value="area.id">{{ area.nameEl }}</option>
          </select>
        </div>
        <div>
          <label for="place-section" class="block font-medium">{{ t('admin.places.section') }}</label>
          <select id="place-section" v-model="form.section" :class="inputClass">
            <option value="SIGHTSEEING">{{ t('sections.SIGHTSEEING') }}</option>
            <option value="ENVIRONMENT">{{ t('sections.ENVIRONMENT') }}</option>
          </select>
        </div>
      </div>

      <AdminBilingualField id="place-title" v-model:el="form.titleEl" v-model:en="form.titleEn" :label="t('admin.places.name')" required :maxlength="200" v-bind="bilingual" />
      <AdminBilingualField id="place-locality" v-model:el="form.localityEl" v-model:en="form.localityEn" :label="t('admin.places.locality')" :maxlength="100" v-bind="bilingual" />
      <AdminBilingualField id="place-body" v-model:el="form.bodyEl" v-model:en="form.bodyEn" :label="t('admin.places.body')" multiline required :maxlength="20000" v-bind="bilingual" />

      <fieldset class="rounded border border-stone-300 p-4">
        <legend class="px-2 font-semibold">{{ t('admin.places.location') }}</legend>
        <div class="grid gap-4 md:grid-cols-2">
          <div>
            <label for="place-lat" class="block font-medium">{{ t('admin.places.lat') }}</label>
            <input id="place-lat" v-model.number="form.lat" type="number" min="-90" max="90" step="any" inputmode="decimal" :class="inputClass">
          </div>
          <div>
            <label for="place-lng" class="block font-medium">{{ t('admin.places.lng') }}</label>
            <input id="place-lng" v-model.number="form.lng" type="number" min="-180" max="180" step="any" inputmode="decimal" :class="inputClass">
          </div>
        </div>
        <p class="mt-2 text-sm text-stone-600">{{ t('admin.places.locationHint') }}</p>
      </fieldset>

      <AdminFactsEditor v-model="facts" id-prefix="fact" :legend="t('admin.places.facts')" :labels="factLabels" />

      <div class="grid gap-4 md:grid-cols-3">
        <div>
          <label for="place-slug" class="block font-medium">{{ t('admin.fields.slug') }}</label>
          <input id="place-slug" v-model="form.slug" type="text" maxlength="120" aria-describedby="place-slug-hint" :class="inputClass">
          <p id="place-slug-hint" class="mt-1 text-sm text-stone-600">{{ t('admin.fields.slugHint') }}</p>
        </div>
        <div>
          <label for="place-order" class="block font-medium">{{ t('admin.fields.order') }}</label>
          <input id="place-order" v-model.number="form.order" type="number" min="0" max="9999" step="1" :class="inputClass">
        </div>
        <div class="flex items-end">
          <label class="flex items-center gap-2 font-medium">
            <input v-model="form.published" type="checkbox" class="h-5 w-5">
            {{ t('admin.fields.published') }}
          </label>
        </div>
      </div>

      <div class="flex flex-wrap gap-3">
        <button type="submit" class="rounded-full bg-rust px-6 py-3 font-semibold text-white hover:bg-rust-dark">{{ t('admin.save') }}</button>
        <button v-if="!isNew" type="button" class="rounded-full bg-stone-200 px-6 py-3 font-semibold hover:bg-stone-300" @click="confirmDelete = true">
          {{ t('admin.delete') }}
        </button>
      </div>
    </form>

    <section v-if="!loading && !loadFailed" class="mt-8 max-w-4xl rounded-xl border border-stone-300 bg-white p-6 shadow-sm" aria-labelledby="photos-title">
      <h2 id="photos-title" class="font-serif text-2xl font-semibold">{{ t('admin.photos.title') }}</h2>
      <p v-if="isNew" class="mt-2 text-stone-700">{{ t('admin.photos.saveFirst') }}</p>
      <template v-else>
        <div class="mt-4">
          <AdminPhotoUploader owner-kind="placeId" :owner-id="id" @uploaded="loadPhotos" />
        </div>
        <div class="mt-6">
          <AdminPhotoList
            :photos="photos"
            :reorder-url="`/api/admin/places/${id}/photos/order`"
            :panel-area-id="savedAreaId"
            :panel-photo-id="panelPhotoId"
            @changed="loadPhotos"
          />
        </div>
      </template>
    </section>

    <AdminConfirmDialog
      v-model="confirmDelete"
      :title="t('admin.places.deleteTitle')"
      :message="t('admin.places.deleteMessage', { name: form.titleEl, n: photoCount })"
      :confirm-label="t('admin.delete')"
      :cancel-label="t('admin.cancel')"
      @confirm="remove"
    />
  </div>
</template>
