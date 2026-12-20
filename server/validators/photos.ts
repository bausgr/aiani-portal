import { z } from 'zod'
import { RowId } from './content'

export const MAX_PHOTOS_PER_PLACE = 200

const blankToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value)
const optionalText = (max: number) => z.preprocess(blankToNull, z.string().trim().max(max).nullable())

/** Registers an uploaded file for exactly one place or one area. */
export const photoCreateInput = z
  .object({
    placeId: RowId.optional(),
    areaId: RowId.optional(),
    url: z.string().trim().max(2000),
    width: z.number().int().min(1).max(20000),
    height: z.number().int().min(1).max(20000),
  })
  .strict()
  .refine((value) => (value.placeId === undefined) !== (value.areaId === undefined), {
    message: 'Give either placeId or areaId',
    path: ['placeId'],
  })
export type PhotoCreateInput = z.infer<typeof photoCreateInput>

/** Only the texts can change; an omitted field is left alone, a blank alt becomes "not set". */
export const photoPatchInput = z
  .object({
    altEl: optionalText(300).optional(),
    altEn: optionalText(300).optional(),
    captionEl: z.string().trim().max(1000).optional(),
    captionEn: optionalText(1000).optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: 'Nothing to change' })
export type PhotoPatchInput = z.infer<typeof photoPatchInput>

export const photoOrderInput = z.object({ ids: z.array(RowId).min(1).max(MAX_PHOTOS_PER_PLACE) }).strict()

export const panelInput = z.object({ photoId: RowId.nullable() }).strict()
