import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from './lib/AuthContext'
import {
  fetchAllLeads,
  fetchLeadByQueue,
  fetchMyResponses,
  fetchQueueNumbers,
  getVoiceUrl,
  loadLastQueueNo,
  saveLastQueueNo,
  saveResponse,
} from './lib/data'
import AdminView from './components/AdminView'
import AllProfiles from './components/AllProfiles'
import Login from './components/Login'
import Welcome from './components/Welcome'
import NoAccess from './components/NoAccess'
import ScheduleModal from './components/ScheduleModal'
import { createSchedule, pendingScheduleCount } from './lib/schedules'
import { authRedirect } from './lib/authRedirect'
import ProfileView from './components/ProfileView'
import Sidebar from './components/Sidebar'
import { ActionModal } from './components/ActionModals'

function Shell({ children, sidebar, onOpenMenu }) {
  return (
    <div className="lg:grid lg:grid-cols-[280px_1fr]">
      {sidebar}
      <main className="mx-auto w-full max-w-[1120px] p-4 sm:p-6">
        <button
          type="button"
          onClick={onOpenMenu}
          className="bg-brand-600 mb-4 rounded-[14px] px-4 py-2.5 font-extrabold text-white lg:hidden"
        >
          ☰ Menu
        </button>
        {children}
      </main>
    </div>
  )
}

function Centered({ children }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-center">
      <div className="card-soft max-w-[520px] p-8">{children}</div>
    </div>
  )
}

