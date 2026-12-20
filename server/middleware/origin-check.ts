const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Second CSRF layer next to the CSRF token: a state-changing API request must come from this site.
 * Browsers always send Sec-Fetch-Site and (for these methods) Origin, and scripts cannot forge them.
 */
export default defineEventHandler((event) => {
  if (!UNSAFE_METHODS.has(event.method)) return
  if (!getRequestURL(event).pathname.startsWith('/api/')) return

  const blocked = () => createError({ statusCode: 403, statusMessage: 'Cross-origin request blocked' })

  const fetchSite = getRequestHeader(event, 'sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') throw blocked()

  const origin = getRequestHeader(event, 'origin')
  if (origin) {
    let originHost: string
    try {
      originHost = new URL(origin).host
    } catch {
      throw blocked()
    }
    if (originHost !== getRequestHost(event, { xForwardedHost: true })) throw blocked()
  }
})
