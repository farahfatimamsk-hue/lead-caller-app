/**
 * Turns a row of research into the sections the app shows.
 *
 * Both the CSV importer and the one-off migration need the same rules, so
 * they live here rather than in either of them. The shape is documented in
 * DETAILS-FORMAT.md; `accent` marks the single gold section.
 */

const PLACEHOLDER = /^(none|nil|null|n\/a|na|-|--|not_found|not found|unknown|tbd)$/i
/**
 * The research files write `not_found` where a fact could not be confirmed.
 * On its own that means the field is empty; inside a sentence ("size
 * not_found") it is a scraper token the caller should not be reading.
 */
const tidy = (s) =>
  s
    .replace(/\bnot[_ ]found\b/gi, 'not known')
    .replace(/\s{2,}/g, ' ')
    .trim()

const clean = (v) => {
  const s = (v ?? '').toString().trim()
  if (!s || PLACEHOLDER.test(s)) return null
  return tidy(s) || null
}

/** "a; b | Staff: x | Since: 1978" reads better as separate lines. */
function splitSnapshot(snapshot) {
  const blocks = []
  for (const part of snapshot.split('|').map((s) => s.trim()).filter(Boolean)) {
    const labelled = part.match(/^([A-Za-z][\w\s/]{1,24}):\s*(.*)$/)

    if (labelled) {
      // "Staff: not_found" and a bare "Staff:" both carry nothing worth
      // printing — drop the whole part rather than show a heading with a
      // placeholder, or the label itself, as its text.
      const value = clean(labelled[2])
      if (value) blocks.push({ heading: labelled[1].trim(), text: value })
      continue
    }

    const loose = clean(part)
    if (loose) blocks.push({ heading: 'Services', text: loose })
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

export { buildDetails, clean, splitSnapshot, SERVICE_LABEL }
