# Lead ki tafseel — JSON ka format

Har lead ki saari tafseel ab ek hi column mein hai: `leads.details`.
Purane columns (pitch, snapshot, insight, opener, warning waghera) hata diye
gaye hain — unka poora raw data aap ke PC par `master-backup/` folder mein
mehfooz hai.

## Shakal

```json
[
  {
    "title": "Pitch Line",
    "accent": true,
    "blocks": [
      { "heading": "Opener", "text": "Hi Cameron, maine dekha ke..." },
      { "heading": "Short pitch", "text": "Hum tax firms ko..." }
    ]
  },
  {
    "title": "Pain Points",
    "blocks": [
      { "heading": "Social", "items": ["Instagram nahi", "Koi blog nahi"] },
      { "heading": "Website", "text": "Booking form nahi hai." }
    ]
  }
]
```

### Qawaid

| Cheez | Matlab |
|---|---|
| `title` | Section ka naam — box ke upar mota likha aata hai |
| `blocks` | Us section ke andar ki batein |
| `heading` | Chhoti si sar-khi (CAPS mein aati hai) — chahein to chhor dein |
| `text` | Paragraph. Jaisa likha hai waisa hi chhapta hai, lines bhi |
| `items` | `text` ki jagah bullet points ki list |
| `accent` | `true` = golden premium look. **Sirf ek section par.** |

- Jitne marzi sections banayein — pitch, pain points, overview, owner remarks,
  jo bhi chahein.
- Tarteeb wahi rehti hai jo aap likhein.
- Agar ghalti se do sections par `accent: true` lag jaye, to sirf pehle wale
  par chalega.
- Accent wala section poori chaurai leta hai; baqi do columns mein aate hain
  (mobile par sab ek ke neeche ek).

## Tarteeb jo hum istemal karte hain

Renderer jo likha hai usi tarteeb mein chhapta hai, to tarteeb khud ek faisla
hai. Calling ke liye ye tarteeb tay hai:

1. **Pitch** — sab se upar, `accent: true` ke sath. Sab kuch chhota: opener
   aur ek do line ki pitch. Caller ki nazar pehle yahin parti hai.
2. **Kamzori** — ab is business mein kya kami hai, aur hum kya behtar kar
   sakte hain. Yehi asal wajah hai call karne ki.
3. **Taqat** — aakhir mein, chhota section. Jo pehle se achha chal raha hai.
   Ye aakhir mein is liye hai ke caller ko pehle masla yaad rahe, taareef
   baad mein kaam aati hai.

Score ki wajah (`score_reason`) is JSON mein **nahi** jati — wo leads ka apna
column hai aur profile par upar, score ke bilkul sath chhapti hai.

### Namoona

```json
[
  {
    "title": "Pitch",
    "accent": true,
    "blocks": [
      { "heading": "Opener", "text": "Hi Omar, maine Gulf Tax ka Instagram dekha..." },
      { "heading": "Short pitch", "text": "Aap ads chala rahe hain lekin landing par booking ka koi raasta nahi." }
    ]
  },
  {
    "title": "Kamzori",
    "blocks": [
      { "heading": "Instagram", "text": "4.1k followers aur business profile hai, ads bhi chal rahe hain — lekin bio mein koi link nahi aur DM ka jawab nahi aata. Paisa aa raha hai, lead nahi." },
      { "heading": "Website", "items": ["Booking form nahi", "Mobile par 6 second load"] }
    ]
  },
  {
    "title": "Taqat",
    "blocks": [
      { "heading": "Pehle se achha", "text": "4.6 rating, 88 reviews. Google profile mukammal hai." }
    ]
  }
]
```

**Ye matn andaze se na likhein.** Ye asli businesses hain aur asli owners ke
naam ke sath chhapta hai. Jo likha ho wo us business ke apne data se aaya ho —
uska Instagram, uski website, uske reviews. Jo maloom nahi, wo chhor dein;
khali section likhna ghalat section likhne se behtar hai.

## Kaise upload karein

Ek file banayein, jaise `my-details.json`:

```json
{
  "SD-TAX-1108": [ { "title": "Pitch Line", "accent": true, "blocks": [...] } ],
  "42": [ { "title": "Business Overview", "blocks": [...] } ]
}
```

Key ya to `lead_id` hai ya queue number.

Pehle bina likhe jaanch lein:

```
node scripts/import-details.mjs my-details.json --dry-run
```

Theek ho to:

```
node scripts/import-details.mjs my-details.json
```

Script pehle poora JSON check karti hai. Agar kahin title nahi, blocks khali
hain, ya ek se zyada `accent` hai — to kuch bhi likhe baghair bata deti hai ke
masla kahan hai.

## Backup

```
node scripts/backup-master.mjs
```

Ye `master-backup/` mein saara data utaar leti hai (leads, responses,
assignments, user_roles) — timestamp ke sath, aur `leads-master.json` ke naam
se ek stable copy.
