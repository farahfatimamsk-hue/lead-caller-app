# Handoff — Lead Profile Calling App

Ye document ek nayi session ke liye hai jo ye kaam aage barhaye. Neeche wo sab
hai jo samajhne ke liye zaroori hai: kya bana hua hai, kahan ruka hai, aage kya
karna hai, aur kin cheezon mein phansne ka khatra hai.

---

## 0. Sab se pehle — do baatein

**Zabaan.** User Roman Urdu / Urdu-English mix mein baat karta hai. **Jawab bhi
usi mein dein.** Technical lafz (RLS, build, commit) English mein theek hain.

**DB saaf hai.** Pehle 114 responses aur 16 schedules par `note = 'DEMO row'`
likha hua tha — wo dashboard ke charts dikhane ke liye daale gaye the. **Ab
delete ho chuke hain.** Baqi: `responses` 0, `schedules` 1 (asli, user ki
testing se), `leads` 315.

Deleted rows ki backup yahan hai, agar kabhi wapas chahiye hon:
`C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\master-backup\demo-rows-backup.json`

Dashboard abhi sab zero dikhayega — ye theek hai, abhi koi asli call nahi hui.
Aage agar kabhi demo rows daalein, unhen bhi `note = 'DEMO row'` hi rakhein
taake isi tarah saaf ho sakein:

```sql
delete from public.responses where note = 'DEMO row';
delete from public.schedules where note = 'DEMO row';
```

---

## 1. Ye app hai kya

Ek outreach team ke liye calling app. Team ke members ko leads ki list milti hai,
wo call karte hain, natija record karte hain. Admin leads approve karta hai,
accounts banata hai, aur kaam ka report dekhta hai.

- **Stack**: React 19 + Vite 8 + Tailwind CSS v4 + Supabase (Postgres, Auth, RLS,
  Storage, Edge Functions)
- **Koi apna backend nahi** — browser seedha Supabase se baat karta hai, anon key
  aur RLS ke zariye. User ne saaf kaha tha ke wo paid backend deploy nahi karna
  chahte.
- **Repo**: `https://github.com/farahfatimamsk-hue/lead-caller-app` — **ye PUBLIC
  hai**, is liye koi secret kabhi commit na karein.
- Data: San Diego ke 315 tax/accounting businesses.

### Teen roles

| Role | Kya kar sakta hai |
|---|---|
| `caller` | Sirf apni queue range ki leads, apne responses |
| `manager` | Sab leads, sab schedules, files laga sakta hai |
| `admin` | Manager ka sab kuch + accounts banana, leads approve karna |

Signup band hai. Admin hi account banata hai (Edge Function `admin-users` se).

---

## 2. User ki security sharten (ye hamesha laagu hain)

User ne ye khud likhi theen. Inhen torna nahi:

- Keys sirf `.env` mein, code mein hardcode bilkul nahi. **Service role key
  frontend mein kabhi nahi** — sirf anon key + RLS.
- App public open nahi hogi — login lazmi hai, kyunke owners ke naam aur phone
  numbers hain. Client-side password wala shortcut nahi chalega.
- `F_REJECT` aur warning/HOLD wali leads queue mein na ayen.
- RLS ON rahe: team member sirf apni assigned leads aur apne responses dekhe,
  admin sab.
- Koi email/DM/WhatsApp khud se kisi lead ko nahi jati. Sirf insan ki manzoori
  se outreach.
- Deploy user ki manzoori ke baad.

**Schedule wali email** sirf team ke apne inbox (`NOTIFY_EMAIL`) par jati hai,
kisi lead ko nahi. Ye hadd `notify-schedule/index.ts` ke comment mein, email ke
footer mein aur `DEPLOY.md` mein likhi hui hai — qaim rakhein.

---

## 3. Abhi theek kahan ruka hai

**Code push ho chuka hai.** Branch `main` origin ke sath sync hai, working tree
saaf. Secret scan saaf tha (`dist` mein `service_role`, `DATABASE_URL`,
`postgresql://`, `RESEND_API_KEY` koi nahi; bundle mein jo key jati hai wo
`sb_publishable_...` hai).

**Hosting ka faisla ho gaya: Netlify.** Is liye:

- `.github/workflows/deploy.yml` hata diya gaya — warna har push purana Pages
  site dobara deploy karta.
- Purana page `https://farahfatimamsk-hue.github.io/lead-caller-app/`
  unpublish ho chuka hai (ab 404). Zaroorat pare to repo Settings → Pages se
  dobara on ho sakta hai.
