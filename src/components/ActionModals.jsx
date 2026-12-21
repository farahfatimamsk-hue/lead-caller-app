import { useEffect, useState } from 'react'

export const DONE_STATUSES = [
  'Interested',
  'Meeting booked',
  // The end of the funnel: the dashboard counts this as a win.
  'Converted',
  'Follow up later',
  'Not interested',
  'No answer',
  'Wrong number',
]

export const SKIP_REASONS = [
  'Not relevant',
  'Already has agency',
  'Too small',
  'Wrong data',
  'Call later',
  'Other',
]

function Modal({ title, subtitle, children, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b256066] p-4">
      <div className="w-full max-w-[560px] rounded-[24px] bg-white p-6 shadow-xl">
        <h3 className="text-[20px] font-extrabold">{title}</h3>
        {subtitle && <p className="text-ink-soft mt-1 text-[14px]">{subtitle}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}

export function ActionModal({ mode, lead, onCancel, onSave, saving, error }) {
  const isDone = mode === 'done'
  const options = isDone ? DONE_STATUSES : SKIP_REASONS
  const [status, setStatus] = useState(options[0])
  const [note, setNote] = useState('')

  if (!mode) return null

  return (
    <Modal
      title={isDone ? 'Done + Feedback' : 'Skip + Reason'}
      subtitle={`${lead?.business_name} · ${lead?.lead_id}`}
      onClose={onCancel}
    >
      <label className="block text-[14px] font-bold">
        {isDone ? 'Call outcome' : 'Reason'}
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="border-brand-300 mt-2 mb-2 w-full rounded-[13px] border px-3 py-3 text-[15px] outline-none"
        >
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </label>

      <label className="block text-[14px] font-bold">
        Note {isDone ? '' : '(optional)'}
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={4}
          placeholder={
            isDone
              ? 'What did they say? Next step?'
              : 'Anything the next caller should know'
          }
          className="border-brand-300 mt-2 w-full rounded-[13px] border px-3 py-3 text-[15px] outline-none"
        />
      </label>

      {error && (
        <p className="mt-2 rounded-xl bg-[#fff1ec] px-3 py-2 text-[14px] font-semibold text-[#8c2d12]">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="text-brand-ink flex-1 rounded-[16px] bg-[#e8e4ff] px-4 py-3 font-black disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave({ status, note })}
          disabled={saving}
          className={`flex-1 rounded-[16px] px-4 py-3 font-black text-white disabled:opacity-50 ${
            isDone ? 'bg-go' : 'bg-brand-600'
          }`}
        >
          {saving ? 'Saving…' : 'Save + Next'}
        </button>
      </div>
    </Modal>
  )
}
