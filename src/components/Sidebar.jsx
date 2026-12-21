import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/AuthContext'

const NAV = [
  { key: 'current', label: 'Current Profile', icon: '👤' },
  { key: 'all', label: 'All Profiles', icon: '🗂️' },
  { key: 'done', label: 'Done + Feedback', icon: '✅', action: true },
  { key: 'skip', label: 'Skip + Reason', icon: '⏭️', action: true },
  { key: 'prev', label: 'Previous', icon: '◀', action: true },
  { key: 'next', label: 'Next', icon: '▶', action: true },
]

// Long enough that crossing the rail on the way somewhere else does not open
// the drawer, short enough that meaning to open it does not feel like waiting.
const HOVER_DELAY = 600

export default function Sidebar({
  view,
  onNav,
  onSearch,
  doneCount,
  totalCount,
  isAdmin,
  pendingCount = 0,
  open,
  onClose,
  pinned,
  onTogglePin,
}) {
  const [term, setTerm] = useState('')
  const [hovering, setHovering] = useState(false)
  const timer = useRef(null)
  const { user, signOut } = useAuth()

  const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0

  // Only ever true on a large screen: below that the sidebar is the off-canvas
  // drawer the ☰ button opens, and it is always full width when it is showing.
  const narrow = !pinned && !hovering

  // `lg:hidden` rather than dropping the node, so the phone drawer still has
  // its labels while the desktop rail shows bare icons.
  const hide = narrow ? 'lg:hidden' : ''

  useEffect(() => () => clearTimeout(timer.current), [])

  function enter() {
    if (pinned) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setHovering(true), HOVER_DELAY)
  }

  function leave() {
    clearTimeout(timer.current)
    setHovering(false)
  }

  function submit(e) {
    e.preventDefault()
    const v = term.trim()
    if (!v) return
    onSearch(v)
    setTerm('')
  }

  function go(key) {
    onNav(key)
    // A click on the rail has done its job; let it fall shut again.
    if (!pinned) leave()
  }

  const row = (active) =>
    `flex items-center gap-3 rounded-[14px] py-[13px] text-left font-bold transition ${
      narrow ? 'px-[15px] lg:justify-center lg:px-0' : 'px-[15px]'
    } ${active ? 'bg-brand-200 text-brand-900' : 'text-white hover:bg-white/15'}`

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
        onMouseEnter={enter}
        onMouseLeave={leave}
        className={`sidebar-grad fixed inset-y-0 left-0 z-40 w-[280px] overflow-x-hidden overflow-y-auto px-[22px] py-7 text-white transition-[transform,width,padding] duration-200 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        } ${
          pinned
            ? 'lg:sticky lg:top-0 lg:h-screen lg:w-[280px]'
            : narrow
              ? 'lg:w-[80px] lg:px-[14px]'
              : 'lg:w-[280px] lg:shadow-[0_18px_50px_#2b256055]'
        }`}
      >
        <div className={`flex items-center gap-2 ${narrow ? 'lg:justify-center' : ''}`}>
          <div className={`flex-1 text-[13px] opacity-85 ${hide}`}>
            Dashboard
            <b className="mt-1 block text-[25px] leading-tight font-extrabold">
              Lead Profile
              <br />
              Calling App
            </b>
          </div>

          <button
            type="button"
            onClick={onTogglePin}
            aria-pressed={pinned}
            title={pinned ? 'Drawer band rakhein' : 'Drawer khula rakhein'}
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white/15 text-[15px] font-bold transition hover:bg-white/30 lg:flex"
          >
            <span aria-hidden="true">{pinned ? '«' : '»'}</span>
            <span className="sr-only">
              {pinned ? 'Drawer band rakhein' : 'Drawer khula rakhein'}
            </span>
          </button>
        </div>

        <nav className="mt-7 grid gap-2">
          {NAV.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => go(item.key)}
              title={narrow ? item.label : undefined}
              className={row(!item.action && view === item.key)}
            >
              <span aria-hidden="true" className="w-5 shrink-0 text-center">
                {item.icon}
              </span>
              <span className={hide}>{item.label}</span>
            </button>
          ))}

          {isAdmin && (
            <button
              type="button"
              onClick={() => go('admin')}
              title={narrow ? 'Admin' : undefined}
              className={row(view === 'admin')}
            >
              <span aria-hidden="true" className="relative w-5 shrink-0 text-center">
                📊
                {/* On the rail there is no room for a count, but the fact that
                    something is waiting still has to show. */}
                {pendingCount > 0 && narrow && (
                  <span className="absolute -top-1 -right-1 hidden h-2.5 w-2.5 rounded-full bg-[#e4572e] lg:block" />
                )}
              </span>
              <span className={hide}>Admin</span>
              {pendingCount > 0 && (
                <span
                  className={`ml-auto rounded-full bg-[#e4572e] px-2 py-0.5 text-[11px] font-bold text-white ${hide}`}
                >
                  {pendingCount}
                </span>
              )}
            </button>
          )}
        </nav>

        <form
          onSubmit={submit}
          className={`mt-[22px] rounded-[20px] border border-white/20 bg-white/10 p-4 ${hide}`}
        >
          <label className="text-[13px] font-semibold opacity-90">Go to profile</label>
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Number or SD-TAX-0001"
            className="text-ink mt-2 mb-2 w-full rounded-[12px] border-0 bg-white px-3 py-3 text-[14px] outline-none"
          />
          <button
            type="submit"
            className="text-brand-900 w-full rounded-[12px] bg-brand-200 py-2.5 font-extrabold"
          >
            Open
          </button>
        </form>

        <div
          className={`mt-[22px] rounded-[20px] border border-white/20 bg-white/10 p-4 ${hide}`}
        >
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

        {/* The rail keeps a progress ring in place of the bar, so the number
            the caller checks most is not hidden behind a hover. */}
        {narrow && (
          <div className="mt-[22px] hidden text-center lg:block">
            <div className="text-[15px] font-extrabold">{pct}%</div>
            <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-white/20">
              <div className="progress-grad h-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        <div className={`mt-6 text-[12px] opacity-75 ${hide}`}>
          <div className="truncate">{user?.email}</div>
          <button
            type="button"
            onClick={signOut}
            className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 font-bold hover:bg-white/25"
          >
            Sign out
          </button>
        </div>

        {narrow && (
          <button
            type="button"
            onClick={signOut}
            title="Sign out"
            className="mt-6 hidden h-10 w-full items-center justify-center rounded-[12px] bg-white/15 transition hover:bg-white/30 lg:flex"
          >
            <span aria-hidden="true">⎋</span>
            <span className="sr-only">Sign out</span>
          </button>
        )}
      </aside>
    </>
  )
}
