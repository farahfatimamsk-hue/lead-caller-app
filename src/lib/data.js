import { supabase } from './supabase'

/**
 * Every query here runs as the signed-in user. Row Level Security decides
 * what comes back, so a caller can only ever read the slice of the queue an
 * admin assigned them. Nothing is filtered client-side for security.
 */

const LEAD_FIELDS = `
  id, profile_no, lead_id, queue_no, callable, business_name, city, division,
  tier, score, owner_name, owner_role, phone, email, website, rating,
  reviews_count, social_summary, key_insight, business_snapshot,
  weakness_short, recommended_service, pitch_short, call_opener,
  voice_script, warning, outreach_channel, voice_audio_url, voice_path,
  voice_text_ur, image_url
`

/**
 * The voice briefs live in a private bucket, so playing one needs a signed
 * URL. It is minted per play and expires, which keeps the audio behind the
 * same login as everything else.
 */
export async function getVoiceUrl(voicePath) {
  if (!voicePath) return null
  const { data, error } = await supabase.storage
    .from('voice-briefs')
    .createSignedUrl(voicePath, 3600)

  if (error) throw error
  return data?.signedUrl ?? null
}

/** The queue numbers this user can actually open, in order. */
export async function fetchQueueNumbers() {
  const { data, error } = await supabase
    .from('leads')
    .select('queue_no')
    .eq('callable', true)
    .eq('released', true)
    .not('queue_no', 'is', null)
    .order('queue_no', { ascending: true })

  if (error) throw error
  return (data ?? []).map((r) => r.queue_no)
}

/** Admin only: open up the next n leads for the team. Returns how many. */
export async function releaseNextBatch(n = 50) {
  const { data, error } = await supabase.rpc('release_next_batch', { n })
  if (error) throw error
  return data
}

export async function fetchLeadByQueue(queueNo) {
  const { data, error } = await supabase
    .from('leads')
    .select(LEAD_FIELDS)
    .eq('queue_no', queueNo)
    .eq('callable', true)
    .eq('released', true)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function fetchAllLeads() {
  const { data, error } = await supabase
    .from('leads')
    .select(
      'id, queue_no, lead_id, business_name, city, tier, score, phone, owner_name',
    )
    .eq('callable', true)
    .eq('released', true)
    .not('queue_no', 'is', null)
    .order('queue_no', { ascending: true })

  if (error) throw error
  return data ?? []
}

/** lead_id -> most recent response by this user. */
export async function fetchMyResponses() {
  const { data, error } = await supabase
    .from('responses')
    .select('lead_id, queue_no, action, status, note, created_at')
    .order('created_at', { ascending: false })

  if (error) throw error

  const byLead = new Map()
  for (const r of data ?? []) {
    if (!byLead.has(r.lead_id)) byLead.set(r.lead_id, r)
  }
  return byLead
}

export async function saveResponse({ lead, userId, action, status, note }) {
  const { error } = await supabase.from('responses').insert({
    lead_id: lead.lead_id,
    profile_no: lead.profile_no,
    queue_no: lead.queue_no,
    user_id: userId,
    action,
    status: status || null,
    note: note?.trim() ? note.trim() : null,
  })
  if (error) throw error
}

export async function loadLastQueueNo(userId) {
  const { data, error } = await supabase
    .from('user_state')
    .select('last_queue_no')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  return data?.last_queue_no ?? null
}

export async function saveLastQueueNo(userId, queueNo) {
  const { error } = await supabase
    .from('user_state')
    .upsert(
      { user_id: userId, last_queue_no: queueNo, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    )
  if (error) throw error
}

export async function fetchAdminStats() {
  const { data, error } = await supabase.from('admin_stats').select('*').maybeSingle()
  if (error) throw error
  return data
}

export async function fetchAllResponses() {
  const { data, error } = await supabase
    .from('responses')
    .select('lead_id, profile_no, queue_no, user_id, action, status, note, created_at')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data ?? []
}

export function responsesToCsv(rows) {
  const cols = [
    'lead_id', 'profile_no', 'queue_no', 'user_id',
    'action', 'status', 'note', 'created_at',
  ]
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))]
    .join('\n')
}

/* ------------------------------------------------------------ approval ---
 * Only leads a manager has approved reach the callers. These wrap the
 * database functions that enforce that, so the rule lives in one place.
 */

/** Every callable lead with its approval state. Managers and admins only. */
export async function fetchLeadsForApproval() {
  const { data, error } = await supabase
    .from('leads')
    .select('queue_no, lead_id, business_name, city, tier, score, released, image_url')
    .eq('callable', true)
    .order('queue_no')
  if (error) throw error
  return data ?? []
}

export async function approveLeads(queueNos) {
  const { data, error } = await supabase.rpc('approve_leads', { queue_nos: queueNos })
  if (error) throw error
  return data
}

export async function unapproveLeads(queueNos) {
  const { data, error } = await supabase.rpc('unapprove_leads', { queue_nos: queueNos })
  if (error) throw error
  return data
}

export async function fetchTeamProgress() {
  const { data, error } = await supabase.rpc('team_progress')
  if (error) throw error
  return data ?? []
}
