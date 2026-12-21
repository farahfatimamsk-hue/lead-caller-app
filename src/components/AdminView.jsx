import { useCallback, useEffect, useState } from 'react'
import {
  fetchAdminStats,
  fetchAllResponses,
  fetchTeamProgress,
  responsesToCsv,
} from '../lib/data'
import { useAuth } from '../lib/AuthContext'
import LeadsApproval from './LeadsApproval'
import SchedulesView from './SchedulesView'
import { exportCalledLeads, pendingScheduleCount } from '../lib/schedules'
import TeamView from './TeamView'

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

/** Managers get the floor; only admins see the Team tab. */
export default function AdminView() {
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState('dashboard')
  const [pending, setPending] = useState(0)

  useEffect(() => {
    pendingScheduleCount().then(setPending).catch(() => {})
  }, [tab])

  const tabs = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'schedules', label: 'Schedules', badge: pending },
    { key: 'leads', label: 'Leads approve' },
    ...(isAdmin ? [{ key: 'team', label: 'Team' }] : []),
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-full px-5 py-2.5 text-[14px] font-bold ${
              tab === t.key ? 'bg-brand-600 text-white' : 'card-soft'
            }`}
          >
            {t.label}
            {t.badge > 0 && (
              <span className="ml-2 rounded-full bg-[#e4572e] px-2 py-0.5 text-[11px] text-white">
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && <Dashboard />}
      {tab === 'schedules' && <SchedulesView />}
      {tab === 'leads' && <LeadsApproval />}
      {tab === 'team' && isAdmin && <TeamView />}
    </div>
  )
}

function Dashboard() {
  const [stats, setStats] = useState(null)
  const [team, setTeam] = useState([])
  const [responses, setResponses] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([fetchAdminStats(), fetchTeamProgress(), fetchAllResponses()])
      .then(([s, t, r]) => {
        if (!active) return
        setStats(s)
        setTeam(t)
        setResponses(r)
      })
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [])

  async function exportJson() {
    try {
      const payload = await exportCalledLeads()
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `called-leads-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.message)
    }
  }

  function exportCsv() {
    const blob = new Blob([responsesToCsv(responses)], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `responses-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-xl bg-[#fff1ec] px-4 py-3 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      <div className="card-soft p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-extrabold">Dashboard</h2>
            <p className="text-ink-soft text-[14px]">
              Poori team ka kaam ek nazar mein.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportJson}
              disabled={responses.length === 0}
              className="bg-brand-600 rounded-[14px] px-5 py-2.5 text-[14px] font-bold text-white disabled:opacity-50"
            >
              Called leads JSON
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={responses.length === 0}
              className="card-soft rounded-[14px] px-5 py-2.5 text-[14px] font-bold disabled:opacity-50"
            >
              Responses CSV
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Team ke liye khuli" value={stats?.total_released} tone="mint" />
          <Stat label="Abhi band" value={stats?.total_locked} tone="cream" />
          <Stat label="Callable kul" value={stats?.total_callable} />
          <Stat label="Nikali hui" value={stats?.total_excluded} tone="pink" />

          <Stat label="Done" value={stats?.total_done} tone="mint" />
          <Stat label="Skipped" value={stats?.total_skipped} tone="pink" />
          <Stat label="Interested" value={stats?.total_interested} />
          <Stat label="Meetings" value={stats?.total_meetings} tone="cream" />

          <Stat label="Tasveer wali" value={stats?.total_with_image} />
          <Stat label="Urdu awaz wali" value={stats?.total_with_voice} />
          <Stat label="Chalu members" value={stats?.team_active} tone="mint" />
          <Stat label="Band members" value={stats?.team_disabled} tone="pink" />
        </div>
      </div>

      <div className="card-soft p-6">
        <h2 className="text-[20px] font-extrabold">Har member ka kaam</h2>
        {team.length === 0 ? (
          <p className="text-ink-soft mt-3 text-[14px]">Abhi koi member nahi.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[14px]">
              <thead className="text-ink-soft text-[13px]">
                <tr>
                  <th className="pb-2 font-bold">Member</th>
                  <th className="pb-2 font-bold">Role</th>
                  <th className="pb-2 font-bold">Leads</th>
                  <th className="pb-2 font-bold">Done</th>
                  <th className="pb-2 font-bold">Skip</th>
                  <th className="pb-2 font-bold">Interested</th>
                  <th className="pb-2 font-bold">Meetings</th>
                </tr>
              </thead>
              <tbody>
                {team.map((m) => (
                  <tr key={m.user_id} className="border-t border-[#eceaf8]">
                    <td className="py-2.5">
                      <div className="font-semibold">{m.full_name || m.email}</div>
                      {!m.active && (
                        <span className="text-[12px] font-bold text-[#8c2d12]">band</span>
                      )}
                    </td>
                    <td className="py-2.5">{m.role}</td>
                    <td className="py-2.5">
                      {m.queue_start ? `#${m.queue_start}–${m.queue_end}` : '—'}
                      <span className="text-ink-soft"> ({m.assigned})</span>
                    </td>
                    <td className="py-2.5 font-bold">{m.done}</td>
                    <td className="py-2.5">{m.skipped}</td>
                    <td className="py-2.5">{m.interested}</td>
                    <td className="py-2.5 font-bold">{m.meetings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card-soft p-6">
        <h2 className="text-[20px] font-extrabold">
          Haal ke jawabat ({responses.length})
        </h2>
        {responses.length === 0 ? (
          <p className="text-ink-soft mt-3 text-[14px]">Abhi koi call log nahi hui.</p>
        ) : (
          <div className="mt-4 max-h-[360px] overflow-y-auto">
            <table className="w-full min-w-[560px] text-left text-[14px]">
              <thead className="text-ink-soft text-[13px]">
                <tr>
                  <th className="pb-2 font-bold">Lead</th>
                  <th className="pb-2 font-bold">Action</th>
                  <th className="pb-2 font-bold">Status</th>
                  <th className="pb-2 font-bold">Note</th>
                </tr>
              </thead>
              <tbody>
                {responses.slice(0, 50).map((r) => (
                  <tr key={r.id} className="border-t border-[#eceaf8]">
                    <td className="py-2.5 font-semibold">#{r.queue_no}</td>
                    <td className="py-2.5">{r.action}</td>
                    <td className="py-2.5">{r.status}</td>
                    <td className="text-ink-soft max-w-[260px] truncate py-2.5">
                      {r.note || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
