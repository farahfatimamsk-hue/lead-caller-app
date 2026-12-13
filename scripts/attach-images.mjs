#!/usr/bin/env node
/**
 * Fills leads.image_url from the Google Maps scrape.
 *
 * The CSV the app was loaded from dropped the scraper's `thumbnail` column,
 * so the photos were sitting unused in the raw .jsonl runs. This walks those
 * runs and matches them back onto the leads by phone, then business name,
 * then website domain — phone first because it is the one field both sides
 * record the same way.
 *
 *   node scripts/attach-images.mjs [--dry-run]
 */
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

const DRY = process.argv.includes('--dry-run')

/** Every scrape run that might hold a thumbnail, relative to the repo's parent. */
const SCRAPE_DIRS = [
  '../leadforge-2icp/input/track_a_sandiego',
  '../leadforge-2icp/input/track_a_sandiego_grid',
  '../gmaps-tool/runs',
  '../gmaps-tool/probe',
  '../gmaps-tool/depthtest',
]

function env() {
  const out = {}
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

/** Drop the bits that differ between two records of the same firm. */
const normName = (s) =>
  (s || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.,'`"()]/g, '')
    .replace(/\b(inc|llc|llp|lp|pc|corp|corporation|company|co|cpa|cpas|pa|apc|ltd)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const normPhone = (s) => (s || '').replace(/\D/g, '').slice(-10)

const domainOf = (u) => {
  try {
    return new URL(/^https?:/.test(u) ? u : 'http://' + u).hostname
      .replace(/^www\./, '')
      .toLowerCase()
  } catch {
    return ''
  }
}

function buildIndex() {
  const byPhone = new Map()
  const byName = new Map()
  const byDomain = new Map()
  let records = 0
  let thumbs = 0

  for (const dir of SCRAPE_DIRS) {
    if (!fs.existsSync(dir)) continue
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8')
      for (const line of text.split('\n')) {
        if (!line.trim()) continue
        let row
        try {
          row = JSON.parse(line)
        } catch {
          continue
        }
        records += 1

        const thumb = (row.thumbnail || '').trim()
        if (!thumb) continue
        thumbs += 1

        // First writer wins: the earliest run is the one closest to the
        // snapshot the leads themselves were taken from.
        const phone = normPhone(row.phone)
        const name = normName(row.title || row.name)
        const domain = domainOf(row.web_site || row.website || '')
        if (phone && !byPhone.has(phone)) byPhone.set(phone, thumb)
        if (name && !byName.has(name)) byName.set(name, thumb)
        if (domain && !byDomain.has(domain)) byDomain.set(domain, thumb)
      }
    }
  }

  return { byPhone, byName, byDomain, records, thumbs }
}

const e = env()
if (!e.DATABASE_URL) {
  console.error('DATABASE_URL missing from .env')
  process.exit(1)
}

const idx = buildIndex()
console.log(`scrape records : ${idx.records}`)
console.log(`with thumbnail : ${idx.thumbs}`)
console.log(
  `index keys     : phone ${idx.byPhone.size}, name ${idx.byName.size}, domain ${idx.byDomain.size}`,
)

const client = new pg.Client({
  connectionString: e.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
})
await client.connect()

if (!DRY) {
  await client.query('alter table public.leads add column if not exists image_url text')
}

const { rows } = await client.query(
  'select id, queue_no, business_name, phone, website from public.leads',
)

const by = { phone: 0, name: 0, domain: 0 }
const updates = []

for (const lead of rows) {
  const phone = normPhone(lead.phone)
  let url = null

  if (phone && idx.byPhone.has(phone)) {
    url = idx.byPhone.get(phone)
    by.phone += 1
  }
  if (!url) {
    const name = normName(lead.business_name)
    if (idx.byName.has(name)) {
      url = idx.byName.get(name)
      by.name += 1
    }
  }
  if (!url) {
    const domain = domainOf(lead.website || '')
    if (domain && idx.byDomain.has(domain)) {
      url = idx.byDomain.get(domain)
      by.domain += 1
    }
  }

  if (url) updates.push([lead.id, url])
}

console.log()
console.log(`matched        : ${updates.length} / ${rows.length}`)
console.log(`  by phone     : ${by.phone}`)
console.log(`  by name      : ${by.name}`)
console.log(`  by domain    : ${by.domain}`)

if (DRY) {
  console.log('\n--dry-run: nothing written')
} else {
  await client.query('begin')
  for (const [id, url] of updates) {
    await client.query('update public.leads set image_url = $1 where id = $2', [url, id])
  }
  await client.query('commit')
  await client.query("notify pgrst, 'reload schema'")
  console.log('\nwritten to leads.image_url')
}

await client.end()
