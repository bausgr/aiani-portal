/**
 * Reads the descriptions of each place from the legacy spreadsheet export (CSV, no header row).
 * Pure functions only, covered by unit tests; `backfill-texts.ts` does the file and database work.
 *
 * Columns used (0-based): 5 = category id of the place, 8 = description in Greek, 9 = description in English.
 */

export interface PlaceText {
  el: string
  en: string | null
}

export interface TextReading {
  /** category id -> the one description all of its rows share */
  byCategory: Map<number, PlaceText>
  /** category ids whose rows carry different descriptions (per-photo captions); none is used for them */
  conflicts: number[]
  /** category ids that appear in the sheet but have no Greek description in any row */
  missing: number[]
}

const tidy = (value: string | undefined): string => (value ?? '').trim()

export function readTexts(rows: string[][]): TextReading {
  const greek = new Map<number, Set<string>>()
  const english = new Map<number, Set<string>>()
  const seen = new Set<number>()
  for (const row of rows) {
    const cid = Number(tidy(row[5]))
    if (!Number.isInteger(cid) || cid <= 0) continue
    seen.add(cid)
    const el = tidy(row[8])
    const en = tidy(row[9])
    if (el) greek.set(cid, (greek.get(cid) ?? new Set()).add(el))
    if (en) english.set(cid, (english.get(cid) ?? new Set()).add(en))
  }

  const byCategory = new Map<number, PlaceText>()
  const conflicts: number[] = []
  const missing: number[] = []
  for (const cid of seen) {
    const els = greek.get(cid)
    if (!els) {
      missing.push(cid)
      continue
    }
    const ens = english.get(cid)
    if (els.size > 1 || (ens?.size ?? 0) > 1) {
      conflicts.push(cid)
      continue
    }
    byCategory.set(cid, { el: [...els][0]!, en: ens ? [...ens][0]! : null })
  }
  return { byCategory, conflicts, missing }
}
