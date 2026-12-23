import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import Icon from './Icon'

const NAV = [
  { key: 'current', label: 'Current Profile', icon: 'user' },
  { key: 'all', label: 'All Profiles', icon: 'grid' },
  { key: 'done', label: 'Done + Feedback', icon: 'check', action: true },
  { key: 'skip', label: 'Skip + Reason', icon: 'skip', action: true },
  { key: 'prev', label: 'Previous', icon: 'chevronLeft', action: true },
  { key: 'next', label: 'Next', icon: 'chevronRight', action: true },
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
  // drawer the menu button opens, and it is always full width when showing.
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
    `nav-row group relative flex items-center gap-3 rounded-[14px] py-[12px] text-left font-bold ${
      narrow ? 'px-[13px] lg:justify-center lg:px-0' : 'px-[13px]'
    } ${active ? 'nav-row-on text-white' : 'text-white/85 hover:text-white'}`

  // The icon sits in its own tile, so the rail reads as a column of buttons
  // rather than a column of loose marks.
  const tile = (active) =>
    `flex h-[30px] w-[30px] flex-none items-center justify-center rounded-[10px] transition ${
      active ? 'bg-white/25 text-white' : 'bg-white/10 text-white/90 group-hover:bg-white/20'
    }`

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-[#1c1840aa] backdrop-blur-[2px] lg:hidden"
        />
      )}

      <aside
        onMouseEnter={enter}
        onMouseLeave={leave}
        className={`drawer-grad fixed inset-y-0 left-0 z-40 flex w-[280px] flex-col overflow-x-hidden overflow-y-auto px-[18px] py-6 text-white transition-[transform,width,padding] duration-200 lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        } ${
          pinned
            ? 'lg:sticky lg:top-0 lg:h-screen lg:w-[280px]'
            : narrow
              ? 'lg:w-[80px] lg:px-[14px]'
              : 'lg:w-[280px] lg:shadow-[0_24px_70px_#1c184066]'
        }`}
      >
        <div className={`flex items-center gap-2.5 ${narrow ? 'lg:justify-center' : ''}`}>
          <div className="brand-mark flex h-[38px] w-[38px] flex-none items-center justify-center rounded-[13px]">
            <Icon name="phone" size={19} strokeWidth={2} />
          </div>
          <div className={`min-w-0 flex-1 ${hide}`}>
            <div className="text-[11px] font-bold tracking-[0.14em] text-white/60 uppercase">
              Dashboard
            </div>
            <b className="mt-0.5 block text-[17px] leading-[1.15] font-extrabold">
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
            className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-white/12 text-white/85 transition hover:bg-white/25 hover:text-white lg:flex ${hide}`}
          >
            <Icon name={pinned ? 'chevronsLeft' : 'chevronsRight'} size={16} strokeWidth={2.2} />
            <span className="sr-only">
              {pinned ? 'Drawer band rakhein' : 'Drawer khula rakhein'}
            </span>
          </button>
        </div>

        <nav className="mt-6 grid gap-1.5">
          {NAV.map((item) => {
            const active = !item.action && view === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                title={narrow ? item.label : undefined}
                className={row(active)}
              >
                <span className={tile(active)}>
                  <Icon name={item.icon} size={16} strokeWidth={2} />
                </span>
                <span className={hide}>{item.label}</span>
              </button>
            )
          })}

          {isAdmin && (
            <button
              type="button"
              onClick={() => go('admin')}
              title={narrow ? 'Admin' : undefined}
              className={row(view === 'admin')}
            >
              <span className={`relative ${tile(view === 'admin')}`}>
                <Icon name="chart" size={16} strokeWidth={2} />
                {/* On the rail there is no room for a count, but the fact that
                    something is waiting still has to show. */}
                {pendingCount > 0 && narrow && (
                  <span className="absolute -top-1 -right-1 hidden h-2.5 w-2.5 rounded-full bg-[#ff6a3d] ring-2 ring-[#4b3fa8] lg:block" />
                )}
              </span>
              <span className={hide}>Admin</span>
              {pendingCount > 0 && (
                <span
                  className={`ml-auto rounded-full bg-gradient-to-r from-[#ff6a3d] to-[#ff9248] px-2 py-0.5 text-[11px] font-bold text-white shadow-[0_4px_10px_#ff6a3d55] ${hide}`}
                >
                  {pendingCount}
                </span>
              )}
            </button>
          )}
        </nav>

        <form onSubmit={submit} className={`drawer-panel mt-5 p-3.5 ${hide}`}>
          <label className="text-[12px] font-bold tracking-wide text-white/75 uppercase">
            Go to profile
          </label>
          <div className="relative mt-2">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#9a93c4]">
              <Icon name="search" size={15} />
            </span>
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Number or SD-TAX-0001"
              className="text-ink w-full rounded-[11px] border-0 bg-white py-2.5 pr-3 pl-9 text-[14px] outline-none"
            />
          </div>
          <button
            type="submit"
            className="text-brand-900 mt-2 w-full rounded-[11px] bg-gradient-to-r from-[#ddd6ff] to-[#f0ebff] py-2.5 font-extrabold shadow-[0_6px_16px_#1c184040]"
          >
            Open
          </button>
        </form>

        <div className={`drawer-panel mt-3.5 p-3.5 ${hide}`}>
          <div className="flex items-baseline justify-between text-[12px]">
            <span className="font-bold tracking-wide text-white/75 uppercase">Progress</span>
            <b className="text-[13px]">
              {doneCount} / {totalCount}
            </b>
          </div>
          <div className="mt-2 h-[9px] overflow-hidden rounded-full bg-[#1c184055]">
            <div
              className="progress-grad h-full rounded-full shadow-[0_0_12px_#8ff0d288] transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-1.5 text-[12px] text-white/70">{pct}% complete</div>
        </div>

        {/* The rail keeps the number the caller checks most, so it is not
            hidden behind a hover. */}
        {narrow && (
          <div className="mt-5 hidden text-center lg:block">
            <div className="text-[15px] font-extrabold">{pct}%</div>
            <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-[#1c184055]">
              <div className="progress-grad h-full rounded-full" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        {/* Pushes the account block to the bottom on a tall screen. */}
        <div className="flex-1" />

        <div className={`mt-5 border-t border-white/12 pt-3.5 ${hide}`}>
          <div className="truncate text-[12px] text-white/70">{user?.email}</div>
          <button
            type="button"
            onClick={signOut}
            className="mt-2 inline-flex items-center gap-2 rounded-[11px] bg-white/12 px-3 py-1.5 text-[13px] font-bold transition hover:bg-white/25"
          >
            <Icon name="logOut" size={15} strokeWidth={2} />
            Sign out
          </button>
        </div>

        {narrow && (
          <button
            type="button"
            onClick={signOut}
            title="Sign out"
            className="mt-5 hidden h-10 w-full items-center justify-center rounded-[12px] bg-white/12 transition hover:bg-white/25 lg:flex"
          >
            <Icon name="logOut" size={17} strokeWidth={2} />
            <span className="sr-only">Sign out</span>
          </button>
        )}
      </aside>
    </>
  )
}
