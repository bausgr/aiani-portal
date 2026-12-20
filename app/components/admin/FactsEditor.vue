<script setup lang="ts">
export interface FactRow {
  labelEl: string
  labelEn: string
  valueEl: string
  valueEn: string
}

const props = defineProps<{
  idPrefix: string
  legend: string
  labels: {
    labelEl: string
    labelEn: string
    valueEl: string
    valueEn: string
    add: string
    remove: string
    empty: string
  }
}>()

const facts = defineModel<FactRow[]>({ required: true })
const MAX_FACTS = 30

function add() {
  if (facts.value.length < MAX_FACTS) facts.value = [...facts.value, { labelEl: '', labelEn: '', valueEl: '', valueEn: '' }]
}
function remove(index: number) {
  facts.value = facts.value.filter((_, i) => i !== index)
}

const inputClass = 'mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2'
</script>

<template>
  <fieldset class="rounded border border-stone-300 p-4">
    <legend class="px-2 font-semibold">{{ props.legend }}</legend>
    <p v-if="!facts.length" class="text-stone-600">{{ props.labels.empty }}</p>
    <ul class="space-y-4">
      <li v-for="(fact, index) in facts" :key="index" class="grid gap-3 rounded bg-white p-3 md:grid-cols-4">
        <div>
          <label :for="`${props.idPrefix}-${index}-le`" class="block text-sm font-medium">{{ props.labels.labelEl }}</label>
          <input :id="`${props.idPrefix}-${index}-le`" v-model="fact.labelEl" type="text" required maxlength="200" :class="inputClass">
        </div>
        <div>
          <label :for="`${props.idPrefix}-${index}-ve`" class="block text-sm font-medium">{{ props.labels.valueEl }}</label>
          <input :id="`${props.idPrefix}-${index}-ve`" v-model="fact.valueEl" type="text" required maxlength="500" :class="inputClass">
        </div>
        <div>
          <label :for="`${props.idPrefix}-${index}-ln`" class="block text-sm font-medium">{{ props.labels.labelEn }}</label>
          <input :id="`${props.idPrefix}-${index}-ln`" v-model="fact.labelEn" type="text" lang="en" maxlength="200" :placeholder="fact.labelEl" :class="inputClass">
        </div>
        <div>
          <label :for="`${props.idPrefix}-${index}-vn`" class="block text-sm font-medium">{{ props.labels.valueEn }}</label>
          <input :id="`${props.idPrefix}-${index}-vn`" v-model="fact.valueEn" type="text" lang="en" maxlength="500" :placeholder="fact.valueEl" :class="inputClass">
        </div>
        <div class="md:col-span-4">
          <button type="button" class="rounded-full bg-stone-200 px-4 py-2 font-semibold hover:bg-stone-300" @click="remove(index)">
            {{ props.labels.remove }}<span class="sr-only"> {{ index + 1 }}</span>
          </button>
        </div>
      </li>
    </ul>
    <button
      type="button"
      class="mt-4 rounded-full bg-stone-200 px-4 py-2 font-semibold hover:bg-stone-300 disabled:opacity-60"
      :disabled="facts.length >= MAX_FACTS"
      @click="add"
    >
      {{ props.labels.add }}
    </button>
  </fieldset>
</template>
