import type { GapKind, MigrationPlan } from './plan'

const EXPLANATION: Record<GapKind, string> = {
  'missing-file': 'The database names a photo that is not in the photo folders. The row is skipped.',
  'unreadable-file': 'The file exists but is not a readable JPEG. The row is skipped.',
  'empty-path': 'The database row has no file name. The row is skipped.',
  'unlinked-file': 'A photo file that no database row uses. It is not migrated.',
  'orphan-category': 'Gallery rows whose category is not a place or area of the site. They are not migrated.',
  'place-no-photo': 'A place that ends up with no photo. It is published anyway and shows a "no photos yet" caption; add a photo in the admin when you have one.',
  'place-no-text': 'A place without any Greek text. It is still created.',
  'place-no-english': 'A place without any English text (or an English title only). It is still created.',
  'area-no-intro': 'An area whose legacy category has no description. Write the intro in the admin.',
  'duplicate-description': 'Places that share exactly the same Greek text. Check whether that is right.',
}

const ORDER = Object.keys(EXPLANATION) as GapKind[]

/** The migration report as Markdown: totals first, then every gap grouped by kind. */
export function buildReport(plan: MigrationPlan, dryRun: boolean): string {
  const gaps = plan.gaps
  const lines: string[] = []
  lines.push('# Migration report', '')
  lines.push(dryRun ? 'Dry run: nothing was written to the database or to Blob.' : 'Real run.', '')
  lines.push('## Totals', '')
  lines.push(`- Areas: ${plan.areas.length}`)
  lines.push(`- Places: ${plan.places.length}`)
  lines.push(`- Photos: ${plan.photos.length} (${plan.photos.filter((p) => p.owner.kind === 'place').length} of places, ${plan.photos.filter((p) => p.owner.kind === 'area').length} of areas)`)
  lines.push(`- Areas with a panorama photo: ${Object.keys(plan.panels).length}`)
  lines.push(`- Gaps: ${gaps.length}`, '')

  lines.push('## Gaps', '')
  if (gaps.length === 0) lines.push('None.', '')
  for (const kind of ORDER) {
    const group = gaps.filter((g) => g.kind === kind)
    if (group.length === 0) continue
    lines.push(`### ${kind} (${group.length})`, '', EXPLANATION[kind], '')
    for (const gap of group) lines.push(`- ${gap.subject}: ${gap.detail}`)
    lines.push('')
  }
  return lines.join('\n')
}
