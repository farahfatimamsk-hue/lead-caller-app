/**
 * The social row on a lead's profile.
 *
 * Every platform always draws. One the business actually has is a live link
 * in its own colour; one it does not have is greyed and inert. That absence
 * is information a caller uses -- "you have no Instagram at all" is a reason
 * to call -- so hiding the missing ones would throw it away.
 *
 * Icons are inline SVG rather than an icon package: six glyphs are not worth
 * a dependency on a page a caller reloads three hundred times a day.
 */

const Icon = {
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  facebook: (
    <path d="M14.5 8.5h2V5.6h-2.3c-2.2 0-3.4 1.3-3.4 3.5v1.6H8.6v2.9h2.2V21h3v-7.4h2.3l.4-2.9h-2.7V9.4c0-.6.3-.9.7-.9Z" />
  ),
  tiktok: (
    <path d="M14.2 3h2.6c.2 1.8 1.4 3.3 3.2 3.6v2.7c-1.2 0-2.4-.4-3.3-1v5.9a5.6 5.6 0 1 1-5.6-5.6c.3 0 .6 0 .9.1v2.8a2.8 2.8 0 1 0 2 2.7Z" />
  ),
  snapchat: (
    <path d="M12 3.2c2.5 0 4.2 1.9 4.2 4.4 0 .8-.1 1.5-.1 2 .4.2.9.1 1.4-.1.5-.2 1 .4.7.9-.3.5-1.1.9-1.8 1.1-.3.1-.4.3-.3.6.5 1.4 1.7 2.6 3.1 3 .4.1.5.6.2.9-.6.5-1.6.7-2.3.8-.2.4-.2.9-.5 1-.4.2-1.1-.1-2 0-.8 0-1.6.9-2.6.9s-1.8-.9-2.6-.9c-.9-.1-1.6.2-2 0-.3-.1-.3-.6-.5-1-.7-.1-1.7-.3-2.3-.8-.3-.3-.2-.8.2-.9 1.4-.4 2.6-1.6 3.1-3 .1-.3 0-.5-.3-.6-.7-.2-1.5-.6-1.8-1.1-.3-.5.2-1.1.7-.9.5.2 1 .3 1.4.1 0-.5-.1-1.2-.1-2C7.8 5.1 9.5 3.2 12 3.2Z" />
  ),
  whatsapp: (
    <>
      <path d="M12 3.6a8.3 8.3 0 0 0-7.1 12.6l-1 3.8 3.9-1a8.3 8.3 0 1 0 4.2-15.4Z" />
      <path
        d="M9.4 8c.2 0 .4 0 .5.4l.7 1.6c.1.2 0 .4-.1.5l-.5.6c-.1.2-.2.3 0 .6a6 6 0 0 0 2.7 2.3c.3.1.4 0 .6-.1l.6-.7c.2-.2.3-.2.5-.1l1.6.8c.2.1.3.3.3.5 0 .9-.8 1.7-1.6 1.7-2.4 0-5.9-3.5-5.9-5.9 0-.8.8-1.6 1.6-1.6Z"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  google: (
    <path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.7h5.1a4.4 4.4 0 0 1-1.9 2.8v2.4h3.1c1.8-1.7 2.7-4.1 2.7-7Zm-9 9.1c2.4 0 4.5-.8 6-2.2l-3.1-2.4a5.6 5.6 0 0 1-8.3-2.9H3.4v2.5A9 9 0 0 0 12 21.3Zm-5.4-7.5a5.4 5.4 0 0 1 0-3.5V7.8H3.4a9 9 0 0 0 0 8.1ZM12 6.6a4.9 4.9 0 0 1 3.4 1.3l2.6-2.6A8.6 8.6 0 0 0 12 2.9a9 9 0 0 0-8.6 4.9l3.2 2.5A5.4 5.4 0 0 1 12 6.6Z" />
  ),
}

/** Brand colour when present, plus the label a caller reads on hover. */
const PLATFORMS = [
  { key: 'instagram', label: 'Instagram', grad: 'linear-gradient(135deg,#f9ce34,#ee2a7b 55%,#6228d7)' },
  { key: 'facebook', label: 'Facebook', grad: 'linear-gradient(135deg,#1877f2,#0b5fce)' },
  { key: 'whatsapp', label: 'WhatsApp', grad: 'linear-gradient(135deg,#4ce06a,#1faf52)' },
  { key: 'tiktok', label: 'TikTok', grad: 'linear-gradient(135deg,#25f4ee,#111 55%,#fe2c55)' },
  { key: 'snapchat', label: 'Snapchat', grad: 'linear-gradient(135deg,#fffc00,#f2d600)' },
  { key: 'google', label: 'Google profile', grad: 'linear-gradient(135deg,#4285f4,#34a853 50%,#ea4335)' },
]

/** Snapchat's yellow needs dark ink; the rest carry white. */
const INK = { snapchat: '#1a1a1a' }

/**
 * Instagram's mark is a line drawing, so it is stroked. The rest are solid
 * shapes, and stroking those doubles every edge -- the Google G in
 * particular turned to mush. WhatsApp sets its own fill per path: a stroked
 * bubble with a solid handset inside it.
 */
const STROKED = new Set(['instagram', 'whatsapp'])

function Glyph({ name }) {
  const stroked = STROKED.has(name)
  return (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill={stroked ? 'none' : 'currentColor'}
      stroke={stroked ? 'currentColor' : 'none'}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {Icon[name]}
    </svg>
  )
}

export default function Socials({ socials, className = '' }) {
  // The column defaults to {} but hand-written rows and older imports can
  // still hold a string or null.
  let map = socials
  if (typeof map === 'string') {
    try {
      map = JSON.parse(map)
    } catch {
      map = {}
    }
  }
  if (!map || typeof map !== 'object' || Array.isArray(map)) map = {}

  const found = PLATFORMS.filter((p) => map[p.key]).length

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        {PLATFORMS.map((p, i) => {
          const url = typeof map[p.key] === 'string' ? map[p.key].trim() : ''
          const href = url && (/^https?:\/\//i.test(url) ? url : `https://${url}`)

          if (!href) {
            return (
              <span
                key={p.key}
                title={`${p.label} nahi mila`}
                aria-label={`${p.label}: nahi mila`}
                className="social-chip social-chip-off"
              >
                <Glyph name={p.key} />
              </span>
            )
          }

          return (
            <a
              key={p.key}
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              title={p.label}
              aria-label={`${p.label} kholein`}
              className="social-chip social-chip-on"
              style={{
                background: p.grad,
                color: INK[p.key] ?? '#fff',
                animationDelay: `${i * 45}ms`,
              }}
            >
              <Glyph name={p.key} />
            </a>
          )
        })}
      </div>

      <div className="text-ink-soft mt-2 text-[12px] font-semibold">
        {found === 0
          ? 'Koi social profile nahi mila — ye khud ek pitch hai.'
          : `${found} social profile mile, ${PLATFORMS.length - found} nahi.`}
      </div>
    </div>
  )
}
