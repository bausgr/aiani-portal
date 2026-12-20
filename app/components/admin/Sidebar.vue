<script setup lang="ts">
import type { Component } from 'vue'
import { LayoutDashboard, Map, MapPin, FileText, Users, X } from '@lucide/vue'

export interface SidebarLink {
  key: string
  to: string
  icon: Component
  exact?: boolean
}

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const route = useRoute()

const links: SidebarLink[] = [
  { key: 'dashboard', to: '/admin', icon: LayoutDashboard, exact: true },
  { key: 'areas', to: '/admin/areas', icon: Map },
  { key: 'places', to: '/admin/places', icon: MapPin },
  { key: 'texts', to: '/admin/texts', icon: FileText },
  { key: 'users', to: '/admin/users', icon: Users },
]

const isCurrent = (link: SidebarLink) => (link.exact ? route.path === link.to : route.path === link.to || route.path.startsWith(`${link.to}/`))

const closeButton = ref<HTMLButtonElement | null>(null)
defineExpose({ focusClose: () => closeButton.value?.focus() })
</script>

<template>
  <div v-if="props.open" class="fixed inset-0 z-30 bg-stone-900/50 lg:hidden" aria-hidden="true" @click="emit('close')" />
  <aside
    id="admin-sidebar"
    class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-ink text-stone-300 transition-transform duration-200 lg:static lg:translate-x-0"
    :class="props.open ? '' : 'max-lg:invisible max-lg:-translate-x-full'"
  >
    <div class="flex h-16 items-center justify-between px-6">
      <NuxtLink to="/admin" class="flex items-center gap-2.5 text-white focus-visible:outline-rust-light" @click="emit('close')">
        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-rust font-serif text-lg font-semibold" aria-hidden="true">Α</span>
        <span class="font-serif text-lg font-semibold">{{ t('admin.title') }}</span>
      </NuxtLink>
      <button
        ref="closeButton"
        type="button"
        class="rounded-md p-2 text-stone-300 hover:text-white focus-visible:outline-rust-light lg:hidden"
        :aria-label="t('admin.nav.menuClose')"
        @click="emit('close')"
      >
        <X class="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
    <nav :aria-label="t('admin.nav.label')" class="flex-1 overflow-y-auto px-3 py-4">
      <ul class="space-y-1">
        <li v-for="link in links" :key="link.key">
          <NuxtLink
            :to="link.to"
            :aria-current="isCurrent(link) ? 'page' : undefined"
            class="relative flex items-center gap-3 rounded-lg px-3 py-2.5 font-medium hover:bg-white/10 hover:text-white focus-visible:outline-rust-light"
            :class="isCurrent(link) ? 'bg-white/10 text-white before:absolute before:inset-y-2.5 before:left-0 before:w-1 before:rounded-r before:bg-rust-light' : ''"
            @click="emit('close')"
          >
            <component :is="link.icon" class="h-5 w-5 shrink-0" aria-hidden="true" />
            {{ t(`admin.nav.${link.key}`) }}
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </aside>
</template>
