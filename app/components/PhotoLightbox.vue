<script setup lang="ts">
import { ChevronLeft, ChevronRight, X } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import type { PhotoDTO } from '#shared/types'

const SWIPE_DISTANCE = 50

/** Index of the photo being shown; null means the pop-up is closed. */
const index = defineModel<number | null>({ required: true })

const props = defineProps<{
  photos: PhotoDTO[]
  labels: { dialog: string; close: string; previous: string; next: string; failed: string }
}>()

const dialog = ref<HTMLDialogElement | null>(null)
const failed = ref(false)
let swipeStart: number | null = null

const photo = computed(() => (index.value === null ? null : (props.photos[index.value] ?? null)))
const many = computed(() => props.photos.length > 1)

/** The native dialog does the modal work: focus trap, inert page behind it, and focus back to the opener on close. */
function sync(): void {
  const el = dialog.value
  if (!el) return
  const isOpen = el.hasAttribute('open')
  if (index.value !== null && !isOpen) el.showModal()
  else if (index.value === null && isOpen) el.close()
}

onMounted(sync)
watch(index, () => {
  failed.value = false
  sync()
})

function close(): void {
  index.value = null
}

function go(step: 1 | -1): void {
  if (index.value === null || !many.value) return
  index.value = (index.value + step + props.photos.length) % props.photos.length
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
  } else if (event.key === 'ArrowRight') go(1)
  else if (event.key === 'ArrowLeft') go(-1)
}

/** A click on the dark area around the photo lands on the dialog itself, not on something inside it. */
function onDialogClick(event: MouseEvent): void {
  if (event.target === dialog.value) close()
}

/** Called when the browser closed the dialog by itself; the parent still has to hear about it. */
function onNativeClose(): void {
  if (index.value !== null) close()
}

function onPointerDown(event: PointerEvent): void {
  // A mouse has the arrow buttons; dragging with it would only fight with text and image selection
  swipeStart = event.pointerType === 'mouse' ? null : event.clientX
}

function onPointerUp(event: PointerEvent): void {
  if (swipeStart === null) return
  const distance = event.clientX - swipeStart
  swipeStart = null
  if (Math.abs(distance) > SWIPE_DISTANCE) go(distance < 0 ? 1 : -1)
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-label="labels.dialog"
    class="m-0 hidden h-screen max-h-none w-screen max-w-none items-center justify-center overflow-hidden bg-transparent p-0 text-white backdrop:bg-black/90 open:flex"
    data-print-hide
    @keydown="onKeydown"
    @click="onDialogClick"
    @cancel.prevent="close"
    @close="onNativeClose"
  >
    <figure v-if="photo" class="relative m-0 flex max-h-screen max-w-full items-center justify-center" style="touch-action: pan-y" @pointerdown="onPointerDown" @pointerup="onPointerUp">
      <img
        v-if="!failed"
        :key="photo.id"
        :src="photo.url"
        :alt="photo.alt"
        :width="photo.width"
        :height="photo.height"
        :style="`max-width: min(${photo.width}px, 100vw); max-height: 100vh`"
        class="block h-auto w-auto"
        @error="failed = true"
      >
      <p v-else data-failed class="max-w-md p-6 text-center">
        {{ labels.failed }}
        <span class="mt-2 block text-sm text-white/80">{{ photo.caption }}</span>
      </p>
      <figcaption class="absolute inset-x-0 bottom-0 flex items-center justify-between gap-4 bg-black/60 px-4 py-3 text-sm">
        <span>{{ photo.caption }}</span>
        <span data-counter aria-live="polite" class="shrink-0">{{ (index ?? 0) + 1 }} / {{ photos.length }}</span>
      </figcaption>
    </figure>

    <button
      type="button"
      data-close
      :aria-label="labels.close"
      class="absolute right-3 top-3 rounded-full bg-black/60 p-3 hover:bg-black/80"
      @click="close"
    >
      <X class="h-6 w-6" aria-hidden="true" />
    </button>
    <button
      v-if="many"
      type="button"
      data-previous
      :aria-label="labels.previous"
      class="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-3 hover:bg-black/80"
      @click="go(-1)"
    >
      <ChevronLeft class="h-6 w-6" aria-hidden="true" />
    </button>
    <button
      v-if="many"
      type="button"
      data-next
      :aria-label="labels.next"
      class="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-3 hover:bg-black/80"
      @click="go(1)"
    >
      <ChevronRight class="h-6 w-6" aria-hidden="true" />
    </button>
  </dialog>
</template>
