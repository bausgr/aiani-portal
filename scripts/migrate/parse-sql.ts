/**
 * Reads the rows of `INSERT INTO ... VALUES (...), (...);` statements of a MySQL dump (phpMyAdmin 2.10, 2008).
 * Only what the legacy export uses is supported: numbers, NULL and single-quoted strings with `''` or backslash escapes.
 */

export interface CategoryRow {
  id: number
  parentId: number
  title: string
  titleEng: string
  name: string
  nameEng: string
  description: string
  published: boolean
  ordering: number
}

export interface GalleryRow {
  id: number
  cid: number
  name: string
  nameEng: string
  description: string
  descriptionEng: string
  path: string
  isDefault: boolean
  ordering: number
  state: number
}

type Value = string | number | null
type RawRow = Record<string, Value>

const BACKSLASH_ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', '0': '\0', b: '\b', Z: '\x1a' }

/** Splits the text after VALUES into rows of values; stops at the `;` that ends the statement. Returns the end offset. */
function readRows(sql: string, start: number): { rows: Value[][]; end: number } {
  const rows: Value[][] = []
  let i = start
  const n = sql.length
  while (i < n) {
    while (i < n && /[\s,]/.test(sql[i]!)) i++
    if (sql[i] === ';') return { rows, end: i + 1 }
    if (sql[i] !== '(') throw new Error(`Unexpected character at ${i}: ${JSON.stringify(sql.slice(i, i + 20))}`)
    i++
    const row: Value[] = []
    for (;;) {
      while (i < n && /\s/.test(sql[i]!)) i++
      const c = sql[i]
      if (c === '\'') {
        let text = ''
        i++
        for (;;) {
          if (i >= n) throw new Error('Unterminated string')
          const ch = sql[i]!
          if (ch === '\'') {
            if (sql[i + 1] === '\'') { text += '\''; i += 2; continue }
            i++
            break
          }
          if (ch === '\\' && i + 1 < n) {
            const next = sql[i + 1]!
            text += BACKSLASH_ESCAPES[next] ?? next
            i += 2
            continue
          }
          text += ch
          i++
        }
        row.push(text)
      } else {
        const m = /^(NULL|-?\d+(?:\.\d+)?)/i.exec(sql.slice(i, i + 40))
        if (!m) throw new Error(`Unexpected value at ${i}: ${JSON.stringify(sql.slice(i, i + 20))}`)
        row.push(m[1]!.toUpperCase() === 'NULL' ? null : Number(m[1]))
        i += m[1]!.length
      }
      while (i < n && /\s/.test(sql[i]!)) i++
      if (sql[i] === ',') { i++; continue }
      if (sql[i] === ')') { i++; break }
      throw new Error(`Expected ',' or ')' at ${i}`)
    }
    rows.push(row)
  }
  return { rows, end: i }
}

/** Column names from the table's CREATE TABLE statement, for dumps whose INSERTs carry no column list. */
function columnsFromCreate(sql: string, table: string): string[] {
  const create = new RegExp(`CREATE\\s+TABLE\\s+\`${table}\`\\s*\\(([\\s\\S]*?)\\n\\)`, 'i').exec(sql)
  if (!create) throw new Error(`No column list and no CREATE TABLE for ${table}`)
  return [...create[1]!.matchAll(/^\s*`([^`]+)`/gm)].map((m) => m[1]!)
}

function readTable(sql: string, table: string): RawRow[] {
  const result: RawRow[] = []
  const header = new RegExp(`INSERT\\s+INTO\\s+\`${table}\`\\s*(?:\\(([^)]*)\\))?\\s*VALUES`, 'gi')
  let match: RegExpExecArray | null
  while ((match = header.exec(sql))) {
    const columns = match[1] ? match[1].split(',').map((c) => c.trim().replace(/`/g, '')) : columnsFromCreate(sql, table)
    const { rows, end } = readRows(sql, header.lastIndex)
    for (const row of rows) {
      if (row.length !== columns.length) throw new Error(`${table}: row has ${row.length} values, expected ${columns.length}`)
      result.push(Object.fromEntries(columns.map((c, k) => [c, row[k] ?? null])))
    }
    header.lastIndex = end
  }
  return result
}

const text = (v: Value | undefined) => (v === null || v === undefined ? '' : String(v))
const num = (v: Value | undefined) => (typeof v === 'number' ? v : Number(v ?? 0))

export function parseInserts(sql: string, table: 'jos_categories'): CategoryRow[]
export function parseInserts(sql: string, table: 'jos_easygallery'): GalleryRow[]
export function parseInserts(sql: string, table: 'jos_categories' | 'jos_easygallery'): CategoryRow[] | GalleryRow[] {
  const raw = readTable(sql, table)
  if (table === 'jos_categories') {
    return raw.map((r) => ({
      id: num(r.id),
      parentId: num(r.parent_id),
      title: text(r.title),
      titleEng: text(r.title_eng),
      name: text(r.name),
      nameEng: text(r.name_eng),
      description: text(r.description),
      published: num(r.published) === 1,
      ordering: num(r.ordering),
    }))
  }
  return raw.map((r) => ({
    id: num(r.id),
    cid: num(r.cid),
    name: text(r.name),
    nameEng: text(r.name_eng),
    description: text(r.description),
    descriptionEng: text(r.description_eng),
    path: text(r.path),
    isDefault: num(r.default) === 1,
    ordering: num(r.ordering),
    state: num(r.state),
  }))
}
