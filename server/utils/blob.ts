import { del } from '@vercel/blob'

/** What the browser may upload. The size is enforced by Blob itself through the signed client token. */
export const UPLOAD_CONSTRAINTS = {
  allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp'],
  maximumSizeInBytes: 12 * 1024 * 1024,
  addRandomSuffix: true,
}

/** Uploaded files live under photos/ and are images by extension; the browser picks the name, Blob adds a random suffix. */
const UPLOAD_PATH = /^photos\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(jpe?g|png|webp)$/i

export function isAllowedUploadPath(pathname: string): boolean {
  return UPLOAD_PATH.test(pathname)
}

/**
 * Public files of a store are served from `<store id>.public.blob.vercel-storage.com`, and the store id is the
 * fourth part of the read-write token (`vercel_blob_rw_<store id>_<secret>`). Only the id is used; the token is never output.
 */
export function blobHostFromToken(token: string | undefined): string | null {
  const storeId = token?.split('_')[3]
  if (!storeId || !/^[A-Za-z0-9]+$/.test(storeId)) return null
  return `${storeId.toLowerCase()}.public.blob.vercel-storage.com`
}

export function getBlobHost(): string | null {
  return blobHostFromToken(process.env.BLOB_READ_WRITE_TOKEN)
}

/** True only for an https address on exactly this store's host, without credentials or a port. */
export function isOwnBlobUrl(value: string, host: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  return url.protocol === 'https:' && url.hostname === host && url.port === '' && !url.username && !url.password
}

/** Photos are only ever uploaded under photos/, so a registered address must be there too (not e.g. another file in the store). */
export function isPhotoPath(value: string): boolean {
  try {
    return new URL(value).pathname.startsWith('/photos/')
  } catch {
    return false
  }
}

/** The one Blob operation the app needs besides uploads; an interface so tests can count calls without a network. */
export interface BlobStore {
  del(urls: string[]): Promise<void>
}

export const blobStore: BlobStore = {
  async del(urls) {
    if (urls.length) await del(urls)
  },
}

/**
 * Removes Blob files after their database rows are gone. A failure leaves an unused file behind, which is harmless,
 * so it is logged (count only, never addresses or tokens) instead of failing the request.
 */
export async function deleteBlobsQuietly(
  urls: string[],
  store: BlobStore = blobStore,
  host: string | null = getBlobHost(),
): Promise<void> {
  // Only files of this site's own store are ever sent to Blob for deletion (migrated or foreign addresses are skipped)
  const own = host ? urls.filter((url) => isOwnBlobUrl(url, host)) : []
  if (!own.length) return
  try {
    await store.del(own)
  } catch {
    console.warn(`Could not delete ${own.length} unused file(s) from Blob storage`)
  }
}
