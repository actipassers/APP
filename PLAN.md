# Plano: Student Profile Maker → Blogger (Made for Non-Coders)

> Para kay IT at sa mga staff na hindi marunong mag-code.
> Salitang simple lang ang gagamitin dito — walang jargon hangga't maaari.

---

## 1. Ano ang problema ngayon?

- Gusto nating i-post sa **Blogger** ang profile ng bawat student/passer.
- Ang problema: hindi klaro **kung paano** gumawa ng post sa Blogger, at **kung kailan** ito
  gagamitin. Mukhang kailangan pang mag-code / mag-HTML ng manual.
- Resulta: natatambak ang profiles, hindi naipo-post, o isa-isang hirap gawin.

## 2. Ano ang solusyon? (ito ang gagawin ng system)

Isang **form-based na system**. Ang staff ay magta-type lang sa mga kahon — walang coding.

```
Mag-fill ng form  →  Makita agad ang live preview  →  Pindutin ang "Copy Blogger HTML"
→  Buksan ang Blogger  →  Paste  →  Publish  ✅
```

Pagkatapos ng one-time setup (tingnan ang Phase 2), puwede nang maging:

```
Mag-fill ng form  →  Preview  →  Pindutin ang "Publish sa Blogger"  ✅ (auto-post na)
```

## 3. Saan galing ang data? (tugma sa existing ninyo)

Base sa inyong **ACTI Control Center (Google Sheets)** at **ACTIAPP (Supabase)**:

| Source | Gamit |
|---|---|
| Sheet: `passers` (`full_name, program_code, email, batch, status`) | Listahan ng mga student/passer na gagawan ng profile |
| Sheet: `programs` (`NCB, CJB, CFRS, CPS…` + kulay ng bawat program) | Program dropdown + kulay ng profile card |
| Sheet: `pages` (`title, photo_url, profile_content, status, published_at`) | Dito dapat i-save ang status kung na-post na |
| Supabase: `exam_applications`, `membership_applications`, `staff` | Staff lang ang dapat makapag-edit (login sa Phase 3) |

**Privacy rule:** ang `email` at `phone` ay **hindi** automatisch na ipino-post sa Blogger.
Profile lang na may pahintulot ng student ang lalabas. Ito ang default protection natin.

## 4. Mga feature ng system

### Phase 1 — MVP (ginawa na ngayon, puwede nang gamitin)
- [x] Form para gumawa ng profile per student (walang code)
- [x] Live preview — makikita agad kung ano ang itsura sa Blogger bago mag-post
- [x] Kulay ng card ay auto-base sa program (NCB = teal, CFRS = violet, atbp.)
- [x] **Copy Blogger HTML** — isang pindot, ready nang i-paste sa Blogger
- [x] **Download HTML file** — backup / pang-paste kung ayaw mag-copy
- [x] Step-by-step na gabay sa loob mismo ng system (5 steps, Taglish)
- [x] Status ng bawat profile: `Draft` → `Ready` → `Posted` (+ ilagay ang Blogger link)
- [x] Import mula sa CSV (i-export ang `passers` sheet sa Google Sheets → i-upload dito)
- [x] Search / filter base sa program, batch, at status
- [x] Backup (JSON) — i-download ang lahat ng data at puwedeng i-restore
- [x] Gumagana kahit walang internet/server: ang data ay naka-save sa browser (localStorage)

### Phase 2 — Auto-post sa Blogger (one-time setup lang ng IT/admin)
- [x] "Publish via Blogger API" button (gumagana na ang code — kailangan lang ng token)
- [ ] One-time: kumuha ng Google access token + Blog ID (gabay nasa `docs/BLOGGER-SETUP.md`)
- [ ] Staff na lang ang pipindot ng Publish — hindi na kailangan magbukas ng Blogger editor

> ⚠️ Totoo ito: ang auto-post ay nangangailangan ng pahintulot ng Google (OAuth).
> One-time lang itong i-se-setup ng IT. Ang **copy-paste mode (Phase 1) ay puwedeng
> gamitin agad kahit wala pang setup.**

### Phase 3 — Para buong team na ang gumagamit (sunod na hakbang)
- [ ] Login para sa staff (Supabase Auth) — isa lang ang mag-a-upload, lahat makakakita
- [ ] I-save ang profiles sa Supabase table `student_profiles` (SQL ready na sa `supabase/`)
- [ ] Auto-sync mula sa Google Sheets `passers` — hindi na mag-i-import ng CSV lagi
- [ ] Photo upload sa Supabase Storage o Google Drive (public link ang kailangan ng Blogger)

### Phase 4 — Dagdag na puwede nating idagdag
- Batch publish (piliin ang maraming student → isang pindot, lahat ma-po-post)
- QR code ng passer sa profile card (gamit ang `qr_token` sa `passers` sheet)
- Auto-gawa ng announcement post sa Blogger tuwing may bagong batch
- Pili ng template (Classic / Modern / Minimal)

## 5. Sino ang gagawa ng ano?

| Tao | Gagawin |
|---|---|
| Admin / Staff (non-coder) | Mag-fill ng form, mag-check ng preview, mag-pindot ng Copy/Publish |
| IT (ikaw) | One-time setup ng Blogger token (Phase 2), backup ng data, tuturuan ang staff (15 mins) |
| Student | Magbigay ng photo + maikling bio/testimonial + pahintulot na i-post |

## 6. Ano ang kailangan ihanda bago magsimula?

1. **Blogger account + blog URL** ng school/institute (hal. `acti-official.blogspot.com`)
2. **Photo ng bawat student** na may public link (Google Drive "anyone with the link",
   o i-upload muna sa Blogger). Ang photo na nasa computer lang ay pang-preview lang —
   hindi ito makikita ng ibang tao sa internet.
3. **Pahintulot ng student** na i-post ang profile niya (isang checkbox/consent form)
4. Maikling **bio (2–3 sentences)** at **testimonial** kung meron

## 7. Order ng paggawa (roadmap)

| Hakbang | Gagawin | Oras (tantiya) |
|---|---|---|
| 1 | Subukan ang MVP dito, magbigay ng feedback sa itsura | 30 mins |
| 2 | Ihanda ang totoong listahan (Sheets `passers`) + photos | 1 araw (staff) |
| 3 | One-time Blogger API setup ni IT | 30–60 mins |
| 4 | Turuan ang staff (15-minute demo) | 15 mins |
| 5 | Phase 3: login + Supabase save (para multi-user na) | 1–2 araw na dev |

## 8. Mga tanong na kailangan sagutin sa susunod

1. Ano ang **Blogger URL** ng institute? May existing na ba, o gagawa pa lang?
2. Okay ba muna ang **copy-paste mode**, o gusto niyo agad ang **auto-post**?
3. Saan galing ang **photos** ng students — Drive folder ba, o isa-isang i-upload?
4. Ilang staff ang gagamit? (Para malaman kung kailangan na agad ang login sa Phase 3.)

---

**Bottom line:** Hindi niyo kailangan matutong mag-code. Kailangan lang ng isang lugar
kung saan magta-type ang staff, makikita ang preview, at pipindutin ang isang button.
Ang coding (HTML ng Blogger) ay ang system na ang bahala.
