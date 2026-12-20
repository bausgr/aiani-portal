export type SectionFilter = 'ALL' | 'SIGHTSEEING' | 'ENVIRONMENT'

/** Reads the `?section=` value from the address; anything that is not one real section means "show all". */
export function parseSection(value: unknown): SectionFilter {
  return value === 'SIGHTSEEING' || value === 'ENVIRONMENT' ? value : 'ALL'
}

/** The address query for a chosen section, keeping every other parameter untouched. */
export function sectionQuery<V>(query: Record<string, V>, section: SectionFilter): Record<string, V | SectionFilter> {
  const { section: _previous, ...rest } = query
  return section === 'ALL' ? rest : { ...rest, section }
}
