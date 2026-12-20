export type Lang = 'el' | 'en'

const filled = (value: string | null | undefined): value is string =>
  typeof value === 'string' && value.trim().length > 0

/** Returns the English text when asked for English and it exists, otherwise the Greek text. */
export function pick(el: string, en: string | null | undefined, lang: Lang): string {
  return lang === 'en' && filled(en) ? en : el
}

/** A page counts as translated only when both its English title and body exist. */
export function hasEnglish(item: { titleEn?: string | null; bodyEn?: string | null }): boolean {
  return filled(item.titleEn) && filled(item.bodyEn)
}
