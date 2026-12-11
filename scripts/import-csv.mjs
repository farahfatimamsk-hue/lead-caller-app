#!/usr/bin/env node
/**
 * Import frontend profile CSVs into the Supabase `leads` table.
 *
 *   node scripts/import-csv.mjs path/to/profiles.csv
 *   node scripts/import-csv.mjs path/to/profiles.csv --upsert
 *   node scripts/import-csv.mjs path/to/profiles.csv --dry-run
 *
 * Rules:
 *  - lead_id is unique. By default the run ABORTS if any lead_id already
 *    exists, and nothing is written. Pass --upsert to update them instead.
 *  - F_REJECT rows and rows whose warning mentions HOLD are imported but
 *    marked callable = false, so they never enter the calling queue.
 *  - queue_no is assigned 1..N across callable rows only, ordered by
 *    profile_no, so the queue has no gaps.
 *  - Everything runs inside one transaction.
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { parse } from 'csv-parse/sync'
import pg from 'pg'

// ---------------------------------------------------------------- env

function loadEnv() {
  const file = path.resolve(process.cwd(), '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  }
}

loadEnv()

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) {
  console.error('DATABASE_URL missing. Put it in .env (see .env.example).')
  process.exit(1)
}

// ---------------------------------------------------------------- args

const args = process.argv.slice(2)
const csvPath = args.find((a) => !a.startsWith('--'))
const UPSERT = args.includes('--upsert')
const DRY_RUN = args.includes('--dry-run')

// --sql <file> writes a seed .sql file instead of touching the database, for
// pasting into the Supabase SQL editor when no direct connection is available.
const sqlFlag = args.indexOf('--sql')
const SQL_OUT = sqlFlag >= 0 ? args[sqlFlag + 1] : null

// --csv <file> writes a ready-to-upload CSV whose columns match the `leads`
// table exactly (queue_no and callable already filled in), for the Supabase
// Table Editor's "Import data from CSV" button.
const csvFlag = args.indexOf('--csv')
const CSV_OUT = csvFlag >= 0 ? args[csvFlag + 1] : null

if (!csvPath) {
  console.error('Usage: node scripts/import-csv.mjs <file.csv> [--upsert] [--dry-run]')
  process.exit(1)
}
if (!fs.existsSync(csvPath)) {
  console.error('File not found: ' + csvPath)
  process.exit(1)
}

// ---------------------------------------------------------------- helpers

const COLUMNS = [
  'profile_no', 'lead_id', 'business_name', 'city', 'division', 'tier',
  'score', 'owner_name', 'owner_role', 'phone', 'email', 'website',
  'rating', 'reviews_count', 'social_summary', 'key_insight',
  'business_snapshot', 'weakness_short', 'recommended_service',
  'pitch_short', 'call_opener', 'voice_script', 'warning',
  'outreach_channel',
]

// The research CSVs write a placeholder when a field could not be found.
// Those must become NULL, or the app shows "not_found" as if it were a real
// phone number or email address and makes it clickable.
const PLACEHOLDERS = new Set([
  '', 'none', 'nil', 'null', 'n/a', 'na', '-', '--',
  'not_found', 'not found', 'notfound', 'unknown', 'tbd',
])

const txt = (v) => {
  const s = (v ?? '').toString().trim()
  return PLACEHOLDERS.has(s.toLowerCase()) ? null : s
}
const int = (v) => {
  const n = parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10)
  return Number.isFinite(n) ? n : null
}
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? n : null
}

/** A lead is callable unless it was rejected or put on hold. */
function isCallable(row) {
  const division = (row.division || '').toUpperCase()
  const warning = (row.warning || '').toUpperCase()
  if (division.startsWith('F_REJECT')) return false
  if (warning.includes('HOLD')) return false
  return true
}

// ---------------------------------------------------------------- main

