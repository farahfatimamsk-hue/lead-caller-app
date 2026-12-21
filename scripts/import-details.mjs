#!/usr/bin/env node
/**
 * Writes lead write-ups from a local file into leads.details.
 *
 * The research stays on your machine; only the sections the callers read go
 * to Supabase. Keep a file like this and re-run whenever you change it.
 *
 *   {
 *     "SD-TAX-1108": [
 *       { "title": "Pitch Line", "accent": true,
 *         "blocks": [ { "heading": "Opener", "text": "Hi Cameron, ..." } ] },
 *       { "title": "Pain Points",
 *         "blocks": [ { "heading": "Social", "items": ["No Instagram", "No blog"] } ] }
 *     ]
 *   }
 *
 * The key is a lead_id or a queue number. At most one section may set
 * `accent: true` — that is the gold one.
 *
 *   node scripts/import-details.mjs my-details.json [--dry-run]
 */
import fs from 'node:fs'
import pg from 'pg'

const file = process.argv[2]
const DRY = process.argv.includes('--dry-run')

if (!file || !fs.existsSync(file)) {
  console.error('usage: node scripts/import-details.mjs <details.json> [--dry-run]')
  process.exit(1)
}

function env() {
  const out = {}
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

/** Say what is wrong rather than writing something the page cannot show. */
function check(key, sections) {
  const problems = []
  if (!Array.isArray(sections)) return [`${key}: ek array hona chahiye`]

  let accents = 0
  sections.forEach((s, i) => {
    const where = `${key} section ${i + 1}`
    if (!s || typeof s !== 'object') return problems.push(`${where}: object nahi hai`)
    if (!s.title) problems.push(`${where}: title nahi hai`)
    if (s.accent === true) accents += 1
    if (!Array.isArray(s.blocks) || s.blocks.length === 0) {
      return problems.push(`${where}: blocks khali hain`)
    }
    s.blocks.forEach((b, j) => {
      if (!b || typeof b !== 'object') {
        return problems.push(`${where} block ${j + 1}: object nahi hai`)
      }
      if (!b.text && !(Array.isArray(b.items) && b.items.length)) {
        problems.push(`${where} block ${j + 1}: text ya items mein se ek chahiye`)
      }
    })
  })

  if (accents > 1) {
    problems.push(`${key}: ${accents} sections par accent hai — sirf ek chal sakta hai`)
  }
  return problems
}

const payload = JSON.parse(fs.readFileSync(file, 'utf8'))
const entries = Object.entries(payload)

const problems = entries.flatMap(([key, sections]) => check(key, sections))
if (problems.length) {
  console.error('JSON mein masle hain — kuch nahi likha gaya:')
  for (const p of problems) console.error('  ' + p)
  process.exit(1)
}
console.log(`${entries.length} leads, JSON theek hai`)

const e = env()
const client = new pg.Client({
  connectionString: e.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})
await client.connect()

let written = 0
const missing = []

if (!DRY) await client.query('begin')

for (const [key, sections] of entries) {
  const byQueue = /^\d+$/.test(key)
  const sql = byQueue
    ? 'update public.leads set details = $1::jsonb where queue_no = $2'
    : 'update public.leads set details = $1::jsonb where lead_id = $2'
  const value = byQueue ? Number(key) : key

  if (DRY) {
    const { rowCount } = await client.query(
      byQueue
        ? 'select 1 from public.leads where queue_no = $1'
        : 'select 1 from public.leads where lead_id = $1',
      [value],
    )
    rowCount ? (written += 1) : missing.push(key)
    continue
  }

  const { rowCount } = await client.query(sql, [JSON.stringify(sections), value])
  rowCount ? (written += 1) : missing.push(key)
}

if (!DRY) {
  await client.query('commit')
  await client.query("notify pgrst, 'reload schema'")
}

console.log(`${DRY ? 'milin' : 'likhi gayin'}: ${written}`)
if (missing.length) console.log(`nahi milin: ${missing.join(', ')}`)
if (DRY) console.log('--dry-run: kuch nahi likha gaya')

await client.end()
