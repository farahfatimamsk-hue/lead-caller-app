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
se ek stable copy jo voice scripts istemal karti hain.
