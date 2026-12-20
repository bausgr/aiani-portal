<script setup lang="ts">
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

const links = computed(() => [
  { key: 'areas', to: '/admin/areas' },
  { key: 'places', to: '/admin/places' },
  { key: 'texts', to: '/admin/texts' },
  { key: 'users', to: '/admin/users' },
])
</script>

<template>
  <div class="min-h-screen">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">
      {{ t('site.skip') }}
    </a>
    <header class="border-b border-stone-300 bg-white">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <NuxtLink to="/admin" class="font-serif text-lg font-semibold">{{ t('admin.title') }}</NuxtLink>
        <nav v-if="!isLogin" :aria-label="t('admin.nav.label')" class="flex flex-1 flex-wrap items-center gap-4">
          <NuxtLink v-for="link in links" :key="link.key" :to="link.to" class="rounded px-1 py-1 font-medium hover:underline" active-class="text-rust">
            {{ t(`admin.nav.${link.key}`) }}
          </NuxtLink>
        </nav>
        <div v-if="!isLogin && user" class="ml-auto flex items-center gap-3 text-sm">
          <span class="text-stone-600">{{ user.email }}</span>
          <button type="button" class="rounded-full bg-stone-200 px-4 py-2 font-semibold hover:bg-stone-300" @click="logout">
            {{ t('admin.nav.logout') }}
          </button>
        </div>
      </div>
    </header>
    <main id="main" class="mx-auto max-w-6xl px-4 py-10">
      <slot />
    </main>
  </div>
</template>
