/**
 * Everything the database holds about every lead, as one CSV.
 *
 *   node scripts/export-leads.mjs <out.csv> [--country "United States"]
 *
 * One row per lead, every column from `leads` and from `leads_master`. The
 * jsonb columns (socials, details, extra) are written as JSON strings, so a
 * round trip through a spreadsheet keeps them intact.
 *
 * Written to be run before anything destructive. It is a full outer join on
 * purpose: a master row that was never promoted, and a lead whose master row
 * is gone, both still come out.
 */

import fs from 'node:fs'
import pg from 'pg'

const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('--'))
const countryIdx = args.indexOf('--country')
const country = countryIdx >= 0 ? args[countryIdx + 1] : null

if (!out) {
  console.error('usage: node scripts/export-leads.mjs <out.csv> [--country "United States"]')
  process.exit(1)
}

const env = Object.fromEntries(
  fs
    .readFileSync(new URL('../.env', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)

if (!env.DATABASE_URL) {
  console.error('DATABASE_URL missing from .env')
  process.exit(1)
}

const client = new pg.Client({
  connectionString: env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})
await client.connect()

const where = country
  ? `where coalesce(l.country, m.country) = $1`
  : ``

const { rows, fields } = await client.query(
  `
  select
    coalesce(l.lead_id, m.lead_id)       as lead_id,
    l.profile_no, l.queue_no, l.callable, l.released,
    coalesce(l.business_name, m.business_name) as business_name,
    coalesce(l.city, m.city)             as city,
    coalesce(l.country, m.country)       as country,
    coalesce(l.tier, m.tier)             as tier,
    coalesce(l.score, m.score)           as score,
    coalesce(l.score_reason, m.score_reason) as score_reason,
    coalesce(l.owner_name, m.owner_name) as owner_name,
    coalesce(l.owner_role, m.owner_role) as owner_role,
    coalesce(l.owner_title, m.owner_title) as owner_title,
    coalesce(l.phone, m.phone)           as phone,
    coalesce(l.email, m.email)           as email,
    coalesce(l.website, m.website)       as website,
    coalesce(l.rating, m.rating)         as rating,
    coalesce(l.reviews_count, m.reviews_count) as reviews_count,
    coalesce(l.image_url, m.image_url)   as image_url,
    coalesce(l.socials, m.socials)       as socials,
    coalesce(l.details, m.details)       as details,
    l.created_at, l.released_at, l.released_by, l.master_id,
    m.source        as master_source,
    m.division      as master_division,
    m.warning       as master_warning,
    m.callable      as master_callable,
    m.extra         as master_extra,
    m.imported_at   as master_imported_at,
    m.updated_at    as master_updated_at,
    (select count(*) from public.responses r where r.lead_id = coalesce(l.lead_id, m.lead_id)) as responses_count,
    (select count(*) from public.schedules s where s.lead_id = coalesce(l.lead_id, m.lead_id)) as schedules_count,
    (l.lead_id is not null) as in_calling_list,
    (m.lead_id is not null) as in_master
  from public.leads l
  full outer join public.leads_master m on m.lead_id = l.lead_id
  ${where}
  order by score desc nulls last, lead_id
  `,
  country ? [country] : [],
)

const cols = fields.map((f) => f.name)
const cell = (v) => {
  if (v == null) return ''
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

// A BOM, so Excel opens it as UTF-8 instead of mangling every Arabic name.
fs.writeFileSync(
  out,
  '\uFEFF' + [cols.join(','), ...rows.map((r) => cols.map((k) => cell(r[k])).join(','))].join('\r\n'),
  'utf8',
)

console.log(`rows    : ${rows.length}${country ? ` (country = ${country})` : ''}`)
console.log(`columns : ${cols.length}`)
console.log(`file    : ${out}`)
console.log(`bytes   : ${fs.statSync(out).size}`)

await client.end()
