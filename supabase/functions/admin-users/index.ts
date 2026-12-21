/**
 * Account management for the calling app.
 *
 * Creating a user needs the service role key, which must never reach a
 * browser. This function holds it instead: it runs on Supabase, the key comes
 * from the function's own secrets, and every request is checked against the
 * caller's real role in the database before anything happens. The browser
 * only ever sends its ordinary session token.
 *
 * Deploy:  supabase functions deploy admin-users
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

function corsHeaders(origin: string | null) {
  // With no list configured, fall back to the caller's origin so a fresh
  // deploy works; set ALLOWED_ORIGINS in production to pin it down.
  const allow =
    ALLOWED_ORIGINS.length === 0
      ? (origin ?? '*')
      : ALLOWED_ORIGINS.includes(origin ?? '')
        ? (origin as string)
        : ALLOWED_ORIGINS[0]

  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

const ROLES = ['admin', 'manager', 'caller'] as const
type Role = (typeof ROLES)[number]

function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  })
}

/** Long enough to be worth nothing to a guesser, short enough to read aloud. */
function makePassword() {
  const words = ['sun', 'map', 'ink', 'oak', 'bay', 'fox', 'kite', 'reef', 'dune', 'lark']
  const pick = () => words[crypto.getRandomValues(new Uint32Array(1))[0] % words.length]
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0')
  return `${pick()}-${pick()}-${digits}`
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin')

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(origin) })
  }
  if (req.method !== 'POST') {
    return json({ error: 'POST only' }, 405, origin)
  }

  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sign in first' }, 401, origin)

  // Who is asking? Read it from the token, never from the request body.
  const asUser = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const { data: me, error: meError } = await asUser.auth.getUser()
  if (meError || !me?.user) return json({ error: 'Sign in first' }, 401, origin)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  const { data: myRole } = await admin
    .from('user_roles')
    .select('role, active')
    .eq('user_id', me.user.id)
    .maybeSingle()

  if (!myRole?.active || myRole.role !== 'admin') {
    return json({ error: 'Only an admin can manage accounts' }, 403, origin)
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request body' }, 400, origin)
  }

  const action = String(body.action ?? '')

  /** Refuse any change that would leave nobody able to manage accounts. */
  async function wouldStrandTheAccount(targetId: string) {
    const { count } = await admin
      .from('user_roles')
      .select('user_id', { count: 'exact', head: true })
      .eq('role', 'admin')
      .eq('active', true)
    if ((count ?? 0) > 1) return false
    const { data } = await admin
      .from('user_roles')
      .select('role, active')
      .eq('user_id', targetId)
      .maybeSingle()
    return data?.role === 'admin' && data?.active === true
  }

  try {
    switch (action) {
      case 'list': {
        const { data: roles, error } = await admin
          .from('user_roles')
          .select('user_id, email, full_name, role, active, created_at')
          .order('role')
          .order('email')
        if (error) throw error

        const { data: slices } = await admin
          .from('assignments')
          .select('user_id, queue_start, queue_end')

        const { data: authList } = await admin.auth.admin.listUsers({ perPage: 1000 })

        const sliceFor = new Map(
          (slices ?? []).map((s) => [s.user_id, { start: s.queue_start, end: s.queue_end }]),
        )
        const lastSeen = new Map(
          (authList?.users ?? []).map((u) => [u.id, u.last_sign_in_at]),
        )

        return json(
          {
            users: (roles ?? []).map((r) => ({
              ...r,
              queue: sliceFor.get(r.user_id) ?? null,
              last_sign_in_at: lastSeen.get(r.user_id) ?? null,
            })),
          },
          200,
          origin,
        )
      }

      case 'create': {
        const email = String(body.email ?? '').trim().toLowerCase()
        const role = String(body.role ?? 'caller') as Role
        const fullName = String(body.full_name ?? '').trim() || null
        const queueStart = Number(body.queue_start ?? 1)
        const queueEnd = Number(body.queue_end ?? 50)
        const password = String(body.password ?? '') || makePassword()

        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          return json({ error: 'That email does not look right' }, 400, origin)
        }
        if (!ROLES.includes(role)) {
          return json({ error: 'Unknown role' }, 400, origin)
        }
        if (password.length < 8) {
          return json({ error: 'Password must be at least 8 characters' }, 400, origin)
        }
        if (!Number.isInteger(queueStart) || !Number.isInteger(queueEnd) || queueStart < 1 || queueEnd < queueStart) {
          return json({ error: 'Lead range is not valid' }, 400, origin)
        }

        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true, // the admin vouches for them; no email round trip
        })
        if (createError) throw createError

        const newId = created.user!.id

        await admin.from('user_roles').upsert(
          {
            user_id: newId,
            email,
            role,
            active: true,
            full_name: fullName,
            created_by: me.user.id,
          },
          { onConflict: 'user_id' },
        )

        await admin.from('user_state').upsert(
          { user_id: newId, last_queue_no: queueStart },
          { onConflict: 'user_id' },
        )

        await admin.from('assignments').delete().eq('user_id', newId)
        await admin
          .from('assignments')
          .insert({ user_id: newId, queue_start: queueStart, queue_end: queueEnd })

        // Returned once, so the admin can hand it over. It is not stored.
        return json({ ok: true, email, password, user_id: newId }, 200, origin)
      }

      case 'set_role': {
        const userId = String(body.user_id ?? '')
        const role = String(body.role ?? '') as Role
        if (!ROLES.includes(role)) return json({ error: 'Unknown role' }, 400, origin)
        if (role !== 'admin' && (await wouldStrandTheAccount(userId))) {
          return json({ error: 'This is the only admin left' }, 400, origin)
        }
        const { error } = await admin.from('user_roles').update({ role }).eq('user_id', userId)
        if (error) throw error
        return json({ ok: true }, 200, origin)
      }

      case 'set_active': {
        const userId = String(body.user_id ?? '')
        const active = Boolean(body.active)
        if (!active && (await wouldStrandTheAccount(userId))) {
          return json({ error: 'This is the only admin left' }, 400, origin)
        }
        const { error } = await admin.from('user_roles').update({ active }).eq('user_id', userId)
        if (error) throw error
        return json({ ok: true }, 200, origin)
      }

      case 'set_queue': {
        const userId = String(body.user_id ?? '')
        const queueStart = Number(body.queue_start)
        const queueEnd = Number(body.queue_end)
        if (!Number.isInteger(queueStart) || !Number.isInteger(queueEnd) || queueStart < 1 || queueEnd < queueStart) {
          return json({ error: 'Lead range is not valid' }, 400, origin)
        }
        await admin.from('assignments').delete().eq('user_id', userId)
        const { error } = await admin
          .from('assignments')
          .insert({ user_id: userId, queue_start: queueStart, queue_end: queueEnd })
        if (error) throw error
        return json({ ok: true }, 200, origin)
      }

      case 'reset_password': {
        const userId = String(body.user_id ?? '')
        const password = String(body.password ?? '') || makePassword()
        if (password.length < 8) {
          return json({ error: 'Password must be at least 8 characters' }, 400, origin)
        }
        const { error } = await admin.auth.admin.updateUserById(userId, { password })
        if (error) throw error
        return json({ ok: true, password }, 200, origin)
      }

      case 'delete': {
        const userId = String(body.user_id ?? '')
        if (await wouldStrandTheAccount(userId)) {
          return json({ error: 'This is the only admin left' }, 400, origin)
        }
        const { error } = await admin.auth.admin.deleteUser(userId)
        if (error) throw error
        return json({ ok: true }, 200, origin)
      }

      default:
        return json({ error: `Unknown action: ${action}` }, 400, origin)
    }
  } catch (err) {
    return json({ error: (err as Error).message }, 400, origin)
  }
})
