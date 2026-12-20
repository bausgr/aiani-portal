export interface AdminUser {
  id: string
  email: string
  role: 'ADMIN'
}

/**
 * The signed-in administrator. This is for showing the right screen only: every admin API route
 * checks the session itself, so a missing or forged value here never grants access to data.
 */
export function useAdminSession() {
  const user = useState<AdminUser | null>('admin-user', () => null)
  const { csrf } = useCsrf()

  async function fetchMe(): Promise<boolean> {
    try {
      // On the server the browser's cookies must be passed on by hand
      const res = await $fetch<{ user: AdminUser }>('/api/auth/me', { headers: useRequestHeaders(['cookie']) })
      user.value = res.user
      return true
    } catch {
      user.value = null
      return false
    }
  }

  /** True when signed in; the 15-minute access token is renewed through the refresh cookie when it has expired. */
  async function ensure(): Promise<boolean> {
    if (await fetchMe()) return true
    if (import.meta.server) return false
    if (!(await renewAdminSession(csrf))) return false
    return fetchMe()
  }

  async function logout(): Promise<void> {
    try {
      await $fetch('/api/auth/logout', { method: 'POST', headers: { 'csrf-token': csrf } })
    } finally {
      user.value = null
      await navigateTo('/admin/login')
    }
  }

  return { user, ensure, logout }
}
