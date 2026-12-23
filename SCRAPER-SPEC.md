# Scraper spec — data kis shakal mein chahiye

Ye file aap ke scraping agent ke liye hai. Neeche ka **English block seedha
agent ko de dein**; uske upar ka hissa aap ke liye hai.

Do cheezein yaad rahein:

- **Agent `leads_master` ke liye data banata hai, calling list ke liye nahi.**
  Jo bhi nikle wo master mein jata hai aur wahin rehta hai. Calling list par
  aap khud filter laga kar bhejte hain.
- **Jo column spec mein nahi hai wo zaya nahi hota** — wo `extra` mein chala
  jata hai, apne naam ke sath. Is liye agent ko kuch bhi phenkna nahi.

---

## 1. Columns jo agent ko bharne hain

| Column | Zaroori? | Kya |
|---|---|---|
| `lead_id` | **Haan** | Har business ki apni stable ID |
| `business_name` | **Haan** | Business ka naam |
| `country` | Haan (filter isi par) | Mulk ka poora naam |
| `city` | | Shehar |
| `source` | | Ye batch kahan se aaya |
| `website` | | |
| `phone` | | |
| `email` | | |
| `rating` | | Google rating, ek decimal |
| `reviews_count` | | |
| `image_url` | | Business ki tasveer |
| `owner_name` | | Malik ka naam |
| `owner_role` | | Uska role, jaisa mila — free text |
| `score` | Haan | 0 se 10 |
| `score_reason` | Haan | **Ek line** — ye score kyun |
| `tier` | | `HOT` / `WARM` / `COLD` |
| `division` | | `F_REJECT` likha ho to queue mein nahi jayegi |
| `warning` | | `HOLD` ho to queue mein nahi jayegi |
| `socials` | | 6 platforms ka object |
| `details` | | Pitch / Kamzori / Taqat — `DETAILS-FORMAT.md` dekhein |
| `extra` | | Baqi sab kuch |

### Jo agent ko **nahi** bhejna

`id`, `owner_title`, `callable`, `queue_no`, `released`, `master_id`,
`imported_at`, `updated_at` — ye sab app khud banati hai.

Khaas kar **`owner_title` khud bante hai** `owner_role` se. Agent sirf
`owner_role` de (jaisa mila waisa), app usay `owner` / `founder` / `partner` /
`ceo` / `director` / `manager` / `practitioner` / `other` / `unknown` mein
daal degi. Agent ko khud ye bucket nahi chunna.

---

## 2. Teen rules jo sab se zyada ahem hain

**1 — `country` ki spelling har dafa bilkul ek jaisi ho.**

Filter exact match karta hai. `UAE`, `U.A.E.` aur `United Arab Emirates` teen
alag mulk ban jayenge, aur aap ka filter teenon mein se sirf ek pakrega. Ek
list tay kar lein aur agent us se hat kar kuch na likhe.

**2 — `lead_id` kabhi na badle.**

Agli dafa wohi business dobara scrape ho to wohi `lead_id` aaye. Agar har
scrape par naya ID banta raha to master mein ek hi business ki das copies ban
jayengi, aur jo call ho chuka wo dobara call hoga.

**3 — Jo maloom nahi wo khali chhorein, andaza na lagayein.**

Ye asli businesses hain aur asli owners ke naam ke sath call hoti hai. Ghalat
`owner_name` ya mana-gharat `score_reason` caller ko call ke beech mein
nangaa kar deta hai. Khali khana is se behtar hai.

---

## 3. Agent ko dene wala block

Yahan se neeche ka sab kuch copy kar ke apne scraping agent ko de dein.

````text
OUTPUT CONTRACT — lead scraping

Produce ONE file: either CSV (header row) or JSON (array of objects).
One row/object per business. Field names exactly as written below,
lowercase, snake_case.

=== REQUIRED FIELDS ===

lead_id         Stable unique id for this business. MUST be identical every
                time this same business is scraped again. Build it from
                something that does not change, e.g.
                "<COUNTRY>-<CITY>-<GOOGLE_PLACE_ID>" or a hash of the Google
                place id. NEVER use a row number, a timestamp, or anything
                that changes between runs.
business_name   The trading name. No marketing suffixes you added yourself.
country         Full country name, spelled IDENTICALLY every run. Use exactly
                one of the names on the project's country list. Filters match
                this string exactly, so "UAE" and "United Arab Emirates"
                become two separate countries and break filtering.
score           Integer 0-10. How worth calling this lead is.
score_reason    ONE line, max ~120 characters, plain statement of why the
                score is what it is. Must cite something observed, e.g.
                "runs Meta ads but no booking link anywhere". Never generic
                ("good lead", "high potential"). Never invented.

=== OPTIONAL FIELDS (leave blank if not found) ===

city            City or town.
source          Label for this batch, e.g. "uae-dec-2026".
website         Full URL or bare domain. Either is fine.
phone           As published, including country code. Do not reformat.
email           Only a real published address. Never guessed from a pattern.
rating          Google rating. ONE decimal place, 0.0-9.9. Not "4.65".
reviews_count   Integer.
image_url       Direct link to the business photo.
owner_name      Real person's name ONLY if actually found and attributable.
                If the source says "owner unverified", say so in owner_role
                rather than dropping it.
