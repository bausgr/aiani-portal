<script setup lang="ts">
/** Native modal dialog for destructive actions: Escape or "cancel" closes it, focus returns to the opener. */
const props = defineProps<{
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
}>()

// Own ids per dialog: a page can hold several of them
const uid = useId()
const titleId = `${uid}-title`
const messageId = `${uid}-message`

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ confirm: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
let opener: HTMLElement | null = null

watch(open, (value) => {
  const el = dialog.value
  if (!el) return
  if (value && !el.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    el.showModal()
  } else if (!value && el.open) {
    el.close()
  }
})

function onClose() {
  open.value = false
  opener?.focus()
  opener = null
}

function confirm() {
  open.value = false
  emit('confirm')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="m-auto w-full max-w-md rounded-lg p-6 shadow-xl backdrop:bg-black/50"
    :aria-labelledby="titleId"
    :aria-describedby="messageId"
    @close="onClose"
  >
    <h2 :id="titleId" class="font-serif text-xl font-semibold">{{ props.title }}</h2>
    <p :id="messageId" class="mt-3">{{ props.message }}</p>
    <div class="mt-6 flex flex-wrap justify-end gap-3">
      <button type="button" class="rounded-full bg-stone-200 px-5 py-2 font-semibold hover:bg-stone-300" @click="open = false">
        {{ props.cancelLabel }}
      </button>
      <button type="button" class="rounded-full bg-rust px-5 py-2 font-semibold text-white hover:bg-rust-dark" @click="confirm">
        {{ props.confirmLabel }}
      </button>
    </div>
  </dialog>
</template>
