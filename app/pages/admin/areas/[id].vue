<script setup lang="ts">
import type { AdminPhoto } from '~/components/admin/PhotoList.vue'

definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

const { t } = useI18n()
const route = useRoute()
const api = useCsrfApi()
const describeError = useAdminErrors()

const id = computed(() => String(route.params.id))
const isNew = computed(() => id.value === 'new')
useHead({ title: () => (isNew.value ? t('admin.areas.new') : t('admin.areas.edit')) })

const form = reactive({
  nameEl: '',
  nameEn: '',
  slug: '',
  introEl: '',
  introEn: '',
  order: 0,
  published: false,
})
const placeCount = ref(0)
const photos = ref<AdminPhoto[]>([])
const panelPhotoId = ref<string | null>(null)

async function loadPhotos() {
  try {
    photos.value = (await api<{ photos: AdminPhoto[] }>(`/api/admin/areas/${id.value}/photos`)).photos
    panelPhotoId.value = (await api<{ area: { panelPhotoId: string | null } }>(`/api/admin/areas/${id.value}`)).area.panelPhotoId
  } catch (e) {
    error.value = describeError(e)
  }
}
const loading = ref(!isNew.value)
const error = ref('')
// A form that could not load its data stays hidden, so empty fields cannot be saved over the real record
const loadFailed = ref(false)
const saved = ref('')
const confirmDelete = ref(false)

onMounted(async () => {
  if (isNew.value) return
  try {
    const { area } = await api<{
      area: { slug: string; nameEl: string; nameEn: string | null; introEl: string; introEn: string | null; order: number; published: boolean; placeCount: number }
    }>(`/api/admin/areas/${id.value}`)
    Object.assign(form, {
      nameEl: area.nameEl,
      nameEn: area.nameEn ?? '',
      slug: area.slug,
      introEl: area.introEl,
      introEn: area.introEn ?? '',
      order: area.order,
      published: area.published,
    })
    placeCount.value = area.placeCount
    await loadPhotos()
  } catch (e) {
    error.value = describeError(e)
    loadFailed.value = true
  } finally {
    loading.value = false
  }
})

async function save() {
  error.value = saved.value = ''
  try {
    if (isNew.value) {
      await api('/api/admin/areas', { method: 'POST', body: { ...form } })
      await navigateTo('/admin/areas')
    } else {
      const res = await api<{ area: { slug: string } }>(`/api/admin/areas/${id.value}`, { method: 'PUT', body: { ...form } })
      form.slug = res.area.slug
      saved.value = t('admin.saved')
    }
  } catch (e) {
    error.value = describeError(e)
  }
}

async function remove() {
  error.value = ''
  try {
    await api(`/api/admin/areas/${id.value}`, { method: 'DELETE' })
    await navigateTo('/admin/areas')
  } catch (e) {
    error.value = describeError(e, t('admin.areas.hasPlaces'))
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
    <p><NuxtLink to="/admin/areas" class="text-rust underline">{{ t('admin.areas.title') }}</NuxtLink></p>
    <h1 class="mt-2 font-serif text-3xl font-semibold">{{ isNew ? t('admin.areas.new') : t('admin.areas.edit') }}</h1>

    <div aria-live="polite" class="mt-4 min-h-6">
      <p v-if="saved" class="text-green-800">{{ saved }}</p>
      <p v-if="error" role="alert" class="text-red-800">{{ error }}</p>
    </div>

    <p v-if="loading">{{ t('admin.loading') }}</p>
    <form v-else-if="!loadFailed" class="mt-4 max-w-3xl space-y-6 rounded-xl border border-stone-300 bg-white p-6 shadow-sm" @submit.prevent="save">
      <AdminBilingualField id="area-name" v-model:el="form.nameEl" v-model:en="form.nameEn" :label="t('admin.areas.name')" required :maxlength="200" v-bind="bilingual" />
      <AdminBilingualField id="area-intro" v-model:el="form.introEl" v-model:en="form.introEn" :label="t('admin.areas.intro')" multiline :maxlength="5000" v-bind="bilingual" />

      <div class="grid gap-4 md:grid-cols-3">
        <div>
          <label for="area-slug" class="block font-medium">{{ t('admin.fields.slug') }}</label>
          <input id="area-slug" v-model="form.slug" type="text" maxlength="120" aria-describedby="area-slug-hint" class="mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2">
          <p id="area-slug-hint" class="mt-1 text-sm text-stone-600">{{ t('admin.fields.slugHint') }}</p>
        </div>
        <div>
          <label for="area-order" class="block font-medium">{{ t('admin.fields.order') }}</label>
          <input id="area-order" v-model.number="form.order" type="number" min="0" max="9999" step="1" class="mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2">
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
      <h2 id="photos-title" class="font-serif text-2xl font-semibold">{{ t('admin.photos.areaTitle') }}</h2>
      <p class="mt-2 max-w-2xl text-stone-700">{{ t('admin.photos.areaIntro') }}</p>
      <p v-if="isNew" class="mt-2 text-stone-700">{{ t('admin.photos.saveFirst') }}</p>
      <template v-else>
        <div class="mt-4">
          <AdminPhotoUploader owner-kind="areaId" :owner-id="id" @uploaded="loadPhotos" />
        </div>
        <div class="mt-6">
          <AdminPhotoList :photos="photos" :panel-area-id="id" :panel-photo-id="panelPhotoId" @changed="loadPhotos" />
        </div>
      </template>
    </section>

    <AdminConfirmDialog
      v-model="confirmDelete"
      :title="t('admin.areas.deleteTitle')"
      :message="placeCount ? t('admin.areas.deleteBlocked', { n: placeCount }) : t('admin.areas.deleteMessage', { name: form.nameEl })"
      :confirm-label="t('admin.delete')"
      :cancel-label="t('admin.cancel')"
      @confirm="remove"
    />
  </div>
</template>
