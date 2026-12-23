import { useMemo, useState } from 'react'
import Icon from './Icon'
import { SCHEDULE_KINDS } from '../lib/schedules'

/** Round to the next half hour, so the default is a sensible time to pick. */
function defaultWhen() {
  const d = new Date()
  d.setMinutes(d.getMinutes() + 30 - (d.getMinutes() % 30), 0, 0)
  return d
}

const pad = (n) => String(n).padStart(2, '0')
const dateValue = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeValue = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

const QUICK = [
  { label: 'Aaj shaam', hours: 0, at: 17 },
  { label: 'Kal subah', hours: 24, at: 10 },
  { label: '3 din baad', hours: 72, at: 11 },
  { label: 'Agle hafte', hours: 168, at: 11 },
]

/**
 * A caller raises what a lead needs from here: a meeting to book, a plan to
 * send, a call to make again. It reaches the admin as something waiting,
 * with the lead and the time attached.
 */
export default function ScheduleModal({ lead, saving, error, onCancel, onSave }) {
  const initial = useMemo(defaultWhen, [])
  const [kind, setKind] = useState('meeting')
  const [date, setDate] = useState(dateValue(initial))
  const [time, setTime] = useState(timeValue(initial))
  const [note, setNote] = useState('')

  const when = useMemo(() => {
    const d = new Date(`${date}T${time}`)
    return Number.isNaN(d.getTime()) ? null : d
  }, [date, time])

  const inPast = when ? when.getTime() < Date.now() - 60_000 : false

  function quick(option) {
    const d = new Date()
    d.setHours(d.getHours() + option.hours)
    d.setHours(option.at, 0, 0, 0)
    if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1)
    setDate(dateValue(d))
    setTime(timeValue(d))
  }

  function submit(e) {
    e.preventDefault()
    if (!when) return
    onSave({ kind, dueAt: when.toISOString(), note: note.trim() })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2b256099] p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-[520px] overflow-y-auto rounded-t-[26px] bg-white p-6 shadow-2xl sm:rounded-[26px]">
        <h3 className="text-[20px] font-extrabold">Admin ke liye schedule</h3>
        <p className="text-ink-soft mt-1 text-[14px]">
          {lead?.business_name} — #{lead?.queue_no}
        </p>

        <form onSubmit={submit} className="mt-5">
          <fieldset>
            <legend className="text-[13px] font-bold">Kis cheez ka?</legend>
            <div className="mt-2 grid gap-2">
              {SCHEDULE_KINDS.map((k) => (
                <label
                  key={k.value}
                  className={`flex cursor-pointer items-center gap-3 rounded-[14px] border px-3 py-2.5 text-[14px] font-semibold ${
                    kind === k.value
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-[#e9e7f6] bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="kind"
                    value={k.value}
                    checked={kind === k.value}
                    onChange={() => setKind(k.value)}
                    className="h-4 w-4"
                  />
                  <Icon name={k.icon} size={17} className="text-brand-500" />
                  <span>{k.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="mt-5">
            <span className="text-[13px] font-bold">Kab?</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => quick(q)}
                  className="bg-app-bg rounded-full px-3 py-1.5 text-[13px] font-bold"
                >
                  {q.label}
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block text-[13px] font-bold">
                Tareekh
                <input
                  type="date"
                  required
                  value={date}
                  min={dateValue(new Date())}
                  onChange={(e) => setDate(e.target.value)}
                  className="border-brand-300 mt-1.5 w-full rounded-[12px] border px-3 py-2.5 text-[15px] outline-none"
                />
              </label>
              <label className="block text-[13px] font-bold">
                Waqt
                <input
                  type="time"
                  required
                  step={300}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="border-brand-300 mt-1.5 w-full rounded-[12px] border px-3 py-2.5 text-[15px] outline-none"
                />
              </label>
            </div>

            {when && (
              <p className={`mt-2 text-[13px] ${inPast ? 'text-[#8c2d12]' : 'text-ink-soft'}`}>
                {inPast && (
                  <Icon name="alert" size={14} strokeWidth={2} className="mr-1 inline-block align-[-2px]" />
                )}
                {inPast ? 'Ye waqt guzar chuka hai — ' : ''}
                {when.toLocaleString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </p>
            )}
          </div>

          <label className="mt-5 block text-[13px] font-bold">
            Note — admin ko kya batana hai?
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misaal: inhein social media ka plan aur pricing chahiye, budget 500 dollar tak."
              className="border-brand-300 mt-1.5 w-full rounded-[12px] border px-3 py-2.5 text-[15px] outline-none"
            />
          </label>

          {error && (
            <p className="mt-3 rounded-xl bg-[#fff1ec] px-3 py-2 text-[14px] font-semibold text-[#8c2d12]">
              {error}
            </p>
          )}

          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              className="bg-app-bg flex-1 rounded-[16px] px-4 py-3 font-bold"
            >
              Rehne dein
            </button>
            <button
              type="submit"
              disabled={saving || !when}
              className="panel-grad flex-1 rounded-[16px] px-4 py-3 font-black text-white disabled:opacity-50"
            >
              {saving ? 'Bheja ja raha hai…' : 'Admin ko bhejein'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
