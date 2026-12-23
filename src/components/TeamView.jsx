import { useCallback, useEffect, useState } from 'react'
import {
  createTeamMember,
  deleteTeamMember,
  listTeam,
  resetPassword,
  setActive,
  setQueue,
  setRole,
} from '../lib/admin'

const ROLE_LABEL = {
  admin: 'Admin — sab kuch, accounts bhi',
  manager: 'Manager — leads approve, dashboard',
  caller: 'Caller — sirf apni leads',
}

const ROLE_PILL = {
  admin: 'bg-[#efe9ff] text-[#5a44b8]',
  manager: 'bg-[#e6f4ff] text-[#1f5f94]',
  caller: 'bg-[#eaf7f0] text-[#15704f]',
}

function Field({ label, children }) {
  return (
    <label className="block text-[13px] font-bold">
      {label}
      <div className="mt-1.5">{children}</div>
    </label>
  )
}

const inputClass =
  'border-brand-300 w-full rounded-[12px] border px-3 py-2.5 text-[14px] outline-none'

/**
 * Where an admin adds people and hands them their sign-in. The password is
 * shown once, right after the account is made, because nothing stores it.
 */
export default function TeamView() {
  const [team, setTeam] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    role: 'caller',
    queue_start: 1,
    queue_end: 50,
    password: '',
  })

  // Shown once after create or reset; never fetched back from anywhere.
  const [handover, setHandover] = useState(null)

  const refresh = useCallback(async () => {
    setError('')
    try {
      setTeam(await listTeam())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  async function run(key, fn) {
    setBusy(key)
    setError('')
    try {
      const result = await fn()
      await refresh()
      return result
    } catch (err) {
      setError(err.message)
      return null
    } finally {
      setBusy('')
    }
  }

  async function submit(e) {
    e.preventDefault()
    const result = await run('create', () =>
      createTeamMember({
        ...form,
        queue_start: Number(form.queue_start),
        queue_end: Number(form.queue_end),
      }),
    )
    if (result?.ok) {
      setHandover({ email: result.email, password: result.password })
      setForm({
        full_name: '',
        email: '',
        role: 'caller',
        queue_start: 1,
        queue_end: 50,
        password: '',
      })
    }
  }

  return (
    <div className="space-y-5">
      <div className="card-soft p-6">
        <h2 className="text-[20px] font-extrabold">Naya account banayein</h2>
        <p className="text-ink-soft mt-1 text-[14px]">
          Account foran chalu ho jata hai — koi email confirm karne ki zaroorat
          nahi. Password aap khud likh sakte hain, ya khali chhor dein to app
          ek bana degi.
        </p>

        <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Poora naam">
            <input
              className={inputClass}
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="Ali Raza"
            />
          </Field>

          <Field label="Email">
            <input
              type="email"
              required
              className={inputClass}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="ali@company.com"
            />
          </Field>

          <Field label="Role">
            <select
              className={inputClass}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              {Object.entries(ROLE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Password (khali = khud bane gi)">
            <input
              className={inputClass}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="kam az kam 8 harf"
            />
          </Field>

          <Field label="Leads — kahan se">
            <input
              type="number"
              min={1}
              required
              className={inputClass}
              value={form.queue_start}
              onChange={(e) => setForm({ ...form, queue_start: e.target.value })}
            />
          </Field>

          <Field label="Leads — kahan tak">
            <input
              type="number"
              min={1}
              required
              className={inputClass}
              value={form.queue_end}
              onChange={(e) => setForm({ ...form, queue_end: e.target.value })}
            />
          </Field>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy === 'create'}
              className="panel-grad rounded-[14px] px-6 py-3 font-black text-white shadow-[0_8px_20px_#6558c940] disabled:opacity-50"
            >
              {busy === 'create' ? 'Ban raha hai…' : 'Account banayein'}
            </button>
          </div>
        </form>

        {handover && (
          <div className="mt-5 rounded-[16px] bg-[#e9fbf4] p-4">
            <p className="text-[14px] font-bold text-[#14694c]">
              Ban gaya. Ye tafseel abhi note kar lijiye — dobara nahi dikhegi.
            </p>
            <div className="mt-3 space-y-1 font-mono text-[14px] text-[#14694c]">
              <div>Email&nbsp;&nbsp;&nbsp;&nbsp;{handover.email}</div>
              <div>Password&nbsp;{handover.password}</div>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard?.writeText(
                    `Email: ${handover.email}\nPassword: ${handover.password}`,
                  )
                }
                className="rounded-[12px] bg-white px-4 py-2 text-[13px] font-bold text-[#14694c]"
              >
                Copy karein
              </button>
              <button
                type="button"
                onClick={() => setHandover(null)}
                className="rounded-[12px] px-4 py-2 text-[13px] font-bold text-[#14694c]"
              >
                Band karein
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="rounded-xl bg-[#fff1ec] px-4 py-3 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      <div className="card-soft p-6">
        <h2 className="text-[20px] font-extrabold">Team ({team.length})</h2>

        {loading ? (
          <p className="text-ink-soft mt-3 text-[14px]">Aa rahi hai…</p>
        ) : (
          <div className="mt-4 space-y-3">
            {team.map((m) => (
              <TeamRow
                key={m.user_id}
                member={m}
                busy={busy}
                onRole={(role) => run(m.user_id, () => setRole(m.user_id, role))}
                onActive={(active) => run(m.user_id, () => setActive(m.user_id, active))}
                onQueue={(a, b) => run(m.user_id, () => setQueue(m.user_id, a, b))}
                onReset={async () => {
                  const r = await run(m.user_id, () => resetPassword(m.user_id, ''))
                  if (r?.password) setHandover({ email: m.email, password: r.password })
                }}
                onDelete={() => run(m.user_id, () => deleteTeamMember(m.user_id))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function TeamRow({ member, busy, onRole, onActive, onQueue, onReset, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState(member.queue?.start ?? 1)
  const [end, setEnd] = useState(member.queue?.end ?? 50)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const working = busy === member.user_id

  return (
    <div
      className={`bg-app-bg rounded-[16px] p-4 ${member.active ? '' : 'opacity-60'}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-bold">
            {member.full_name || member.email}
          </div>
          {member.full_name && (
            <div className="text-ink-soft truncate text-[13px]">{member.email}</div>
          )}
        </div>

        <span
          className={`rounded-full px-3 py-1 text-[12px] font-bold ${ROLE_PILL[member.role]}`}
        >
          {member.role}
        </span>

        {!member.active && (
          <span className="rounded-full bg-[#ffe9e2] px-3 py-1 text-[12px] font-bold text-[#8c2d12]">
            band
          </span>
        )}

        <span className="text-ink-soft text-[13px]">
          {member.queue ? `#${member.queue.start}–${member.queue.end}` : 'koi leads nahi'}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[13px] font-bold">
        <select
          value={member.role}
          disabled={working}
          onChange={(e) => onRole(e.target.value)}
          className="border-brand-300 rounded-[10px] border bg-white px-2 py-1.5"
        >
          <option value="admin">admin</option>
          <option value="manager">manager</option>
          <option value="caller">caller</option>
        </select>

        <button
          type="button"
          disabled={working}
          onClick={() => setEditing(!editing)}
          className="rounded-[10px] bg-white px-3 py-1.5"
        >
          Leads badlein
        </button>

        <button
          type="button"
          disabled={working}
          onClick={onReset}
          className="rounded-[10px] bg-white px-3 py-1.5"
        >
          Naya password
        </button>

        <button
          type="button"
          disabled={working}
          onClick={() => onActive(!member.active)}
          className="rounded-[10px] bg-white px-3 py-1.5"
        >
          {member.active ? 'Band karein' : 'Chalu karein'}
        </button>

        {confirmDelete ? (
          <>
            <button
              type="button"
              disabled={working}
              onClick={onDelete}
              className="rounded-[10px] bg-[#8c2d12] px-3 py-1.5 text-white"
            >
              Haan, delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-[10px] bg-white px-3 py-1.5"
            >
              Rehne dein
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={working}
            onClick={() => setConfirmDelete(true)}
            className="rounded-[10px] bg-white px-3 py-1.5 text-[#8c2d12]"
          >
            Delete
          </button>
        )}
      </div>

      {editing && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Kahan se">
            <input
              type="number"
              min={1}
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="border-brand-300 w-24 rounded-[10px] border bg-white px-2 py-1.5 text-[14px]"
            />
          </Field>
          <Field label="Kahan tak">
            <input
              type="number"
              min={1}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="border-brand-300 w-24 rounded-[10px] border bg-white px-2 py-1.5 text-[14px]"
            />
          </Field>
          <button
            type="button"
            disabled={working}
            onClick={() => {
              onQueue(Number(start), Number(end))
              setEditing(false)
            }}
            className="panel-grad rounded-[10px] px-4 py-2 text-[13px] font-bold text-white"
          >
            Mehfooz karein
          </button>
        </div>
      )}
    </div>
  )
}
