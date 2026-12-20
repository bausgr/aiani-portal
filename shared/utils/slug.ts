const LETTERS: Record<string, string> = {
  α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm',
  ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o',
}

/** Letters before which αυ/ευ/ηυ are written "v" (voiced consonants and vowels), otherwise "f". */
const VOICED = new Set('αεηιουωβγδζλμνρ'.split(''))

/**
 * Greek-to-Latin transliteration (ELOT 743 style) into a URL slug.
 * Latin letters and digits pass through; everything else becomes a single hyphen.
 */
export function slugify(input: string): string {
  const text = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const chars = Array.from(text)
  let out = ''
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!
    const next = chars[i + 1]
    const pair = c + (next ?? '')
    const atWordStart = i === 0 || !/[α-ωa-z0-9]/.test(chars[i - 1]!)

    if (pair === 'ου') { out += 'ou'; i++; continue }
    if (pair === 'αι') { out += 'ai'; i++; continue }
    if (pair === 'ει') { out += 'ei'; i++; continue }
    if (pair === 'οι') { out += 'oi'; i++; continue }
    if (pair === 'υι') { out += 'yi'; i++; continue }
    if (pair === 'γγ') { out += 'ng'; i++; continue }
    if (pair === 'γκ') { out += atWordStart ? 'g' : 'gk'; i++; continue }
    if (pair === 'μπ') { out += atWordStart ? 'b' : 'mp'; i++; continue }
    if (pair === 'ντ') { out += atWordStart ? 'd' : 'nt'; i++; continue }
    if (pair === 'τσ') { out += 'ts'; i++; continue }
    if (pair === 'αυ' || pair === 'ευ' || pair === 'ηυ') {
      const base = c === 'α' ? 'a' : c === 'ε' ? 'e' : 'i'
      const after = chars[i + 2]
      out += base + (after && VOICED.has(after) ? 'v' : 'f')
      i++
      continue
    }
    out += LETTERS[c] ?? c
  }
  return out
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
