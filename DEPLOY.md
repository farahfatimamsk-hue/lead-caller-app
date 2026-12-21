# Deploy — Netlify + Supabase

Koi backend server nahi hai. Website Netlify par chalti hai, data Supabase
mein rehta hai, aur accounts banane ka kaam Supabase ki apni Edge Function
karti hai. Teenon ke muft plan is app ke liye kaafi hain.

---

## 1. Supabase: self-signup band karein

Ye sab se zaroori qadam hai. Jab tak ye nahi hota, koi bhi apna account bana
sakta hai.

**Dashboard → Authentication → Sign In / Providers → Email**

- **Allow new users to sign up** — band kar dein
- **Confirm email** — band kar dein (admin khud accounts banata hai, email ki
  zaroorat nahi)

App mein signup ka koi button nahi raha, lekin ye setting asal taala hai.

---

## 2. Edge Function deploy karein

Ye function naye users banati hai. Isay `service_role` key chahiye, jo kabhi
browser mein nahi ja sakti — is liye ye Supabase par chalti hai.

### Apne terminal se (ek dafa)

```powershell
cd "C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\lead-caller-app"; npx supabase login
```

Browser khulega, allow kar dein. Phir:

```powershell
cd "C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\lead-caller-app"; npx supabase link --project-ref ltkapomikjhrhpfmcjvq
```

```powershell
cd "C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\lead-caller-app"; npx supabase functions deploy admin-users
```

### Ya dashboard se

**Dashboard → Edge Functions → Deploy a new function** → naam `admin-users`
→ `supabase/functions/admin-users/index.ts` ka poora content paste kar dein.

### Deploy ke baad

`SUPABASE_URL`, `SUPABASE_ANON_KEY` aur `SUPABASE_SERVICE_ROLE_KEY` Supabase
khud bhar deta hai — in ko haath lagane ki zaroorat nahi.

Netlify ka URL milne ke baad ye zaroor set karein, warna koi bhi website is
function ko call kar sakti hai:

**Dashboard → Edge Functions → admin-users → Secrets**

```
ALLOWED_ORIGINS = https://aapka-site.netlify.app
```

---

## 3. Netlify par deploy karein

**Add new site → Import an existing project → GitHub →** `lead-caller-app`

Build settings `netlify.toml` se khud aa jati hain. Sirf ye do cheezein
daalni hain:

**Site configuration → Environment variables**

```
VITE_SUPABASE_URL       https://ltkapomikjhrhpfmcjvq.supabase.co
VITE_SUPABASE_ANON_KEY  <aapki anon/publishable key>
```

Anon key browser mein jati hai aur ye theek hai — wo akeli bekaar hai, saara
tahaffuz database ki row level security karti hai.

`DATABASE_URL` **kabhi** Netlify mein na daalein. Wo sirf aap ke apne computer
par `scripts/` ke liye hai.

---

## 4. Supabase ko naya URL batayein

**Authentication → URL Configuration**

- **Site URL** — `https://aapka-site.netlify.app`
- **Redirect URLs** — wohi URL add kar dein

---

## 5. Pehla admin

Agar aap ka admin pehle se hai to kuch nahi karna. Naya banana ho:

```powershell
cd "C:\Users\SumairMalik\Downloads\MARKETING\Lead Gen\lead-caller-app"; node scripts/make-admin.mjs aapka@email.com --confirm --queue 1-250
```

Iske baad baqi sab accounts app ke andar **Admin → Team** se bante hain.

---

## Roles

| Role | Kya kar sakta hai |
|---|---|
| **admin** | Sab kuch — accounts banana, roles badalna, leads approve, dashboard |
| **manager** | Leads approve, dashboard dekhna. Accounts ko haath nahi laga sakta |
| **caller** | Sirf apni assign ki hui, approve shuda leads |

Kisi ka account **band** karne par uska kaam mehfooz rehta hai lekin usay
kuch nazar nahi aata.

---

## Leads ka control

Team ko sirf wo leads dikhti hain jo **approve** hui hon **aur** uski apni
range mein hon. Dono shart poori honi zaroori hain.

Approve karne ke do tareeqe — **Admin → Leads approve**:

- **Agli N leads kholein** — qatar ke hisab se agli N
- **Chun kar** — list mein se jo chahein tick karein

Approve wapas bhi liya ja sakta hai; team ko foran dikhna band ho jayega.

---

## Hifazat — kya kis cheez se mehfooz hai

- `service_role` key sirf Edge Function ke paas hai, website mein kahin nahi
- Har request par function database se khud dekhta hai ke poochne wala sach
  mein admin hai — client ki baat par bharosa nahi karta
- Aakhri admin ko delete, band ya demote nahi kiya ja sakta
- Band account kuch na dekh sakta hai, na response log kar sakta hai
- Caller na leads badal sakta hai, na apni range, na kisi aur ke naam se
  jawab log kar sakta hai
- Awaz ki files private bucket mein hain, sirf login ke baad khulti hain
- `netlify.toml` mein CSP aur baqi security headers mojood hain

---

## Schedules ki email ittila (marzi ki baat)

Jab caller kisi lead par kuch maangta hai, wo foran app mein admin ko nazar aa
jata hai — sidebar par lal badge aur Schedules tab mein. Email uske upar ek
izafi cheez hai.

**Ye email sirf aap ki apni team ke inbox mein jati hai. Lead ya prospect ko
app khud se koi email, message ya WhatsApp kabhi nahi bhejti.**

Function deploy karein:

```
npx supabase functions deploy notify-schedule
```

Phir secrets lagayein:

```
npx supabase secrets set RESEND_API_KEY=re_xxxxx
npx supabase secrets set NOTIFY_EMAIL=aapka@email.com
npx supabase secrets set NOTIFY_FROM="Lead Gen <alerts@aapkadomain.com>"
npx supabase secrets set APP_URL=https://aapki-site.netlify.app
npx supabase secrets set ALLOWED_ORIGINS=https://aapki-site.netlify.app
```

`RESEND_API_KEY` [resend.com](https://resend.com) se milti hai — free plan
mein 3,000 email mahine ke. Apna domain verify karke `NOTIFY_FROM` usi ka
rakhein.

Agar `RESEND_API_KEY` ya `NOTIFY_EMAIL` na lagayein, to function chup-chaap
kuch nahi karta — schedule phir bhi save hota hai aur app mein dikhta hai.

## Nayi tables

`details_schedules_files.sql` aur `storage_lead_files.sql` apply ho chuki hain.
Agar kabhi naye project par chalani hon, to isi tarteeb se:

1. `schema.sql`
2. `roles_and_approval.sql`
3. `details_schedules_files.sql`
4. `storage_lead_files.sql`

`remove_voice.sql` sirf purane setup ke liye thi — voice briefs ka system
hata diya gaya hai. Naye project par uski zaroorat nahi.

Lead ki tafseel ka format `DETAILS-FORMAT.md` mein hai.
