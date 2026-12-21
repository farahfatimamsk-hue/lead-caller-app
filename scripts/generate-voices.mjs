#!/usr/bin/env node
/**
 * Generate the Urdu voice brief for every released lead, using the Zonos
 * server in ../zonos.env.
 *
 *   node scripts/generate-voices.mjs            # released leads only
 *   node scripts/generate-voices.mjs --all      # every callable lead
 *   node scripts/generate-voices.mjs --limit 20
 *
 * Resumable: a lead whose .wav already exists is skipped, so if the Colab
 * session dies mid-run just start it again when the server is back. The
 * Zonos engine serialises generation, so requests go one at a time by
 * design — firing them in parallel would not make this faster.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import pg from 'pg'

/**
 * The research columns now live in the local master backup rather than in
 * Supabase, which only keeps what the app displays. Read them from there so
 * a brief still has something to say.
 */
const MASTER = (() => {
  const file = path.resolve('..', 'master-backup', 'leads-master.json')
  if (!fs.existsSync(file)) {
    console.warn('master-backup/leads-master.json missing — run scripts/backup-master.mjs')
    return new Map()
  }
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'))
  return new Map(rows.map((r) => [r.lead_id, r]))
})()

/** Merge the queue row with whatever the master copy knows about it. */
function withResearch(lead) {
  const extra = MASTER.get(lead.lead_id)
  return extra ? { ...extra, ...lead } : lead
}
import { buildUrduBrief } from './urdu-brief.mjs'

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

const local = readEnvFile(path.resolve(process.cwd(), '.env'))
const zonos = readEnvFile(path.resolve(process.cwd(), '../zonos.env'))

const API = zonos.ZONOS_API_URL
const KEY = zonos.ZONOS_API_KEY
const DATABASE_URL = local.DATABASE_URL

if (!API || !KEY) {
  console.error('ZONOS_API_URL / ZONOS_API_KEY missing from ../zonos.env')
  process.exit(1)
}
if (!DATABASE_URL) {
  console.error('DATABASE_URL missing from .env')
  process.exit(1)
}

const args = process.argv.slice(2)
const ALL = args.includes('--all')
const limFlag = args.indexOf('--limit')
const LIMIT = limFlag >= 0 ? Number(args[limFlag + 1]) : null

const OUT = path.resolve(process.cwd(), 'voice-clips')
fs.mkdirSync(OUT, { recursive: true })

const auth = { Authorization: 'Bearer ' + KEY }

async function health() {
  const r = await fetch(API + '/v1/health')
  if (!r.ok) throw new Error('health ' + r.status)
  return r.json()
}

/**
 * The engine sometimes stops early. Measured over complete takes, this voice
 * reads Urdu at 0.062-0.066 seconds a character, and the rate barely moves
 * between seeds — so anything under 0.05 is missing a chunk of the text, not
 * merely a brisker delivery. Caught one take at 0.042 that had silently
 * dropped its last third.
 */
const SECONDS_PER_CHAR = 0.05

function looksTruncated(text, duration) {
  return duration < text.length * SECONDS_PER_CHAR
}

async function speak(text, itemId, seed) {
  const r = await fetch(API + '/v1/speak', {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      voice: 'viraj',
      language: 'ur',
      impression: 'warm',
      emotion_scale: 0.3,
      temperature: 0.62,
      item_id: itemId,
      seed,
      inline: false,
    }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    throw new Error('HTTP ' + r.status + ' ' + JSON.stringify(j.detail ?? j).slice(0, 300))
  }
  return j
}

async function download(clipUrl, dest) {
  const r = await fetch(API + clipUrl, { headers: auth })
  if (!r.ok) throw new Error('clip download HTTP ' + r.status)
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()))
}

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})

try {
  const h = await health()
  console.log('zonos: ' + (h.ok ? 'up' : 'DOWN') + '  gpu=' + (h.gpu ?? '?'))
  if (!h.ok) {
    console.error('Engine is down: ' + JSON.stringify(h.engine))
    process.exit(1)
  }

  await client.connect()

  const where = ALL ? 'callable' : 'callable and released'
  const sql =
    `select queue_no, lead_id, business_name, city, owner_name, rating,
            reviews_count
     from public.leads where ${where} order by queue_no` +
    (LIMIT ? ' limit ' + LIMIT : '')

  const { rows } = await client.query(sql)
  console.log('leads to voice: ' + rows.length)

  let made = 0
  let skipped = 0
  const failures = []
  const started = Date.now()

  for (const lead of rows) {
    const dest = path.join(OUT, lead.lead_id + '.wav')

    if (fs.existsSync(dest) && fs.statSync(dest).size > 10_000) {
      skipped += 1
      continue
    }

    const text = buildUrduBrief(withResearch(lead))

    try {
      let clip = await speak(text, lead.lead_id, 1234)

      for (let attempt = 1; attempt <= 4 && looksTruncated(text, clip.duration); attempt++) {
        console.log(
          `  #${String(lead.queue_no).padStart(3)}  only ${clip.duration}s for ` +
          `${text.length} chars — retrying`,
        )
        clip = await speak(text, lead.lead_id, 1234 + attempt * 101)
      }

      if (looksTruncated(text, clip.duration)) {
        throw new Error(`truncated: ${clip.duration}s for ${text.length} chars`)
      }

      await download(clip.url, dest)

      await client.query(
        'update public.leads set voice_text_ur = $1 where lead_id = $2',
        [text, lead.lead_id],
      )

      made += 1
      const each = (Date.now() - started) / 1000 / made
      const left = Math.round(((rows.length - skipped - made) * each) / 60)
      console.log(
        `  #${String(lead.queue_no).padStart(3)}  ${clip.duration}s  ` +
        `${clip.seconds_taken}s gen  (${made}/${rows.length - skipped}, ~${left} min left)`,
      )
    } catch (err) {
      failures.push({ lead: lead.lead_id, queue_no: lead.queue_no, error: err.message })
      console.log(`  #${String(lead.queue_no).padStart(3)}  FAILED  ${err.message.slice(0, 120)}`)
    }
  }

  console.log('\ngenerated : ' + made)
  console.log('skipped   : ' + skipped + ' (already had a file)')
  console.log('failed    : ' + failures.length)
  if (failures.length) {
    fs.writeFileSync(
      path.join(OUT, '_failures.json'),
      JSON.stringify(failures, null, 2),
    )
    console.log('  details in voice-clips/_failures.json — re-run to retry them')
  }
} catch (err) {
  console.error('\nStopped:', err.message)
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
