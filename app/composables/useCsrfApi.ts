type ApiOptions = Parameters<typeof $fetch>[1]

// One renewal at a time, for the whole page: refresh tokens rotate, so a second refresh started while the first is still
// running would present an already used token and get every session of the user revoked.
let renewing: Promise<boolean> | null = null

/** Renews the session through the refresh cookie. Callers that overlap share one request. True when it worked. */
export function renewAdminSession(csrf: string): Promise<boolean> {
  renewing ??= $fetch('/api/auth/refresh', { method: 'POST', headers: { 'csrf-token': csrf } })
    .then(() => true)
    .catch(() => false)
    .finally(() => {
      renewing = null
    })
  return renewing
}

/**
 * `$fetch` for the admin screens. It sends the CSRF token header on every call, and when the 15-minute access token has
 * expired (401) it renews the session through the refresh cookie once and repeats the request, so a form being filled in
 * or an upload in progress is not lost. Only when the renewal fails is the visitor sent to the login page.
 * (nuxt-security already provides `useCsrfFetch` for `useFetch`; this is the `$fetch` counterpart.)
 * Call it in setup, then use the returned function in handlers.
 */
export function useCsrfApi() {
  const { csrf } = useCsrf()
  const nuxtApp = useNuxtApp()
  const send = $fetch.create({ headers: { 'csrf-token': csrf } })

  return async function api<T = unknown>(url: string, options?: ApiOptions): Promise<T> {
    try {
      return (await send(url, options as never)) as T
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      // The login and refresh calls themselves never trigger a renewal
      if (status !== 401 || url.startsWith('/api/auth/')) throw error
      if (!import.meta.client || !(await renewAdminSession(csrf))) {
        if (import.meta.client) await nuxtApp.runWithContext(() => navigateTo('/admin/login'))
        throw error
      }
      return (await send(url, options as never)) as T
    }
  }
}
