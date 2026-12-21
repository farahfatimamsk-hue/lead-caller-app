/**
 * Tells the admin that a caller has asked for something on a lead.
 *
 * This mail goes to the team's own inbox and nowhere else. Nothing here ever
 * writes to a lead or a prospect; outreach stays something a person sends by
 * hand.
 *
 * The caller's app calls this straight after saving the schedule. The
 * schedule is re-read here with the service key rather than trusted from the
 * request, so the mail describes what is actually in the database.
 *
 * Secrets (set with `supabase secrets set`):
 *   RESEND_API_KEY   a Resend key; without it the function is a no-op
 *   NOTIFY_EMAIL     where the alert goes
 *   NOTIFY_FROM      verified sender, e.g. "Lead Gen <alerts@yourdomain.com>"
 *   APP_URL          link back into the app
 *   ALLOWED_ORIGINS  comma-separated origins allowed to call this
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') ?? ''
const NOTIFY_EMAIL = Deno.env.get('NOTIFY_EMAIL') ?? ''
const NOTIFY_FROM = Deno.env.get('NOTIFY_FROM') ?? 'Lead Gen <onboarding@resend.dev>'
const APP_URL = Deno.env.get('APP_URL') ?? ''
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const KIND_LABEL: Record<string, string> = {
  meeting: 'Meeting book karni hai',
  plan: 'Plan ya pricing chahiye',
  call_again: 'Dobara call karni hai',
  reminder: 'Yaad dihani',
  other: 'Koi aur baat',
}

function corsHeaders(origin: string | null) {
  const allow = origin && (ALLOWED.length === 0 || ALLOWED.includes(origin)) ? origin : ALLOWED[0] ?? '*'
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function body(row: Record<string, unknown>, lead: Record<string, unknown>, who: string) {
  const due = new Date(String(row.due_at)).toLocaleString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  })
  const note = row.note ? `<p style="margin:0 0 14px"><b>Note:</b><br>${esc(String(row.note))}</p>` : ''
  const link = APP_URL
    ? `<p style="margin:22px 0 0"><a href="${APP_URL}" style="background:#6b4ee6;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:700">App kholein</a></p>`
    : ''

  return `<!doctype html><html><body style="margin:0;background:#f5f3fb;font-family:system-ui,-apple-system,Segoe UI,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:28px">
  <div style="background:#fff;border-radius:20px;padding:28px">
    <h1 style="margin:0 0 6px;font-size:19px">Ek lead par kaam chahiye</h1>
    <p style="margin:0 0 20px;color:#6b6885;font-size:14px">${esc(who)} ne bheja hai</p>

    <p style="margin:0 0 14px"><b>${esc(KIND_LABEL[String(row.kind)] ?? String(row.kind))}</b></p>
    <p style="margin:0 0 14px">
      <b>Lead:</b> #${esc(String(lead.queue_no ?? ''))} — ${esc(String(lead.business_name ?? ''))}<br>
      ${lead.owner_name ? `<b>Owner:</b> ${esc(String(lead.owner_name))}<br>` : ''}
      ${lead.phone ? `<b>Phone:</b> ${esc(String(lead.phone))}` : ''}
    </p>
    <p style="margin:0 0 14px"><b>Kab:</b> ${esc(due)}</p>
    ${note}
    ${link}
  </div>
  <p style="margin:18px 0 0;color:#8a87a3;font-size:12px;text-align:center">
    Ye ittila sirf team ke liye hai. Lead ko koi email khud se nahi jati.
  </p>
</div></body></html>`
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')
  const cors = corsHeaders(origin)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST only' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }

  const json = (payload: unknown, status = 200) =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  try {
    const auth = req.headers.get('Authorization') ?? ''
    if (!auth.startsWith('Bearer ')) return json({ error: 'Sign in lazmi hai' }, 401)

    // Who is calling, as Supabase sees them — not as the request claims.
    const asUser = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: auth } },
    })
    const { data: userData, error: userErr } = await asUser.auth.getUser()
    if (userErr || !userData?.user) return json({ error: 'Sign in lazmi hai' }, 401)

    const { schedule_id } = await req.json().catch(() => ({}))
    if (!schedule_id) return json({ error: 'schedule_id chahiye' }, 400)

    const admin = createClient(SUPABASE_URL, SERVICE_KEY)

    const { data: row, error: rowErr } = await admin
      .from('schedules')
      .select('id, lead_id, kind, due_at, note, created_by')
      .eq('id', schedule_id)
      .single()
    if (rowErr || !row) return json({ error: 'Schedule nahi mila' }, 404)

    // Only the person who raised it may trigger its mail.
    if (row.created_by !== userData.user.id) return json({ error: 'Ijazat nahi' }, 403)

    const { data: lead } = await admin
      .from('leads')
      .select('queue_no, business_name, owner_name, phone')
      .eq('lead_id', row.lead_id)
      .single()

    const { data: profile } = await admin
      .from('user_roles')
      .select('full_name, email')
      .eq('user_id', row.created_by)
      .single()

    if (!RESEND_API_KEY || !NOTIFY_EMAIL) {
      // Nothing to send to yet; the schedule itself is already saved and the
      // admin will see it in the app.
      return json({ sent: false, reason: 'email not configured' })
    }

    const who = profile?.full_name || profile?.email || 'Ek caller'

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: NOTIFY_FROM,
        to: [NOTIFY_EMAIL],
        subject: `${KIND_LABEL[row.kind] ?? row.kind} — #${lead?.queue_no ?? ''} ${lead?.business_name ?? ''}`,
        html: body(row, lead ?? {}, who),
      }),
    })

    if (!res.ok) {
      const detail = await res.text()
      return json({ sent: false, error: detail.slice(0, 300) }, 502)
    }

    return json({ sent: true })
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'Kuch galat hua' }, 500)
  }
})
