/** Reads the `?locality=` value from the address; blank or repeated values mean "show all". */
export function parseLocality(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value
  if (typeof first !== 'string') return null
  const trimmed = first.trim()
  return trimmed ? trimmed.slice(0, 100) : null
}

/** The address query for a chosen settlement, keeping every other parameter untouched. */
export function localityQuery<V>(query: Record<string, V>, locality: string | null): Record<string, V | string> {
  const { locality: _previous, ...rest } = query
  return locality ? { ...rest, locality } : rest
}
