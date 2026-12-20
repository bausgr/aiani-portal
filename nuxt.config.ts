import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'

const FIVE_MINUTES = 5 * 60 * 1000

/**
 * The generated Prisma client sets `__dirname` from `import.meta.url`. When Nitro bundles it, that URL
 * becomes the placeholder `file:///_entry.js` and the server crashes at start-up. The global is only used
 * to find query-engine files, which the Postgres driver adapter does not need, so point it at the cwd.
 */
const prismaDirnamePatch = {
  name: 'prisma-client-dirname',
  load(id: string) {
    if (!/generated[\\/]prisma[\\/]client\.ts$/.test(id)) return null
    const source = readFileSync(id, 'utf8')
    const patched = source.replace(
      "globalThis['__dirname'] = path.dirname(fileURLToPath(import.meta.url))",
      "globalThis['__dirname'] = process.cwd()",
    )
    // Fail the build rather than ship a server that crashes at start-up if a Prisma update changes that line
    if (patched === source) {
      throw new Error('prisma-client-dirname: the __dirname line in generated/prisma/client.ts was not found, update the patch in nuxt.config.ts')
    }
    return patched
  },
}

export default defineNuxtConfig({
  compatibilityDate: '2026-12-19',
  devtools: { enabled: false },
  modules: ['@nuxt/eslint', '@nuxtjs/i18n', '@nuxt/fonts', 'nuxt-security'],
  i18n: {
    strategy: 'prefix',
    defaultLocale: 'el',
    // The bare address always goes to /el (see routeRules), never guessed from the browser
    detectBrowserLanguage: false,
    locales: [
      { code: 'el', language: 'el-GR', name: 'Ελληνικά', file: 'el.json' },
      { code: 'en', language: 'en-GB', name: 'English', file: 'en.json' },
    ],
  },
  fonts: {
    families: [
      { name: 'Literata', provider: 'google', weights: ['400 700'], styles: ['normal', 'italic'] },
      { name: 'Inter', provider: 'google', weights: ['400 700'] },
    ],
  },
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  typescript: {
    strict: true,
  },
  nitro: {
    rollupConfig: { plugins: [prismaDirnamePatch] },
  },
  security: {
    // CSRF double-submit token; the module only protects POST/PUT/PATCH by default, so add DELETE.
    csrf: { methodsToProtect: ['POST', 'PUT', 'PATCH', 'DELETE'] },
    headers: {
      // Photos are served from Vercel Blob (each store has its own sub-domain); the browser uploads to Blob through connect-src, which stays at the module default
      contentSecurityPolicy: {
        'img-src': ["'self'", 'data:', 'https://*.public.blob.vercel-storage.com'],
      },
    },
    // In-memory limiter (no Redis, by decision): counts are per server instance, see CLAUDE.md.
    rateLimiter: {
      tokensPerInterval: 150,
      interval: FIVE_MINUTES,
      driver: { name: 'lruCache' },
    },
  },
  runtimeConfig: {
    // Public address of the site (not a secret): canonical links, sitemap and robots.txt. Empty = use the request origin.
    public: { siteUrl: process.env.SITE_URL ?? '' },
  },
  routeRules: {
    // The admin area is never indexed, whatever the page itself says
    '/admin/**': { headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
    // Pages are language-prefixed, so the admin area may also be served under /el/admin or /en/admin
    '/el/admin/**': { headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
    '/en/admin/**': { headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
    '/': { redirect: { to: '/el', statusCode: 302 } },
    // nuxt-security does not charge a token for the first request in a window, so 4 tokens = 5 attempts a minute.
    '/api/auth/login': { security: { rateLimiter: { tokensPerInterval: 4, interval: 60 * 1000 } } },
    '/api/auth/refresh': { security: { rateLimiter: { tokensPerInterval: 4, interval: 60 * 1000 } } },
  },
})