- `netlify.toml` jaisa tha wesa hai — CSP, HSTS, `frame-ancestors none` usi
  mein hain. Yehi wajah thi ke Pages ke bajaye Netlify chuna gaya: Pages
  custom security headers nahi de sakta.
- `vite.config.js` ka `base` default `/` hai, aur Netlify `VITE_BASE_PATH`
  set nahi karti — to wahan apne aap theek banta hai. **Windows par
  `VITE_BASE_PATH=/ npm run build` na chalayein**: Git Bash us `/` ko
  `C:/Program Files/Git` bana deta hai aur assets ka path kharab ho jata hai.
  Local build ke liye sirf `npm run build`.

**Demo data hat chuka hai.** 114 responses + 16 schedules delete ho gaye.
Ab `responses` 0, `schedules` 1 (asli), `leads` 315. Deleted rows ki backup:
`..\master-backup\demo-rows-backup.json`.

**Ab jo baqi hai wo sirf user ke apne accounts par hai** — Netlify par site
banana aur Supabase ke qadam. Tafseel neeche section 4 mein.

---

## 4. Jo kaam baqi hai

### Publish se pehle — ye sab ho chuka hai

1. ~~Hosting tay karna~~ → **Netlify**.
2. ~~Demo data hatana~~ → 130 rows delete.
3. ~~`npm run build` + `dist/` par secret scan~~ → saaf.
4. ~~Push~~ → `main` origin ke sath sync.

### Edge functions — deploy ho chuke hain

`admin-users` aur `notify-schedule` dono **ACTIVE** hain (`verify_jwt: true`),
project link ho chuka hai. Smoke test: bina `Authorization` header ke dono 401
dete hain, aur ajnabi origin se preflight par jawab mein `ALLOWED_ORIGINS` wala
origin aata hai, caller ka nahi.

CLI v3 hosted project par har change ki tasdeeq maangta hai aur agent run mein
khud nahi pooch sakta — `--yes` lagana parta hai (`supabase secrets set ... --yes`,
`supabase functions deploy ... --yes`). User ki ijazat pehle le lein.

`supabase issues --remote` project ka security/health scan chala deta hai. Kaam
ki cheez hai, chala kar dekh lein.

### Function grants — anon se band

`lock_down_function_grants.sql` apply ho chuki hai. 13 SECURITY DEFINER
functions ab `anon` se callable nahi; `authenticated` aur `service_role` ke paas
barqarar hain. `supabase issues` mein "Public Can Execute SECURITY DEFINER
Function" 13 se 1 par aa gaya.

**Yahan ek phanda hai**: sirf `revoke ... from anon` likhna bekaar hai. Nayi
function PUBLIC ko bhi EXECUTE deti hai, aur PUBLIC mein anon shamil hai.
`roles_and_approval.sql:261` mein `team_progress()` ka revoke isi wajah se
kaam nahi kar raha tha. Hamesha `from public, anon` likhein — jaise
`batch_release.sql` mein pehle se hai.

`handle_new_user()` jaan bujh kar chhori hai: wo `trigger` return karti hai, to
Postgres usay seedha call karne hi nahi deta, aur `auth.users` wale trigger ko
usay chalana hota hai.

### Jo sirf user khud kar sakta hai

1. **Authentication → Email**: "Allow new users to sign up" **OFF** karein.
   (Signup UI se hat chuka hai, lekin Supabase par abhi khula hai. Ye sab se
   zaroori baqi qadam hai.)
2. **Authentication → Passwords**: "Leaked password protection" **ON** karein —
   `supabase issues` ise warning ke taur par uthata hai.
3. **Netlify par site banayein**, phir uska URL le kar:
   - `ALLOWED_ORIGINS` mein wo URL add karein (abhi sirf
     `http://localhost:5173` set hai)
   - `APP_URL` set karein
4. **Email ke secrets** (marzi ki baat): `RESEND_API_KEY`, `NOTIFY_EMAIL`,
   `NOTIFY_FROM`. Bina inke `notify-schedule` chup-chaap kuch nahi karti —
   schedule phir bhi save hota hai aur app mein dikhta hai.
5. **Khali `voice-briefs` bucket delete karein** — khali hai, policies hat chuki
   hain, lekin bucket khud rah gaya. SQL se nahi hota, Storage API chahiye.
6. **`qa-caller@…` wala test account delete karein** — purane session ka tha.
7. **DB password rotate karein** — wo chat history mein aa chuka hai.

### Purana adhoora kaam

`gmaps-tool/` mein 58 grid scraping combinations rukay hue hain
(`bash run_sandiego_grid.sh`). Ye app se alag cheez hai.

---

## 5. Database — abhi kya haalat hai

