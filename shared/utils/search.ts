/** Lower-case, strip accents, treat final sigma as sigma, collapse whitespace. */
export function normalizeSearch(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Normalised, space-joined text of all non-blank parts, stored on a place for search. */
export function buildSearchText(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => (part ? normalizeSearch(part) : ''))
    .filter((part) => part.length > 0)
    .join(' ')
}
