import { supabase } from './supabase'

/**
 * Account management goes through an edge function, never straight to the
 * database: creating a user needs the service role key, and that key stays on
 * Supabase. We send our own session token and the function decides what we
 * are allowed to do.
 */
async function call(action, payload = {}) {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData?.session?.access_token
  if (!token) throw new Error('Sign in first')

  const { data, error } = await supabase.functions.invoke('admin-users', {
    body: { action, ...payload },
    headers: { Authorization: `Bearer ${token}` },
  })

  if (error) {
    // The function puts a readable reason in the body; surface that rather
    // than "Edge Function returned a non-2xx status code".
    let detail = ''
    try {
      detail = (await error.context?.json())?.error ?? ''
    } catch {
      detail = ''
    }
    throw new Error(detail || error.message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

export const listTeam = () => call('list').then((d) => d.users ?? [])
export const createTeamMember = (fields) => call('create', fields)
export const setRole = (user_id, role) => call('set_role', { user_id, role })
export const setActive = (user_id, active) => call('set_active', { user_id, active })
export const setQueue = (user_id, queue_start, queue_end) =>
  call('set_queue', { user_id, queue_start, queue_end })
export const resetPassword = (user_id, password) =>
  call('reset_password', { user_id, password })
export const deleteTeamMember = (user_id) => call('delete', { user_id })