Project ref: `ltkapomikjhrhpfmcjvq`

```
leads:      315 total, 250 callable, 100 released, 287 images, 315 with details
responses:  114  (sab ke sab DEMO — hatana hai)
schedules:  17   (16 DEMO + 1 asli)
```

Tables: `admin_stats` (view), `app_settings`, `assignments`, `bootstrap_admins`,
`lead_files`, `leads`, `responses`, `schedules`, `user_roles`, `user_state`

`leads` ke columns:
```
id, profile_no, lead_id, queue_no, callable, business_name, city, tier, score,
owner_name, owner_role, phone, email, website, rating, reviews_count,
created_at, released, image_url, released_at, released_by, details
```

Buckets: `lead-files` (private, 25 MB), `voice-briefs` (khali, delete hona hai)

### Accounts

| Email | Role |
|---|---|
| `msk@gmail.com` | admin — user ka apna |
| `qa-caller@…supabase.co` | admin — test, delete hona hai |
| `sumairmalikmalik900@gmail.com` | caller |
| `paul@nextclickitsolutions.com.au` | caller |

Passwords `.env` mein hain (`ADMIN_EMAIL` / `ADMIN_PASSWORD`). `.env` gitignored
hai — ise kabhi commit ya chat mein paste na karein.

---

## 6. Code kahan kya hai

### Leads ki details — ek hi JSON column

User ne saaf kaha tha ke har section ke liye alag column nahi chahiye. Ab
`leads.details` ek `jsonb` array hai:

```json
[
  { "title": "Pitch Line", "accent": true,
    "blocks": [ { "heading": "Opener", "text": "…" } ] },
  { "title": "Pain Points",
    "blocks": [ { "heading": "Key insight", "text": "…" } ] }
]
```

- Jo likha hai **wese ka wesa chhapta hai**.
- `accent: true` us section ko golden premium style deta hai. **Sirf ek section**
  — `LeadDetails.jsx` mein `accentTaken` latch hai jo pehle ke baad baqi sab ka
  accent nazarandaz kar deta hai.
- Poora format `DETAILS-FORMAT.md` mein likha hai.

`LeadDetails.jsx` **CSS columns** use karta hai, grid nahi. Wajah: grid mein har
row apne sab se lambe card jitni oonchi hoti hai, to chhote card ke neeche hole
ban jata tha. Accent section ko `column-span: all` milta hai, is liye wo poori
chaurai leta hai **aur apni tarteeb mein hi rehta hai**.

### Caller ↔ Admin ka loop

- `ScheduleModal.jsx` — caller lead ke andar se schedule banata hai
  (reminder / call again / plan / meeting / other), date+time picker, note.
  Mobile par bottom-sheet.
- `LeadWorkPanel.jsx` — lead ke andar baayen panel: khule schedules, aur admin
  ki bheji files (signed URL se download).
- `SchedulesView.jsx` — admin ki list, filters, file upload, "Ho gaya" / rad.
- `src/lib/schedules.js` — in sab ka data layer + `exportCalledLeads()`.

### Admin dashboard

- `Dashboard.jsx` — 5 KPI cards, range chips (7/14/30 din), 4 panels.
  **Dhyan**: `AdminView.jsx` mein `CallReport` ke naam se import hota hai,
  kyunke wahan pehle se ek local `Dashboard` function mojood hai.
- `Charts.jsx` — `TrendChart`, `DonutChart`, `FunnelBars`, `useCountUp`.
  Colours validator se chuni gayi hain (dataviz skill), andaze se nahi.
  `TrendChart` apna container `ResizeObserver` se naapta hai aur 1 SVG unit =
  1 CSS px par draw karta hai — warna SVG ke andar ke labels 6px ke ho jate hain.
  Saare labels ek HTML layer mein hain, SVG mein nahi.
- `supabase/kpis.sql` — `call_kpis(days)` RPC, `can_manage()` ke peeche.
  Browser kabhi response rows nahi kheenchta.

### Sidebar drawer

`Sidebar.jsx` + `App.jsx` ka `Shell`:

- Toggle (`«` / `»`) se 80px ka icon rail ban jata hai.
- Rail par 600ms hover karne se poora drawer khul jata hai — **page ke upar**,
  use dhakelta nahi.
- Pin on ho to khula rehta hai. Choice `localStorage` mein (`sidebar-pinned`).
- `lg` se neeche kuch nahi badla — wohi ☰ Menu wala off-canvas drawer.

