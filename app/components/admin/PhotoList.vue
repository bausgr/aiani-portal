<script setup lang="ts">
export interface AdminPhoto {
  id: string
  url: string
  width: number
  height: number
  altEl: string | null
  altEn: string | null
  captionEl: string
  captionEn: string | null
  order: number
}

const props = defineProps<{
  photos: AdminPhoto[]
  /** Set for places: the endpoint that stores a new order. Without it the list cannot be reordered. */
  reorderUrl?: string
  /** Set to offer "use as panorama photo" for this area */
  panelAreaId?: string
  panelPhotoId?: string | null
}>()
const emit = defineEmits<{ changed: [] }>()

interface Row {
  photo: AdminPhoto
  altEl: string
  altEn: string
  captionEl: string
  captionEn: string
}

const { t } = useI18n()
const api = useCsrfApi()
const describeError = useAdminErrors()

const rows = ref<Row[]>([])
const message = ref('')
const error = ref('')
const confirmId = ref<string | null>(null)
const confirmOpen = ref(false)
const dragIndex = ref<number | null>(null)
// One order change at a time: a second click while the first is being saved would race it
const reordering = ref(false)

watch(
  () => props.photos,
  (photos) => {
    rows.value = photos.map((photo) => ({
      photo,
      altEl: photo.altEl ?? '',
      altEn: photo.altEn ?? '',
      captionEl: photo.captionEl,
      captionEn: photo.captionEn ?? '',
    }))
  },
  { immediate: true },
)

const canReorder = computed(() => Boolean(props.reorderUrl) && rows.value.length > 1)

async function run(action: () => Promise<void>, done?: string) {
  error.value = message.value = ''
  try {
    await action()
    if (done) message.value = done
  } catch (e) {
    error.value = describeError(e)
    emit('changed')
  }
}

async function saveOrder(next: Row[], announce: string) {
  reordering.value = true
  const previous = rows.value
  rows.value = next
  await run(async () => {
    try {
      await api(props.reorderUrl!, { method: 'PUT', body: { ids: next.map((r) => r.photo.id) } })
    } catch (e) {
      rows.value = previous
      throw e
    }
    emit('changed')
  }, announce).finally(() => {
    reordering.value = false
  })
}

function move(index: number, by: -1 | 1) {
  const target = index + by
  if (reordering.value || target < 0 || target >= rows.value.length) return
  const next = [...rows.value]
  const [row] = next.splice(index, 1)
  next.splice(target, 0, row!)
  void saveOrder(next, t('admin.photos.moved', { n: target + 1 }))
}

function onDrop(index: number) {
  const from = dragIndex.value
  dragIndex.value = null
  if (reordering.value || from === null || from === index) return
  const next = [...rows.value]
  const [row] = next.splice(from, 1)
  next.splice(index, 0, row!)
  void saveOrder(next, t('admin.photos.moved', { n: index + 1 }))
}

function saveTexts(row: Row) {
  return run(async () => {
    await api(`/api/admin/photos/${row.photo.id}`, {
      method: 'PATCH',
      body: { altEl: row.altEl, altEn: row.altEn, captionEl: row.captionEl, captionEn: row.captionEn },
    })
    emit('changed')
  }, t('admin.saved'))
}

function askDelete(id: string) {
  confirmId.value = id
  confirmOpen.value = true
}

function remove() {
  const id = confirmId.value
  if (!id) return
  return run(async () => {
    await api(`/api/admin/photos/${id}`, { method: 'DELETE' })
    emit('changed')
  }, t('admin.photos.deleted'))
}

function setPanel(photoId: string | null) {
  return run(async () => {
    await api(`/api/admin/areas/${props.panelAreaId}/panel`, { method: 'PUT', body: { photoId } })
    emit('changed')
  }, photoId ? t('admin.photos.panelSet') : t('admin.photos.panelCleared'))
}

const inputClass = 'mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2'
</script>

