<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin', i18n: false })

interface UserRow {
  id: string
  email: string
  role: 'ADMIN'
  active: boolean
  createdAt: string
}

const { t } = useI18n()
const api = useCsrfApi()
const { user: me } = useAdminSession()

useHead({ title: () => t('admin.users.title') })

const users = ref<UserRow[]>([])
const loading = ref(true)
const message = ref('')
const error = ref('')

const newEmail = ref('')
const newPassword = ref('')
// Which row's password form is open, and what is typed in it
const resetId = ref<string | null>(null)
const resetPassword = ref('')

const MIN_PASSWORD = 12

function describe(e: unknown): string {
  const status = (e as { statusCode?: number }).statusCode
  if (status === 409) return t('admin.users.errors.duplicate')
  if (status === 400) return t('admin.users.errors.invalid')
  if (status === 401) return t('admin.users.errors.signedOut')
  return t('admin.users.errors.generic')
}

async function load() {
  loading.value = true
  try {
    users.value = (await api<{ users: UserRow[] }>('/api/admin/users')).users
  } catch (e) {
    error.value = describe(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function addUser() {
  error.value = message.value = ''
  try {
    await api('/api/admin/users', { method: 'POST', body: { email: newEmail.value, password: newPassword.value } })
    message.value = t('admin.users.created', { email: newEmail.value })
    newEmail.value = newPassword.value = ''
    await load()
  } catch (e) {
    error.value = describe(e)
  }
}

async function setActive(row: UserRow, active: boolean) {
  error.value = message.value = ''
  try {
    await api(`/api/admin/users/${row.id}`, { method: 'PATCH', body: { active } })
    message.value = t(active ? 'admin.users.activated' : 'admin.users.deactivated', { email: row.email })
    await load()
  } catch (e) {
    error.value = describe(e)
  }
}

async function savePassword(row: UserRow) {
  error.value = message.value = ''
  try {
    await api(`/api/admin/users/${row.id}`, { method: 'PATCH', body: { password: resetPassword.value } })
    message.value = t('admin.users.passwordChanged', { email: row.email })
    resetId.value = null
    resetPassword.value = ''
  } catch (e) {
    error.value = describe(e)
  }
}
</script>

<template>
  <div>
    <h1 class="font-serif text-3xl font-semibold">{{ t('admin.users.title') }}</h1>

    <div aria-live="polite" class="mt-4 min-h-6">
      <p v-if="message" class="text-green-800">{{ message }}</p>
      <p v-if="error" role="alert" class="text-red-800">{{ error }}</p>
    </div>

    <section class="mt-4" aria-labelledby="list-title">
      <h2 id="list-title" class="sr-only">{{ t('admin.users.list') }}</h2>
      <p v-if="loading">{{ t('admin.users.loading') }}</p>
      <div v-else class="overflow-x-auto rounded-xl border border-stone-300 bg-white shadow-sm">
      <table class="w-full border-collapse text-left">
        <thead>
          <tr class="border-b border-stone-300 bg-stone-50">
            <th scope="col" class="p-3">{{ t('admin.users.email') }}</th>
            <th scope="col" class="p-3">{{ t('admin.users.status') }}</th>
            <th scope="col" class="p-3">{{ t('admin.users.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in users" :key="row.id" class="border-b border-stone-200 align-top">
            <th scope="row" class="p-3 font-medium">{{ row.email }}</th>
            <td class="p-3">{{ row.active ? t('admin.users.active') : t('admin.users.inactive') }}</td>
            <td class="space-y-2 p-3">
              <div class="flex flex-wrap gap-2">
                <button
                  v-if="row.active && row.id !== me?.id"
                  type="button"
                  class="rounded-full bg-stone-200 px-4 py-2 font-semibold hover:bg-stone-300"
                  @click="setActive(row, false)"
                >
                  {{ t('admin.users.deactivate') }}<span class="sr-only"> {{ row.email }}</span>
                </button>
                <button
                  v-if="!row.active"
                  type="button"
                  class="rounded-full bg-stone-200 px-4 py-2 font-semibold hover:bg-stone-300"
                  @click="setActive(row, true)"
                >
                  {{ t('admin.users.activate') }}<span class="sr-only"> {{ row.email }}</span>
                </button>
                <button
                  type="button"
                  class="rounded-full bg-stone-200 px-4 py-2 font-semibold hover:bg-stone-300"
                  :aria-expanded="resetId === row.id"
                  @click="resetId = resetId === row.id ? null : row.id"
                >
                  {{ t('admin.users.resetPassword') }}<span class="sr-only"> {{ row.email }}</span>
                </button>
              </div>
              <form v-if="resetId === row.id" class="flex flex-wrap items-end gap-2" @submit.prevent="savePassword(row)">
                <div>
                  <label :for="`pw-${row.id}`" class="block text-sm font-medium">{{ t('admin.users.newPassword') }}</label>
                  <input
                    :id="`pw-${row.id}`"
                    v-model="resetPassword"
                    type="password"
                    autocomplete="new-password"
                    :minlength="MIN_PASSWORD"
                    required
                    class="mt-1 rounded border border-stone-500 px-3 py-2"
                  >
                </div>
                <button type="submit" class="rounded-full bg-rust px-4 py-2 font-semibold text-white hover:bg-rust-dark">
                  {{ t('admin.users.save') }}
                </button>
              </form>
            </td>
          </tr>
        </tbody>
      </table>
      </div>
    </section>

    <section class="mt-10 max-w-md rounded-xl border border-stone-300 bg-white p-6 shadow-sm" aria-labelledby="add-title">
      <h2 id="add-title" class="font-serif text-2xl font-semibold">{{ t('admin.users.add') }}</h2>
      <form class="mt-4 space-y-4" @submit.prevent="addUser">
        <div>
          <label for="new-email" class="block font-medium">{{ t('admin.users.email') }}</label>
          <input id="new-email" v-model="newEmail" type="email" autocomplete="off" required class="mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2">
        </div>
        <div>
          <label for="new-password" class="block font-medium">{{ t('admin.users.password') }}</label>
          <input
            id="new-password"
            v-model="newPassword"
            type="password"
            autocomplete="new-password"
            :minlength="MIN_PASSWORD"
            required
            aria-describedby="new-password-hint"
            class="mt-1 w-full rounded border border-stone-500 bg-white px-3 py-2"
          >
          <p id="new-password-hint" class="mt-1 text-sm text-stone-600">{{ t('admin.users.passwordHint', { n: MIN_PASSWORD }) }}</p>
        </div>
        <button type="submit" class="rounded-full bg-rust px-6 py-3 font-semibold text-white hover:bg-rust-dark">
          {{ t('admin.users.create') }}
        </button>
      </form>
    </section>
  </div>
</template>
