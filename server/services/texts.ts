import { pick } from '../../shared/utils/lang'
import type { Lang } from '../../shared/utils/lang'
import { prisma } from '../utils/prisma'

/** The editable texts of the home page (the admin screen in Task 13 edits exactly these keys). */
export const HOME_TEXT_KEYS = [
  'home.title',
  'home.intro',
  'home.stat1.label',
  'home.stat1.value',
  'home.stat2.label',
  'home.stat2.value',
] as const

/** Returns the requested site texts for a language, falling back to Greek per text. Missing keys are left out. */
export async function getSiteTexts(keys: readonly string[], lang: Lang): Promise<Record<string, string>> {
  if (!keys.length) return {}
  const rows = await prisma.siteText.findMany({ where: { key: { in: [...keys] } } })
  return Object.fromEntries(rows.map((row) => [row.key, pick(row.valueEl, row.valueEn, lang)]))
}
