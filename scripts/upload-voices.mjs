#!/usr/bin/env node
/**
 * Convert the generated .wav briefs to mp3 and upload them to the private
 * `voice-briefs` bucket, then record the object path on each lead.
 *
 *   node scripts/upload-voices.mjs
 *   node scripts/upload-voices.mjs --force     # re-upload files already there
 *
 * Needs ffmpeg on PATH, and an admin account in .env (VOICE_ADMIN_EMAIL /
 * VOICE_ADMIN_PASSWORD, falling back to the QA account) because only admins
 * may write to that bucket.
 *
 * A 30-second brief is ~2.5 MB as wav and ~190 KB as mono 48k mp3, so the
 * whole batch fits comfortably inside the free storage tier.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { execFileSync } from 'node:child_process'
import pg from 'pg'

function readEnvFile(file) {
  if (!fs.existsSync(file)) return {}
  return Object.fromEntries(
    fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]),
  )
}

const env = readEnvFile(path.resolve(process.cwd(), '.env'))

const SUPABASE_URL = env.VITE_SUPABASE_URL
const ANON_KEY = env.VITE_SUPABASE_ANON_KEY
const DATABASE_URL = env.DATABASE_URL
const EMAIL = env.VOICE_ADMIN_EMAIL || env.TEST_ACCOUNT_EMAIL
const PASSWORD = env.VOICE_ADMIN_PASSWORD || env.TEST_ACCOUNT_PASSWORD

for (const [name, v] of Object.entries({ SUPABASE_URL, ANON_KEY, DATABASE_URL, EMAIL, PASSWORD })) {
  if (!v) {
    console.error(name + ' missing from .env')
    process.exit(1)
  }
}

const FORCE = process.argv.includes('--force')
const BUCKET = 'voice-briefs'
const CLIPS = path.resolve(process.cwd(), 'voice-clips')
const MP3S = path.resolve(process.cwd(), 'voice-clips', 'mp3')
fs.mkdirSync(MP3S, { recursive: true })

function toMp3(wav, mp3) {
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', '24000', '-b:a', '48k', mp3],
    { stdio: 'pipe' },
  )
}

async function signIn() {
  const r = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error('sign in failed: ' + (j.msg || j.error_description || r.status))
  return j.access_token
}

async function upload(token, objectPath, body) {
  const r = await fetch(
    SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + objectPath,
    {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: 'Bearer ' + token,
        'Content-Type': 'audio/mpeg',
        'x-upsert': 'true',
      },
      body,
    },
  )
  if (!r.ok) {
    const t = await r.text()
    throw new Error('upload HTTP ' + r.status + ' ' + t.slice(0, 200))
  }
}

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})

try {
  const token = await signIn()
  console.log('signed in as ' + EMAIL)

  await client.connect()
  await client.query('alter table public.leads add column if not exists voice_path text')

  const wavs = fs
    .readdirSync(CLIPS)
    .filter((f) => f.endsWith('.wav') && !f.startsWith('sample-'))

  console.log('clips on disk: ' + wavs.length)

  let done = 0
  let skipped = 0
  const failures = []

  for (const wav of wavs) {
    const leadId = path.basename(wav, '.wav')
    const mp3Name = leadId + '.mp3'
    const mp3Path = path.join(MP3S, mp3Name)

    if (!FORCE) {
      const { rows } = await client.query(
        'select voice_path from public.leads where lead_id = $1',
        [leadId],
      )
      if (rows[0]?.voice_path) {
        skipped += 1
        continue
      }
    }

    try {
      if (!fs.existsSync(mp3Path)) toMp3(path.join(CLIPS, wav), mp3Path)
      await upload(token, mp3Name, fs.readFileSync(mp3Path))
      await client.query(
        'update public.leads set voice_path = $1 where lead_id = $2',
        [mp3Name, leadId],
      )
      done += 1
      if (done % 10 === 0) console.log('  uploaded ' + done + '…')
    } catch (err) {
      failures.push({ leadId, error: err.message })
      console.log('  ' + leadId + '  FAILED  ' + err.message.slice(0, 120))
    }
  }

  const wavBytes = wavs.reduce((a, f) => a + fs.statSync(path.join(CLIPS, f)).size, 0)
  const mp3Bytes = fs
    .readdirSync(MP3S)
    .reduce((a, f) => a + fs.statSync(path.join(MP3S, f)).size, 0)

  console.log('\nuploaded  : ' + done)
  console.log('skipped   : ' + skipped + ' (already uploaded)')
  console.log('failed    : ' + failures.length)
  console.log(
    'size      : ' + Math.round(wavBytes / 1048576) + ' MB wav -> ' +
    Math.round(mp3Bytes / 1048576) + ' MB mp3',
  )
} catch (err) {
  console.error('\nStopped:', err.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
