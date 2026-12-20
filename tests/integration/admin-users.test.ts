// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { setup } from '@nuxt/test-utils/e2e'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { hashPassword } from '../../server/utils/password'
import { prisma, resetDb } from './db'
import { Client } from './http'

const ADMIN_EMAIL = 'admin@example.test'
const ADMIN_PASSWORD = `pw-${randomUUID()}`
const NEW_PASSWORD = `new-${randomUUID()}`

let counter = 0
const freshIp = () => `10.2.${Math.floor(++counter / 250)}.${(counter % 250) + 1}`

async function createUser(email: string, password: string, active = true) {
  return prisma.user.create({ data: { email, passwordHash: await hashPassword(password), active } })
}

async function newClient(): Promise<Client> {
  const client = new Client(freshIp())
  await client.primeCsrf()
  return client
}

async function login(email: string, password: string): Promise<Client> {
  const client = await newClient()
  const res = await client.fetch('/api/auth/login', { method: 'POST', json: { email, password } })
  expect(res.status).toBe(200)
  return client
}

describe('admin users', async () => {
  await setup({ rootDir: '.', setupTimeout: 600_000 })

  beforeEach(async () => {
    await resetDb()
  })

  afterAll(async () => {
    await prisma.$disconnect()
  })

  it('refuses every users route without a session', async () => {
    const client = await newClient()
    expect((await client.fetch('/api/admin/users')).status).toBe(401)
    expect((await client.fetch('/api/admin/users', { method: 'POST', json: { email: 'a@example.test', password: NEW_PASSWORD } })).status).toBe(401)
    expect((await client.fetch('/api/admin/users/abcdefghijk', { method: 'PATCH', json: { active: false } })).status).toBe(401)
  })

  it('lists users without ever exposing a password hash', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const res = await client.fetch('/api/admin/users')
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).not.toMatch(/passwordHash|argon2/i)
    expect(JSON.parse(text).users[0]).toMatchObject({ email: ADMIN_EMAIL, role: 'ADMIN', active: true })
  })

  it('creates an admin, normalises the email, and the new admin can sign in', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const res = await client.fetch('/api/admin/users', {
      method: 'POST',
      json: { email: '  New.Admin@Example.test ', password: NEW_PASSWORD },
    })
    expect(res.status).toBe(201)
    expect((await res.json()).user).toMatchObject({ email: 'new.admin@example.test', role: 'ADMIN' })
    await login('new.admin@example.test', NEW_PASSWORD)
  })

  it('returns 400 for a password shorter than 12 characters, a bad email or extra fields', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const post = (json: unknown) => client.fetch('/api/admin/users', { method: 'POST', json })
    expect((await post({ email: 'a@example.test', password: 'short-11-ch' })).status).toBe(400)
    expect((await post({ email: 'not-an-email', password: NEW_PASSWORD })).status).toBe(400)
    expect((await post({ email: 'a@example.test', password: NEW_PASSWORD, role: 'OWNER' })).status).toBe(400)
    expect(await prisma.user.count()).toBe(1)
  })

  it('returns 409 for a duplicate email', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const res = await client.fetch('/api/admin/users', {
      method: 'POST',
      json: { email: ADMIN_EMAIL.toUpperCase(), password: NEW_PASSWORD },
    })
    expect(res.status).toBe(409)
  })

  it('returns 400 when an admin deactivates their own account', async () => {
    const me = await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const res = await client.fetch(`/api/admin/users/${me.id}`, { method: 'PATCH', json: { active: false } })
    expect(res.status).toBe(400)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: me.id } })).active).toBe(true)
  })

  it('deactivating a user revokes their refresh token and blocks their access', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const other = await createUser('other@example.test', NEW_PASSWORD)
    const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const victim = await login('other@example.test', NEW_PASSWORD)
    expect((await victim.fetch('/api/admin/users')).status).toBe(200)

    const res = await admin.fetch(`/api/admin/users/${other.id}`, { method: 'PATCH', json: { active: false } })
    expect(res.status).toBe(200)
    expect((await res.json()).user.active).toBe(false)

    // The still-valid access cookie stops working at once, and the refresh token no longer rotates
    expect((await victim.fetch('/api/admin/users')).status).toBe(401)
    expect((await victim.fetch('/api/auth/refresh', { method: 'POST' })).status).toBe(401)
    expect(await prisma.refreshToken.count({ where: { userId: other.id, revokedAt: null } })).toBe(0)
  })

  it('a password reset revokes sessions and the new password works', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const other = await createUser('other@example.test', 'old-password-123')
    const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const victim = await login('other@example.test', 'old-password-123')

    const res = await admin.fetch(`/api/admin/users/${other.id}`, { method: 'PATCH', json: { password: NEW_PASSWORD } })
    expect(res.status).toBe(200)
    expect((await victim.fetch('/api/auth/refresh', { method: 'POST' })).status).toBe(401)
    await login('other@example.test', NEW_PASSWORD)
  })

  it('answers 404 for an unknown or malformed id and 400 for an empty change', async () => {
    const me = await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    expect((await client.fetch('/api/admin/users/abcdefghijklmnop', { method: 'PATCH', json: { active: true } })).status).toBe(404)
    expect((await client.fetch('/api/admin/users/..%2F..', { method: 'PATCH', json: { active: true } })).status).toBe(404)
    expect((await client.fetch(`/api/admin/users/${me.id}`, { method: 'PATCH', json: {} })).status).toBe(400)
  })

  it('refuses a state-changing request without the CSRF token', async () => {
    await createUser(ADMIN_EMAIL, ADMIN_PASSWORD)
    const client = await login(ADMIN_EMAIL, ADMIN_PASSWORD)
    const res = await client.fetch('/api/admin/users', {
      method: 'POST',
      csrf: false,
      json: { email: 'x@example.test', password: NEW_PASSWORD },
    })
    expect(res.status).toBe(403)
  })
})
