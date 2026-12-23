import { useCallback, useEffect, useState } from 'react'
import Icon from './Icon'
import {
  KIND_ICON,
  KIND_LABEL,
  fetchFilesForLead,
  fetchSchedulesForLead,
  getFileUrl,
} from '../lib/schedules'

const STATUS_PILL = {
  open: 'bg-[#fff6e6] text-[#8a5a00]',
  done: 'bg-[#eaf7f0] text-[#15704f]',
  cancelled: 'bg-[#f1f0f7] text-[#6b6885]',
}

const STATUS_LABEL = { open: 'intezar mein', done: 'ho gaya', cancelled: 'mansookh' }

function sizeOf(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1048576).toFixed(1)} MB`
}

/**
 * The running conversation on one lead: what was asked of the admin, and
 * what the admin sent back. A caller works from here without leaving the
 * profile.
 */
export default function LeadWorkPanel({ lead, refreshKey, onSchedule }) {
  const [schedules, setSchedules] = useState([])
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [opening, setOpening] = useState('')

  const load = useCallback(async () => {
    if (!lead?.lead_id) return
    setError('')
    try {
      const [s, f] = await Promise.all([
        fetchSchedulesForLead(lead.lead_id),
        fetchFilesForLead(lead.lead_id),
      ])
      setSchedules(s)
      setFiles(f)
    } catch (err) {
      setError(err.message)
    }
  }, [lead?.lead_id])

  useEffect(() => {
    load()
  }, [load, refreshKey])

  async function open(file) {
    setOpening(file.id)
    setError('')
    try {
      // Signed for an hour; the bucket itself stays private.
      const url = await getFileUrl(file.storage_path)
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      setError(err.message)
    } finally {
      setOpening('')
    }
  }

  const openCount = schedules.filter((s) => s.status === 'open').length

  return (
    <div className="card-soft mt-[18px] rounded-[22px] p-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[17px] font-extrabold">
          Is lead par kaam
          {openCount > 0 && (
            <span className="ml-2 rounded-full bg-[#fff6e6] px-2.5 py-1 text-[12px] font-bold text-[#8a5a00]">
              {openCount} intezar mein
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={onSchedule}
          className="panel-grad rounded-[14px] px-4 py-2.5 text-[14px] font-bold text-white"
        >
          + Admin ko bhejein
        </button>
      </div>

      {error && (
        <p className="mt-3 rounded-xl bg-[#fff1ec] px-3 py-2 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      {schedules.length === 0 && files.length === 0 && (
        <p className="text-ink-soft mt-3 text-[14px]">
          Abhi kuch nahi. Agar is lead ko plan, pricing ya meeting chahiye to
          upar wale button se admin ko bhej dein.
        </p>
      )}

      {schedules.length > 0 && (
        <div className="mt-4 space-y-2">
          {schedules.map((s) => (
            <div key={s.id} className="bg-app-bg rounded-[14px] p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Icon name={KIND_ICON[s.kind]} size={16} className="text-brand-500" />
                <span className="text-[14px] font-bold">{KIND_LABEL[s.kind]}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${STATUS_PILL[s.status]}`}
                >
                  {STATUS_LABEL[s.status]}
                </span>
                <span className="text-ink-soft ml-auto text-[13px]">
                  {new Date(s.due_at).toLocaleString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              {s.note && (
                <p className="text-ink-soft mt-1.5 text-[14px] whitespace-pre-line">
                  {s.note}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <>
          <h4 className="mt-5 text-[14px] font-extrabold">
            Admin ki bheji files ({files.length})
          </h4>
          <div className="mt-2 space-y-2">
            {files.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => open(f)}
                disabled={opening === f.id}
                className="bg-app-bg flex w-full items-center gap-3 rounded-[14px] p-3.5 text-left disabled:opacity-60"
              >
                <span className="text-brand-500 flex h-9 w-9 flex-none items-center justify-center rounded-[11px] bg-brand-50">
                  <Icon name="paperclip" size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-bold">
                    {f.label || f.filename}
                  </span>
                  <span className="text-ink-soft block text-[13px]">
                    {sizeOf(f.size_bytes)}
                    {f.label ? ` · ${f.filename}` : ''}
                  </span>
                </span>
                <span className="text-brand-600 flex-none text-[13px] font-bold">
                  {opening === f.id ? 'khul rahi…' : 'Download'}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
