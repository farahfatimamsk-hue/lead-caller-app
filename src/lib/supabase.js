// Read the email-link result before the client can clear it from the URL.
import './authRedirect'

import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. ' +
    'Copy .env.example to .env and fill it in.',
  )
}

// Only the publishable (anon) key ever reaches the browser. Every table is
// protected by Row Level Security, so this key alone grants nothing until a
// user signs in and an admin assigns them a slice of the queue.
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})
