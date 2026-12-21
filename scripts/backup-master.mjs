#!/usr/bin/env node
/**
 * Writes the whole leads table to a local file, untouched.
 *
 * Supabase only needs what the app shows; the research behind each lead is
 * worth keeping in full, and it belongs on your own machine rather than in a
 * hosted database. Run this before any migration that drops columns.
 *
 *   node scripts/backup-master.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const OUT_DIR = path.resolve('..', 'master-backup')

function env() {
  const out = {}
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

const e = env()
const client = new pg.Client({
  connectionString: e.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})
await client.connect()

fs.mkdirSync(OUT_DIR, { recursive: true })
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')

const tables = ['leads', 'responses', 'assignments', 'user_roles']
const summary = []

for (const table of tables) {
  const { rows } = await client.query(`select * from public.${table}`)
  const file = path.join(OUT_DIR, `${table}-${stamp}.json`)
  fs.writeFileSync(file, JSON.stringify(rows, null, 2), 'utf8')
  summary.push(`${table}: ${rows.length} rows -> ${path.basename(file)}`)
}

// A stable name for the current table, so a script can read it without
// knowing the timestamp. Deliberately NOT leads-master.json: that one holds
// the original research columns, which the table no longer has, and a backup
// taken afterwards would otherwise wipe it.
const { rows: leads } = await client.query('select * from public.leads order by queue_no')
fs.writeFileSync(path.join(OUT_DIR, 'leads-latest.json'), JSON.stringify(leads, null, 2), 'utf8')

console.log(`backup folder: ${OUT_DIR}`)
for (const line of summary) console.log('  ' + line)
console.log('  leads-latest.json (stable copy of the table as it is now)')

await client.end()
