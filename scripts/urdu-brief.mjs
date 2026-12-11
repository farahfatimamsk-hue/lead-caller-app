/**
 * Build the Urdu voice brief for a lead.
 *
 * The brief is for OUR caller, not for the business being called — it tells
 * them in Urdu who they are about to ring and what the opening angle is.
 * English trade words (website, social, reviews) are written in Urdu script
 * the way Pakistani sales teams actually say them, because transliterating
 * them into "pure" Urdu would sound stilted and the TTS handles script, not
 * Latin letters, reliably.
 */

const TIER = {
  HOT: 'ہاٹ لیڈ',
  WARM: 'وارم لیڈ',
  COLD: 'کولڈ لیڈ',
}

const SERVICE = {
  social_media: 'سوشل میڈیا مینجمنٹ',
  full_gtm: 'مکمل جی ٹی ایم سسٹم',
  lead_generation: 'لیڈ جنریشن',
  ai_automation: 'اے آئی آٹومیشن',
  google_ads: 'گوگل ایڈز',
  meta_ads: 'میٹا ایڈز',
  email_marketing: 'ای میل مارکیٹنگ',
  none: 'ابھی کوئی سروس طے نہیں',
}

/** Longest first, so "no website/social presence verified" wins over "no website". */
const PHRASES = [
  ['ad library page-name search found no facebook page to verify ads', 'ایڈ لائبریری میں فیس بک پیج نہیں ملا، اشتہارات کی تصدیق نہیں ہو سکی'],
  ['no website/social presence verified', 'ویب سائٹ اور سوشل پریزنس کی کوئی تصدیق نہیں ہوئی'],
  ['reviews absent or minimal in source data', 'ریویوز یا تو ہیں ہی نہیں یا بہت کم ہیں'],
  ['no discoverable social presence', 'سوشل میڈیا پر کہیں نظر نہیں آتے'],
  ['no social profiles found', 'کوئی سوشل پروفائل نہیں ملا'],
  ['no website/social/email', 'نہ ویب سائٹ، نہ سوشل، نہ ای میل'],
  ['no booking/social/email', 'نہ آن لائن بکنگ، نہ سوشل، نہ ای میل'],
  ['no website/social found', 'نہ ویب سائٹ ملی نہ سوشل'],
  ['no social presence found', 'سوشل پریزنس نہیں ملی'],
  ['website gaps see insights', 'ویب سائٹ میں واضح کمیاں ہیں'],
  ['no website/social', 'نہ ویب سائٹ نہ سوشل'],
  ['zero social/content', 'سوشل اور کانٹینٹ بالکل نہیں'],
  ['no booking/chat', 'نہ آن لائن بکنگ نہ چیٹ'],
  ['address inconsistency', 'ایڈریس میں فرق ہے'],
  ['placeholder website', 'ویب سائٹ صرف نام کی ہے، ابھی بن رہی ہے'],
  ['unclaimed profiles', 'پروفائلز کلیم نہیں کی گئیں'],
  ['no discoverable website', 'ویب سائٹ کہیں نہیں ملی'],
  ['no website found', 'ویب سائٹ نہیں ملی'],
  ['no social found', 'سوشل نہیں ملا'],
  ['phone-only contact', 'رابطے کا صرف فون نمبر ہے'],
  ['no public email', 'کوئی پبلک ای میل نہیں'],
  ['dated website', 'ویب سائٹ پرانی ہے'],
  ['dated site', 'سائٹ پرانی ہے'],
  ['directory-only', 'صرف ڈائریکٹری پر موجود ہیں'],
  ['few reviews', 'ریویوز بہت کم ہیں'],
  ['no website', 'ویب سائٹ نہیں ہے'],
  ['no social', 'سوشل نہیں ہے'],
]

const DIGITS = { 0: 'صفر', 1: 'ایک', 2: 'دو', 3: 'تین', 4: 'چار', 5: 'پانچ', 6: 'چھ', 7: 'سات', 8: 'آٹھ', 9: 'نو' }

/** "only 2 google reviews" -> "گوگل پر صرف دو ریویوز ہیں" */
function reviewPhrase(seg) {
  const m = seg.match(/^only (\d+) (google )?reviews?$/)
  if (m) {
    const n = Number(m[1])
    const word = n <= 9 ? DIGITS[n] : m[1]
    return (m[2] ? 'گوگل پر صرف ' : 'صرف ') + word + ' ریویوز ہیں'
  }
  const one = seg.match(/^(\d+) reviews?$/)
  if (one) {
    const n = Number(one[1])
    return (n <= 9 ? DIGITS[n] : one[1]) + ' ریویوز ہیں'
  }
  return null
}

export function translateInsight(text) {
  if (!text) return null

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

    // Nothing matched: keep the researcher's own words rather than invent a
    // translation. The caller still gets the fact, just in English.
    out.push(part)
  }

  return out.join('، ')
}

/** Phone digits read one by one, which is how a number is dictated. */
export function spellPhone(phone) {
  if (!phone) return null
  return phone
    .replace(/[^\d]/g, '')
    .split('')
    .map((d) => DIGITS[d] ?? d)
    .join(' ')
}

export function buildUrduBrief(lead) {
  const bits = []

  bits.push('پروفائل نمبر ' + lead.queue_no + '۔')
  bits.push(lead.business_name + '، ' + (lead.city || '') + '۔')

  if (lead.owner_name) {
    bits.push(
      'مالک کا نام ' + lead.owner_name +
      (lead.owner_role ? '، ' + lead.owner_role : '') + '۔',
    )
  }

  const tier = TIER[(lead.tier || '').toUpperCase()]
  if (tier) {
    bits.push(
      'یہ ' + tier +
      (lead.score != null ? '، اسکور ' + lead.score : '') + '۔',
    )
  }

  const insight = translateInsight(lead.key_insight)
  if (insight) bits.push('اہم بات یہ ہے کہ ' + insight + '۔')

  const service = SERVICE[lead.recommended_service]
  if (service) bits.push('ان کو پیش کرنی ہے ' + service + '۔')

  if (lead.phone) bits.push('فون نمبر ' + spellPhone(lead.phone) + '۔')

  bits.push('صرف وہی بات کریں جس کی تصدیق ہو چکی ہے۔ کسی نتیجے کی ضمانت نہ دیں۔')

  return bits.join(' ')
}
