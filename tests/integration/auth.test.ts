// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { SignJWT } from 'jose'
import { setup, url } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { hashPassword } from '../../server/utils/password'
import { JWT_AUDIENCE, JWT_ISSUER } from '../../server/utils/tokens'
import { prisma, resetDb } from './db'
import { Client } from './http'

const EMAIL = 'admin@example.test'
const PASSWORD = `pw-${randomUUID()}`

let counter = 0
const freshIp = () => `10.1.${Math.floor(++counter / 250)}.${(counter % 250) + 1}`

async function createAdmin(overrides: { active?: boolean } = {}) {
  return prisma.user.create({
    data: { email: EMAIL, passwordHash: await hashPassword(PASSWORD), ...overrides },
  })
}

async function newClient(): Promise<Client> {
  const client = new Client(freshIp())
  await client.primeCsrf()
  return client
}

async function loggedInClient(): Promise<Client> {
  const client = await newClient()
  const res = await client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: PASSWORD } })
  expect(res.status).toBe(200)
  return client
}

describe('auth', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  describe('login', () => {
    it('signs in, sets httpOnly cookies and never returns the password hash', async () => {
      await createAdmin()
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: PASSWORD } })
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.user).toMatchObject({ email: EMAIL, role: 'ADMIN' })
      expect(JSON.stringify(body)).not.toContain('passwordHash')
      const setCookies = res.headers.getSetCookie().join('\n')
      expect(setCookies).toMatch(/access=.*HttpOnly/i)
      expect(setCookies).toMatch(/refresh=.*HttpOnly/i)
      expect(setCookies).toMatch(/SameSite=Strict/i)
      expect(setCookies).toMatch(/refresh=[^\n]*Path=\/api\/auth/i)
    })

    it('treats the email case-insensitively', async () => {
      await createAdmin()
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', {
        method: 'POST',
        json: { email: EMAIL.toUpperCase(), password: PASSWORD },
      })
      expect(res.status).toBe(200)
    })

    it('answers a wrong password and an unknown email identically', async () => {
      await createAdmin()
      const client = await newClient()
      const wrong = await client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: 'nope-nope-nope' } })
      const unknown = await client.fetch('/api/auth/login', { method: 'POST', json: { email: 'who@example.test', password: 'nope-nope-nope' } })
      expect(wrong.status).toBe(401)
      expect(unknown.status).toBe(401)
      expect((await wrong.json()).statusMessage).toBe((await unknown.json()).statusMessage)
    })

    it('rejects an inactive user even with the right password', async () => {
      await createAdmin({ active: false })
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: PASSWORD } })
      expect(res.status).toBe(401)
    })

    it('rejects malformed input with 400', async () => {
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', { method: 'POST', json: { email: 'not-an-email', password: '' } })
      expect(res.status).toBe(400)
    })
  })

  describe('protected routes', () => {
    it('returns 401 without a session', async () => {
      const client = await newClient()
      expect((await client.fetch('/api/auth/me')).status).toBe(401)
      expect((await client.fetch('/api/admin/ping')).status).toBe(401)
    })

    it('lets a signed-in admin through', async () => {
      await createAdmin()
      const client = await loggedInClient()
      const me = await client.fetch('/api/auth/me')
      expect(me.status).toBe(200)
      expect((await me.json()).user.email).toBe(EMAIL)
      expect((await client.fetch('/api/admin/ping')).status).toBe(200)
    })

    it('rejects an expired access token', async () => {
      const user = await createAdmin()
      const client = await newClient()
      const key = new TextEncoder().encode(process.env.JWT_SECRET)
      const expired = await new SignJWT({ role: 'ADMIN' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuer(JWT_ISSUER)
        .setAudience(JWT_AUDIENCE)
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(key)
      client.setCookie('access', expired)
      expect((await client.fetch('/api/admin/ping')).status).toBe(401)
    })

    it('rejects an access token signed with another secret', async () => {
      const user = await createAdmin()
      const client = await newClient()
      const forged = await new SignJWT({ role: 'ADMIN' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuer(JWT_ISSUER)
        .setAudience(JWT_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(new TextEncoder().encode(`other-${randomUUID()}-${randomUUID()}`))
      client.setCookie('access', forged)
      expect((await client.fetch('/api/admin/ping')).status).toBe(401)
    })

    it('stops accepting a valid token once the user is deactivated', async () => {
      const user = await createAdmin()
      const client = await loggedInClient()
      await prisma.user.update({ where: { id: user.id }, data: { active: false } })
      expect((await client.fetch('/api/admin/ping')).status).toBe(401)
    })
  })

  describe('refresh and logout', () => {
    it('rotates the refresh token and rejects the old one', async () => {
      await createAdmin()
      const client = await loggedInClient()
      const first = client.cookie('refresh')!
      const res = await client.fetch('/api/auth/refresh', { method: 'POST' })
      expect(res.status).toBe(200)
      const second = client.cookie('refresh')!
      expect(second).not.toBe(first)

      const replay = new Client(freshIp())
      await replay.primeCsrf()
      replay.setCookie('refresh', first)
      expect((await replay.fetch('/api/auth/refresh', { method: 'POST' })).status).toBe(401)
    })

    it('treats reuse of a rotated token as theft and revokes the whole session', async () => {
      await createAdmin()
      const client = await loggedInClient()
      const stolen = client.cookie('refresh')!
      await client.fetch('/api/auth/refresh', { method: 'POST' })

      const thief = new Client(freshIp())
      await thief.primeCsrf()
      thief.setCookie('refresh', stolen)
      expect((await thief.fetch('/api/auth/refresh', { method: 'POST' })).status).toBe(401)

      // the legitimate client's newest token was revoked as well
      expect((await client.fetch('/api/auth/refresh', { method: 'POST' })).status).toBe(401)
    })

    it('stores only a hash of the refresh token', async () => {
      await createAdmin()
      const client = await loggedInClient()
      const raw = client.cookie('refresh')!
      const rows = await prisma.refreshToken.findMany()
      expect(rows).toHaveLength(1)
      expect(rows[0]!.tokenHash).not.toBe(raw)
      expect(rows[0]!.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    })

    it('logs out: revokes the refresh token and clears the cookies', async () => {
      await createAdmin()
      const client = await loggedInClient()
      const refresh = client.cookie('refresh')!
      const res = await client.fetch('/api/auth/logout', { method: 'POST' })
      expect(res.status).toBe(200)
      expect(client.cookie('access')).toBeUndefined()
      expect(client.cookie('refresh')).toBeUndefined()

      const replay = new Client(freshIp())
      await replay.primeCsrf()
      replay.setCookie('refresh', refresh)
      expect((await replay.fetch('/api/auth/refresh', { method: 'POST' })).status).toBe(401)
    })
  })

  describe('request protection', () => {
    it('rejects a state-changing request without a CSRF token', async () => {
      await createAdmin()
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', {
        method: 'POST',
        json: { email: EMAIL, password: PASSWORD },
        csrf: false,
      })
      expect(res.status).toBe(403)
    })

    it('rejects a cross-origin state-changing request even with a valid CSRF token', async () => {
      await createAdmin()
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', {
        method: 'POST',
        json: { email: EMAIL, password: PASSWORD },
        headers: { origin: 'https://evil.example' },
      })
      expect(res.status).toBe(403)
      expect((await res.json()).statusMessage).toBe('Cross-origin request blocked')
    })

    it('accepts a same-origin request that carries an Origin header', async () => {
      await createAdmin()
      const client = await newClient()
      const res = await client.fetch('/api/auth/login', {
        method: 'POST',
        json: { email: EMAIL, password: PASSWORD },
        headers: { origin: new URL(url('/')).origin },
      })
      expect(res.status).toBe(200)
    })

    it('rate limits login to 5 attempts a minute per visitor, not per server', async () => {
      const client = await newClient()
      const attempt = () =>
        client.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: 'nope-nope-nope' } })
      for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401)
      expect((await attempt()).status).toBe(429)

      const other = await newClient()
      const res = await other.fetch('/api/auth/login', { method: 'POST', json: { email: EMAIL, password: 'nope-nope-nope' } })
      expect(res.status).toBe(401)
    })
  })
})
