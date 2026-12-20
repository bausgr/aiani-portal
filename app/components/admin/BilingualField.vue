<script setup lang="ts">
/** A Greek (required) and an English (optional) field side by side; the English placeholder shows the Greek text as a hint. */
const props = defineProps<{
  id: string
  label: string
  multiline?: boolean
  required?: boolean
  maxlength?: number
  /** Shown under the English field when it is empty, e.g. "Shows the Greek text when empty" */
  fallbackHint: string
  greekLabel: string
  englishLabel: string
}>()

const el = defineModel<string>('el', { required: true })
const en = defineModel<string>('en', { required: true })

const hint = computed(() => (el.value ? el.value.slice(0, 120) : ''))
const inputClass = 'mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2'
</script>

<template>
  <fieldset class="rounded border border-stone-300 p-4">
    <legend class="px-2 font-semibold">{{ props.label }}</legend>
    <div class="grid gap-4 md:grid-cols-2">
      <div>
        <label :for="`${props.id}-el`" class="block text-sm font-medium">{{ props.greekLabel }}</label>
        <textarea v-if="props.multiline" :id="`${props.id}-el`" v-model="el" rows="8" :required="props.required" :maxlength="props.maxlength" :class="inputClass" />
        <input v-else :id="`${props.id}-el`" v-model="el" type="text" :required="props.required" :maxlength="props.maxlength" :class="inputClass">
      </div>
      <div>
        <label :for="`${props.id}-en`" class="block text-sm font-medium">{{ props.englishLabel }}</label>
        <textarea
          v-if="props.multiline"
          :id="`${props.id}-en`"
          v-model="en"
          rows="8"
          lang="en"
          :maxlength="props.maxlength"
          :placeholder="hint"
          :aria-describedby="`${props.id}-en-hint`"
          :class="inputClass"
        />
        <input
          v-else
          :id="`${props.id}-en`"
          v-model="en"
          type="text"
          lang="en"
          :maxlength="props.maxlength"
          :placeholder="hint"
          :aria-describedby="`${props.id}-en-hint`"
          :class="inputClass"
        >
        <p :id="`${props.id}-en-hint`" class="mt-1 text-sm text-stone-600">{{ props.fallbackHint }}</p>
      </div>
    </div>
  </fieldset>
</template>
