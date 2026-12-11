/**
 * Supabase hands the result of an email link back in the URL — a signed-in
 * session in the hash, or an error like an expired link. supabase-js clears
 * the hash as soon as it reads it, so this module captures the result at
 * import time, before the client is ever created. Import it first.
 */

function read(source) {
  if (!source) return new URLSearchParams()
  return new URLSearchParams(source.startsWith('#') ? source.slice(1) : source)
}

const hash = read(window.location.hash)
const query = read(window.location.search.slice(1))

const pick = (name) => hash.get(name) || query.get(name) || null

/** Supabase's own wording is terse and aimed at developers. */
const FRIENDLY = {
  access_denied: 'Ye link ab kaam nahi karta. Neeche apna email daal kar naya link mangwa lijiye.',
  otp_expired: 'Ye link purana ho chuka hai. Neeche apna email daal kar naya link mangwa lijiye.',
  server_error: 'Confirm karte waqt masla aa gaya. Thori der baad dobara koshish kijiye.',
}

const rawError = pick('error_description') || pick('error')
const code = pick('error_code') || pick('error')

export const authRedirect = {
  /** 'signup', 'recovery', 'magiclink', 'invite' — or null on a normal visit. */
  type: pick('type'),
  /** A message to show the person, already in their language. */
  error: rawError ? (FRIENDLY[code] ?? rawError) : null,
  /** True when they have just confirmed their address. */
  get confirmed() {
    return this.type === 'signup' && !this.error
  },
}