owner_role      The person's role AS PUBLISHED, free text. Examples:
                "Founder & CEO", "Managing Partner",
                "(IRS point of contact, owner unverified)".
                Do NOT normalise this. The app derives a filterable title
                from it by itself.
tier            Exactly one of: HOT, WARM, COLD.
division        Put "F_REJECT" here if this lead must never be called.
warning         Put a note containing "HOLD" if it must not be called yet.
                Either of these excludes it from the calling queue
                automatically.

=== socials ===

Six platforms, no others: instagram, facebook, whatsapp, tiktok, snapchat,
google.

In JSON, one object:
  "socials": { "instagram": "https://instagram.com/acme", "facebook": null }

In CSV, one column per platform, named for the platform:
  instagram,facebook,whatsapp,tiktok,snapchat,google

Rules:
  - Include a platform ONLY if you actually found that business on it.
  - A full URL is best. A bare "@handle" is accepted and expanded.
  - whatsapp may be a phone number in international form.
  - google is the Google Business / Maps profile link.
  - NEVER guess a handle from the business name. An absent profile is
    valuable information on its own -- the app shows it greyed out and the
    caller uses that as the reason to call.

=== details ===

The written brief, as JSON. Order is fixed and meaningful:

  1. "Pitch"    - accent: true. Opener + short pitch. Keep it short.
  2. "Kamzori"  - what is weak now, and what could be improved.
  3. "Taqat"    - what is already working. Last, and small.

  [
    { "title": "Pitch", "accent": true,
      "blocks": [ { "heading": "Opener", "text": "..." } ] },
    { "title": "Kamzori",
      "blocks": [ { "heading": "Instagram", "text": "..." },
                  { "heading": "Website", "items": ["...", "..."] } ] },
    { "title": "Taqat",
      "blocks": [ { "heading": "Pehle se achha", "text": "..." } ] }
  ]

Exactly one section may carry "accent": true, and it must be the Pitch.
Every statement must come from something observed about THAT business --
its own Instagram, its own site, its own reviews. If you did not observe
it, leave it out. Do not estimate, do not pad, do not write a section just
to fill the shape. An empty section is better than an invented one.

In CSV, put the whole array in one "details" column as a JSON string.

=== extra ===

ANY other field you collected goes here. Nothing is discarded.

Preferred, in JSON:
  "extra": { "followers": "4100", "runs_ads": "yes", "employees": "12" }

Also accepted, in CSV, either of:
  - one extra column per field, named for the field (followers, runs_ads...)
    -- anything not listed above is swept into extra automatically
  - a single "extra" column holding "key=value|key=value|..."

Rules:
  - Keys: lowercase snake_case, stable between runs. Call it "followers"
    every time, not "follower_count" one run and "followers" the next.
  - Values: plain scalars (text or number). No nested objects.
  - Do not put a field here that already has its own column above.

=== BEFORE YOU HAND OVER, CHECK ===

  [ ] Every row has lead_id, business_name, country, score, score_reason
  [ ] No lead_id appears twice in the file
  [ ] Re-running on the same business reproduces the same lead_id
  [ ] country is spelled identically in every row
  [ ] score is an integer 0-10; rating has at most one decimal
  [ ] No owner_name, email, or social handle that you did not actually find
  [ ] Every score_reason names something real and specific
  [ ] extra keys are snake_case and match the names used in earlier batches
  [ ] CSV: every row has the same number of fields as the header
````

---

## 4. Jo caller ko nazar aata hai

Master mein sab kuch jata hai, lekin profile screen par sirf ye chhapta hai.
Agent ki mehnat sab se zyada inhi par honi chahiye:

| Screen par | Kahan se |
|---|---|
| Tasveer | `image_url` |
| Naam | `business_name` |
| Jagah | `city` + `country` |
| Malik | `owner_name` + `owner_role` |
| Phone, email, website | wohi columns |
| Rating | `rating` + `reviews_count` |
| Score aur uski wajah | `score` + `score_reason` |
| HOT / WARM / COLD | `tier` |
| 6 social icons | `socials` |
| Pitch / Kamzori / Taqat | `details` |

`extra` abhi profile par nahi chhapta — wo master mein mehfooz rehta hai aur
us par filter lagaya ja sakta hai. Kabhi koi field waqai caller ke kaam ki
nikle to usay apna column de kar screen par laya ja sakta hai.

---

## 5. File aane ke baad

```powershell
node scripts/import-master.mjs leads.json --country "United Arab Emirates" --source uae-dec-2026 --dry-run
```

`--dry-run` kuch likhta nahi. Wo batata hai kitni rows theek hain, kaun si
chhooti aur kyun, kaun se `extra` fields mile, aur pehli row store hone ke
baad kaisi dikhegi. Theek lage to `--dry-run` hata kar dobara chalayein.

`--country` aur `--source` sirf un rows par lagte hain jin mein ye khali hon,
to file ke apne values hamesha jeette hain.

Import ke baad kuch bhi calling list par nahi jata. Wo aap **Admin → Leads**
se filter laga kar bhejte hain.
