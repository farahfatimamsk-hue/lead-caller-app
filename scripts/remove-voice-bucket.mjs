#!/usr/bin/env node
/**
 * Empties and removes the voice-briefs bucket.
 *
 * Supabase blocks deleting from the storage tables in SQL, so this goes
 * through the Storage API. Run it BEFORE supabase/remove_voice.sql, while
 * the bucket's policies still allow an admin to touch it.
 *
 *   node scripts/remove-voice-bucket.mjs
 */
import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'

function env() {
  const out = {}
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

const e = env()
const sb = createClient(e.VITE_SUPABASE_URL, e.VITE_SUPABASE_ANON_KEY)

const { error: authErr } = await sb.auth.signInWithPassword({
  email: e.ADMIN_EMAIL,
  password: e.ADMIN_PASSWORD,
})
if (authErr) {
  console.error('sign in failed: ' + authErr.message)
  process.exit(1)
}

const { data: list, error: listErr } = await sb.storage
  .from('voice-briefs')
  .list('', { limit: 1000 })

if (listErr) {
  console.log('bucket already gone: ' + listErr.message)
} else if (list.length) {
  const { error } = await sb.storage
    .from('voice-briefs')
    .remove(list.map((f) => f.name))
  console.log(error ? 'remove failed: ' + error.message : `removed ${list.length} clips`)
} else {
  console.log('bucket already empty')
}

const { error: delErr } = await sb.storage.deleteBucket('voice-briefs')
if (delErr) {
  console.log(`bucket not deleted (${delErr.message})`)
  console.log('delete it in the dashboard: Storage -> voice-briefs -> Delete bucket')
} else {
  console.log('bucket deleted')
}

await sb.auth.signOut()
