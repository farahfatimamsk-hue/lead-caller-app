import { useEffect, useState } from 'react'
import Icon from './Icon'

/** Tier badges. HOT gets an animated crown + flame, WARM a golden pill. */

export function TierBadge({ tier }) {
  const t = (tier || '').toUpperCase()

  if (t === 'HOT') {
    return (
      <span className="hot-grad inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold text-white shadow-sm">
        <Icon name="flame" filled size={14} className="animate-flicker" />
        HOT LEAD
      </span>
    )
  }

  if (t === 'WARM') {
    return (
      <span className="bg-warm-bg text-warm-ink inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold">
        <Icon name="star" filled size={13} />
        WARM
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

/**
 * The business photo when the scrape caught one, initials when it did not.
 * Google's thumbnails do go away eventually, so a failed load falls back to
 * the initials rather than leaving a broken image on the page.
 */
export function BusinessAvatar({ name, tier, imageUrl, size = 170 }) {
  const [imageFailed, setImageFailed] = useState(false)
  const showImage = Boolean(imageUrl) && !imageFailed

  // A new lead gets a fresh attempt even if the last one's image was missing.
  useEffect(() => {
    setImageFailed(false)
  }, [imageUrl])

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
        <Icon
          name="crown"
          filled
          size={Math.round(size * 0.26)}
          className="animate-bob absolute text-[#f7b733] drop-shadow-[0_4px_10px_#c9811f55]"
          style={{ top: -Math.round(size * 0.1), right: Math.round(size * 0.05) }}
        />
      )}
      {showImage ? (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-full w-full rounded-full object-cover"
        />
      ) : (
        initials || '?'
      )}
    </div>
  )
}
