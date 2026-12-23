/**
 * Load scraped leads into public.leads_master.
 *
 *   node scripts/import-master.mjs leads.csv  --country "United Arab Emirates" --source uae-dec-2026
 *   node scripts/import-master.mjs leads.json --dry-run
 *
 * Nothing here touches the calling list. Rows land in master and wait; an
 * admin promotes the ones they want from the Leads screen. That is the whole
 * point of two tables -- a re-scrape can never disturb a run in progress.
 *
 * The scraper is still changing, so only the columns every lead has are
 * fixed. Any other field in the file is kept in `extra` (jsonb) under its own
 * name, which means a new field needs no migration and can still be filtered
 * on later. If your export puts the leftovers in one delimited string
 * instead -- "followers=4100|ads=yes" -- pass it as a column called `extra`
 * and this turns it into the same shape.
 *
 * Re-running is safe: a lead_id already in master is updated, and a field
 * that is blank in the new file leaves the old value alone rather than
 * wiping it.
 */
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { parse } from 'csv-parse/sync'

/* ---------------------------------------------------------------- columns */

const COLUMNS = [
  'lead_id', 'business_name', 'city', 'country', 'website', 'phone', 'email',
  'rating', 'reviews_count', 'image_url', 'owner_name', 'owner_role',
  'score', 'score_reason', 'tier', 'division', 'warning', 'source',
]

const SOCIAL_KEYS = ['instagram', 'facebook', 'tiktok', 'snapchat', 'whatsapp', 'google']

const NUMERIC = new Set(['rating', 'reviews_count', 'score'])

/** Spreadsheets and scrapers both love writing these instead of nothing. */
const BLANK = new Set(['', '-', 'n/a', 'na', 'none', 'null', 'nil', 'unknown', 'not found'])

function txt(v) {
  if (v == null) return null
  const s = String(v).trim()
  return BLANK.has(s.toLowerCase()) ? null : s
}

