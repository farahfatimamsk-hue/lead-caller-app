# Lead Profile Calling App

Calling/outreach team ke liye. Ek waqt mein ek profile, voice brief, done/skip
feedback — sab Supabase mein save hota hai.

**Stack:** React + Vite + Tailwind CSS v4 · Supabase (PostgreSQL + Auth + RLS) ·
Cloudflare Pages. Sab free tier.

---

## 1. Setup (pehli dafa)

```powershell
npm install
```

`.env.example` ko copy kar ke `.env` banayein aur values daalein:

| Variable | Kahan se milega | Browser mein jata hai? |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API | Haan (safe) |
| `VITE_SUPABASE_ANON_KEY` | Wahin, publishable/anon key | Haan (RLS protect karta hai) |
| `DATABASE_URL` | Project Settings → Database → Connection string → **Session pooler** | **Nahi** — sirf import script ke liye |

`DATABASE_URL` par `VITE_` prefix **jaan bujh kar nahi** lagaya. Vite sirf
`VITE_` wale variables bundle mein daalta hai, is liye database password kabhi
browser tak nahi pohanchta.

`.env` gitignored hai. Usay kabhi commit na karein.

---

## 2. Database banayein

`supabase/schema.sql` ko Supabase Dashboard → **SQL Editor** mein paste kar ke
run karein. Ye banata hai:

- `leads` — saare profile columns + `queue_no`, `callable`, `voice_audio_url`
- `responses` — har call ka nateeja
- `assignments` — kis caller ko queue ka kaunsa hissa mila
- `user_roles` — admin ya caller
- `user_state` — caller kahan tak pohancha (refresh par wahin wapas)
- RLS policies + `admin_stats` view

Ya seedha:

```powershell
node scripts/apply-schema.mjs
```

---

## 3. Data import karein

```powershell
node scripts/import-csv.mjs "data/profiles.csv"
```

Script kya karti hai:

- `lead_id` unique hai. Agar koi lead pehle se database mein hai to **ruk jati
  hai aur kuch bhi nahi likhti**. Update karna ho to `--upsert` lagayein.
- `F_REJECT` aur `HOLD` warning wali leads import to hoti hain lekin
  `callable = false` ke sath — **queue mein kabhi nahi aatin**.
- `queue_no` sirf callable leads ko milta hai, 1 se shuru, koi gap nahi.
- Sab kuch ek transaction mein — beech mein fail ho to kuch nahi likhta.

Pehle check karna ho to: `--dry-run` lagayein.

### Agar direct database connection na chale

Naye Supabase projects par `db.<ref>.supabase.co` aksar resolve nahi hota. Do
raaste hain — dono se bilkul wohi data jata hai, kyunke `queue_no` aur
`callable` ka hisaab usi ek script mein hota hai.

**Raasta A — tayyar CSV upload karein (sab se asaan):**

```powershell
node scripts/import-csv.mjs "data/profiles.csv" --csv supabase/leads_prepared.csv
```

Phir Supabase → **Table Editor** → `leads` table → **Import data from CSV** →
file upload karein. Columns pehle se match karte hain.

**Raasta B — seed SQL paste karein:**

```powershell
node scripts/import-csv.mjs "data/profiles.csv" --sql supabase/seed_leads.sql
```

Phir `supabase/seed_leads.sql` ko SQL editor mein paste kar ke run karein.
(Ye file ~432 KB hai, paste karne mein browser thora slow ho sakta hai.)

**Raasta C — pooler string** (behtareen, baad ke imports ke liye): Supabase →
Project Settings → Database → Connection string → **Session pooler**. Us string
ko `.env` ke `DATABASE_URL` mein daal dein, phir upar wali normal command chal
jayegi. Dashboard par ye upar wale sabz **Connect** button mein bhi milti hai.

Is project ke liye wo string pehle se `.env` mein set hai:

```
postgresql://postgres.<project-ref>:<password>@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres
```

Note karne wali baat: direct host `db.<ref>.supabase.co` **IPv6-only** hai. Agar
aap ka internet IPv6 support na kare (Pakistan mein aam baat hai) to wo kabhi
connect nahi hoga — pooler hi istemal karein.

---

## 4. Apna admin account banayein

`supabase/bootstrap_admin.sql` ek `bootstrap_admins` table banati hai. Jo email
us mein darj ho, wo **signup karte hi khud admin ban jata hai** aur usay apni
queue slice mil jati hai. Is tarah "pehla admin kaun banega" wala murghi-anday
ka masla hal ho jata hai.

Email darj karne ke liye (SQL editor mein):

