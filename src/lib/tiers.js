/**
 * What colour a score badge wears.
 *
 * The scrape decides the banding and ships it as `tier`, and that banding is
 * not fixed: in the San Diego set HOT started at 8, in the Ajman set it
 * starts at 6. The UI used to re-derive it from the number with its own
 * thresholds, so a lead could carry a HOT flame beside a cold-looking score
 * on the same card.
 *
 * So read the tier, and fall back to the number only when a lead has no tier
 * at all.
 */
export function scoreTone(lead) {
  switch ((lead?.tier || '').toUpperCase()) {
    case 'HOT':
      return 'hot-grad text-white'
    case 'WARM':
      return 'bg-warm-bg text-warm-ink'
    case 'COLD':
      return 'bg-brand-100 text-brand-ink'
    default: {
      const s = lead?.score
      if (s == null) return 'bg-brand-100 text-brand-ink'
      if (s >= 8) return 'hot-grad text-white'
      if (s >= 6) return 'bg-warm-bg text-warm-ink'
      return 'bg-brand-100 text-brand-ink'
    }
  }
}