function num(v) {
  const s = txt(v)
  if (s == null) return null
  const n = Number(s.replace(/[^\d.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

/** "followers=4100|ads=yes" -> { followers: "4100", ads: "yes" } */
function parseDelimited(s) {
  const out = {}
  for (const part of String(s).split(/[|;\n]/)) {
    const i = part.indexOf('=')
    if (i < 1) continue
    const k = part.slice(0, i).trim()
    const v = txt(part.slice(i + 1))
    if (k && v != null) out[k] = v
  }
  return out
}

function asObject(v) {
  if (v == null) return {}
  if (typeof v === 'object' && !Array.isArray(v)) return v
  const s = String(v).trim()
  if (!s) return {}
  if (s.startsWith('{')) {
    try { return JSON.parse(s) } catch { /* fall through to delimited */ }
  }
  return parseDelimited(s)
}

/** A social handle may arrive as a full URL or a bare @handle. */
function socialUrl(platform, raw) {
  const s = txt(raw)
  if (s == null) return null
  if (/^https?:\/\//i.test(s)) return s
  const handle = s.replace(/^@/, '')
  const base = {
    instagram: 'https://instagram.com/',
    facebook: 'https://facebook.com/',
    tiktok: 'https://tiktok.com/@',
    snapchat: 'https://snapchat.com/add/',
    whatsapp: 'https://wa.me/',
    google: null,
  }[platform]
  if (!base) return s
  if (platform === 'whatsapp') return base + handle.replace(/[^\d]/g, '')
  return base + handle
}

/* ------------------------------------------------------------------ shape */

function shape(row, defaults) {
  const rest = { ...row }
  const out = {}

  for (const c of COLUMNS) {
    out[c] = NUMERIC.has(c) ? num(rest[c]) : txt(rest[c])
    delete rest[c]
  }
  out.country = out.country ?? defaults.country
  out.source = out.source ?? defaults.source

  // socials: a whole object, or one column per platform (instagram,
  // instagram_url and ig all mean the same thing).
  const socials = {}
  const given = asObject(rest.socials)
  delete rest.socials
  for (const k of SOCIAL_KEYS) {
    const alias = [k, `${k}_url`, `${k}_link`, k === 'instagram' ? 'ig' : null,
                   k === 'facebook' ? 'fb' : null, k === 'google' ? 'google_profile' : null]
      .filter(Boolean)
    let raw = given[k]
    for (const a of alias) {
      if (raw == null && rest[a] != null) raw = rest[a]
      delete rest[a]
    }
    const url = socialUrl(k, raw)
    if (url) socials[k] = url
  }
  out.socials = socials

  // details stays JSON; it is written by import-details.mjs normally, but a
  // file that already has it should not lose it.
  if (rest.details != null) {
    try {
      out.details = typeof rest.details === 'string' ? JSON.parse(rest.details) : rest.details
    } catch { out.details = null }
  } else {
    out.details = null
  }
  delete rest.details

  // whatever is left, plus anything the file put in its own `extra` column
  const extra = { ...asObject(rest.extra) }
  delete rest.extra
  for (const [k, v] of Object.entries(rest)) {
    const s = txt(v)
    if (s != null) extra[k] = s
  }
  out.extra = extra

  return out
}

/* ------------------------------------------------------------------- main */

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))
const flag = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : null
}
const dryRun = args.includes('--dry-run')

if (!file) {
  console.error('Usage: node scripts/import-master.mjs <file.csv|file.json> [--country X] [--source Y] [--dry-run]')
  process.exit(1)
}
if (!fs.existsSync(file)) {
  console.error(`No such file: ${file}`)
  process.exit(1)
}

const defaults = { country: txt(flag('country')), source: txt(flag('source')) }
const raw = fs.readFileSync(file, 'utf8')

let records
try {
  if (path.extname(file).toLowerCase() === '.json') {
    const j = JSON.parse(raw)
    records = Array.isArray(j) ? j : Array.isArray(j.leads) ? j.leads : [j]
  } else {
    records = parse(raw, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
      // A scrape in progress produces ragged rows. Take them, note them
      // below, and let the per-row checks decide -- better than refusing the
      // whole file over one short line.
      relax_column_count: true,
      relax_quotes: true,
    })
  }
} catch (e) {
  console.error(`Could not read ${file}:\n  ${e.message}`)
  process.exit(1)
}

const rows = []
const problems = []
const seen = new Set()

records.forEach((r, i) => {
  const s = shape(r, defaults)
  const where = `row ${i + 2}`
  if (!s.lead_id) { problems.push(`${where}: no lead_id`); return }
  if (!s.business_name) { problems.push(`${where}: no business_name (${s.lead_id})`); return }
  if (seen.has(s.lead_id)) { problems.push(`${where}: lead_id repeats in this file (${s.lead_id})`); return }
  seen.add(s.lead_id)
  rows.push(s)
})

console.log(`file          : ${file}`)
console.log(`records read  : ${records.length}`)
console.log(`usable        : ${rows.length}`)

const byCountry = {}
for (const r of rows) byCountry[r.country ?? 'Unknown'] = (byCountry[r.country ?? 'Unknown'] ?? 0) + 1
console.log('countries     : ' + Object.entries(byCountry).map(([k, v]) => `${k}=${v}`).join(', '))

const extraKeys = new Set()
for (const r of rows) for (const k of Object.keys(r.extra)) extraKeys.add(k)
console.log('extra fields  : ' + ([...extraKeys].join(', ') || '(none)'))

const withSocial = rows.filter((r) => Object.keys(r.socials).length).length
console.log(`with socials  : ${withSocial}`)

if (problems.length) {
  console.log(`\n${problems.length} row(s) skipped:`)
  for (const p of problems.slice(0, 20)) console.log('  ' + p)
  if (problems.length > 20) console.log(`  ... and ${problems.length - 20} more`)
}

if (!rows.length) { console.log('\nNothing to write.'); process.exit(problems.length ? 1 : 0) }

if (dryRun) {
  console.log('\n--dry-run: nothing written.')
  console.log('First row as it would be stored:\n' + JSON.stringify(rows[0], null, 2))
  process.exit(0)
}

const env = Object.fromEntries(
  fs.readFileSync('.env', 'utf8').split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
if (!env.DATABASE_URL) { console.error('DATABASE_URL missing from .env'); process.exit(1) }

const client = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
await client.connect()

const cols = [...COLUMNS, 'socials', 'details', 'extra']
// A blank field in the new file keeps whatever master already had, so a
// thinner re-scrape never erases good data. socials and extra merge instead.
const updates = COLUMNS.filter((c) => c !== 'lead_id')
  .map((c) => `${c} = coalesce(excluded.${c}, public.leads_master.${c})`)
  .concat([
    'socials = public.leads_master.socials || excluded.socials',
    'extra   = public.leads_master.extra   || excluded.extra',
    'details = coalesce(excluded.details, public.leads_master.details)',
  ])

await client.query('begin')
try {
  let written = 0
  for (const r of rows) {
    const values = cols.map((c) =>
      c === 'socials' || c === 'extra' || c === 'details'
        ? (r[c] == null ? null : JSON.stringify(r[c]))
        : r[c],
    )
    const params = cols.map((_, i) => `$${i + 1}`).join(', ')
    await client.query(
      `insert into public.leads_master (${cols.join(', ')}) values (${params})
       on conflict (lead_id) do update set ${updates.join(', ')}`,
      values,
    )
    written++
  }
  await client.query('commit')
  const total = (await client.query('select count(*)::int n from public.leads_master')).rows[0].n
  console.log(`\nwritten       : ${written}`)
  console.log(`master total  : ${total}`)
  console.log('\nNothing reached the calling list. Promote from Admin -> Leads when ready.')
} catch (e) {
  await client.query('rollback')
  console.error('\nFailed, nothing written:\n' + e.message)
  process.exitCode = 1
}
await client.end()
