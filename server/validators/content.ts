import { z } from 'zod'

/** Row ids are cuids; anything else can never match and is a 404 without a query. */
export const RowId = z.string().regex(/^[a-z0-9]{10,40}$/)

/** Slugs that would collide with real routes or files, so no area may use them. */
export const RESERVED_AREA_SLUGS = ['admin', 'api', 'search', 'el', 'en', 'sitemap.xml', 'robots.txt', '_nuxt'] as const

// An empty or blank field means "not set"
const blankToNull = (value: unknown) => (typeof value === 'string' && value.trim() === '' ? null : value)

const requiredText = (max: number) => z.string().trim().min(1).max(max)
const optionalText = (max: number) =>
  z.preprocess(blankToNull, z.string().trim().max(max).nullish().transform((value) => value ?? null))

/** A slug is optional: blank means "generate it from the Greek title". Letters, digits and single hyphens only. */
const optionalSlug = z.preprocess(
  blankToNull,
  z
    .string()
    .trim()
    .toLowerCase()
    .max(120)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .nullish()
    .transform((value) => value ?? null),
)

const order = z.number().int().min(0).max(9999).default(0)

export const areaInput = z
  .object({
    slug: optionalSlug,
    nameEl: requiredText(200),
    nameEn: optionalText(200),
    introEl: z.string().trim().max(5000).default(''),
    introEn: optionalText(5000),
    order,
    published: z.boolean().default(false),
  })
  .strict()
export type AreaInput = z.infer<typeof areaInput>

const fact = z
  .object({
    labelEl: requiredText(200),
    labelEn: optionalText(200),
    valueEl: requiredText(500),
    valueEn: optionalText(500),
  })
  .strict()

const coordinate = (min: number, max: number) =>
  z.preprocess(blankToNull, z.number().min(min).max(max).nullish().transform((value) => value ?? null))

export const placeInput = z
  .object({
    areaId: RowId,
    section: z.enum(['SIGHTSEEING', 'ENVIRONMENT']),
    slug: optionalSlug,
    titleEl: requiredText(200),
    titleEn: optionalText(200),
    bodyEl: requiredText(20000),
    bodyEn: optionalText(20000),
    localityEl: optionalText(100),
    localityEn: optionalText(100),
    lat: coordinate(-90, 90),
    lng: coordinate(-180, 180),
    facts: z.array(fact).max(30).default([]),
    order,
    published: z.boolean().default(false),
  })
  .strict()
  // A map pin needs both coordinates
  .refine((value) => (value.lat === null) === (value.lng === null), {
    message: 'lat and lng must be given together',
    path: ['lat'],
  })
export type PlaceInput = z.infer<typeof placeInput>

export const siteTextInput = z
  .object({
    valueEl: z.string().trim().max(5000),
    valueEn: optionalText(5000),
  })
  .strict()
export type SiteTextInput = z.infer<typeof siteTextInput>
