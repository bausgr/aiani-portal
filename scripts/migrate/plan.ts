/**
 * Turns the legacy EasyGallery rows into a plan for the new database. Pure functions only (no files, no database),
 * so everything here is covered by unit tests; `run.ts` does the reading and writing.
 */
import { slugify } from '../../shared/utils/slug'
import type { CategoryRow, GalleryRow } from './parse-sql'

export type GapKind =
  | 'missing-file'
  | 'unreadable-file'
  | 'empty-path'
  | 'unlinked-file'
  | 'orphan-category'
  | 'place-no-photo'
  | 'place-no-text'
  | 'place-no-english'
  | 'area-no-intro'
  | 'duplicate-description'

export interface Gap {
  kind: GapKind
  /** What the gap is about, e.g. "place 29 Ναός Κοιμήσεως" or "file 3301.jpg" */
  subject: string
  detail: string
}

export type Section = 'SIGHTSEEING' | 'ENVIRONMENT'

export interface PlannedArea {
  sourceId: number
  slug: string
  nameEl: string
  nameEn: string | null
  introEl: string
  introEn: string | null
  order: number
  published: boolean
}

export interface PlannedPlace {
  sourceId: number
  areaSourceId: number
  section: Section
  slug: string
  titleEl: string
  titleEn: string | null
  bodyEl: string
  bodyEn: string | null
  order: number
  published: boolean
}

export interface PlannedPhoto {
  sourceId: number
  owner: { kind: 'area' | 'place'; sourceId: number }
  /** Name of the file as it is on disk (the database may spell it in another case) */
  file: string
  altEl: string
  altEn: string | null
  captionEl: string
  captionEn: string | null
  order: number
  isDefault: boolean
}

export interface MigrationPlan {
  areas: PlannedArea[]
  places: PlannedPlace[]
  photos: PlannedPhoto[]
  /** Gallery row id of each area's panorama photo */
  panels: Record<number, number>
  gaps: Gap[]
}

/** The five areas, in the order they appear on the site. Their category ids are 14-18. */
export const AREAS: ReadonlyArray<{ id: number; nameEl: string }> = [
  { id: 14, nameEl: 'Αιανή' },
  { id: 15, nameEl: 'Σέρβια' },
  { id: 16, nameEl: 'Βελβεντό' },
  { id: 17, nameEl: 'Καμβούνια' },
  { id: 18, nameEl: 'Λιβαδερό' },
]

/** Sub-categories holding the sights; the others (20, 22, ...) hold the environment places. */
const SIGHTSEEING_GROUPS = new Set([19, 21, 23, 25, 27])
const ENVIRONMENT_GROUPS = new Set([20, 22, 24, 26, 28])

const IMAGE_FILE = /\.jpe?g$/i

/**
 * Photos that have no gallery row in the legacy database but belong to an area, chosen by hand (key: area category id).
 * They follow the area's own rows, in this order; the first one becomes the area's panorama when the area has none.
 * Καμβούνια (17) had no photo of its own, so its card on the home page was empty.
 */
export const EXTRA_AREA_PHOTOS: Readonly<Record<number, readonly string[]>> = {
  17: [
    '3047.jpg', '3048.jpg', '3049.jpg', '3050.jpg', '3057.jpg',
    '3078.jpg', '3079.jpg', '3080.jpg', '3081.jpg', '3082.jpg', '3083.jpg', '3084.jpg', '3085.jpg', '3086.jpg',
    '3087.jpg', '3088.jpg', '3089.jpg', '3090.jpg', '3091.jpg', '3092.jpg', '3093.jpg', '3094.jpg',
  ],
}

/**
 * Photos that have no gallery row in the legacy database but were matched to a place by eye (key: place category id).
 * They follow the place's own photos, in this order. Place names: 31 Αγία Παρασκευή, 32 Μουσείο Μακεδονικού Αγώνα,
 * 36 Ιερός Ναός Αναλήψεως, 41 Πλατανόδασος «Γιαννούκα Βρύση», 42 Φράγμα Ιλαρίωνα.
 */
