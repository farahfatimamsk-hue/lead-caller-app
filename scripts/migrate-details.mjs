#!/usr/bin/env node
/**
 * Moves the fixed content columns into one `details` JSON column.
 *
 * The app used to have a column per box — pitch, insight, snapshot, opener.
 * Adding a new kind of note meant a migration and a code change. One JSON
 * column instead: each section carries its own title and blocks, so the page
 * renders whatever is there, and new sections need no schema change.
 *
 *   node scripts/migrate-details.mjs [--dry-run]
 *   node scripts/migrate-details.mjs --from ../master-backup/leads-master.json
 *
 * The research columns are gone from the table, so rebuilding the sections
 * means reading them from the backup that still has them (--from). Without
 * it this reads the live table, which only still works before the columns
 * are dropped.
 */
import fs from 'node:fs'
import pg from 'pg'
import { buildDetails } from './lib/details.mjs'

const DRY = process.argv.includes('--dry-run')
const fromIndex = process.argv.indexOf('--from')
const FROM = fromIndex > -1 ? process.argv[fromIndex + 1] : null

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

if (!DRY) {
  await client.query("alter table public.leads add column if not exists details jsonb not null default '[]'::jsonb")
}

const rows = FROM
  ? JSON.parse(fs.readFileSync(FROM, 'utf8'))
  : (await client.query('select * from public.leads order by queue_no')).rows

if (FROM) console.log(`reading research from ${FROM}`)

let withSections = 0
let totalSections = 0
const sampleOf = []

if (!DRY) await client.query('begin')

for (const lead of rows) {
  const details = buildDetails(lead)
  if (details.length) {
    withSections += 1
    totalSections += details.length
  }
  if (sampleOf.length < 1 && details.length) sampleOf.push({ queue_no: lead.queue_no, details })
  if (!DRY) {
    await client.query('update public.leads set details = $1::jsonb where id = $2', [
      JSON.stringify(details),
      lead.id,
    ])
  }
}

if (!DRY) await client.query('commit')

console.log(`leads             : ${rows.length}`)
console.log(`with sections     : ${withSections}`)
console.log(`sections per lead : ${(totalSections / Math.max(withSections, 1)).toFixed(1)} average`)

if (sampleOf.length) {
  console.log(`\nsample (queue #${sampleOf[0].queue_no}):`)
  console.log(JSON.stringify(sampleOf[0].details, null, 2).split('\n').slice(0, 26).join('\n'))
}

if (DRY) console.log('\n--dry-run: nothing written')
else {
  await client.query("notify pgrst, 'reload schema'")
  console.log('\nwritten to leads.details')
}

await client.end()
