import { createError, deleteCookie, getCookie, setCookie } from 'h3'
import type { H3Event } from 'h3'
import { prisma } from './prisma'
import {
  ACCESS_TTL_SECONDS,
  REFRESH_TTL_SECONDS,
  hashToken,
  newRefreshToken,
  signAccessToken,
  verifyAccessToken,
} from './tokens'

export const ACCESS_COOKIE = 'access'
export const REFRESH_COOKIE = 'refresh'
const REFRESH_PATH = '/api/auth'

export interface SessionUser {
  id: string
  email: string
  role: 'ADMIN'
}

const unauthorized = () => createError({ statusCode: 401, statusMessage: 'Unauthorized' })

const cookieBase = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
})

function toSessionUser(user: { id: string; email: string; role: 'ADMIN' }): SessionUser {
  return { id: user.id, email: user.email, role: user.role }
}

/** Creates a refresh-token row, signs an access token and sets both cookies. */
export async function issueSession(
  event: H3Event,
  user: { id: string; email: string; role: 'ADMIN' },
): Promise<SessionUser> {
  const refresh = newRefreshToken()
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refresh),
      expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
    },
  })
  const access = await signAccessToken({ userId: user.id, role: user.role })
  setCookie(event, ACCESS_COOKIE, access, { ...cookieBase(), path: '/', maxAge: ACCESS_TTL_SECONDS })
  setCookie(event, REFRESH_COOKIE, refresh, { ...cookieBase(), path: REFRESH_PATH, maxAge: REFRESH_TTL_SECONDS })
  return toSessionUser(user)
}

export function clearSessionCookies(event: H3Event): void {
  deleteCookie(event, ACCESS_COOKIE, { ...cookieBase(), path: '/' })
  deleteCookie(event, REFRESH_COOKIE, { ...cookieBase(), path: REFRESH_PATH })
}

/**
 * Exchanges the refresh cookie for a new session. The old token is revoked in one atomic update,
 * so two requests racing with the same token cannot both succeed. Presenting an already-rotated
 * token is treated as theft: every session of that user is revoked.
 */
export async function rotateSession(event: H3Event): Promise<SessionUser> {
  const raw = getCookie(event, REFRESH_COOKIE)
  if (!raw) throw unauthorized()

  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(raw) },
    include: { user: true },
  })
  if (!row) throw unauthorized()

  if (row.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: row.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    throw unauthorized()
  }
  if (row.expiresAt <= new Date() || !row.user.active) throw unauthorized()

  const { count } = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  if (count !== 1) throw unauthorized()

  return issueSession(event, row.user)
}

/** Revokes the presented refresh token (if any) and clears both cookies. */
export async function endSession(event: H3Event): Promise<void> {
  const raw = getCookie(event, REFRESH_COOKIE)
  if (raw) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    })
  }
  clearSessionCookies(event)
}

/**
 * Every admin route calls this first. The user is re-read from the database on each request,
 * so deactivating an account takes effect immediately instead of after the token expires.
 */
export async function requireAdmin(event: H3Event): Promise<SessionUser> {
  const token = getCookie(event, ACCESS_COOKIE)
  if (!token) throw unauthorized()
  const claims = await verifyAccessToken(token)
  if (!claims) throw unauthorized()

  const user = await prisma.user.findUnique({ where: { id: claims.userId } })
  if (!user || !user.active || user.role !== 'ADMIN') throw unauthorized()
  return toSessionUser(user)
}
