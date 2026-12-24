import { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import { fetchLeadFacets, promoteFromMaster, setReleasedByFilter } from '../lib/data'

/**
 * The master database, and the gate between it and the calling list.
 *
 * Everything scraped lands in leads_master and stays. Nothing reaches a
 * caller until it is promoted from here, and promotion is by filter --
 * country, the owner's title, a minimum score -- so a run can be "UAE owners
 * scoring 7 and up" without anyone hand-picking three hundred rows.
 *
 * One filter bar drives both actions on purpose. The set you promote and the
 * set you open are almost always the same set, and two filter bars would
 * only invite them to drift apart.
 */

function Chip({ active, onClick, children, count, sub }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[14px] px-3.5 py-2 text-left text-[13px] font-bold transition ${
        active
          ? 'panel-grad text-white shadow-md'
          : 'bg-app-bg text-ink hover:bg-brand-100'
      }`}
    >
      <span className="block">{children}</span>
      <span className={`block text-[11px] font-semibold ${active ? 'text-white/80' : 'text-ink-soft'}`}>
        {count} {sub}
      </span>
    </button>
  )
}

export default function MasterPanel({ onChanged }) {
  const [facets, setFacets] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const [countries, setCountries] = useState([])
  const [titles, setTitles] = useState([])
  const [minScore, setMinScore] = useState('')
  const [limit, setLimit] = useState(200)
  const [releaseNow, setReleaseNow] = useState(false)

  const refresh = useCallback(async () => {
    setError('')
    try {
      setFacets(await fetchLeadFacets())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  function toggle(list, setList, value) {
    setList(list.includes(value) ? list.filter((v) => v !== value) : [...list, value])
  }

  const filter = useMemo(
    () => ({
      countries,
      titles,
      minScore: minScore === '' ? null : Number(minScore),
    }),
    [countries, titles, minScore],
  )

  async function run(label, fn) {
    setBusy(true)
    setError('')
    setNote('')
    try {
      const n = await fn()
      setNote(`${label}: ${n}`)
      await refresh()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="card-lift p-6">
        <p className="text-ink-soft text-[14px]">Master database aa raha hai…</p>
      </div>
    )
  }

  const waiting = (facets?.master_total ?? 0) - (facets?.leads_total ?? 0)
  // Held back by the F_REJECT / HOLD gate. Counted apart from master_total,
  // which is what can still be promoted.
  const gated = facets?.gated_total ?? 0
  const describe =
    [
      countries.length ? countries.join(', ') : null,
      titles.length ? titles.join(', ') : null,
      minScore !== '' ? `score ${minScore}+` : null,
    ]
      .filter(Boolean)
      .join(' · ') || 'koi filter nahi — sab'

  return (
    <div className="space-y-5">
      <div className="card-lift p-6">
        <h2 className="text-[20px] font-extrabold">Master database</h2>
        <p className="text-ink-soft mt-1 text-[14px]">
          Jo kuch bhi scrape hota hai yahan jama rehta hai. Calling list par
          sirf wo jata hai jo aap bhejte hain — is liye dobara scrape karne se
          chalti hui calling kabhi kharab nahi hoti.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="Master mein" value={facets?.master_total ?? 0} tone="kpi-indigo" />
          <Tile label="Calling list par" value={facets?.leads_total ?? 0} tone="kpi-teal" />
          <Tile label="Intezar mein" value={waiting > 0 ? waiting : 0} tone="kpi-amber" />
          <Tile label="Roki gayin" value={gated} tone="kpi-rose" />
        </div>

        {gated > 0 && (
          <p className="text-ink-soft mt-3 flex items-start gap-2 text-[13px]">
            <Icon name="alert" size={15} className="mt-[2px] flex-none text-[#c2410c]" />
            <span>
              <b>{gated}</b> leads F_REJECT ya HOLD ki wajah se roki gayi hain. Ye
              master mein mehfooz hain lekin calling list par kabhi nahi jayengi —
              upar wala &ldquo;Master mein&rdquo; number inhein nahi ginta.
            </span>
          </p>
        )}
      </div>

      <div className="card-lift p-6">
        <h3 className="text-[17px] font-extrabold">Filter</h3>
        <p className="text-ink-soft mt-1 text-[13px]">
          Kuch na chunein to filter lagta hi nahi — sab shamil hon ge.
        </p>

        <div className="mt-4">
          <div className="text-[12px] font-extrabold tracking-wide uppercase">Country</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(facets?.countries ?? []).map((c) => (
              <Chip
                key={c.country}
                active={countries.includes(c.country)}
                onClick={() => toggle(countries, setCountries, c.country)}
                count={`${c.promoted}/${c.master}`}
                sub="bheji"
              >
                {c.country}
              </Chip>
            ))}
            {(facets?.countries ?? []).length === 0 && (
              <p className="text-ink-soft text-[13px]">Master abhi khali hai.</p>
            )}
          </div>
        </div>

        <div className="mt-5">
          <div className="text-[12px] font-extrabold tracking-wide uppercase">Title</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(facets?.titles ?? []).map((t) => (
              <Chip
                key={t.title}
                active={titles.includes(t.title)}
                onClick={() => toggle(titles, setTitles, t.title)}
                count={`${t.promoted}/${t.master}`}
                sub="bheji"
              >
                {t.title}
              </Chip>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-4">
          <label className="block">
            <span className="text-[12px] font-extrabold tracking-wide uppercase">
              Score kam az kam
            </span>
            <input
              type="number"
              min={0}
              max={10}
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
              placeholder="koi hadd nahi"
              className="border-brand-300 mt-1 block w-[150px] rounded-[12px] border px-3 py-2 text-[14px]"
            />
          </label>

          {(countries.length > 0 || titles.length > 0 || minScore !== '') && (
            <button
              type="button"
              onClick={() => {
                setCountries([])
                setTitles([])
                setMinScore('')
              }}
              className="text-ink-soft rounded-[12px] bg-white px-4 py-2 text-[13px] font-bold"
            >
              Filter saaf karein
            </button>
          )}
        </div>

        <p className="bg-app-bg text-ink-soft mt-4 rounded-[12px] px-3 py-2 text-[13px] font-semibold">
          Chuna hua: {describe}
        </p>
      </div>

      <div className="card-lift p-6">
        <h3 className="text-[17px] font-extrabold">Calling list mein bhejein</h3>
        <p className="text-ink-soft mt-1 text-[13px]">
          Jo pehle se list par hai wo dobara nahi jati. Har lead ko apna queue
          number milta hai jo phir kabhi nahi badalta.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2">
            <span className="text-[13px] font-bold">Zyada se zyada</span>
            <input
              type="number"
              min={1}
              max={5000}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="border-brand-300 w-24 rounded-[10px] border px-2 py-2 text-[14px]"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold">
            <input
              type="checkbox"
              checked={releaseNow}
              onChange={(e) => setReleaseNow(e.target.checked)}
              className="h-4 w-4"
            />
            Bhejte hi khol dein
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run('Calling list mein gayin', () =>
                promoteFromMaster({ ...filter, limit: Number(limit), release: releaseNow }),
              )
            }
            className="panel-grad rounded-[12px] px-5 py-2.5 text-[14px] font-black text-white disabled:opacity-50"
          >
            Bhejein
          </button>
        </div>
      </div>

      <div className="card-lift p-6">
        <h3 className="text-[17px] font-extrabold">Filter se kholein ya band karein</h3>
        <p className="text-ink-soft mt-1 text-[13px]">
          Yehi filter calling list par lagta hai. Band karne se kaam nahi
          mitta — lead sirf team ko dikhni band ho jati hai.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run('Kholi gayin', () => setReleasedByFilter({ ...filter, released: true }))
            }
            className="rounded-[12px] bg-[#15704f] px-5 py-2.5 text-[14px] font-black text-white disabled:opacity-50"
          >
            Kholein
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run('Band ki gayin', () => setReleasedByFilter({ ...filter, released: false }))
            }
            className="rounded-[12px] bg-[#8c2d12] px-5 py-2.5 text-[14px] font-black text-white disabled:opacity-50"
          >
            Band karein
          </button>
        </div>

        {(facets?.live_countries ?? []).length > 0 && (
          <div className="mt-5">
            <div className="text-[12px] font-extrabold tracking-wide uppercase">
              Calling list ka haal
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {facets.live_countries.map((c) => (
                <span
                  key={c.country}
                  className="bg-app-bg rounded-[12px] px-3 py-2 text-[13px] font-bold"
                >
                  {c.country}
                  <span className="text-ink-soft ml-2 font-semibold">
                    {c.released}/{c.total} khuli
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {note && (
        <p className="rounded-xl bg-[#eaf7f0] px-4 py-3 text-[14px] font-bold text-[#15704f]">
          {note}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-[#fff1ec] px-4 py-3 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}
    </div>
  )
}

function Tile({ label, value, tone }) {
  return (
    <div className={`${tone} rounded-[16px] p-4 text-white`}>
      <div className="text-[13px] font-bold opacity-85">{label}</div>
      <div className="text-[26px] font-extrabold">{value}</div>
    </div>
  )
}
