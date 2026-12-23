import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { C, DonutChart, FunnelBars, TrendChart, useCountUp } from './Charts'
import Icon from './Icon'

/**
 * The admin's short report: what the calling produced.
 *
 * Five headline numbers, the daily trend, how the outcomes split, and the
 * funnel from a dialled number to a closed deal. One RPC feeds all of it, so
 * the browser never pulls the response rows.
 */

const RANGES = [
  { days: 7, label: '7 din' },
  { days: 14, label: '14 din' },
  { days: 30, label: '30 din' },
]

function KpiCard({ face, label, value, sub, icon, delay }) {
  const shown = useCountUp(value ?? 0)
  return (
    <div
      className={`card-rise ${face} rounded-[20px] p-[18px] text-white shadow-[0_10px_24px_#6558c92e]`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <span className="text-[13px] font-bold text-white/90">{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-white/20 text-white">
          <Icon name={icon} size={16} strokeWidth={2} />
        </span>
      </div>
      <div className="mt-2 text-[30px] leading-none font-extrabold tabular-nums">
        {shown}
      </div>
      {sub && <div className="mt-1.5 text-[12px] font-semibold text-white/85">{sub}</div>}
    </div>
  )
}

function Panel({ title, note, children, className = '' }) {
  return (
    <section className={`card-soft rounded-[22px] p-[22px] ${className}`}>
      <h3 className="text-[16px] font-extrabold">{title}</h3>
      {note && <p className="text-ink-soft mt-0.5 mb-3 text-[13px]">{note}</p>}
      {children}
    </section>
  )
}

export default function Dashboard() {
  const [days, setDays] = useState(14)
  const [kpi, setKpi] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showTable, setShowTable] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data, error } = await supabase.rpc('call_kpis', { days })
      if (error) throw error
      setKpi(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  if (loading && !kpi) {
    return <p className="text-ink-soft text-[14px]">Report bann rahi hai…</p>
  }
  if (error) {
    return (
      <p className="rounded-xl bg-[#fff1ec] px-4 py-3 text-[14px] font-semibold text-[#8c2d12]">
        {error}
      </p>
    )
  }

  const daily = kpi?.daily ?? []
  const today = kpi?.today ?? { calls: 0, positive: 0, skipped: 0 }
  const t = kpi?.totals ?? {}
  const f = kpi?.funnel ?? {}
  const leads = kpi?.leads ?? {}

  const windowCalls = daily.reduce((a, d) => a + d.calls, 0)
  const windowPositive = daily.reduce((a, d) => a + d.positive, 0)
  const hitRate = windowCalls ? Math.round((windowPositive / windowCalls) * 100) : 0

  const slices = [
    { label: 'Positive', value: t.positive ?? 0, color: C.positive },
    { label: 'Baad mein / no answer', value: t.no_answer ?? 0, color: C.followup },
    { label: 'Nahi bana', value: t.lost ?? 0, color: C.lost },
  ]

  const stages = [
    { label: 'Call hui', value: f.called ?? 0 },
    { label: 'Positive', value: f.positive ?? 0 },
    { label: 'Plan maanga', value: f.plan ?? 0 },
    { label: 'Meeting', value: f.meeting ?? 0 },
    { label: 'Convert hui', value: f.converted ?? 0 },
  ]

  return (
    <div className="space-y-5">
      <div className="card-soft flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-6 py-5">
        <div>
          <h2 className="text-[20px] font-extrabold">Short report</h2>
          <p className="text-ink-soft text-[13px]">
            Aaj {today.calls} call · is arse mein {windowCalls} call, {hitRate}% positive
          </p>
        </div>
        <div className="flex gap-2">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              onClick={() => setDays(r.days)}
              className={`rounded-full px-4 py-2 text-[13px] font-bold ${
                days === r.days ? 'panel-grad text-white' : 'bg-app-bg'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <KpiCard
          face="kpi-violet" icon="phone" delay={0}
          label="Aaj ki calls" value={today.calls}
          sub={`Kul ${t.calls ?? 0}`}
        />
        <KpiCard
          face="kpi-teal" icon="thumbsUp" delay={70}
          label="Positive" value={t.positive ?? 0}
          sub={`${hitRate}% is arse mein`}
        />
        <KpiCard
          face="kpi-amber" icon="calendar" delay={140}
          label="Meetings" value={t.meetings ?? 0}
          sub={`${f.plan ?? 0} ne plan maanga`}
        />
        <KpiCard
          face="kpi-indigo" icon="trophy" delay={210}
          label="Convert" value={t.converted ?? 0}
          sub={f.called ? `${Math.round(((f.converted ?? 0) / f.called) * 100)}% calls se` : 'abhi koi nahi'}
        />
        <KpiCard
          face="kpi-rose" icon="xCircle" delay={280}
          label="Nahi bana" value={t.lost ?? 0}
          sub={`${leads.untouched ?? 0} lead abhi baqi`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Panel
          title="Rozana kaam"
          note="Violet = calls, aqua = positive. Kisi din par le jayein."
        >
          {daily.length > 0 ? (
            <TrendChart daily={daily} />
          ) : (
            <p className="text-ink-soft text-[14px]">Abhi koi data nahi.</p>
          )}
        </Panel>

        <Panel title="Jawab kis tarah bante" note="Har call ka nateeja.">
          <DonutChart slices={slices} total={(t.calls ?? 0) + (t.skipped ?? 0)} />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Panel
          title="Funnel"
          note="Call se le kar deal tak — har qadam par kitni leads pohanchin."
        >
          <FunnelBars stages={stages} />
        </Panel>

        <Panel title="Leads ka hisaab" note="Queue mein kya pada hai.">
          <dl className="grid grid-cols-2 gap-3">
            {[
              ['Team ke liye khuli', leads.released],
              ['Callable kul', leads.callable],
              ['Abhi tak chhui nahi', leads.untouched],
              ['Skip hui', t.skipped],
            ].map(([label, value]) => (
              <div key={label} className="bg-app-bg rounded-[14px] p-3.5">
                <dt className="text-ink-soft text-[12px] font-semibold">{label}</dt>
                <dd className="mt-1 text-[22px] font-extrabold tabular-nums">{value ?? 0}</dd>
              </div>
            ))}
          </dl>

          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="bg-app-bg mt-4 w-full rounded-[12px] px-4 py-2.5 text-[13px] font-bold"
          >
            {showTable ? 'Table band karein' : 'Number table mein dekhein'}
          </button>
        </Panel>
      </div>

      {/* The table view: the charts' colours sit below 3:1 on white, so the
          numbers have to be readable without them. */}
      {showTable && (
        <Panel title="Rozana numbers" note="Wahi data, table ki shakl mein.">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-ink-soft border-b border-[#e9e7f6]">
                <tr>
                  <th className="pb-2 font-bold">Din</th>
                  <th className="pb-2 font-bold">Calls</th>
                  <th className="pb-2 font-bold">Positive</th>
                  <th className="pb-2 font-bold">Skip</th>
                </tr>
              </thead>
              <tbody>
                {daily.map((d) => (
                  <tr key={d.day} className="border-b border-[#f3f1fa] last:border-0">
                    <td className="py-2">
                      {new Date(d.day).toLocaleDateString(undefined, {
                        day: 'numeric',
                        month: 'short',
                      })}
                    </td>
                    <td className="py-2 tabular-nums">{d.calls}</td>
                    <td className="py-2 tabular-nums">{d.positive}</td>
                    <td className="py-2 tabular-nums">{d.skipped}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}