export const EXTRA_PLACE_PHOTOS: Readonly<Record<number, readonly string[]>> = {
  31: ['3132.jpg', '3133.jpg', '3134.jpg'],
  32: ['2965.jpg', '3012.jpg', '3013.jpg', '3014.jpg', '3015.jpg', '3016.jpg'],
  36: ['3110.jpg'],
  41: ['3130.jpg', '3131.jpg', '3161.jpg', '3162.jpg', '3163.jpg', '3164.jpg'],
  42: ['3023.jpg', '3024.jpg'],
}

/** The file name of a gallery row, or null when the row has none (empty, or only an extension like ".jpg"). */
function fileNameOf(path: string): string | null {
  const name = path.trim()
  return /^[^.\s/\\][^/\\]*\.[A-Za-z0-9]+$/.test(name) ? name : null
}

/** Free slug within a set, adding -2, -3, ... (the same rule the admin uses). */
function uniqueSlug(base: string, taken: Set<string>): string {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`
    if (!taken.has(candidate)) {
      taken.add(candidate)
      return candidate
    }
  }
}

const clean = (text: string) => text.trim()

/** One text shared by all rows, or null when the rows differ or have none. */
function commonText(values: string[]): string | null {
  const first = values[0]
  if (first === undefined || first === '') return null
  return values.every((v) => v === first) ? first : null
}

/**
 * `files` are the names of the photo files on disk; `unreadable` holds the lower-case names among them that are not
 * readable JPEGs. Rows that point at such a file are skipped here, so every later total and gap is already correct.
 */
export function buildPlan(
  categories: CategoryRow[],
  gallery: GalleryRow[],
  files: Set<string>,
  unreadable: Set<string> = new Set(),
  /** Hand-picked photos of areas; the real migration passes EXTRA_AREA_PHOTOS, the tests of other things none */
  extraAreaPhotos: Readonly<Record<number, readonly string[]>> = {},
  /** Hand-matched photos of places; the real migration passes EXTRA_PLACE_PHOTOS */
  extraPlacePhotos: Readonly<Record<number, readonly string[]>> = {},
): MigrationPlan {
  const gaps: Gap[] = []
  const byId = new Map(categories.map((c) => [c.id, c]))
  const lowerFiles = new Map([...files].map((f) => [f.toLowerCase(), f]))

  // Areas
  const areaSlugs = new Set<string>()
  const areas: PlannedArea[] = AREAS.map((a, index) => ({
    sourceId: a.id,
    slug: uniqueSlug(slugify(a.nameEl), areaSlugs),
    nameEl: a.nameEl,
    nameEn: null,
    introEl: clean(byId.get(a.id)?.description ?? ''),
    introEn: null,
    order: index + 1,
    published: true,
  }))
  const areaIds = new Set(areas.map((a) => a.sourceId))

  // Places: a category under a sights/environment sub-category of an area
  const placeSlugs = new Map<number, Set<string>>()
  const places: PlannedPlace[] = []
  const placeCategories = categories
    .filter((c) => {
      const group = byId.get(c.parentId)
      return group !== undefined && areaIds.has(group.parentId) && (SIGHTSEEING_GROUPS.has(group.id) || ENVIRONMENT_GROUPS.has(group.id))
    })
    .sort((a, b) => a.ordering - b.ordering || a.id - b.id)

  const rowsByCid = new Map<number, GalleryRow[]>()
  for (const row of [...gallery].sort((a, b) => a.ordering - b.ordering || a.id - b.id)) {
    rowsByCid.set(row.cid, [...(rowsByCid.get(row.cid) ?? []), row])
  }

  const photos: PlannedPhoto[] = []
  const used = new Set<string>()

  function planPhotos(owner: PlannedPhoto['owner'], rows: GalleryRow[], title: string, shared: { el: boolean; en: boolean }): PlannedPhoto[] {
    const result: PlannedPhoto[] = []
    for (const row of rows) {
      const name = fileNameOf(row.path)
      if (!name) {
        gaps.push({ kind: 'empty-path', subject: `gallery row ${row.id} (${title})`, detail: `path is ${JSON.stringify(row.path)}` })
        continue
      }
      const onDisk = lowerFiles.get(name.toLowerCase())
      if (!onDisk) {
        gaps.push({ kind: 'missing-file', subject: `gallery row ${row.id} (${title})`, detail: `file ${name} was not found` })
        continue
      }
      used.add(onDisk.toLowerCase())
      if (unreadable.has(onDisk.toLowerCase())) {
        gaps.push({ kind: 'unreadable-file', subject: `gallery row ${row.id} (${title})`, detail: `file ${onDisk} is not a readable JPEG` })
        continue
      }
      result.push({
        sourceId: row.id,
        owner,
        file: onDisk,
        altEl: clean(row.name) || title,
        altEn: clean(row.nameEng) || null,
        captionEl: shared.el ? '' : clean(row.description),
        captionEn: shared.en ? null : clean(row.descriptionEng) || null,
        order: row.ordering,
        isDefault: row.isDefault,
      })
    }
    return result
  }

  for (const category of placeCategories) {
    const group = byId.get(category.parentId)!
    const areaId = group.parentId
    const taken = placeSlugs.get(areaId) ?? new Set<string>()
    placeSlugs.set(areaId, taken)
    const titleEl = clean(category.name) || clean(category.title)
    const titleEn = clean(category.nameEng) || clean(category.titleEng) || null
    const rows = rowsByCid.get(category.id) ?? []

    const bodyEl = commonText(rows.map((r) => clean(r.description)))
    const bodyEn = commonText(rows.map((r) => clean(r.descriptionEng)))
    const place: PlannedPlace = {
      sourceId: category.id,
      areaSourceId: areaId,
      section: SIGHTSEEING_GROUPS.has(group.id) ? 'SIGHTSEEING' : 'ENVIRONMENT',
      slug: uniqueSlug(slugify(titleEl) || `place-${category.id}`, taken),
      titleEl,
      titleEn,
      bodyEl: bodyEl ?? '',
      bodyEn,
      order: category.ordering,
      published: category.published,
    }
    places.push(place)

    const planned = planPhotos({ kind: 'place', sourceId: category.id }, rows, titleEl, { el: bodyEl !== null, en: bodyEn !== null })
    // Hand-matched photos without a gallery row; their source id is the number in the file name
    const lastOrder = planned.reduce((max, p) => Math.max(max, p.order), 0)
    for (const [index, wanted] of (extraPlacePhotos[category.id] ?? []).entries()) {
      const onDisk = lowerFiles.get(wanted.toLowerCase())
      if (!onDisk) {
        gaps.push({ kind: 'missing-file', subject: `extra photo of place ${category.id} ${titleEl}`, detail: `file ${wanted} was not found` })
        continue
      }
      used.add(onDisk.toLowerCase())
      if (unreadable.has(onDisk.toLowerCase())) {
        gaps.push({ kind: 'unreadable-file', subject: `extra photo of place ${category.id} ${titleEl}`, detail: `file ${onDisk} is not a readable JPEG` })
        continue
      }
      planned.push({
        sourceId: Number.parseInt(onDisk, 10),
        owner: { kind: 'place', sourceId: category.id },
        file: onDisk,
        altEl: titleEl,
        altEn: titleEn,
        captionEl: '',
        captionEn: null,
        order: lastOrder + index + 1,
        isDefault: false,
      })
    }
    photos.push(...planned)

    const subject = `place ${category.id} ${titleEl}`
    if (planned.length === 0) {
      // A place without photos is still published: the site shows a "no photos yet" caption in its place
      gaps.push({ kind: 'place-no-photo', subject, detail: `${rows.length ? 'none of its rows has a usable file' : 'no gallery rows'}; published with a "no photos yet" caption` })
    }
    if (!place.bodyEl && !planned.some((p) => p.captionEl)) gaps.push({ kind: 'place-no-text', subject, detail: 'no Greek text' })
    if (!place.bodyEn && !planned.some((p) => p.captionEn)) gaps.push({ kind: 'place-no-english', subject, detail: 'no English text' })
  }

  // Rows of the areas themselves
  const panels: Record<number, number> = {}
  for (const area of areas) {
    const rows = rowsByCid.get(area.sourceId) ?? []
    const planned = planPhotos({ kind: 'area', sourceId: area.sourceId }, rows, area.nameEl, { el: false, en: false })
    photos.push(...planned)
    const panel = planned.find((p) => p.isDefault) ?? planned[0]
    // Hand-picked photos without a gallery row; their source id is the number in the file name
    const lastOrder = planned.reduce((max, p) => Math.max(max, p.order), 0)
    for (const [index, wanted] of (extraAreaPhotos[area.sourceId] ?? []).entries()) {
      const onDisk = lowerFiles.get(wanted.toLowerCase())
      if (!onDisk) {
        gaps.push({ kind: 'missing-file', subject: `extra photo of area ${area.nameEl}`, detail: `file ${wanted} was not found` })
        continue
      }
      used.add(onDisk.toLowerCase())
      if (unreadable.has(onDisk.toLowerCase())) {
        gaps.push({ kind: 'unreadable-file', subject: `extra photo of area ${area.nameEl}`, detail: `file ${onDisk} is not a readable JPEG` })
        continue
      }
      planned.push({
        sourceId: Number.parseInt(onDisk, 10),
        owner: { kind: 'area', sourceId: area.sourceId },
        file: onDisk,
        altEl: area.nameEl,
        altEn: null,
        captionEl: '',
        captionEn: null,
        order: lastOrder + index + 1,
        isDefault: false,
      })
      photos.push(planned.at(-1)!)
    }
    if (panel) panels[area.sourceId] = panel.sourceId
    else if (planned[0]) panels[area.sourceId] = planned[0].sourceId
    if (!area.introEl) gaps.push({ kind: 'area-no-intro', subject: `area ${area.sourceId} ${area.nameEl}`, detail: 'the legacy category has no description' })
  }

  // Rows that belong to neither an area nor a place
  const placeIds = new Set(places.map((p) => p.sourceId))
  for (const [cid, rows] of rowsByCid) {
    if (areaIds.has(cid) || placeIds.has(cid)) continue
    const category = byId.get(cid)
    gaps.push({
      kind: 'orphan-category',
      subject: `category ${cid}${category ? ` ${category.name}` : ''}`,
      detail: `${rows.length} gallery row(s) are not under any area; ${category ? 'the category is not a place of an area' : 'the category does not exist'}`,
    })
  }

  // Files on disk that no row uses
  for (const file of [...files].sort()) {
    if (IMAGE_FILE.test(file) && !used.has(file.toLowerCase())) gaps.push({ kind: 'unlinked-file', subject: `file ${file}`, detail: 'no usable gallery row refers to it' })
  }

  // The same Greek text on several places
  const byBody = new Map<string, PlannedPlace[]>()
  for (const place of places) {
    if (!place.bodyEl) continue
    byBody.set(place.bodyEl, [...(byBody.get(place.bodyEl) ?? []), place])
  }
  for (const group of byBody.values()) {
    if (group.length > 1) {
      gaps.push({
        kind: 'duplicate-description',
        subject: group.map((p) => `place ${p.sourceId}`).join(', '),
        detail: `the same text starts with ${JSON.stringify(group[0]!.bodyEl.slice(0, 40))}`,
      })
    }
  }

  return { areas, places, photos, panels, gaps }
}

/** Width and height of a JPEG file, or null when the bytes are not a readable JPEG. */
export function readJpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue }
    const marker = bytes[i + 1]!
    if (marker === 0xff) { i++; continue }
    // Markers without a length
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) {
      const height = (bytes[i + 5]! << 8) | bytes[i + 6]!
      const width = (bytes[i + 7]! << 8) | bytes[i + 8]!
      return width > 0 && height > 0 ? { width, height } : null
    }
    if (length < 2) return null
    i += 2 + length
  }
  return null
}