```sql
insert into public.bootstrap_admins (email, queue_start, queue_end)
values ('you@company.com', 1, 250)
on conflict (email) do update
set queue_start = excluded.queue_start, queue_end = excluded.queue_end;
```

Phir app par **Create one** se account bana lein — bas, aap admin hain.

### Email confirmation

Project par email confirmation ON hai, is liye naya account confirm hue baghair
sign in nahi kar sakta. Agar confirmation email na aaye:

```powershell
node scripts/make-admin.mjs you@company.com --confirm --queue 1-250
```

Ye script maujooda account ko confirm karti hai, admin banati hai, aur queue
slice deti hai. Team member ke liye:

```powershell
node scripts/make-admin.mjs teammate@company.com --caller --confirm --queue 126-250
```

Jab tak kisi user ko assignment nahi milti, usay **ek bhi lead nazar nahi
aati**. Yehi wo safeguard hai jo do logon ko ek hi business par call karne se
rokta hai.

---

## 5. Local chalayein

```powershell
npm run dev
```

http://localhost:5173 par khulega.

---

## 6. Cloudflare Pages par deploy

Pehle code GitHub par push karein (`.env` push nahi hoga, gitignored hai).

Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git:

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | 20 ya upar |

**Environment variables** (Settings → Environment variables, Production aur
Preview dono mein):

```
VITE_SUPABASE_URL      = https://your-ref.supabase.co
VITE_SUPABASE_ANON_KEY = sb_publishable_...
```

`DATABASE_URL` Cloudflare par **mat** daalein — wo sirf aap ki machine par
import ke liye hai.

Deploy ke baad Supabase → Authentication → URL Configuration mein apna
Cloudflare URL "Site URL" aur "Redirect URLs" mein add karein.

---

## 7. App kaise chalti hai

| Button | Kya karta hai |
|---|---|
| **Current Profile** | Abhi wali profile |
| **All Profiles** | Saari profiles cards mein, done/skip/pending filter ke sath |
| **Voice Brief** | `voice_script` ko English voice mein bolta hai (browser speechSynthesis). Dobara click par ruk jata hai |
| **Done + Feedback** | Popup → outcome + note → save → **agli profile** |
| **Skip + Reason** | Popup → reason + note → save → **agli profile** |
| **Previous / Next** | Queue mein aage peechay |
| **Go to profile** | Number (jaise `47`) ya lead id (`SD-TAX-1139`) daal kar koi bhi profile kholein |

Progress bar sidebar mein. Refresh karne par banda **wahin wapas aata hai**
jahan chhoda tha (`user_state` table).

### ElevenLabs audio (baad mein)

`leads.voice_audio_url` column already maujood hai. Jab audio files ban jayein,
us column mein URL daal dein — profile par audio player khud aa jayega aur
browser voice ki jagah wo chalega.

---

## 8. Security

- App **bina login ke bilkul nahi khulti**. Koi client-side password shortcut
  nahi — Supabase Auth asli session deta hai.
- Har table par Row Level Security ON hai. Caller sirf apni assigned range ki
  leads aur apne responses dekh sakta hai. Admin sab dekh sakta hai.
- Browser mein sirf anon (publishable) key jati hai. Service role key kabhi
  frontend mein nahi.
- `F_REJECT` aur `HOLD` leads queue mein nahi aatin.
- `index.html` mein `noindex, nofollow` — search engines list nahi karenge.

**Zaroori:** database password agar kabhi chat, email ya screenshot mein chala
jaye to Supabase → Settings → Database se **rotate kar dein**.

---

## 9. Project structure

```
lead-caller-app/
  scripts/
    apply-schema.mjs     schema database par lagata hai
    import-csv.mjs       CSV -> leads table (--csv / --sql modes bhi)
    make-admin.mjs       account ko confirm + admin + queue slice
  supabase/
    schema.sql           tables + RLS policies (SQL editor mein paste karne ke liye)
    bootstrap_admin.sql  pehla admin banane ka intezaam
    leads_prepared.csv   Table Editor se upload karne ke liye tayyar CSV
    seed_leads.sql       wohi data SQL ki shakal mein
  src/
    lib/
      supabase.js        client (sirf anon key)
      AuthContext.jsx    login session + role
      data.js            saari database queries
    components/
      Sidebar.jsx        purple gradient nav + search + progress
      ProfileView.jsx    hero card + snapshot/pitch/opener/voice sections
      AllProfiles.jsx    grid view + filters
      ActionModals.jsx   done aur skip popups
      AdminView.jsx      stats + CSV export
      Badges.jsx         HOT crown/flame, WARM golden, avatar
      Login.jsx          sign in / sign up
    App.jsx              queue state, voice, navigation
```
