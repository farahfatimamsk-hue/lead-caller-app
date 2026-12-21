import { useState } from 'react'
import { useAuth } from '../lib/AuthContext'

const NAV = [
  { key: 'current', label: 'Current Profile', icon: '👤' },
  { key: 'all', label: 'All Profiles', icon: '🗂️' },
  { key: 'voice', label: 'Voice Brief', icon: '🔊', action: true },
  { key: 'done', label: 'Done + Feedback', icon: '✅', action: true },
  { key: 'skip', label: 'Skip + Reason', icon: '⏭️', action: true },
  { key: 'prev', label: 'Previous', icon: '◀', action: true },
  { key: 'next', label: 'Next', icon: '▶', action: true },
]

export default function Sidebar({
  view,
  onNav,
  onSearch,
  doneCount,
  totalCount,
  isAdmin,
  pendingCount = 0,
  speaking,
  open,
  onClose,
}) {
  const [term, setTerm] = useState('')
  const { user, signOut } = useAuth()

  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0

  function submit(e) {
    e.preventDefault()
    const v = term.trim()
    if (!v) return
    onSearch(v)
    setTerm('')
  }

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-[#2b256066] lg:hidden"
        />
      )}

      <aside
        className={`sidebar-grad fixed inset-y-0 left-0 z-40 w-[280px] overflow-y-auto px-[22px] py-7 text-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="text-[13px] opacity-85">
          Dashboard
          <b className="mt-1 block text-[25px] leading-tight font-extrabold">
            Lead Profile
            <br />
            Calling App
          </b>
        </div>

        <nav className="mt-7 grid gap-2">
          {NAV.map((item) => {
            const active = !item.action && view === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNav(item.key)}
                className={`flex items-center gap-3 rounded-[14px] px-[15px] py-[13px] text-left font-bold transition ${
                  active
                    ? 'bg-brand-200 text-brand-900'
                    : 'text-white hover:bg-white/15'
                }`}
              >
                <span aria-hidden="true" className="w-5 text-center">
                  {item.key === 'voice' && speaking ? '⏹️' : item.icon}
                </span>
                <span>
                  {item.key === 'voice' && speaking ? 'Stop Voice' : item.label}
                </span>
              </button>
            )
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNav('admin')}
              className={`flex items-center gap-3 rounded-[14px] px-[15px] py-[13px] text-left font-bold transition ${
                view === 'admin'
                  ? 'bg-brand-200 text-brand-900'
                  : 'text-white hover:bg-white/15'
              }`}
            >
              <span aria-hidden="true" className="w-5 text-center">
                📊
              </span>
              Admin
              {pendingCount > 0 && (
                <span className="ml-auto rounded-full bg-[#e4572e] px-2 py-0.5 text-[11px] font-bold text-white">
                  {pendingCount}
                </span>
              )}
            </button>
          )}
        </nav>

        <form
          onSubmit={submit}
          className="mt-[22px] rounded-[20px] border border-white/20 bg-white/10 p-4"
        >
          <label className="text-[13px] font-semibold opacity-90">
            Go to profile
          </label>
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Number or SD-TAX-0001"
            className="mt-2 mb-2 w-full rounded-[12px] border-0 bg-white px-3 py-3 text-[14px] text-ink outline-none"
          />
          <button
            type="submit"
            className="text-brand-900 w-full rounded-[12px] bg-brand-200 py-2.5 font-extrabold"
          >
            Open
          </button>
        </form>

        <div className="mt-[22px] rounded-[20px] border border-white/20 bg-white/10 p-4">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="opacity-90">Progress</span>
            <b>
              {doneCount} / {totalCount}
            </b>
          </div>
          <div className="mt-2 h-[9px] overflow-hidden rounded-full bg-white/20">
            <div
              className="progress-grad h-full transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 text-[12px] opacity-80">{pct}% complete</div>
        </div>

        <div className="mt-6 text-[12px] opacity-75">
          <div className="truncate">{user?.email}</div>
          <button
            type="button"
            onClick={signOut}
            className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 font-bold hover:bg-white/25"
          >
            Sign out
          </button>
        </div>
      </aside>
    </>
  )
}
