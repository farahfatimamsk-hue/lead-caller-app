import { useCallback, useEffect, useMemo, useState } from 'react'
import { scoreTone } from '../lib/tiers'
import {
  approveLeads,
  fetchLeadsForApproval,
  releaseNextBatch,
  unapproveLeads,
} from '../lib/data'
import MasterPanel from './MasterPanel'

const PAGE = 200

const FILTERS = [
  { key: 'all', label: 'Sab' },
  { key: 'locked', label: 'Band' },
  { key: 'released', label: 'Khuli' },
]

/**
 * Nothing reaches a caller until it is approved here. Leads can go out in a
 * batch of the next N, or picked one by one when only certain ones are ready.
 */
export default function LeadsApproval() {
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState('locked')
  const [term, setTerm] = useState('')
  const [picked, setPicked] = useState(() => new Set())
  const [batchSize, setBatchSize] = useState(50)
  // The list sits in a 520px scroller, so drawing all 1363 rows built a
  // thousand nodes nobody could see and froze the tab on open. Draw a page
  // of them; filter and search still run over every lead, so nothing is
  // hidden from a search and picking still reaches the whole set.
  const [limit, setLimit] = useState(PAGE)

  const refresh = useCallback(async () => {
    setError('')
    try {
      setLeads(await fetchLeadsForApproval())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const counts = useMemo(
    () => ({
      total: leads.length,
      released: leads.filter((l) => l.released).length,
      locked: leads.filter((l) => !l.released).length,
    }),
    [leads],
  )

  const shown = useMemo(() => {
    const needle = term.trim().toLowerCase()
    return leads.filter((l) => {
      if (filter === 'locked' && l.released) return false
      if (filter === 'released' && !l.released) return false
      if (!needle) return true
      return (
        String(l.queue_no) === needle ||
        (l.business_name ?? '').toLowerCase().includes(needle) ||
        (l.city ?? '').toLowerCase().includes(needle) ||
        (l.country ?? '').toLowerCase().includes(needle) ||
        (l.owner_title ?? '').toLowerCase().includes(needle) ||
        (l.lead_id ?? '').toLowerCase().includes(needle)
      )
    })
  }, [leads, filter, term])

  async function run(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
      setPicked(new Set())
      await refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function toggle(queueNo) {
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(queueNo)) next.delete(queueNo)
      else next.add(queueNo)
      return next
    })
  }

  const pickedList = [...picked]
  const pickedLocked = pickedList.filter(
    (q) => !leads.find((l) => l.queue_no === q)?.released,
  ).length

  return (
    <div className="space-y-5">
      <MasterPanel onChanged={refresh} />

      <div className="card-lift p-6">
        <h2 className="text-[20px] font-extrabold">Leads approve karein</h2>
        <p className="text-ink-soft mt-1 text-[14px]">
          Sirf approve ki hui leads team ko nazar aati hain. Baqi band rehti
          hain.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          <Tile label="Khuli" value={counts.released} tone="bg-[#eaf7f0] text-[#15704f]" />
          <Tile label="Band" value={counts.locked} tone="bg-[#fff6e6] text-[#8a5a00]" />
          <Tile label="Kul" value={counts.total} tone="bg-[#efe9ff] text-[#5a44b8]" />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-bold">Agli</span>
          <input
            type="number"
            min={1}
            value={batchSize}
            onChange={(e) => setBatchSize(e.target.value)}
            className="border-brand-300 w-20 rounded-[10px] border px-2 py-2 text-[14px]"
          />
          <span className="text-[14px] font-bold">leads kholein</span>
          <button
            type="button"
            disabled={busy || counts.locked === 0}
            onClick={() => run(() => releaseNextBatch(Number(batchSize)))}
            className="panel-grad rounded-[12px] px-5 py-2.5 text-[14px] font-black text-white disabled:opacity-50"
          >
            Kholein
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-[#fff1ec] px-4 py-3 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      <div className="card-lift p-6">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setFilter(f.key)
                setLimit(PAGE)
              }}
              className={`rounded-full px-4 py-2 text-[13px] font-bold ${
                filter === f.key ? 'panel-grad text-white' : 'bg-app-bg'
              }`}
            >
              {f.label}
            </button>
          ))}

          <input
            value={term}
            onChange={(e) => {
              setTerm(e.target.value)
              setLimit(PAGE)
            }}
            placeholder="Naam, mulk, title ya number"
            className="border-brand-300 ml-auto w-full max-w-[240px] rounded-[12px] border px-3 py-2 text-[14px]"
          />
        </div>

        {picked.size > 0 && (
          <div className="bg-app-bg mt-4 flex flex-wrap items-center gap-2 rounded-[14px] p-3">
            <span className="text-[14px] font-bold">{picked.size} chuni hui</span>
            <button
              type="button"
              disabled={busy || pickedLocked === 0}
              onClick={() => run(() => approveLeads(pickedList))}
              className="rounded-[10px] bg-[#15704f] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-50"
            >
              Approve karein
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => unapproveLeads(pickedList))}
              className="rounded-[10px] bg-[#8c2d12] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-50"
            >
              Wapas band karein
            </button>
            <button
              type="button"
              onClick={() => setPicked(new Set())}
              className="rounded-[10px] bg-white px-4 py-2 text-[13px] font-bold"
            >
              Chunao hatayein
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-ink-soft mt-4 text-[14px]">Aa rahi hain…</p>
        ) : (
          <>
            <p className="text-ink-soft mt-4 text-[13px]">
              {shown.length} mil{shown.length === 1 ? 'i' : 'in'}
              {shown.length > limit ? ` · pehli ${limit} dikh rahi hain` : ''} ·
              score ke hisab se, sab se zyada upar
            </p>
            <div className="mt-2 max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
              {shown.slice(0, limit).map((l) => (
                <label
                  key={l.queue_no}
                  className="bg-app-bg flex cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5"
                >
                  <input
                    type="checkbox"
                    checked={picked.has(l.queue_no)}
                    onChange={() => toggle(l.queue_no)}
                    className="h-4 w-4 flex-none"
                  />
                  <span
                    className={`flex-none rounded-[9px] px-2 py-1 text-[12px] font-black ${scoreTone(l)}`}
                    title={l.score_reason || 'Is score ki wajah nahi likhi gayi'}
                  >
                    {l.score ?? '–'}
                  </span>
                  <span className="text-ink-soft w-10 flex-none text-[13px] font-bold">
                    #{l.queue_no}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                    {l.business_name}
                  </span>
                  <span className="text-ink-soft hidden flex-none text-[13px] sm:block">
                    {[l.city, l.country].filter(Boolean).join(', ')}
                  </span>
                  {l.owner_title && l.owner_title !== 'unknown' && (
                    <span className="bg-brand-100 text-brand-ink hidden flex-none rounded-full px-2 py-0.5 text-[11px] font-bold md:block">
                      {l.owner_title}
                    </span>
                  )}
                  <span
                    className={`flex-none rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      l.released
                        ? 'bg-[#eaf7f0] text-[#15704f]'
                        : 'bg-[#fff6e6] text-[#8a5a00]'
                    }`}
                  >
                    {l.released ? 'khuli' : 'band'}
                  </span>
                </label>
              ))}
              {shown.length > limit && (
                <button
                  type="button"
                  onClick={() => setLimit((n) => n + PAGE)}
                  className="card-soft w-full rounded-[12px] px-3 py-2.5 text-[13px] font-bold"
                >
                  Aur {Math.min(PAGE, shown.length - limit)} dikhayein · {shown.length - limit} baqi
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Tile({ label, value, tone }) {
  return (
    <div className={`rounded-[16px] p-4 ${tone}`}>
      <div className="text-[13px] font-bold opacity-80">{label}</div>
      <div className="text-[26px] font-extrabold">{value}</div>
    </div>
  )
}
