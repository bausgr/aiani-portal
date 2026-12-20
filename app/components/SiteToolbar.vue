<script setup lang="ts">
import { Globe, Mail, Printer, Search } from '@lucide/vue'
import { computed, nextTick, ref } from 'vue'
import { mailtoHref } from '#shared/utils/share'

const props = defineProps<{
  lang: 'el' | 'en'
  /** Page title and address used for the e-mail link before the page is interactive */
  title: string
  url: string
  /** Where the search form sends `q` (already localised) */
  searchPath: string
  /** The same page in the other language */
  switchPath: string
  labels: {
    search: string
    searchPlaceholder: string
    print: string
    mail: string
    switchLang: string
  }
}>()

const searchOpen = ref(false)
const searchInput = ref<HTMLInputElement | null>(null)
const otherLang = computed(() => (props.lang === 'el' ? 'en' : 'el'))
// The visible "EN"/"EL" has to be part of the accessible name (WCAG 2.5.3 Label in Name). It goes first and outside
// brackets: checkers ignore bracketed text, and speech users say what they see ("click EN").
const switchLabel = computed(() => `${otherLang.value.toUpperCase()}: ${props.labels.switchLang}`)

async function toggleSearch(): Promise<void> {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) return
  // The field only becomes visible after the next render, and only visible fields can take focus
  await nextTick()
  searchInput.value?.focus()
}
const initialMailHref = computed(() => mailtoHref(props.title, props.url))

/** The page may have changed since render (client-side navigation), so read the live title and address. */
function refreshMailHref(event: MouseEvent): void {
  const link = event.currentTarget as HTMLAnchorElement
  link.setAttribute('href', mailtoHref(document.title, window.location.href))
}

function printPage(): void {
  window.print()
}

const buttonClass = 'rounded-full p-2 text-stone-700 transition hover:bg-black/5 sm:p-2.5'
</script>

<template>
  <div class="flex items-center gap-1" data-print-hide>
    <form
      role="search"
      :action="searchPath"
      method="get"
      :class="searchOpen ? 'block' : 'hidden sm:block'"
    >
      <span
        class="flex items-center rounded-full border border-stone-300 bg-white pl-3 pr-1 text-stone-800 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rust"
      >
        <input
          ref="searchInput"
          type="search"
          name="q"
          maxlength="100"
          :aria-label="labels.search"
          :placeholder="labels.searchPlaceholder"
          class="w-32 bg-transparent py-1.5 text-sm placeholder-stone-500 outline-none lg:w-44"
        >
        <button type="submit" :aria-label="labels.search" class="rounded-full p-1.5 text-stone-700 hover:bg-black/5">
          <Search class="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </form>

    <button
      type="button"
      data-search-toggle
      :class="[buttonClass, 'sm:hidden']"
      :aria-label="labels.search"
      :aria-expanded="searchOpen"
      @click="toggleSearch"
    >
      <Search class="h-5 w-5" aria-hidden="true" />
    </button>

    <button type="button" data-print :class="buttonClass" :aria-label="labels.print" @click="printPage">
      <Printer class="h-5 w-5" aria-hidden="true" />
    </button>

    <a data-mail :href="initialMailHref" :class="buttonClass" :aria-label="labels.mail" @click="refreshMailHref">
      <Mail class="h-5 w-5" aria-hidden="true" />
    </a>

    <a
      data-lang-switch
      :href="switchPath"
      :hreflang="otherLang"
      :lang="otherLang"
      :aria-label="switchLabel"
      class="inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-sm font-semibold text-stone-700 transition hover:bg-black/5 sm:ml-1 sm:px-3"
    >
      <Globe class="hidden h-4 w-4 sm:inline" aria-hidden="true" />
      <span>{{ otherLang.toUpperCase() }}</span>
    </a>
  </div>
</template>
