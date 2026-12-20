import { handleUpload } from '@vercel/blob/client'
import type { HandleUploadBody } from '@vercel/blob/client'
import { requireAdmin } from '../../utils/auth'
import { UPLOAD_CONSTRAINTS, getBlobHost, isAllowedUploadPath } from '../../utils/blob'

/**
 * Issues a short-lived Blob upload token to a signed-in administrator, so the browser can send the file straight to Blob
 * (Vercel functions accept at most 4.5 MB). Only token requests are served: Blob's "upload completed" callback carries
 * no session and no CSRF token, and is not needed because the browser registers the photo itself afterwards.
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  if (!getBlobHost()) throw createError({ statusCode: 503, statusMessage: 'Photo storage is not configured' })

  const body = await readBody<HandleUploadBody>(event)
  if (body?.type !== 'blob.generate-client-token') {
    throw createError({ statusCode: 400, statusMessage: 'Unsupported request' })
  }
  try {
    return await handleUpload({
      body,
      request: toWebRequest(event),
      onBeforeGenerateToken: async (pathname) => {
        if (!isAllowedUploadPath(pathname)) throw new Error('Invalid file name')
        return { ...UPLOAD_CONSTRAINTS }
      },
    })
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'This file cannot be uploaded' })
  }
})
