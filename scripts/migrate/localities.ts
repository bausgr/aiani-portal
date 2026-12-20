/**
 * Reads the settlement (village) of each place from the legacy spreadsheet export (CSV, no header row).
 * Pure functions only, covered by unit tests; `backfill-localities.ts` does the file and database work.
 *
 * Columns used (0-based): 3 = settlement in Greek, 4 = settlement in English, 5 = category id of the place.
 */

/** Minimal CSV reader: quoted fields, doubled quotes, line breaks inside quotes, optional BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const input = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < input.length; i++) {
    const char = input[i]!
    if (quoted) {
      if (char !== '"') field += char
      else if (input[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = false
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field.replace(/\r$/, ''))
      rows.push(row)
      row = []
      field = ''
    } else field += char
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.length > 1)
}

export interface Locality {
  el: string
  en: string | null
}

export interface LocalityReading {
  /** category id -> settlement, for categories whose rows all name the same settlement */
  byCategory: Map<number, Locality>
  /** category ids whose rows name different settlements (none is used for them) */
  conflicts: number[]
}

const tidy = (value: string | undefined): string => (value ?? '').replace(/\s+/g, ' ').trim()

export function readLocalities(rows: string[][]): LocalityReading {
  const seen = new Map<number, Map<string, Locality>>()
  for (const row of rows) {
    const cid = Number(tidy(row[5]))
    const el = tidy(row[3])
    if (!Number.isInteger(cid) || !el) continue
    const found = seen.get(cid) ?? new Map<string, Locality>()
    found.set(el, { el, en: tidy(row[4]) || null })
    seen.set(cid, found)
  }
  const byCategory = new Map<number, Locality>()
  const conflicts: number[] = []
  for (const [cid, found] of seen) {
    if (found.size === 1) byCategory.set(cid, [...found.values()][0]!)
    else conflicts.push(cid)
  }
  return { byCategory, conflicts }
}

/**
 * Keeps only the settlements of areas that really have several of them. In the other areas the "settlement"
 * is just the area's own name, which would only repeat what the page already says.
 */
export function onlyMultiSettlementAreas(
  places: Array<{ sourceId: number; areaSourceId: number }>,
  byCategory: Map<number, Locality>,
): Map<number, Locality> {
  const perArea = new Map<number, Set<string>>()
  for (const place of places) {
    const locality = byCategory.get(place.sourceId)
    if (!locality) continue
    const set = perArea.get(place.areaSourceId) ?? new Set<string>()
    set.add(locality.el)
    perArea.set(place.areaSourceId, set)
  }
  const result = new Map<number, Locality>()
  for (const place of places) {
    const locality = byCategory.get(place.sourceId)
    if (locality && (perArea.get(place.areaSourceId)?.size ?? 0) >= 2) result.set(place.sourceId, locality)
  }
  return result
}
