<script setup lang="ts">
import { Mail, MapPin } from '@lucide/vue'
import { computed } from 'vue'
import { mailtoHref } from '#shared/utils/share'

const props = defineProps<{
  lat: number | null
  lng: number | null
  title: string
  /** Full address of the page, put in the e-mail */
  url: string
  labels: { map: string; mail: string }
}>()

/** The map button exists only when the place has both coordinates. */
const mapHref = computed(() =>
  Number.isFinite(props.lat) && Number.isFinite(props.lng)
    ? `https://www.google.com/maps?q=${props.lat},${props.lng}`
    : null,
)
const mailHref = computed(() => mailtoHref(props.title, props.url))
</script>

<template>
  <div class="mt-6 flex flex-wrap gap-3" data-print-hide>
    <a
      v-if="mapHref"
      data-map
      :href="mapHref"
      target="_blank"
      rel="noopener noreferrer"
      class="inline-flex items-center gap-2 rounded-full bg-rust px-5 py-3 font-semibold text-white hover:bg-rust-dark"
    >
      <MapPin class="h-5 w-5" aria-hidden="true" />
      {{ labels.map }}
    </a>
    <a data-mail :href="mailHref" class="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-semibold hover:bg-stone-100">
      <Mail class="h-5 w-5" aria-hidden="true" />
      {{ labels.mail }}
    </a>
  </div>
</template>
