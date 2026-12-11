import { useEffect, useState } from 'react'
import {
  fetchAdminStats,
  fetchAllResponses,
  releaseNextBatch,
  responsesToCsv,
} from '../lib/data'

function Stat({ label, value, tone = 'lav' }) {
  const tones = {
    lav: 'bg-brand-50',
    pink: 'bg-soft-pink',
    mint: 'bg-soft-mint',
    cream: 'bg-soft-cream',
  }
  return (
    <div className={`rounded-[22px] p-5 ${tones[tone]}`}>
      <div className="text-ink-soft text-[13px] font-bold">{label}</div>
      <div className="mt-1 text-[32px] leading-none font-black">{value ?? '—'}</div>
    </div>
  )
}

export default function AdminView() {
  const [stats, setStats] = useState(null)
  const [responses, setResponses] = useState([])
  const [error, setError] = useState('')
  const [releasing, setReleasing] = useState(false)
  const [notice, setNotice] = useState('')

  function load() {
    return Promise.all([fetchAdminStats(), fetchAllResponses()]).then(
      ([s, r]) => {
        setStats(s)
        setResponses(r)
      },
    )
  }

  useEffect(() => {
    let active = true
    Promise.all([fetchAdminStats(), fetchAllResponses()])
      .then(([s, r]) => {
        if (!active) return
        setStats(s)
        setResponses(r)
      })
      .catch((e) => active && setError(e.message))
    return () => {
      active = false
    }
  }, [])

  async function release() {
    setReleasing(true)
    setError('')
    setNotice('')
    try {
      const n = await releaseNextBatch(100)
      await load()
      setNotice(
        n > 0
          ? `${n} aur leads team ke liye khul gayin. Unhe apni list refresh karni hogi.`
          : 'Koi lead baqi nahi — sab pehle hi release ho chuki hain.',
      )
    } catch (e) {
      setError(e.message)
    } finally {
      setReleasing(false)
    }
  }

  function exportCsv() {
    const blob = new Blob([responsesToCsv(responses)], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `responses_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="card-soft flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-5 py-4">
        <div>
          <h2 className="text-[22px] font-extrabold">Admin</h2>
          <div className="text-ink-soft text-[13px]">
            Team progress across every assigned slice
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={release}
            disabled={releasing || stats?.total_locked === 0}
            className="bg-go rounded-[14px] px-4 py-2.5 font-extrabold text-white disabled:opacity-40"
          >
            {releasing ? 'Releasing…' : 'Release next 100'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!responses.length}
            className="bg-brand-600 rounded-[14px] px-4 py-2.5 font-extrabold text-white disabled:opacity-40"
          >
            Export responses CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-[18px] rounded-[18px] bg-[#fff1ec] px-5 py-4 font-semibold text-[#8c2d12]">
          {error}
        </div>
      )}

      {notice && (
        <div className="mt-[18px] rounded-[18px] bg-[#e9fbf4] px-5 py-4 font-semibold text-[#14694c]">
          {notice}
        </div>
      )}

      <div className="mt-[18px] grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Team ke liye khuli hain" value={stats?.total_released} tone="mint" />
        <Stat label="Abhi band hain" value={stats?.total_locked} tone="cream" />
        <Stat label="Callable profiles" value={stats?.total_callable} tone="lav" />
        <Stat label="Excluded (reject / hold)" value={stats?.total_excluded} tone="cream" />
        <Stat label="Done" value={stats?.done_count} tone="mint" />
        <Stat label="Skipped" value={stats?.skip_count} tone="pink" />
        <Stat label="Interested" value={stats?.interested} tone="mint" />
        <Stat label="Meetings booked" value={stats?.meeting_booked} tone="lav" />
      </div>

      <div className="card-soft mt-[18px] p-5">
        <h3 className="mb-3 text-[18px] font-extrabold">
          Recent responses ({responses.length})
        </h3>
        {responses.length === 0 ? (
          <p className="text-ink-soft">No calls logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead className="text-ink-soft text-[12px] uppercase">
                <tr>
                  <th className="py-2 pr-3">Lead</th>
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Note</th>
                  <th className="py-2">When</th>
                </tr>
              </thead>
              <tbody>
                {responses.slice(0, 50).map((r, i) => (
                  <tr key={`${r.lead_id}-${i}`} className="border-brand-300 border-t">
                    <td className="py-2 pr-3 font-bold">{r.lead_id}</td>
                    <td className="py-2 pr-3">{r.queue_no}</td>
                    <td className="py-2 pr-3">{r.action}</td>
                    <td className="py-2 pr-3">{r.status}</td>
                    <td className="text-ink-soft max-w-[280px] truncate py-2 pr-3">
                      {r.note}
                    </td>
                    <td className="text-ink-soft py-2 whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
