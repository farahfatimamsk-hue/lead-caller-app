import { supabase } from './supabase'

/**
 * What a caller needs from an admin on a lead, and what the admin sends
 * back. A caller raises one from inside the lead; the admin sees it waiting,
 * answers it, and attaches the file. Both sides read it in the same place.
 */

// `icon` is a name from components/Icon.jsx, not a glyph: the kind is
// chosen here but drawn by whichever screen is showing it.
export const SCHEDULE_KINDS = [
  { value: 'meeting', label: 'Meeting book karni hai', icon: 'calendar' },
  { value: 'plan', label: 'Plan ya pricing chahiye', icon: 'fileText' },
  { value: 'call_again', label: 'Dobara call karni hai', icon: 'phone' },
  { value: 'reminder', label: 'Yaad dihani', icon: 'bell' },
  { value: 'other', label: 'Koi aur baat', icon: 'pencil' },
]

export const KIND_LABEL = Object.fromEntries(
  SCHEDULE_KINDS.map((k) => [k.value, k.label]),
)
export const KIND_ICON = Object.fromEntries(
  SCHEDULE_KINDS.map((k) => [k.value, k.icon]),
)

export async function createSchedule({ lead, userId, kind, dueAt, note }) {
  const { data, error } = await supabase
    .from('schedules')
    .insert({
      lead_id: lead.lead_id,
      queue_no: lead.queue_no,
      kind,
      due_at: dueAt,
      note: note || null,
      created_by: userId,
    })
    .select()
    .single()
  if (error) throw error

  // Tell the team's own inbox. Best effort: the schedule is saved either
  // way, and the admin sees it in the app regardless.
  supabase.functions
    .invoke('notify-schedule', { body: { schedule_id: data.id } })
    .catch(() => {})

  return data
}

/** Every schedule the signed-in person is allowed to see, lead attached. */
export async function fetchSchedules() {
  const { data, error } = await supabase.rpc('schedules_detailed')
  if (error) throw error
  return data ?? []
}

export async function fetchSchedulesForLead(leadId) {
  const { data, error } = await supabase
    .from('schedules')
    .select('id, kind, due_at, note, status, created_at')
    .eq('lead_id', leadId)
    .order('due_at')
  if (error) throw error
  return data ?? []
}

export async function setScheduleStatus(id, status, userId) {
  const patch =
    status === 'done'
      ? { status, completed_at: new Date().toISOString(), completed_by: userId }
      : { status, completed_at: null, completed_by: null }

  const { error } = await supabase.from('schedules').update(patch).eq('id', id)
  if (error) throw error
}

export async function pendingScheduleCount() {
  const { data, error } = await supabase.rpc('pending_schedule_count')
  if (error) return 0
  return data ?? 0
}

export async function markSchedulesSeen() {
  const { error } = await supabase.rpc('mark_schedules_seen')
  if (error) throw error
}

/* ---------------------------------------------------------------- files --- */

export async function fetchFilesForLead(leadId) {
  const { data, error } = await supabase
    .from('lead_files')
    .select('id, filename, label, size_bytes, content_type, storage_path, created_at, schedule_id')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data ?? []
}

/** Uploads live in a private bucket; links are signed and short-lived. */
export async function uploadLeadFile({ lead, file, label, scheduleId, userId }) {
  const safeName = file.name.replace(/[^\w.\-]+/g, '_').slice(0, 80)
  const path = `${lead.lead_id}/${crypto.randomUUID()}-${safeName}`

  const { error: upErr } = await supabase.storage
    .from('lead-files')
    .upload(path, file, { contentType: file.type || undefined, upsert: false })
  if (upErr) throw upErr

  const { error } = await supabase.from('lead_files').insert({
    lead_id: lead.lead_id,
    queue_no: lead.queue_no,
    schedule_id: scheduleId || null,
    storage_path: path,
    filename: file.name,
    content_type: file.type || null,
    size_bytes: file.size,
    label: label || null,
    uploaded_by: userId,
  })
  if (error) {
    // Do not leave an orphan in the bucket if the row failed.
    await supabase.storage.from('lead-files').remove([path])
    throw error
  }
}

export async function getFileUrl(storagePath) {
  const { data, error } = await supabase.storage
    .from('lead-files')
    .createSignedUrl(storagePath, 3600)
  if (error) throw error
  return data.signedUrl
}

export async function deleteLeadFile(file) {
  const { error } = await supabase.from('lead_files').delete().eq('id', file.id)
  if (error) throw error
  await supabase.storage.from('lead-files').remove([file.storage_path])
}

/** The whole called-leads picture as JSON, for analysis elsewhere. */
export async function exportCalledLeads() {
  const { data, error } = await supabase.rpc('export_called_leads')
  if (error) throw error
  return data ?? []
}
