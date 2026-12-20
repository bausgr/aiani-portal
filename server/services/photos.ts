import { createError } from 'h3'
import { Prisma } from '../../generated/prisma/client'
import { blobStore, deleteBlobsQuietly, getBlobHost, isOwnBlobUrl, isPhotoPath } from '../utils/blob'
import type { BlobStore } from '../utils/blob'
import { prisma } from '../utils/prisma'
import { MAX_PHOTOS_PER_PLACE } from '../validators/photos'
import type { PhotoCreateInput, PhotoPatchInput } from '../validators/photos'

const invalid = (...fields: string[]) => createError({ statusCode: 400, statusMessage: 'Invalid input', data: { fields } })
const notFound = () => createError({ statusCode: 404, statusMessage: 'Not found' })

/** What the admin screens need to show and edit a photo. */
export const adminPhotoSelect = {
  id: true,
  url: true,
  width: true,
  height: true,
  altEl: true,
  altEn: true,
  captionEl: true,
  captionEn: true,
  order: true,
} satisfies Prisma.PhotoSelect

/**
 * Adds an uploaded file to a place or an area, at the end of the order.
 * The address must be on this site's own Blob store, so an admin (or a forged request) cannot point a photo at any other site.
 */
export async function registerPhoto(input: PhotoCreateInput, host: string | null = getBlobHost()) {
  if (!host) throw createError({ statusCode: 503, statusMessage: 'Photo storage is not configured' })
  if (!isOwnBlobUrl(input.url, host) || !isPhotoPath(input.url)) throw invalid('url')
  if (await prisma.photo.count({ where: { url: input.url } })) {
    throw createError({ statusCode: 409, statusMessage: 'This file is already registered' })
  }

  const owner = input.placeId ? { placeId: input.placeId } : { areaId: input.areaId }
  const exists = input.placeId
    ? await prisma.place.count({ where: { id: input.placeId } })
    : await prisma.area.count({ where: { id: input.areaId } })
  if (!exists) throw invalid(input.placeId ? 'placeId' : 'areaId')

  const siblings = await prisma.photo.aggregate({ where: owner, _max: { order: true }, _count: true })
  if (siblings._count >= MAX_PHOTOS_PER_PLACE) {
    throw createError({ statusCode: 409, statusMessage: 'Too many photos here' })
  }
  return prisma.photo.create({
    data: { ...owner, url: input.url, width: input.width, height: input.height, order: (siblings._max.order ?? -1) + 1 },
    select: adminPhotoSelect,
  })
}

/** All photos of a place or of an area, in display order. */
export async function listPhotos(owner: { placeId: string } | { areaId: string }) {
  const exists =
    'placeId' in owner
      ? await prisma.place.count({ where: { id: owner.placeId } })
      : await prisma.area.count({ where: { id: owner.areaId } })
  if (!exists) throw notFound()
  return prisma.photo.findMany({ where: owner, select: adminPhotoSelect, orderBy: [{ order: 'asc' }, { createdAt: 'asc' }] })
}

export async function updatePhoto(id: string, input: PhotoPatchInput) {
  const data: Prisma.PhotoUpdateInput = {}
  if (input.altEl !== undefined) data.altEl = input.altEl
  if (input.altEn !== undefined) data.altEn = input.altEn
  if (input.captionEl !== undefined) data.captionEl = input.captionEl
  if (input.captionEn !== undefined) data.captionEn = input.captionEn
  try {
    return await prisma.photo.update({ where: { id }, data, select: adminPhotoSelect })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') throw notFound()
    throw error
  }
}

/** Deletes the row first, then the Blob file; the area panorama pointing at it is cleared by the database. */
export async function deletePhoto(id: string, store: BlobStore = blobStore, host: string | null = getBlobHost()): Promise<void> {
  const photo = await prisma.photo.findUnique({ where: { id }, select: { url: true } })
  if (!photo) throw notFound()
  await prisma.photo.delete({ where: { id } })
  await deleteBlobsQuietly([photo.url], store, host)
}

/** The ids must be exactly the place's photo ids, each once, in the new order. */
export async function reorderPlacePhotos(placeId: string, ids: string[]): Promise<void> {
  if (!(await prisma.place.count({ where: { id: placeId } }))) throw notFound()
  const current = await prisma.photo.findMany({ where: { placeId }, select: { id: true } })
  const wanted = new Set(ids)
  const isPermutation = wanted.size === ids.length && ids.length === current.length && current.every((p) => wanted.has(p.id))
  if (!isPermutation) throw invalid('ids')
  await prisma.$transaction(ids.map((id, order) => prisma.photo.update({ where: { id }, data: { order } })))
}

/** The panorama photo of an area: one of its own photos or of its places' photos, or none. */
export async function setAreaPanel(areaId: string, photoId: string | null): Promise<void> {
  if (!(await prisma.area.count({ where: { id: areaId } }))) throw notFound()
  if (photoId !== null) {
    const belongs = await prisma.photo.count({ where: { id: photoId, OR: [{ areaId }, { place: { areaId } }] } })
    if (!belongs) throw invalid('photoId')
  }
  await prisma.area.update({ where: { id: areaId }, data: { panelPhotoId: photoId } })
}
