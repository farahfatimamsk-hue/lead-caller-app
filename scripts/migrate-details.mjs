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
 */
import fs from 'node:fs'
import pg from 'pg'

const DRY = process.argv.includes('--dry-run')

function env() {
  const out = {}
  for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]] = m[2].trim()
  }
  return out
}

const PLACEHOLDER = /^(none|nil|null|n\/a|na|-|--|not_found|not found|unknown|tbd)$/i
const clean = (v) => {
  const s = (v ?? '').toString().trim()
  return !s || PLACEHOLDER.test(s) ? null : s
}

/** "a; b | Staff: x | Since: 1978" reads better as separate lines. */
function splitSnapshot(snapshot) {
  const blocks = []
  for (const part of snapshot.split('|').map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^([A-Za-z][\w\s/]{1,24}):\s*(.+)$/)
    if (m && clean(m[2])) {
      blocks.push({ heading: m[1].trim(), text: m[2].trim() })
    } else if (clean(part)) {
      blocks.push({ heading: 'Services', text: part })
    }
  }
  return blocks
}

const SERVICE_LABEL = {
  social_media: 'Social media management',
  lead_generation: 'Lead generation',
  web_design: 'Website design',
  seo: 'SEO',
  full_gtm: 'Full GTM system — ads, content and follow-up',
  content: 'Content',
  ads: 'Paid ads',
}

function buildDetails(lead) {
  const sections = []

  // The pitch is what the caller reads first, so it gets the accent.
  const pitchBlocks = []
  if (clean(lead.call_opener)) {
    pitchBlocks.push({ heading: 'Opener', text: clean(lead.call_opener) })
  }
  if (clean(lead.pitch_short)) {
    pitchBlocks.push({ heading: 'Short pitch', text: clean(lead.pitch_short) })
  }
  const service = clean(lead.recommended_service)
  if (service) {
    pitchBlocks.push({
      heading: 'Recommended service',
      text: SERVICE_LABEL[service] ?? service.replace(/_/g, ' '),
    })
  }
  if (pitchBlocks.length) {
    sections.push({ title: 'Pitch Line', accent: true, blocks: pitchBlocks })
  }

  const painBlocks = []
  const insight = clean(lead.key_insight)
  const weakness = clean(lead.weakness_short)
  if (insight) painBlocks.push({ heading: 'Key insight', text: insight })
  if (weakness && weakness !== insight) {
    painBlocks.push({ heading: 'Weak spots', text: weakness })
  }
  if (clean(lead.social_summary)) {
    painBlocks.push({ heading: 'Social presence', text: clean(lead.social_summary) })
  }
  if (painBlocks.length) sections.push({ title: 'Pain Points', blocks: painBlocks })

  const overview = []
  if (clean(lead.business_snapshot)) overview.push(...splitSnapshot(lead.business_snapshot))
  if (lead.rating != null) {
    overview.push({
      heading: 'Google',
      text: `${lead.rating} stars from ${lead.reviews_count ?? 0} reviews`,
    })
  }
  if (clean(lead.division)) overview.push({ heading: 'Segment', text: clean(lead.division) })
  if (overview.length) sections.push({ title: 'Business Overview', blocks: overview })

  const remarks = []
  if (clean(lead.owner_role)) remarks.push({ heading: 'Role', text: clean(lead.owner_role) })
  if (clean(lead.outreach_channel)) {
    remarks.push({ heading: 'Best channel', text: clean(lead.outreach_channel) })
  }
  if (clean(lead.warning)) remarks.push({ heading: 'Careful', text: clean(lead.warning) })
  if (remarks.length) sections.push({ title: 'Owner & Remarks', blocks: remarks })

  return sections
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

const { rows } = await client.query('select * from public.leads order by queue_no')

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
