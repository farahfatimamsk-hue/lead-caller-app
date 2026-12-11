/**
 * Build the Urdu voice brief for a lead.
 *
 * This is a colleague telling the caller, in plain spoken Urdu, who they are
 * about to ring and where the opening is. It deliberately leaves out the
 * phone number, the score and the profile number — all three are on screen
 * already, and reading them aloud made the clip sound like a robot reciting
 * a database row.
 *
 * English trade words (website, social, reviews) are written in Urdu script
 * the way Pakistani sales teams actually say them. Business and owner names
 * stay in Latin so they are pronounced as the English names they are.
 */

const SERVICE = {
  social_media: 'سوشل میڈیا مینجمنٹ',
  full_gtm: 'مکمل جی ٹی ایم سسٹم، یعنی ایڈز، کانٹینٹ اور فالو اپ سب',
  lead_generation: 'لیڈ جنریشن',
  ai_automation: 'اے آئی آٹومیشن',
  google_ads: 'گوگل ایڈز',
  meta_ads: 'میٹا ایڈز',
  email_marketing: 'ای میل مارکیٹنگ',
  none: 'ابھی کوئی سروس طے نہیں ہوئی',
}

/**
 * Each entry turns a research fragment into a clause that can sit inside a
 * flowing sentence. Longest match wins, so the specific ones come first.
 */
const PHRASES = [
  ['ad library page-name search found no facebook page to verify ads', 'فیس بک پر ان کا کوئی پیج ہی نہیں ملا، تو اشتہارات کی تصدیق بھی نہیں ہو سکی'],
  ['no website/social presence verified', 'نہ ویب سائٹ کی تصدیق ہو سکی نہ سوشل میڈیا کی'],
  ['reviews absent or minimal in source data', 'ریویوز نہ ہونے کے برابر ہیں'],
  ['no discoverable social presence', 'سوشل میڈیا پر یہ کہیں نظر ہی نہیں آتے'],
  ['no social profiles found', 'ان کا کوئی سوشل پروفائل نہیں ملا'],
  ['no website/social/email', 'نہ ویب سائٹ ہے، نہ سوشل میڈیا، اور نہ ہی کوئی ای میل'],
  ['no booking/social/email', 'نہ آن لائن بکنگ ہے، نہ سوشل میڈیا، اور نہ ای میل'],
  ['no website/social found', 'نہ ویب سائٹ ملی اور نہ سوشل میڈیا'],
  ['no social presence found', 'سوشل میڈیا پر ان کی کوئی موجودگی نہیں'],
  ['website gaps see insights', 'ان کی ویب سائٹ میں کافی کمیاں ہیں'],
  ['no website/social', 'نہ ویب سائٹ ہے نہ سوشل میڈیا'],
  ['zero social/content', 'سوشل میڈیا اور کانٹینٹ بالکل صفر ہے'],
  ['no booking/chat', 'آن لائن بکنگ یا چیٹ کی کوئی سہولت نہیں'],
  ['address inconsistency', 'ان کے ایڈریس میں بھی فرق نظر آ رہا ہے'],
  ['placeholder website', 'ویب سائٹ صرف نام کی ہے، ابھی بن ہی رہی ہے'],
  ['unclaimed profiles', 'ان کی پروفائلز اب تک کلیم ہی نہیں کی گئیں'],
  ['no discoverable website', 'ویب سائٹ کہیں ڈھونڈنے سے بھی نہیں ملی'],
  ['no website found', 'ان کی کوئی ویب سائٹ نہیں ملی'],
  ['no social found', 'سوشل میڈیا پر کچھ نہیں ملا'],
  ['phone-only contact', 'رابطے کے لیے صرف فون ہی ہے'],
  ['no public email', 'کوئی پبلک ای میل بھی نہیں'],
  ['dated website', 'ویب سائٹ کافی پرانی ہو چکی ہے'],
  ['dated site', 'ان کی سائٹ کافی پرانی ہے'],
  ['directory-only', 'یہ صرف ڈائریکٹریز پر ہی موجود ہیں'],
  ['few reviews', 'ریویوز بہت ہی کم ہیں'],
  ['low ranking', 'سرچ میں ان کی رینکنگ کافی نیچے ہے'],
  ['no visible content/lead system', 'نہ کوئی کانٹینٹ نظر آتا ہے اور نہ لیڈ لینے کا کوئی سسٹم'],
  ['dated legacy website', 'ویب سائٹ بہت پرانی طرز کی ہے'],
  ['legacy website', 'ویب سائٹ پرانی طرز کی ہے'],
  ['no lead capture', 'لیڈ لینے کا کوئی طریقہ نہیں'],
  ['no booking', 'آن لائن بکنگ کی سہولت نہیں'],
  ['no content', 'کوئی کانٹینٹ نہیں'],
  ['thin website', 'ویب سائٹ بہت معمولی سی ہے'],
  ['no website', 'ویب سائٹ موجود نہیں'],
  ['no social', 'سوشل میڈیا پر نہیں ہیں'],
]

const URDU_NUM = {
  0: 'صفر', 1: 'ایک', 2: 'دو', 3: 'تین', 4: 'چار',
  5: 'پانچ', 6: 'چھ', 7: 'سات', 8: 'آٹھ', 9: 'نو', 10: 'دس',
}

const num = (n) => URDU_NUM[n] ?? String(n)

/** "only 2 google reviews" -> "گوگل پر صرف دو ہی ریویوز ہیں" */
function reviewPhrase(seg) {
  let m = seg.match(/^only (\d+) (google )?reviews?\b/)
  if (m) {
    return (m[2] ? 'گوگل پر صرف ' : 'صرف ') + num(Number(m[1])) + ' ہی ریویوز ہیں'
  }
  m = seg.match(/^(\d+) (google )?reviews?\b/)
  if (m) {
    return (m[2] ? 'گوگل پر ' : '') + 'صرف ' + num(Number(m[1])) + ' ریویوز ہیں'
  }
  return null
}

