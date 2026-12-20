<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

const { t } = useI18n()
const { user } = useAdminSession()

useHead({ title: () => t('admin.home.title') })
</script>

<template>
  <div>
    <h1 class="font-serif text-3xl font-semibold">{{ t('admin.home.title') }}</h1>
    <p v-if="user" class="mt-4 text-lg text-stone-700">{{ t('admin.home.welcome', { email: user.email }) }}</p>
    <p class="mt-4 max-w-2xl text-stone-700">{{ t('admin.home.intro') }}</p>
    <p class="mt-6">
      <NuxtLink to="/admin/users" class="font-semibold text-rust underline">{{ t('admin.nav.users') }}</NuxtLink>
    </p>
  </div>
</template>