async function main() {
  const raw = fs.readFileSync(csvPath, 'utf8').replace(/^﻿/, '')
  const records = parse(raw, { columns: true, skip_empty_lines: true, bom: true })

  const missing = COLUMNS.filter((c) => !(c in (records[0] || {})))
  if (missing.length) {
    console.error('CSV is missing these columns: ' + missing.join(', '))
    process.exit(1)
  }

  const seen = new Set()
  const dupesInFile = []
  const rows = []

  for (const r of records) {
    const leadId = txt(r.lead_id)
    if (!leadId) continue
    if (seen.has(leadId)) {
      dupesInFile.push(leadId)
      continue
    }
    seen.add(leadId)
    rows.push({ ...r, lead_id: leadId, callable: isCallable(r) })
  }

  if (dupesInFile.length) {
    console.error('\nSTOPPED. The CSV itself repeats ' + dupesInFile.length + ' lead_id(s):')
    console.error('  ' + dupesInFile.slice(0, 10).join(', '))
    process.exit(1)
  }

  rows.sort((a, b) => (int(a.profile_no) ?? 0) - (int(b.profile_no) ?? 0))

  let q = 0
  for (const r of rows) r.queue_no = r.callable ? ++q : null

  const callable = rows.filter((r) => r.callable).length

  console.log('file          : ' + path.basename(csvPath))
  console.log('rows parsed   : ' + rows.length)
  console.log('callable      : ' + callable + '  -> queue 1..' + q)
  console.log('excluded      : ' + (rows.length - callable) +
              '  (F_REJECT / HOLD, imported but never queued)')

  // ------------------------------------------------- prepared-CSV mode
  if (CSV_OUT) {
    const allCols = COLUMNS.concat(['queue_no', 'callable'])
    const cell = (v) => {
      if (v == null) return ''
      const s = String(v)
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
    }

    const lines = [allCols.join(',')]
    for (const r of rows) {
      lines.push([
        int(r.profile_no), r.lead_id, txt(r.business_name), txt(r.city),
        txt(r.division), txt(r.tier), int(r.score), txt(r.owner_name),
        txt(r.owner_role), txt(r.phone), txt(r.email), txt(r.website),
        num(r.rating), int(r.reviews_count), txt(r.social_summary),
        txt(r.key_insight), txt(r.business_snapshot), txt(r.weakness_short),
        txt(r.recommended_service), txt(r.pitch_short), txt(r.call_opener),
        txt(r.voice_script), txt(r.warning), txt(r.outreach_channel),
        r.queue_no, r.callable,
      ].map(cell).join(','))
    }

    const text = lines.join('\n')
    fs.writeFileSync(CSV_OUT, text, 'utf8')
    console.log('\ncsv file      : ' + CSV_OUT)
    console.log('size          : ' + Math.round(text.length / 1024) + ' KB')
    console.log('\nUpload it in Supabase -> Table Editor -> leads -> Import data from CSV.')
    return
  }

  // ------------------------------------------------- seed-file mode
  if (SQL_OUT) {
    const sq = (v) =>
      v == null ? 'null' : "'" + String(v).replace(/'/g, "''") + "'"
    const n = (v) => (v == null ? 'null' : String(v))

    const allCols = COLUMNS.concat(['queue_no', 'callable'])
    const out = []

    out.push('-- Generated by scripts/import-csv.mjs from ' + path.basename(csvPath))
    out.push('-- ' + rows.length + ' rows, ' + callable + ' callable (queue 1..' + q + ')')
    out.push('-- Safe to re-run: existing lead_id rows are left untouched.')
    out.push('')
    out.push('begin;')
    out.push('')

    const CHUNK = 25
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK)
      out.push('insert into public.leads (' + allCols.join(', ') + ') values')
      out.push(
        slice
          .map((r) =>
            '  (' + [
              n(int(r.profile_no)), sq(r.lead_id), sq(txt(r.business_name)),
              sq(txt(r.city)), sq(txt(r.division)), sq(txt(r.tier)),
              n(int(r.score)), sq(txt(r.owner_name)), sq(txt(r.owner_role)),
              sq(txt(r.phone)), sq(txt(r.email)), sq(txt(r.website)),
              n(num(r.rating)), n(int(r.reviews_count)),
              sq(txt(r.social_summary)), sq(txt(r.key_insight)),
              sq(txt(r.business_snapshot)), sq(txt(r.weakness_short)),
              sq(txt(r.recommended_service)), sq(txt(r.pitch_short)),
              sq(txt(r.call_opener)), sq(txt(r.voice_script)),
              sq(txt(r.warning)), sq(txt(r.outreach_channel)),
              n(r.queue_no), r.callable ? 'true' : 'false',
            ].join(', ') + ')',
          )
          .join(',\n'),
      )
      out.push('on conflict (lead_id) do nothing;')
      out.push('')
    }

    out.push('commit;')
    out.push('')
    out.push('-- Check:')
    out.push("select count(*) as total,")
    out.push("       count(*) filter (where callable) as callable,")
    out.push("       min(queue_no) filter (where callable) as first_q,")
    out.push("       max(queue_no) filter (where callable) as last_q")
    out.push('from public.leads;')

    const text = out.join('\n')
    fs.writeFileSync(SQL_OUT, text, 'utf8')
    console.log('\nsql file      : ' + SQL_OUT)
    console.log('size          : ' + Math.round(text.length / 1024) + ' KB')
    console.log('\nPaste it into the Supabase SQL editor and run.')
    return
  }

  const client = new pg.Client({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })

  await client.connect()

  try {
    const existingRes = await client.query(
      'select lead_id from public.leads where lead_id = any($1::text[])',
      [rows.map((r) => r.lead_id)],
    )
    const existing = existingRes.rows

    if (existing.length && !UPSERT) {
      console.error('\nSTOPPED. ' + existing.length +
        ' lead_id(s) are already in the database, and nothing was written.')
      console.error('  ' + existing.slice(0, 10).map((e) => e.lead_id).join(', '))
      console.error('\nRe-run with --upsert to update them instead.')
      process.exitCode = 1
      return
    }

    if (DRY_RUN) {
      console.log('\n--dry-run: nothing written.')
      return
    }

    await client.query('begin')

    const updatable = COLUMNS.filter((c) => c !== 'lead_id')
      .concat(['queue_no', 'callable'])
      .map((c) => c + ' = excluded.' + c)
      .join(', ')

    const conflict = UPSERT
      ? 'on conflict (lead_id) do update set ' + updatable
      : 'on conflict (lead_id) do nothing'

    const allCols = COLUMNS.concat(['queue_no', 'callable'])

    let written = 0
    for (const r of rows) {
      const values = [
        int(r.profile_no), r.lead_id, txt(r.business_name), txt(r.city),
        txt(r.division), txt(r.tier), int(r.score), txt(r.owner_name),
        txt(r.owner_role), txt(r.phone), txt(r.email), txt(r.website),
        num(r.rating), int(r.reviews_count), txt(r.social_summary),
        txt(r.key_insight), txt(r.business_snapshot), txt(r.weakness_short),
        txt(r.recommended_service), txt(r.pitch_short), txt(r.call_opener),
        txt(r.voice_script), txt(r.warning), txt(r.outreach_channel),
        r.queue_no, r.callable,
      ]
      const placeholders = values.map((_, i) => '$' + (i + 1)).join(', ')
      const sql = 'insert into public.leads (' + allCols.join(', ') +
                  ') values (' + placeholders + ') ' + conflict
      const res = await client.query(sql, values)
      written += res.rowCount
    }

    await client.query('commit')
    console.log('\nwritten       : ' + written + ' row(s)')

    const checkRes = await client.query(
      'select count(*)::int as total,' +
      ' count(*) filter (where callable)::int as callable,' +
      ' min(queue_no) filter (where callable)::int as first_q,' +
      ' max(queue_no) filter (where callable)::int as last_q' +
      ' from public.leads',
    )
    const c = checkRes.rows[0]
    console.log('in database   : ' + c.total + ' total, ' + c.callable +
                ' callable, queue ' + c.first_q + '..' + c.last_q)
  } catch (err) {
    await client.query('rollback').catch(() => {})
    throw err
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error('\nImport failed:', err.message)
  process.exit(1)
})