export function translateInsight(text) {
  if (!text) return []

  const parts = text
    .split(/;|\|/)
    .map((s) => s.trim())
    .filter(Boolean)

  const out = []
  for (const part of parts) {
    const low = part.toLowerCase().replace(/\s+/g, ' ').replace(/[.…]+$/, '')

    const rev = reviewPhrase(low)
    if (rev) {
      out.push(rev)
      continue
    }

    const hit = PHRASES.find(([en]) => low.includes(en))
    if (hit) {
      out.push(hit[1])
      continue
    }

    // Nothing matched: keep the researcher's own wording rather than guess.
    out.push(part)
  }

  return out
}

/** Join clauses the way someone actually speaks, not with commas throughout. */
function joinNaturally(clauses) {
  if (clauses.length === 0) return ''
  if (clauses.length === 1) return clauses[0]
  if (clauses.length === 2) return clauses[0] + '، اور ' + clauses[1]
  return (
    clauses.slice(0, -1).join('، ') + '، اور ساتھ ہی ' + clauses[clauses.length - 1]
  )
}

/**
 * Review counts are spoken in ranges past ten, because that is how a person
 * actually says it — "bees se zyada reviews hain", not "twenty-three".
 */
function countPhrase(n) {
  if (n == null) return null
  if (n === 0) return 'ابھی کوئی ریویو نہیں'
  if (n === 1) return 'صرف ایک ہی ریویو ہے'
  if (n <= 10) return 'صرف ' + num(n) + ' ریویوز ہیں'
  if (n <= 20) return 'دس سے بیس کے درمیان ریویوز ہیں'
  if (n <= 50) return 'بیس سے پچاس کے درمیان ریویوز ہیں'
  if (n <= 100) return 'پچاس سے زیادہ ریویوز ہیں'
  return 'سو سے زیادہ ریویوز ہیں'
}

/** "4.5" -> "چار اعشاریہ پانچ" */
function ratingPhrase(r) {
  if (r == null) return null
  const [whole, frac] = String(Number(r)).split('.')
  const w = num(Number(whole))
  return frac ? w + ' اعشاریہ ' + num(Number(frac[0])) : w
}

function describeStanding(lead) {
  const rating = ratingPhrase(lead.rating)
  const count = countPhrase(lead.reviews_count)

  if (rating && count) {
    return 'گوگل پر ان کی ریٹنگ ' + rating + ' ہے، اور ' + count + '۔'
  }
  if (rating) return 'گوگل پر ان کی ریٹنگ ' + rating + ' ہے۔'
  if (count) return 'گوگل پر ' + count + '۔'
  return null
}

/**
 * The snapshot is written as "services | Staff: … | Since: … | note". Only
 * the parts a caller can actually use in conversation are read out.
 */
function describeTrade(lead) {
  const snap = lead.business_snapshot
  if (!snap) return null

  const parts = snap.split('|').map((s) => s.trim()).filter(Boolean)
  const out = []

  const services = parts[0]
  if (services && !/^staff|^since/i.test(services) && !/not_found/i.test(services)) {
    out.push('یہ کام کرتے ہیں ' + services.replace(/\s*;\s*/g, '، ') + ' میں۔')
  }

  const since = parts.find((p) => /^since/i.test(p))
  const year = since && since.match(/(19|20)\d{2}/)
  if (year) out.push('یہ فرم ' + year[0] + ' سے چل رہی ہے۔')

  const staff = parts.find((p) => /^staff/i.test(p))
  if (staff && /owner-led/i.test(staff)) {
    out.push('کام زیادہ تر مالک خود ہی دیکھتے ہیں۔')
  }

  return out.length ? out.join(' ') : null
}

export function buildUrduBrief(lead) {
  const lines = []

  const city = lead.city ? '\u060c ' + lead.city + ' \u0645\u06cc\u06ba' : ''
  lines.push('\u06a9\u0627\u0631\u0648\u0628\u0627\u0631 \u06a9\u0627 \u0646\u0627\u0645 \u06c1\u06d2 ' + lead.business_name + city + '\u06d4')

  if (lead.owner_name && !/unverified|not_found/i.test(lead.owner_name)) {
    const owner = lead.owner_name.replace(/\s*\([^)]*\)\s*/g, ' ').trim()
    if (owner) lines.push('\u0627\u0646 \u06a9\u06d2 \u0645\u0627\u0644\u06a9 \u06c1\u06cc\u06ba ' + owner + '\u06d4')
  }

  const standing = describeStanding(lead)
  if (standing) lines.push(standing)

  const trade = describeTrade(lead)
  if (trade) lines.push(trade)

  let clauses = translateInsight(lead.key_insight)
  if (standing && /ریویو/.test(standing)) {
    clauses = clauses.filter((c) => !/ریویو/.test(c))
  }
  if (clauses.length) {
    lines.push('\u0627\u0635\u0644 \u0628\u0627\u062a \u06cc\u06c1 \u06c1\u06d2 \u06a9\u06c1 ' + joinNaturally(clauses) + '\u06d4')
  }

  const service = SERVICE[lead.recommended_service]
  if (service) {
    lines.push('\u062a\u0648 \u0627\u0646 \u06a9\u06d2 \u0644\u06cc\u06d2 \u0633\u0628 \u0633\u06d2 \u0628\u06c1\u062a\u0631 \u0631\u06c1\u06d2 \u06af\u06cc ' + service + '\u06d4')
  }

  return lines.join(' ')
}
