import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import {
  KIND_ICON,
  KIND_LABEL,
  deleteLeadFile,
  fetchFilesForLead,
  fetchSchedules,
  getFileUrl,
  markSchedulesSeen,
  setScheduleStatus,
  uploadLeadFile,
} from '../lib/schedules'
import { useAuth } from '../lib/AuthContext'

const FILTERS = [
  { key: 'open', label: 'Intezar mein' },
  { key: 'done', label: 'Ho chuke' },
  { key: 'all', label: 'Sab' },
]

function whenLabel(iso) {
  const d = new Date(iso)
  const diff = d.getTime() - Date.now()
  const day = 86400000
  const nice = d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
  if (diff < 0) return { text: `${nice} — guzar chuka`, late: true }
  if (diff < day) return { text: `${nice} — aaj kal mein`, late: false }
  return { text: nice, late: false }
}

/**
 * The admin's side of the conversation: everything callers have asked for,
 * oldest due first, with the file that answers it attached in place.
 */
export default function SchedulesView() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('open')
  const [busy, setBusy] = useState('')

  const refresh = useCallback(async () => {
    setError('')
    try {
      setRows(await fetchSchedules())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    // Opening the list is what clears the unread count.
    markSchedulesSeen().catch(() => {})
  }, [refresh])

  const shown = useMemo(
    () => (filter === 'all' ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  )

  const openCount = rows.filter((r) => r.status === 'open').length

  async function act(id, fn) {
    setBusy(id)
    setError('')
    try {
      await fn()
      await refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-5">
      <div className="card-soft p-6">
        <h2 className="text-[20px] font-extrabold">
          Schedules
          {openCount > 0 && (
            <span className="ml-2 rounded-full bg-[#fff6e6] px-3 py-1 text-[13px] font-bold text-[#8a5a00]">
              {openCount} intezar mein
            </span>
          )}
        </h2>
        <p className="text-ink-soft mt-1 text-[14px]">
          Jo callers ne maanga hai. File yahin se us lead par lag jati hai aur
          caller ko uske andar dikhne lagti hai.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-4 py-2 text-[13px] font-bold ${
                filter === f.key ? 'panel-grad text-white' : 'bg-app-bg'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-[#fff1ec] px-4 py-3 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-ink-soft text-[14px]">Aa rahe hain…</p>
      ) : shown.length === 0 ? (
        <div className="card-soft p-6">
          <p className="text-ink-soft text-[14px]">Is filter mein kuch nahi.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((row) => (
            <ScheduleCard
              key={row.id}
              row={row}
              userId={user?.id}
              busy={busy === row.id}
              onDone={() => act(row.id, () => setScheduleStatus(row.id, 'done', user.id))}
              onReopen={() => act(row.id, () => setScheduleStatus(row.id, 'open', user.id))}
              onCancel={() => act(row.id, () => setScheduleStatus(row.id, 'cancelled', user.id))}
              onChanged={refresh}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function ScheduleCard({ row, userId, busy, onDone, onReopen, onCancel, onChanged }) {
  const [files, setFiles] = useState([])
  const [label, setLabel] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef(null)

  const loadFiles = useCallback(async () => {
    try {
      const all = await fetchFilesForLead(row.lead_id)
      setFiles(all.filter((f) => f.schedule_id === row.id))
    } catch {
      /* the list still works without the files */
    }
  }, [row.lead_id, row.id])

  useEffect(() => {
    loadFiles()
  }, [loadFiles])

  const due = whenLabel(row.due_at)

  async function upload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError('')
    try {
      await uploadLeadFile({
        lead: { lead_id: row.lead_id, queue_no: row.queue_no },
        file,
        label: label.trim(),
        scheduleId: row.id,
        userId,
      })
      setLabel('')
      if (fileInput.current) fileInput.current.value = ''
      await loadFiles()
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  async function open(file) {
    try {
      window.open(await getFileUrl(file.storage_path), '_blank', 'noopener')
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(file) {
    try {
      await deleteLeadFile(file)
      await loadFiles()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div
      className={`card-soft p-5 ${row.status === 'open' ? '' : 'opacity-75'}`}
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
        <span className="text-brand-600 flex h-10 w-10 flex-none items-center justify-center rounded-[13px] bg-brand-50">
          <Icon name={KIND_ICON[row.kind]} size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-extrabold">{KIND_LABEL[row.kind]}</div>
          <div className="text-ink-soft text-[13px]">
            #{row.queue_no} · {row.business_name}
            {row.owner_name ? ` · ${row.owner_name}` : ''}
            {row.phone ? ` · ${row.phone}` : ''}
          </div>
          <div className="text-ink-soft text-[13px]">
            {row.created_by_name || row.created_by_email}
          </div>
        </div>
        <div className="text-right">
          <div
            className={`text-[13px] font-bold ${due.late && row.status === 'open' ? 'text-[#8c2d12]' : 'text-ink-soft'}`}
          >
            {due.text}
          </div>
          {row.status !== 'open' && (
            <span className="text-ink-soft text-[12px] font-bold">
              {row.status === 'done' ? 'ho gaya' : 'mansookh'}
            </span>
          )}
        </div>
      </div>

      {row.note && (
        <p className="bg-app-bg mt-3 rounded-[14px] p-3.5 text-[14px] whitespace-pre-line">
          {row.note}
        </p>
      )}

      {files.length > 0 && (
        <div className="mt-3 space-y-2">
          {files.map((f) => (
            <div key={f.id} className="bg-app-bg flex items-center gap-3 rounded-[12px] p-3">
              <Icon name="paperclip" size={17} className="text-brand-500" />
              <button
                type="button"
                onClick={() => open(f)}
                className="min-w-0 flex-1 truncate text-left text-[14px] font-bold"
              >
                {f.label || f.filename}
              </button>
              <button
                type="button"
                onClick={() => remove(f)}
                className="flex-none text-[13px] font-bold text-[#8c2d12]"
              >
                Hatayein
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-xl bg-[#fff1ec] px-3 py-2 text-[13px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="File ka naam, jaise: Social media plan"
          className="border-brand-300 min-w-[180px] flex-1 rounded-[10px] border px-3 py-2 text-[13px]"
        />
        <label className="bg-app-bg cursor-pointer rounded-[10px] px-4 py-2 text-[13px] font-bold">
          {uploading ? (
            'Ja rahi hai…'
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="paperclip" size={15} />
              File lagayein
            </span>
          )}
          <input
            ref={fileInput}
            type="file"
            onChange={upload}
            disabled={uploading}
            className="hidden"
          />
        </label>

        {row.status === 'open' ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={onDone}
              className="rounded-[10px] bg-[#15704f] px-4 py-2 text-[13px] font-bold text-white disabled:opacity-50"
            >
              Ho gaya
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="bg-app-bg rounded-[10px] px-4 py-2 text-[13px] font-bold"
            >
              Mansookh
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={onReopen}
            className="bg-app-bg rounded-[10px] px-4 py-2 text-[13px] font-bold"
          >
            Dobara kholein
          </button>
        )}
      </div>
    </div>
  )
}
