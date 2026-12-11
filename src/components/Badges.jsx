/** Tier badges. HOT gets an animated crown + flame, WARM a golden pill. */

export function TierBadge({ tier }) {
  const t = (tier || '').toUpperCase()

  if (t === 'HOT') {
    return (
      <span className="hot-grad inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold text-white shadow-sm">
        <span className="animate-flicker inline-block">🔥</span>
        HOT LEAD
      </span>
    )
  }

  if (t === 'WARM') {
    return (
      <span className="bg-warm-bg text-warm-ink inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold">
        ⭐ WARM
      </span>
    )
  }

  return (
    <span className="bg-brand-100 text-brand-ink inline-flex items-center rounded-full px-3 py-1.5 text-xs font-extrabold">
      {t || 'LEAD'}
    </span>
  )
}

export function Pill({ children, tone = 'default' }) {
  const tones = {
    default: 'bg-brand-100 text-brand-ink',
    muted: 'bg-white text-ink-soft border border-brand-300',
    go: 'bg-[#dcf6ec] text-[#14694c]',
    skip: 'bg-[#ffe9ef] text-[#8c2545]',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-extrabold ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

/** Big round avatar with business initials, plus the crown for HOT leads. */
export function BusinessAvatar({ name, tier, size = 170 }) {
  const initials = (name || '?')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

  const isHot = (tier || '').toUpperCase() === 'HOT'

  return (
    <div
      className="avatar-grad text-brand-ink relative flex flex-none items-center justify-center rounded-full font-black"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.3) }}
    >
      {isHot && (
        <span
          className="animate-bob absolute drop-shadow-lg"
          style={{ top: -18, right: 8, fontSize: 42 }}
          aria-hidden="true"
        >
          👑
        </span>
      )}
      {initials || '?'}
    </div>
  )
}
