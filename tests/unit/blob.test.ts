import { describe, expect, it, vi } from 'vitest'
import {
  UPLOAD_CONSTRAINTS,
  blobHostFromToken,
  deleteBlobsQuietly,
  isAllowedUploadPath,
  isOwnBlobUrl,
  isPhotoPath,
} from '../../server/utils/blob'

const HOST = 'teststore.public.blob.vercel-storage.com'

describe('blobHostFromToken', () => {
  it('derives the public host from the store id in the token', () => {
    expect(blobHostFromToken('vercel_blob_rw_TestStore_secret123')).toBe(HOST)
  })

  it('returns null for a missing or malformed token', () => {
    expect(blobHostFromToken(undefined)).toBeNull()
    expect(blobHostFromToken('')).toBeNull()
    expect(blobHostFromToken('nonsense')).toBeNull()
    expect(blobHostFromToken('vercel_blob_rw__secret')).toBeNull()
    expect(blobHostFromToken('vercel_blob_rw_evil.com/x_secret')).toBeNull()
  })
})

describe('isOwnBlobUrl', () => {
  it('accepts an https address on exactly the store host', () => {
    expect(isOwnBlobUrl(`https://${HOST}/photos/a-x1.jpg`, HOST)).toBe(true)
  })

  it.each([
    ['another host', 'https://other.public.blob.vercel-storage.com/a.jpg'],
    ['a look-alike host', `https://${HOST}.evil.test/a.jpg`],
    ['a sub-domain of the host', `https://x.${HOST}/a.jpg`],
    ['plain http', `http://${HOST}/a.jpg`],
    ['credentials', `https://user:pw@${HOST}/a.jpg`],
    ['a port', `https://${HOST}:8443/a.jpg`],
    ['a non-URL', 'not a url'],
    ['a javascript address', 'javascript:alert(1)'],
  ])('refuses %s', (_name, url) => {
    expect(isOwnBlobUrl(url, HOST)).toBe(false)
  })
})

describe('isPhotoPath', () => {
  it('accepts addresses under /photos/ only', () => {
    expect(isPhotoPath(`https://${HOST}/photos/a-x1.jpg`)).toBe(true)
    expect(isPhotoPath(`https://${HOST}/other/a.jpg`)).toBe(false)
    expect(isPhotoPath(`https://${HOST}/photosx/a.jpg`)).toBe(false)
    expect(isPhotoPath('not a url')).toBe(false)
  })
})

describe('isAllowedUploadPath', () => {
  it('accepts photos/<name>.<image extension>', () => {
    expect(isAllowedUploadPath('photos/naos.JPG')).toBe(true)
    expect(isAllowedUploadPath('photos/a_b-c.1.webp')).toBe(true)
  })

  it.each(['naos.jpg', 'photos/../secret.jpg', 'photos/a/b.jpg', 'photos/x.svg', 'photos/x.jpg.exe', 'photos/.jpg', '/photos/a.jpg'])(
    'refuses %s',
    (path) => {
      expect(isAllowedUploadPath(path)).toBe(false)
    },
  )
})

describe('UPLOAD_CONSTRAINTS', () => {
  it('allows only JPEG, PNG and WebP up to 12 MB with a random suffix', () => {
    expect(UPLOAD_CONSTRAINTS.allowedContentTypes).toEqual(['image/jpeg', 'image/png', 'image/webp'])
    expect(UPLOAD_CONSTRAINTS.maximumSizeInBytes).toBe(12 * 1024 * 1024)
    expect(UPLOAD_CONSTRAINTS.addRandomSuffix).toBe(true)
  })
})

describe('deleteBlobsQuietly', () => {
  const own = `https://${HOST}/photos/a.jpg`

  it('sends only own-store files, in one call', async () => {
    const del = vi.fn(async () => {})
    await deleteBlobsQuietly([own, 'https://elsewhere.test/b.jpg'], { del }, HOST)
    expect(del).toHaveBeenCalledTimes(1)
    expect(del).toHaveBeenCalledWith([own])
  })

  it('does not call Blob when nothing qualifies or storage is not configured', async () => {
    const del = vi.fn(async () => {})
    await deleteBlobsQuietly(['https://elsewhere.test/b.jpg'], { del }, HOST)
    await deleteBlobsQuietly([own], { del }, null)
    expect(del).not.toHaveBeenCalled()
  })

  it('swallows a Blob failure without leaking the address', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(deleteBlobsQuietly([own], { del: async () => { throw new Error(`boom ${own}`) } }, HOST)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0]![0])).not.toContain(own)
    warn.mockRestore()
  })
})
