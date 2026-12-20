<script setup lang="ts">
definePageMeta({ layout: 'admin', i18n: false })

const { t } = useI18n()
const api = useCsrfApi()
const { user } = useAdminSession()

const email = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

useHead({ title: () => t('admin.login.title') })

async function submit() {
  error.value = ''
  busy.value = true
  try {
    const res = await api<{ user: AdminUser }>('/api/auth/login', {
      method: 'POST',
      body: { email: email.value, password: password.value },
    })
    user.value = res.user
    password.value = ''
    await navigateTo('/admin')
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode
    // One message for a wrong email and a wrong password; the limiter and bad input have their own
    error.value = status === 429 ? t('admin.login.tooMany') : status === 400 ? t('admin.login.invalid') : t('admin.login.failed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="font-serif text-3xl font-semibold">{{ t('admin.login.title') }}</h1>
    <form class="mt-8 space-y-5" novalidate @submit.prevent="submit">
      <p v-if="error" id="login-error" role="alert" class="rounded border border-red-300 bg-red-50 p-3 text-red-900">{{ error }}</p>
      <div>
        <label for="email" class="block font-medium">{{ t('admin.login.email') }}</label>
        <input
          id="email"
          v-model="email"
          type="email"
          name="email"
          autocomplete="username"
          required
          :aria-describedby="error ? 'login-error' : undefined"
          class="mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2"
        >
      </div>
      <div>
        <label for="password" class="block font-medium">{{ t('admin.login.password') }}</label>
        <input
          id="password"
          v-model="password"
          type="password"
          name="password"
          autocomplete="current-password"
          required
          :aria-describedby="error ? 'login-error' : undefined"
          class="mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2"
        >
      </div>
      <button
        type="submit"
        :disabled="busy"
        class="rounded-full bg-rust px-6 py-3 font-semibold text-white hover:bg-rust-dark disabled:opacity-60"
      >
        {{ t('admin.login.submit') }}
      </button>
    </form>
  </div>
</template>
