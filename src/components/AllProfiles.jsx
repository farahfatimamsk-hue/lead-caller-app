import { useMemo, useState } from 'react'
import { scoreTone } from '../lib/tiers'
import Icon from './Icon'
import { Pill, TierBadge } from './Badges'

const SOCIAL_KEYS = ['instagram', 'facebook', 'whatsapp', 'tiktok', 'snapchat', 'google']

/**
 * How many of the six platforms this business is on, as six dots. A caller
 * scanning the grid can see at a glance who has no presence at all, which is
 * usually the easiest call to open.
 */
function SocialCount({ socials }) {
  let map = socials
  if (typeof map === 'string') {
    try {
      map = JSON.parse(map)
    } catch {
      map = {}
    }
  }
  if (!map || typeof map !== 'object') map = {}

  return (
    <span
      className="flex flex-none gap-[3px]"
      title={`${SOCIAL_KEYS.filter((k) => map[k]).length} social profile mile`}
    >
      {SOCIAL_KEYS.map((k) => (
        <span
          key={k}
          className={`h-[6px] w-[6px] rounded-full ${
            map[k] ? 'bg-brand-500' : 'bg-[#dedcea]'
          }`}
        />
      ))}
    </span>
  )
}

const PAGE = 120

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'done', label: 'Done' },
  { key: 'skip', label: 'Skipped' },
]

export default function AllProfiles({ leads, responses, onOpen }) {
  const [filter, setFilter] = useState('all')
  const [term, setTerm] = useState('')
  // Same reason as the approval list: a card per lead is far more markup,
  // and a caller never scrolls a thousand of them anyway.
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => {
    const q = term.trim().toLowerCase()
    return leads.filter((l) => {
      const r = responses.get(l.lead_id)
      const state = r ? r.action : 'pending'
      if (filter !== 'all' && state !== filter) return false
      if (!q) return true
      return (
        l.business_name?.toLowerCase().includes(q) ||
        l.city?.toLowerCase().includes(q) ||
        l.country?.toLowerCase().includes(q) ||
        l.owner_title?.toLowerCase().includes(q) ||
        l.lead_id?.toLowerCase().includes(q) ||
        String(l.queue_no) === q
      )
    })
  }, [leads, responses, filter, term])

  const counts = useMemo(() => {
    let done = 0
    let skip = 0
    for (const l of leads) {
      const r = responses.get(l.lead_id)
      if (r?.action === 'done') done += 1
      else if (r?.action === 'skip') skip += 1
    }
    return { done, skip, pending: leads.length - done - skip }
  }, [leads, responses])

  return (
    <>
      <div className="card-soft flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-5 py-4">
        <div>
          <h2 className="text-[22px] font-extrabold">All Profiles</h2>
          <div className="text-ink-soft text-[13px]">
            {leads.length} assigned · {counts.done} done · {counts.skip} skipped ·{' '}
            {counts.pending} pending
          </div>
          <div className="text-ink-soft mt-0.5 text-[12px] font-semibold">
            Score ke hisab se — sab se garam lead sab se upar
          </div>
        </div>
        <input
          value={term}
          onChange={(e) => {
            setTerm(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Naam, shehar, mulk ya title"
          className="border-brand-300 w-full rounded-[14px] border bg-white px-4 py-2.5 text-[14px] outline-none sm:w-[280px]"
        />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => {
              setFilter(f.key)
              setLimit(PAGE)
            }}
            className={`rounded-full px-4 py-2 text-[13px] font-extrabold transition ${
              filter === f.key
                ? 'panel-grad text-white'
                : 'text-brand-ink bg-white hover:bg-brand-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="card-soft mt-[18px] p-8 text-center">
          <p className="text-ink-soft">Nothing matches that filter.</p>
        </div>
      ) : (
        <div className="mt-[18px] grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {rows.slice(0, limit).map((l) => {
            const r = responses.get(l.lead_id)
            return (
              <button
                key={l.lead_id}
                type="button"
                onClick={() => onOpen(l.queue_no)}
                className="rounded-[20px] bg-white p-[17px] text-left shadow-[0_10px_26px_#6558c912] transition hover:-translate-y-0.5 hover:shadow-[0_14px_32px_#6558c91f]"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`rounded-[9px] px-2 py-0.5 text-[12px] font-black ${scoreTone(l)}`}
                  >
                    {l.score ?? '–'}
                  </span>
                  <TierBadge tier={l.tier} />
                </div>

                <div className="mt-2 line-clamp-2 text-[16px] leading-snug font-extrabold">
                  {l.business_name}
                </div>
                <div className="text-ink-soft mt-1 text-[13px]">
                  {[l.city, l.country].filter(Boolean).join(', ')}
                </div>
                {l.owner_name && (
                  <div className="text-ink-soft mt-0.5 truncate text-[13px]">
                    {l.owner_name}
                    {l.owner_title && l.owner_title !== 'unknown'
                      ? ` · ${l.owner_title}`
                      : ''}
                  </div>
                )}
                {l.score_reason && (
                  <div className="text-ink-soft mt-1.5 line-clamp-2 text-[12px] leading-snug italic">
                    {l.score_reason}
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between gap-2">
                  {r ? (
                    <Pill tone={r.action === 'done' ? 'go' : 'skip'}>
                      <Icon
                        name={r.action === 'done' ? 'check' : 'skip'}
                        size={12}
                        strokeWidth={2.4}
                        className="mr-1"
                      />
                      {r.action === 'done' ? 'Done' : 'Skipped'}
                    </Pill>
                  ) : (
                    <Pill tone="muted">Pending</Pill>
                  )}
                  <SocialCount socials={l.socials} />
                </div>
              </button>
            )
          })}
        </div>
      )}

      {rows.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="card-soft mt-4 w-full rounded-[16px] px-4 py-3 text-[14px] font-bold"
        >
          Aur {Math.min(PAGE, rows.length - limit)} dikhayein · {rows.length - limit} baqi
        </button>
      )}
    </>
  )
}