export default function App() {
  const { user, canManage, isActive, loading: authLoading, signOut } = useAuth()

  const [view, setView] = useState('current')
  const [queueNos, setQueueNos] = useState([])
  const [index, setIndex] = useState(0)
  const [lead, setLead] = useState(null)
  const [allLeads, setAllLeads] = useState([])
  const [responses, setResponses] = useState(new Map())
  const [modal, setModal] = useState(null)
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [scheduling, setScheduling] = useState(false)
  const [savingSchedule, setSavingSchedule] = useState(false)
  const [scheduleError, setScheduleError] = useState('')
  // Bumped after a save so the lead's work panel refetches.
  const [workRefreshKey, setWorkRefreshKey] = useState(0)
  const [pendingCount, setPendingCount] = useState(0)

  // Only managers get a count back; for a caller the function returns 0.
  useEffect(() => {
    if (!canManage) return
    let live = true
    const check = () =>
      pendingScheduleCount()
        .then((n) => live && setPendingCount(n))
        .catch(() => {})
    check()
    const timer = setInterval(check, 60_000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [canManage, view, workRefreshKey])

  const [speaking, setSpeaking] = useState(false)
  const [loading, setLoading] = useState(true)
  const [justConfirmed, setJustConfirmed] = useState(authRedirect.confirmed)
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState('')

  const bootstrapped = useRef(false)
  const audioRef = useRef(null)

  // ---------------------------------------------------------------- bootstrap
  useEffect(() => {
    if (!user || bootstrapped.current) return
    bootstrapped.current = true

    ;(async () => {
      try {
        setLoading(true)
        const [nos, leads, resp, last] = await Promise.all([
          fetchQueueNumbers(),
          fetchAllLeads(),
          fetchMyResponses(),
          loadLastQueueNo(user.id),
        ])

        setQueueNos(nos)
        setAllLeads(leads)
        setResponses(resp)

        // Resume where this caller left off, falling back to the first profile.
        const resumeAt = nos.indexOf(last)
        setIndex(resumeAt >= 0 ? resumeAt : 0)
      } catch (e) {
        setError(e.message)
      } finally {
        setLoading(false)
      }
    })()
  }, [user])

  // ---------------------------------------------------------------- load lead
  useEffect(() => {
    if (!queueNos.length) {
      setLead(null)
      return
    }
    const qn = queueNos[index]
    if (qn == null) return

    let active = true
    fetchLeadByQueue(qn)
      .then((l) => active && setLead(l))
      .catch((e) => active && setError(e.message))

    if (user) saveLastQueueNo(user.id, qn).catch(() => {})

    return () => {
      active = false
    }
  }, [queueNos, index, user])

  // ---------------------------------------------------------------- voice
  const stopVoice = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    setSpeaking(false)
  }, [])

  /**
   * A recorded Urdu brief is played when the lead has one. Only leads without
   * a recording fall back to the browser reading the English script aloud.
   */
  const playRecorded = useCallback(async () => {
    const url = await getVoiceUrl(lead.voice_path)
    if (!url) throw new Error('no signed url')

    const audio = new Audio(url)
    audioRef.current = audio
    audio.onended = () => {
      audioRef.current = null
      setSpeaking(false)
    }
    audio.onerror = () => {
      audioRef.current = null
      setSpeaking(false)
      setToast('Voice brief chal nahi saki.')
    }
    setSpeaking(true)
    await audio.play()
  }, [lead])

  const speak = useCallback(() => {
    if (!lead) return

    if (speaking) {
      stopVoice()
      return
    }

    if (lead.voice_path) {
      playRecorded().catch(() => {
        setSpeaking(false)
        setToast('Voice brief chal nahi saki.')
      })
      return
    }

    if (!lead?.voice_script) return
    if (!('speechSynthesis' in window)) {
      setToast('This browser cannot read the brief aloud.')
      return
    }
    if (window.speechSynthesis.speaking) {
      stopVoice()
      return
    }

    const u = new SpeechSynthesisUtterance(lead.voice_script)
    const voices = window.speechSynthesis.getVoices()
    const english =
      voices.find((v) => /en-GB/i.test(v.lang)) ||
      voices.find((v) => /en-US/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang))
    if (english) u.voice = english
    u.lang = english?.lang || 'en-US'
    u.rate = 0.98
    u.pitch = 1
    u.onend = () => setSpeaking(false)
    u.onerror = () => setSpeaking(false)

    setSpeaking(true)
    window.speechSynthesis.speak(u)
  }, [lead, speaking, playRecorded, stopVoice])

  useEffect(() => stopVoice, [index, stopVoice])

  // ---------------------------------------------------------------- nav
  const goTo = useCallback(
    (queueNo) => {
      const i = queueNos.indexOf(Number(queueNo))
      if (i < 0) return false
      stopVoice()
      setIndex(i)
      setView('current')
      setMenuOpen(false)
      return true
    },
    [queueNos, stopVoice],
  )

  const next = useCallback(() => {
    stopVoice()
    setIndex((i) => Math.min(i + 1, queueNos.length - 1))
    setView('current')
  }, [queueNos.length, stopVoice])

  const prev = useCallback(() => {
    stopVoice()
    setIndex((i) => Math.max(i - 1, 0))
    setView('current')
  }, [stopVoice])

  function handleSearch(term) {
    const t = term.trim()
    const asNumber = Number(t.replace(/^#/, ''))

    if (Number.isFinite(asNumber) && goTo(asNumber)) return

    const hit = allLeads.find(
      (l) => l.lead_id?.toLowerCase() === t.toLowerCase(),
    )
    if (hit && goTo(hit.queue_no)) return

    setToast(`No profile found for "${t}" in your assigned range.`)
  }

  function handleNav(key) {
    setMenuOpen(false)
    if (key === 'current' || key === 'all' || key === 'admin') {
      setView(key)
      return
    }
    if (key === 'voice') return speaking ? stopVoice() : speak()
    if (key === 'next') return next()
    if (key === 'prev') return prev()
    if (key === 'done' || key === 'skip') {
      setView('current')
      setModalError('')
      setModal(key)
    }
  }

  async function handleSave({ status, note }) {
    if (!lead || !user) return
    setSaving(true)
    setModalError('')
    try {
      await saveResponse({ lead, userId: user.id, action: modal, status, note })

      setResponses((prev) => {
        const copy = new Map(prev)
        copy.set(lead.lead_id, {
          lead_id: lead.lead_id,
          queue_no: lead.queue_no,
          action: modal,
          status,
          note,
          created_at: new Date().toISOString(),
        })
        return copy
      })

      setModal(null)
      if (index < queueNos.length - 1) next()
      else setToast('That was the last profile in your range.')
    } catch (e) {
      setModalError(e.message)
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(t)
  }, [toast])

  // ---------------------------------------------------------------- render
  if (authLoading) {
    return <Centered>Loading…</Centered>
  }

  if (!user) return <Login />

  // An account that is switched off, or that an admin has not set up yet,
  // gets told so instead of an empty queue it cannot explain.
  if (!isActive) return <NoAccess />

  // Straight off the confirm link: say so before dropping them into the queue.
  if (justConfirmed) {
    return <Welcome email={user.email} onStart={() => setJustConfirmed(false)} />
  }

  if (loading) {
    return <Centered>Loading your queue…</Centered>
  }

  if (error) {
    return (
      <Centered>
        <h2 className="text-[20px] font-extrabold">Something went wrong</h2>
        <p className="text-ink-soft mt-2">{error}</p>
        <button
          type="button"
          onClick={signOut}
          className="bg-brand-600 mt-4 rounded-[14px] px-4 py-2.5 font-extrabold text-white"
        >
          Sign out
        </button>
      </Centered>
    )
  }

  const doneCount = Array.from(responses.values()).filter(
    (r) => r.action === 'done',
  ).length

  const sidebar = (
    <Sidebar
      pendingCount={pendingCount}
      view={view}
      onNav={handleNav}
      onSearch={handleSearch}
      doneCount={doneCount}
      totalCount={queueNos.length}
      isAdmin={canManage}
      speaking={speaking}
      open={menuOpen}
      onClose={() => setMenuOpen(false)}
    />
  )

  if (!queueNos.length) {
    return (
      <Shell sidebar={sidebar} onOpenMenu={() => setMenuOpen(true)}>
        <div className="card-soft p-8">
          <h2 className="text-[20px] font-extrabold">No profiles assigned yet</h2>
          <p className="text-ink-soft mt-2">
            Your account is signed in, but an admin has not given you a slice of
            the queue. Until then there is nothing for you to call — that is the
            safeguard that stops two people ringing the same business.
          </p>
          <p className="text-ink-soft mt-2 text-[14px]">
            Admin: run the two statements at the bottom of{' '}
            <code className="bg-brand-50 rounded px-1.5 py-0.5">
              supabase/schema.sql
            </code>{' '}
            for this email.
          </p>
        </div>
      </Shell>
    )
  }

  return (
    <Shell sidebar={sidebar} onOpenMenu={() => setMenuOpen(true)}>
      {view === 'current' && (
        <ProfileView
          lead={lead}
          position={index + 1}
          total={queueNos.length}
          response={lead ? responses.get(lead.lead_id) : null}
          onVoice={speak}
          onDone={() => {
            setModalError('')
            setModal('done')
          }}
          onSkip={() => {
            setModalError('')
            setModal('skip')
          }}
          onPrev={prev}
          onNext={next}
          speaking={speaking}
          workRefreshKey={workRefreshKey}
          onSchedule={() => {
            setScheduleError('')
            setScheduling(true)
          }}
        />
      )}

      {view === 'all' && (
        <AllProfiles leads={allLeads} responses={responses} onOpen={goTo} />
      )}

      {view === 'admin' && canManage && <AdminView />}

      {/* The key remounts the dialog for every lead and every mode, so a note
          typed for one business can never follow the caller to the next. */}
      {scheduling && lead && (
        <ScheduleModal
          key={`schedule:${lead.lead_id}`}
          lead={lead}
          saving={savingSchedule}
          error={scheduleError}
          onCancel={() => setScheduling(false)}
          onSave={async ({ kind, dueAt, note }) => {
            setSavingSchedule(true)
            setScheduleError('')
            try {
              await createSchedule({ lead, userId: user.id, kind, dueAt, note })
              setScheduling(false)
              setWorkRefreshKey((n) => n + 1)
              setToast('Admin ko bhej diya gaya')
            } catch (err) {
              setScheduleError(err.message)
            } finally {
              setSavingSchedule(false)
            }
          }}
        />
      )}

      {modal && (
        <ActionModal
          key={modal + ':' + (lead?.lead_id ?? '')}
          mode={modal}
          lead={lead}
          saving={saving}
          error={modalError}
          onCancel={() => setModal(null)}
          onSave={handleSave}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[16px] bg-[#23204a] px-5 py-3 font-bold text-white shadow-xl">
          {toast}
        </div>
      )}
    </Shell>
  )
}
