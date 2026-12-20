/**
 * Sends signed-out visitors to the login page. This is a convenience for the screens only:
 * the API routes under /api/admin check the session themselves.
 * The refresh cookie is only sent to /api/auth, so a page request cannot renew a session; that happens in the browser.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/admin/login') return
  const { ensure } = useAdminSession()
  if (import.meta.server) {
    // The browser repeats the check and renews an expired session before deciding
    await ensure()
    return
  }
  if (!(await ensure())) return navigateTo('/admin/login')
})
