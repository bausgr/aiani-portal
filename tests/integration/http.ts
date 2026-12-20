import { url } from '@nuxt/test-utils/e2e'

type Init = Omit<RequestInit, 'body'> & { json?: unknown; csrf?: boolean }

/**
 * Minimal cookie-keeping HTTP client for the integration tests.
 * Every client sends its own fake X-Forwarded-For so the rate limiter treats it as a separate visitor.
 */
export class Client {
  private jar = new Map<string, string>()
  private csrfToken = ''

  constructor(private readonly ip: string) {}

  cookie(name: string): string | undefined {
    return this.jar.get(name)
  }

  setCookie(name: string, value: string): void {
    this.jar.set(name, value)
  }

  /** Loads a rendered page so the server sets the CSRF cookie, and remembers the token from its meta tag. */
  async primeCsrf(): Promise<void> {
    // "/" redirects to the Greek site, so ask for the real page
    const res = await this.fetch('/el')
    const html = await res.text()
    const match = html.match(/<meta name="csrf-token" content="([^"]+)"/)
    if (!match) throw new Error(`CSRF meta tag not found on /el (status ${res.status})`)
    this.csrfToken = match[1]!
  }

  async fetch(path: string, init: Init = {}): Promise<Response> {
    const { json, csrf = true, ...rest } = init
    const headers = new Headers(rest.headers)
    headers.set('x-forwarded-for', this.ip)
    if (this.jar.size) {
      headers.set('cookie', [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '))
    }
    if (csrf && this.csrfToken && !headers.has('csrf-token')) headers.set('csrf-token', this.csrfToken)
    let body: string | undefined
    if (json !== undefined) {
      headers.set('content-type', 'application/json')
      body = JSON.stringify(json)
    }
    const res = await fetch(url(path), { ...rest, headers, body, redirect: 'manual' })
    for (const line of res.headers.getSetCookie()) {
      const [pair = '', ...attrs] = line.split(';')
      const eq = pair.indexOf('=')
      const name = pair.slice(0, eq).trim()
      const value = pair.slice(eq + 1).trim()
      const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a))
      if (!value || expired) this.jar.delete(name)
      else this.jar.set(name, value)
    }
    return res
  }
}
