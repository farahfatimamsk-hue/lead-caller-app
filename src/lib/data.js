import { supabase } from './supabase'

/**
 * Every query here runs as the signed-in user. Row Level Security decides
 * what comes back, so a caller can only ever read the slice of the queue an
 * admin assigned them. Nothing is filtered client-side for security.
 */

const LEAD_FIELDS = `
  id, profile_no, lead_id, queue_no, callable, business_name, city, country,
  tier, score, score_reason, owner_name, owner_role, owner_title,
  phone, email, website, rating, reviews_count, image_url,
  socials, details
`


/**
 * The queue numbers this user can open, best lead first.
 *
 * queue_no is an identity, not a ranking -- it is handed out at import and
 * never changes, so a lead keeps its number and its responses for good.
 * Order comes from the score instead, which is what a caller actually wants:
 * the hottest lead is the next call. Previous/Next walk this same list, so
 * the whole app agrees on what "next" means.
 *
 * Nulls sort last: a lead nobody has scored yet should not lead the queue.
 */
export async function fetchQueueNumbers() {
  const { data, error } = await supabase
    .from('leads')
    .select('queue_no, score')
    .eq('callable', true)
    .eq('released', true)
    .not('queue_no', 'is', null)
    .order('score', { ascending: false, nullsFirst: false })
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
      'id, queue_no, lead_id, business_name, city, country, tier, score, ' +
        'score_reason, phone, owner_name, owner_title, socials',
    )
    .eq('callable', true)
    .eq('released', true)
    .not('queue_no', 'is', null)
    .order('score', { ascending: false, nullsFirst: false })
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


export async function fetchAllResponses() {
  const { data, error } = await supabase
    .from('responses')
    // id comes along so the admin table has a real React key per row.
    .select('id, lead_id, profile_no, queue_no, user_id, action, status, note, created_at')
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
    .select(
      // No image_url: this screen draws no pictures, and at 1363 leads it
      // was 267 kB of URLs nobody looked at.
      'queue_no, lead_id, business_name, city, country, tier, score, ' +
        'score_reason, owner_title, released',
    )
    .eq('callable', true)
    .order('score', { ascending: false, nullsFirst: false })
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


/* --------------------------------------------------------------- master ---
 * Everything scraped lands in leads_master and stays there. Rows reach the
 * calling list only when a manager promotes them, filtered by country, by
 * the owner's title, or by score. A re-scrape therefore cannot disturb a run
 * already in progress.
 */

/** Counts per country and per title, for both tables. Managers and admins. */
export async function fetchLeadFacets() {
  const { data, error } = await supabase.rpc('lead_facets')
  if (error) throw error
  return (
    data ?? {
      master_total: 0,
      leads_total: 0,
      countries: [],
      titles: [],
      live_countries: [],
    }
  )
}

/**
 * Copy matching master rows onto the calling list. An empty array means "do
 * not filter on this", so passing nothing promotes everything still waiting.
 * Leads already on the list are skipped, never duplicated.
 */
export async function promoteFromMaster({
  countries = [],
  titles = [],
  minScore = null,
  limit = 200,
  release = false,
} = {}) {
  const { data, error } = await supabase.rpc('promote_from_master', {
    p_countries: countries.length ? countries : null,
    p_titles: titles.length ? titles : null,
    p_min_score: minScore,
    p_limit: limit,
    p_release: release,
  })
  if (error) throw error
  return data
}

/** Open or close a whole filtered set at once. Returns how many changed. */
export async function setReleasedByFilter({
  countries = [],
  titles = [],
  minScore = null,
  released = true,
} = {}) {
  const { data, error } = await supabase.rpc('set_released_by_filter', {
    p_countries: countries.length ? countries : null,
    p_titles: titles.length ? titles : null,
    p_min_score: minScore,
    p_released: released,
  })
  if (error) throw error
  return data
}
