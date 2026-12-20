import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../../server/utils/password'

describe('password hashing', () => {
  const password = `pw-${randomUUID()}`

  it('hashes with argon2id and a random salt', async () => {
    const a = await hashPassword(password)
    const b = await hashPassword(password)
    expect(a.startsWith('$argon2id$')).toBe(true)
    expect(a).not.toBe(b)
  })

  it('verifies the right password and rejects a wrong one', async () => {
    const hashed = await hashPassword(password)
    expect(await verifyPassword(hashed, password)).toBe(true)
    expect(await verifyPassword(hashed, `${password}x`)).toBe(false)
  })

  it('returns false instead of throwing for a malformed hash', async () => {
    expect(await verifyPassword('not-a-hash', password)).toBe(false)
  })
})