<template>
  <div>
    <div aria-live="polite" class="min-h-6">
      <p v-if="message" class="text-green-800">{{ message }}</p>
      <p v-if="error" role="alert" class="text-red-800">{{ error }}</p>
    </div>
    <p v-if="!rows.length" class="text-stone-600">{{ t('admin.photos.empty') }}</p>
    <ol class="mt-2 space-y-4">
      <li
        v-for="(row, index) in rows"
        :key="row.photo.id"
        class="rounded bg-white p-3"
        :draggable="canReorder"
        @dragstart="dragIndex = index"
        @dragover.prevent
        @drop.prevent="onDrop(index)"
      >
        <div class="flex flex-wrap items-start gap-4">
          <img
            :src="row.photo.url"
            :alt="row.altEl || row.captionEl || t('admin.photos.noAlt')"
            :width="row.photo.width"
            :height="row.photo.height"
            loading="lazy"
            class="h-24 w-36 rounded object-cover"
          >
          <div class="min-w-48 flex-1">
            <p class="font-medium">{{ t('admin.photos.position', { n: index + 1, total: rows.length }) }}</p>
            <p class="text-sm text-stone-600">{{ row.photo.width }} × {{ row.photo.height }}</p>
            <p v-if="props.panelAreaId && props.panelPhotoId === row.photo.id" class="mt-1 text-sm font-semibold text-rust">{{ t('admin.photos.isPanel') }}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <template v-if="canReorder">
              <button type="button" class="rounded-full bg-stone-200 px-3 py-2 font-semibold hover:bg-stone-300 disabled:opacity-40" :disabled="index === 0" @click="move(index, -1)">
                {{ t('admin.photos.up') }}<span class="sr-only"> {{ index + 1 }}</span>
              </button>
              <button type="button" class="rounded-full bg-stone-200 px-3 py-2 font-semibold hover:bg-stone-300 disabled:opacity-40" :disabled="index === rows.length - 1" @click="move(index, 1)">
                {{ t('admin.photos.down') }}<span class="sr-only"> {{ index + 1 }}</span>
              </button>
            </template>
            <button
              v-if="props.panelAreaId && props.panelPhotoId !== row.photo.id"
              type="button"
              class="rounded-full bg-stone-200 px-3 py-2 font-semibold hover:bg-stone-300"
              @click="setPanel(row.photo.id)"
            >
              {{ t('admin.photos.usePanel') }}<span class="sr-only"> {{ index + 1 }}</span>
            </button>
            <button
              v-else-if="props.panelAreaId"
              type="button"
              class="rounded-full bg-stone-200 px-3 py-2 font-semibold hover:bg-stone-300"
              @click="setPanel(null)"
            >
              {{ t('admin.photos.clearPanel') }}
            </button>
            <button type="button" class="rounded-full bg-stone-200 px-3 py-2 font-semibold hover:bg-stone-300" @click="askDelete(row.photo.id)">
              {{ t('admin.delete') }}<span class="sr-only"> {{ index + 1 }}</span>
            </button>
          </div>
        </div>

        <details class="mt-3">
          <summary class="cursor-pointer font-medium">{{ t('admin.photos.texts') }}<span class="sr-only"> {{ index + 1 }}</span></summary>
          <form class="mt-3 grid gap-3 md:grid-cols-2" @submit.prevent="saveTexts(row)">
            <div>
              <label :for="`alt-el-${row.photo.id}`" class="block text-sm font-medium">{{ t('admin.photos.altEl') }}</label>
              <input :id="`alt-el-${row.photo.id}`" v-model="row.altEl" type="text" maxlength="300" :class="inputClass">
            </div>
            <div>
              <label :for="`alt-en-${row.photo.id}`" class="block text-sm font-medium">{{ t('admin.photos.altEn') }}</label>
              <input :id="`alt-en-${row.photo.id}`" v-model="row.altEn" type="text" lang="en" maxlength="300" :placeholder="row.altEl" :class="inputClass">
            </div>
            <div>
              <label :for="`cap-el-${row.photo.id}`" class="block text-sm font-medium">{{ t('admin.photos.captionEl') }}</label>
              <input :id="`cap-el-${row.photo.id}`" v-model="row.captionEl" type="text" maxlength="1000" :class="inputClass">
            </div>
            <div>
              <label :for="`cap-en-${row.photo.id}`" class="block text-sm font-medium">{{ t('admin.photos.captionEn') }}</label>
              <input :id="`cap-en-${row.photo.id}`" v-model="row.captionEn" type="text" lang="en" maxlength="1000" :placeholder="row.captionEl" :class="inputClass">
            </div>
            <div class="md:col-span-2">
              <button type="submit" class="rounded-full bg-rust px-5 py-2 font-semibold text-white hover:bg-rust-dark">{{ t('admin.save') }}</button>
            </div>
          </form>
        </details>
      </li>
    </ol>

    <AdminConfirmDialog
      v-model="confirmOpen"
      :title="t('admin.photos.deleteTitle')"
      :message="t('admin.photos.deleteMessage')"
      :confirm-label="t('admin.delete')"
      :cancel-label="t('admin.cancel')"
      @confirm="remove"
    />
  </div>
</template>
