<script setup lang="ts">
import { ChevronDown, LogOut, Menu } from '@lucide/vue'

const { t } = useI18n()
const route = useRoute()
const { user, ensure, logout } = useAdminSession()

const isLogin = computed(() => route.path === '/admin/login')

useHead({
  htmlAttrs: { lang: 'el' },
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
  titleTemplate: (title) => (title ? `${title} | ${t('admin.title')}` : t('admin.title')),
})

// The server render cannot renew an expired session, so the browser checks again and leaves for the login page if needed
onMounted(async () => {
  if (!isLogin.value && !user.value && !(await ensure())) await navigateTo('/admin/login')
})

// Narrow screens: the menu slides in over the page
const sidebar = ref<{ focusClose: () => void } | null>(null)
const menuButton = ref<HTMLButtonElement | null>(null)
const menuOpen = ref(false)

async function openMenu() {
  menuOpen.value = true
  await nextTick()
  sidebar.value?.focusClose()
}
function closeMenu() {
  const hadFocus = document.getElementById('admin-sidebar')?.contains(document.activeElement)
  menuOpen.value = false
  if (hadFocus) menuButton.value?.focus()
}

// Account menu
const accountOpen = ref(false)
const accountWrap = ref<HTMLElement | null>(null)
const accountButton = ref<HTMLButtonElement | null>(null)

function onDocumentClick(event: MouseEvent) {
  if (accountWrap.value && !accountWrap.value.contains(event.target as Node)) accountOpen.value = false
}
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (accountOpen.value) {
    accountOpen.value = false
    accountButton.value?.focus()
  } else if (menuOpen.value) {
    closeMenu()
  }
}
onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onKeydown)
})
watch(() => route.path, () => {
  menuOpen.value = false
  accountOpen.value = false
})

const logoutError = ref(false)
async function signOut() {
  logoutError.value = !(await logout())
}

const initial = computed(() => (user.value?.email ?? '?').charAt(0).toUpperCase())
</script>

<template>
  <div class="min-h-screen">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">
      {{ t('site.skip') }}
    </a>

    <!-- Sign-in: only the card, centred -->
    <main v-if="isLogin" id="main" class="flex min-h-screen items-center justify-center px-4 py-10" tabindex="-1">
      <slot />
    </main>

    <div v-else class="flex min-h-screen">
      <AdminSidebar ref="sidebar" :open="menuOpen" @close="closeMenu" />

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-stone-300 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button
            ref="menuButton"
            type="button"
            class="-ml-1 rounded-md p-2 text-stone-700 hover:bg-stone-100 lg:hidden"
            :aria-label="t('admin.nav.menuOpen')"
            aria-controls="admin-sidebar"
            :aria-expanded="menuOpen"
            @click="openMenu"
          >
            <Menu class="h-6 w-6" aria-hidden="true" />
          </button>

          <div v-if="user" ref="accountWrap" class="relative ml-auto">
            <button
              ref="accountButton"
              type="button"
              class="flex items-center gap-2 rounded-lg p-1.5 hover:bg-stone-100"
              :aria-expanded="accountOpen"
              aria-controls="admin-account-menu"
              @click.stop="accountOpen = !accountOpen"
            >
              <span class="flex h-8 w-8 items-center justify-center rounded-full bg-rust-50 text-sm font-semibold text-rust-dark" aria-hidden="true">{{ initial }}</span>
              <span class="hidden text-sm font-medium md:inline">{{ user.email }}</span>
              <span class="sr-only md:hidden">{{ user.email }}, {{ t('admin.nav.account') }}</span>
              <ChevronDown class="hidden h-4 w-4 text-stone-600 md:block" aria-hidden="true" />
            </button>
            <div
              v-show="accountOpen"
              id="admin-account-menu"
              class="absolute right-0 z-30 mt-2 w-56 rounded-xl border border-stone-300 bg-white py-1.5 text-sm shadow-lg"
            >
              <button type="button" class="flex w-full items-center gap-3 px-4 py-2.5 text-left font-medium text-red-800 hover:bg-red-50" @click="signOut">
                <LogOut class="h-4 w-4" aria-hidden="true" />
                {{ t('admin.nav.logout') }}
              </button>
              <p v-if="logoutError" role="alert" class="px-4 pb-2 text-sm text-red-800">{{ t('admin.nav.logoutFailed') }}</p>
            </div>
          </div>
        </header>

        <main id="main" class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6" tabindex="-1">
          <slot />
        </main>
      </div>
    </div>
  </div>
</template>
