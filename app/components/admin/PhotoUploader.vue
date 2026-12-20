<script setup lang="ts">
import { upload } from '@vercel/blob/client'

const props = defineProps<{
  /** Whether the photos belong to a place or to an area, and which one */
  ownerKind: 'placeId' | 'areaId'
  ownerId: string
}>()
const emit = defineEmits<{ uploaded: [] }>()

/** A problem with the file itself, worded for the person; anything else is shown as a general failure. */
class FileProblem extends Error {}

interface Item {
  key: number
  name: string
  state: 'waiting' | 'uploading' | 'done' | 'error'
  percent: number
  message: string
}

const MAX_BYTES = 12 * 1024 * 1024
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

const { t } = useI18n()
const { csrf } = useCsrf()
const api = useCsrfApi()

const items = ref<Item[]>([])
const busy = ref(false)
const dragging = ref(false)
let nextKey = 1

/** photos/<safe-name>.<ext>: the server only accepts this shape, and Blob adds a random suffix. */
function uploadPath(file: File): string {
  const base = file.name.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)
  return `photos/${base || 'photo'}.${TYPES[file.type]}`
}

/** The real size of the picture, read in the browser before registering it. */
async function readSize(file: File): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(file)
  const size = { width: bitmap.width, height: bitmap.height }
  bitmap.close()
  return size
}

async function sendOne(file: File, item: Item) {
  if (!TYPES[file.type]) throw new FileProblem(t('admin.photos.errors.type'))
  if (file.size > MAX_BYTES) throw new FileProblem(t('admin.photos.errors.size'))
  let size: { width: number; height: number }
  try {
    size = await readSize(file)
  } catch {
    throw new FileProblem(t('admin.photos.errors.unreadable'))
  }
  item.state = 'uploading'
  const blob = await upload(uploadPath(file), file, {
    access: 'public',
    handleUploadUrl: '/api/admin/upload',
    headers: { 'csrf-token': csrf },
    onUploadProgress: ({ percentage }) => {
      item.percent = Math.round(percentage)
    },
  })
  await api('/api/admin/photos', { method: 'POST', body: { [props.ownerKind]: props.ownerId, url: blob.url, ...size } })
}

async function start(files: File[]) {
  if (!files.length || busy.value) return
  busy.value = true
  const batch: Array<[File, Item]> = files.map((file) => [
    file,
    reactive<Item>({ key: nextKey++, name: file.name, state: 'waiting', percent: 0, message: '' }),
  ])
  items.value = batch.map(([, item]) => item)
  // The upload goes to Vercel Blob, outside the session renewal of `api`: a cheap protected call first renews an expired session
  try {
    await api('/api/admin/ping')
  } catch {
    for (const [, item] of batch) {
      item.state = 'error'
      item.message = t('admin.errors.signedOut')
    }
    busy.value = false
    return
  }
  // One after the other: gentler on the connection and the order of the photos follows the order of the files
  for (const [file, item] of batch) {
    try {
      await sendOne(file, item)
      item.state = 'done'
      item.percent = 100
    } catch (e) {
      item.state = 'error'
      const status = (e as { statusCode?: number }).statusCode
      // Only our own file checks are shown word for word; the Blob service's messages are not
      item.message = status === 409 ? t('admin.photos.errors.limit') : e instanceof FileProblem ? e.message : t('admin.photos.errors.failed')
    }
  }
  busy.value = false
  emit('uploaded')
}

function onPick(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void start(files)
}

function onDrop(event: DragEvent) {
  dragging.value = false
  void start(Array.from(event.dataTransfer?.files ?? []))
}

const summary = computed(() => {
  const done = items.value.filter((i) => i.state === 'done').length
  const failed = items.value.filter((i) => i.state === 'error').length
  return busy.value ? t('admin.photos.uploading') : items.value.length ? t('admin.photos.summary', { done, failed }) : ''
})
</script>

<template>
  <div>
    <div
      class="rounded-lg border-2 border-dashed p-6 text-center"
      :class="dragging ? 'border-rust bg-white' : 'border-stone-500'"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <label for="photo-input" class="inline-block cursor-pointer rounded-full bg-rust px-6 py-3 font-semibold text-white hover:bg-rust-dark has-[:disabled]:opacity-60 has-[:focus-visible]:outline has-[:focus-visible]:outline-4 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-stone-900">
        {{ t('admin.photos.choose') }}
        <input id="photo-input" class="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="onPick">
      </label>
      <p class="mt-3 text-sm text-stone-600">{{ t('admin.photos.hint') }}</p>
    </div>

    <p class="mt-3 min-h-6" aria-live="polite">{{ summary }}</p>
    <ul v-if="items.length" class="mt-2 space-y-1">
      <li v-for="item in items" :key="item.key" class="flex flex-wrap items-center gap-3">
        <span class="font-medium">{{ item.name }}</span>
        <progress v-if="item.state === 'uploading'" :value="item.percent" max="100" :aria-label="item.name" />
        <span v-if="item.state === 'done'" class="text-green-800">{{ t('admin.photos.done') }}</span>
        <span v-else-if="item.state === 'error'" role="alert" class="text-red-800">{{ item.message }}</span>
        <span v-else-if="item.state === 'waiting'" class="text-stone-600">{{ t('admin.photos.waiting') }}</span>
      </li>
    </ul>
  </div>
</template>