**Yahan ek phande ka dhyan rakhein**: rail par `aside` `fixed` ho jata hai, to wo
grid flow se nikal jata hai aur `main` pehle (80px) column mein chala jata hai —
poora page ek-ek lafz par wrap hone lagta hai. Is liye `main` par
`lg:col-start-2` saaf likha hua hai. Hataein mat.

---

## 7. Phande — jin mein pehle phansa ja chuka hai

Ye sab tajurbe se nikle hain. Parh lein, waqt bachega:

1. **`responses.action` ki value `'skip'` hai, `'skipped'` nahi.** CHECK
   constraint sirf `'done'` aur `'skip'` manta hai. Ye bug `team_progress()` aur
   `admin_stats` dono mein mojood tha — Skip ka column hamesha 0 dikhata tha.
   Theek ho chuka, lekin naya SQL likhte waqt dhyan rakhein.
   (`call_kpis` ke JSON **keys** `skipped` hain — sirf compare ki jane wali value
   `'skip'` hai. Dono ko blanket replace na karein.)

2. **React hooks sab early returns se upar.** `App.jsx` mein ek `useEffect`
   galti se `if (!user) return <Login/>` ke neeche chala gaya tha — poora page
   blank ho gaya tha. Naya hook add karein to line number check kar lein.

3. **Postgres permissive policies ko OR karta hai.** Purani policy reh jaye to
   nayi policy ke bawajood access khul jata hai. Policy badalte waqt purani
   pehle drop karein.

4. **Jis UPDATE ke liye policy na ho wo khamoshi se 0 rows chhuta hai** — error
   nahi aata. Isi liye test karna zaroori hai.

5. **Supabase SQL se storage objects/buckets delete nahi karne deta**
   (`storage.protect_delete()`). Storage API use karein.

6. **DB connection**: pooler ka host chahiye —
   `aws-0-ap-northeast-1.pooler.supabase.com:5432`. Seedha `db.<ref>.supabase.co`
   sirf IPv6 par hai, yahan se nahi milta. `.env` ka `DATABASE_URL` sahi hai.

7. **Details rebuild karne ke liye purane research columns chahiye**, jo table
   mein ab nahi hain. Backup se padhna hota hai:
   ```
   node scripts/migrate-details.mjs --from ../master-backup/leads-master.json
   ```
   `leads-master.json` wohi research wali copy hai. `backup-master.mjs` ab
   `leads-latest.json` likhti hai taake master dobara overwrite na ho.
   **`migrate-details.mjs` poore `leads.details` ko dobara likh deti hai** — agar
   user ne apne haath se koi section likh rakha ho to wo mit jayega. Chalane se
   pehle poochein.

8. **Vite type-check nahi karta.** Build pass hone ka matlab ye nahi ke runtime
   par chalega — ek dafa hataya hua variable build mein pakra nahi gaya tha.
   Browser mein khol kar dekhein.

---

## 8. Chalana aur testing

```powershell
cd "C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\lead-caller-app"
npm run dev
```

`http://localhost:5173` — `.env` ke `ADMIN_EMAIL` / `ADMIN_PASSWORD` se login.

Browser pane se dekhne ke liye `preview_start` with `{name: "lead-caller"}`.
Drawer `lg` (1024px+) ka feature hai — mobile viewport par nazar nahi aayega.

Master data user ke PC par hai, repo mein nahi:
`C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\master-backup\`

---

## 9. Jo cheezen jaan bujh kar nikaali gayi hain

Inhen wapas na laayein jab tak user khud na kahe:

- **Voice briefs ka poora system** — app, DB columns, storage, scripts, sab hat
  chuka. User ne kaha: "mujhy nai chahye filhal isko pura hi delete krdo … my
  voices upload nai kr skta".
- **Self-signup** — ab sirf admin account banata hai.
- **11 purane stat tiles** admin par — inki jagah ab KPI dashboard hai.

---

## 10. Ek sawal ka jawab jo poocha ja chuka hai

User ne poocha tha ke kya admin ko alag app mein rakhna chahiye taake koi admin
URL access na kar sake. **Jawab: nahi, ek hi app theek hai.**

Pehra URL par nahi, database par hai. Dono apps wohi anon key aur wohi RLS
policies use karti hain — caller admin URL khol bhi le to har query khali wapas
aati hai. URL chhupana "security by obscurity" hai, control nahi.

Ye test kar ke dekha gaya tha: caller ko `export_called_leads()` khali deta hai,
`team_progress()` khali, approve nahi kar sakta, doosre ka schedule nahi dekh
sakta, band account ko kuch nahi milta.

Agar user ek izafi parat chahe to sahi tareeqa alag app nahi — **Netlify par
admin route par password ya IP allowlist** hai, RLS ke upar, uski jagah nahi.
