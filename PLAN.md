# Plano: ACTI Control Center — Student Profiles (sariling system, HINDI Blogger)

> Update: **Hindi na tayo gagamit ng Blogger.** Ang design ng dating Blogger page
> (mula sa PDF/code na pinadala niyo) ay dinala natin sa sarili nating system,
> naka-design sa **Control Center**.
> Simple at Taglish ang dokumentong ito para sa non-coder na IT/staff.

---

## 1. Ano ang nangyari sa lumang paraan (sa PDF)?

Sa PDF (155 pages ng Apps Script code), ganito dati ang daloy sa Blogger:

1. May Excel/Sheet list: **Name + Program** muna (Column A/B).
2. Gagawa ng Blogger page bawat student (`generateStudentHTML`), may **Page ID + URL**.
3. Pag pumasa na: i-update ang **picture** (Column C, Google Drive link), **Cert. No.** (D),
   **Final Grade** (E), at **Password** (F).
4. Ang password ay auto-generate: **unang 3 letters ng apelyido + huling 3 ng Cert. No.**
   Hal. Cruz + …123 → `Cru123`.
5. Ang page ay may dalawang tab: **Member Profile** (picture + status/since/valid until)
   at **Membership Information** (certification logo + NAME, PROGRAM, MEMBERSHIP NUMBER,
   DATE OF MEMBERSHIP, STATUS, FINAL GRADE) na **naka-lock ng password modal**
   (3 attempts, centered popup, Poppins font, teal buttons `#0d9488`).

Problema ng lumang paraan: quota ng Blogger API, maraming Page ID, manual na sync
ng Drive pictures, mahirap i-delete ang bumagsak, at walang address para sa QR.

## 2. Ang bagong daloy sa Control Center (ito ang ginawa natin)

```
[1] Upload Exam List (CSV mula sa Excel/Sheets)
      name, program, batch, result, address, cert no., grade, photo…
      → LAHAT ay gagawan ng QR agad (kahit hindi pa pumasa)
        │
[2] Markahan ang result:  ✅ Pumasa   ❌ Bumagsak   ⏳ Wala pa
        │
[3] Pindutin ang “Burahin ang mga Bumagsak”
      → mapupunta sila sa Basura (puwede pang i-restore kung nagkamali)
        │
[4] Para sa mga PUMASA: lagyan ng picture (Drive link, awtomatikong aayusin),
      Cert. No., Final Grade → password ay auto-generate (formula niyo mismo)
        │
[5] I-print / ibigay ang QR card
      → pag na-scan, bubukas ang profile page NATIN
        (kamukha ng Blogger page: Member Profile + naka-lock na Membership tab)
```

**Bakit may Address?** Kailangan niyo ito para sa QR verification — ang address ng
student ay makikita sa Membership Information tab at sa QR card. (Kung iba ang ibig
sabihin niyo dito, sabihin lang at aayusin natin.)

**Pages muna bago QR (oo, tama iyon):** bawat student ay may sariling **Page URL**
na iba-iba — `#/pages/<program>/<batch>/<pangalan>` (hal.
`#/pages/ncb/batch-154/juan-dela-cruz`). Ang **QR ay magtuturo sa page URL na iyon**,
hindi sa/random link. Lahat ng gagawan ng page ay gagawan din ng QR.
Ang profile page ay **all-teal at professional** ang design
(teal header band, teal tabs/buttons/tables, cert logo, verified badge).

**Drive (per Program → per Batch):** ang mga photo/file ay nakaayos sa Drive bilang
`ACTI Student Pages / <Program> / <Batch> / <Apelyido, Pangalan> / <photo file>`.
Ipinapakita ng system ang eksaktong path at photo filename para consistent —
ang staff pa rin ang naglalagay ng file sa Drive (hindi gumagalaw ang system sa Drive niyo).

**Excel database:** may **Download Excel Database (.xlsx)** — Summary (Program × Batch),
Database_All, at sheet per program, kasama ang Page URL, QR token, result, address,
Cert. No., grade, at Drive folder path. Ito ang nagsisilbing portable database/backup
na puwedeng buksan at i-edit sa Excel/Sheets.

## 3. Ano ang nasa Control Center ngayon (Phase 1 — tapos na)

- [x] **Dashboard stats:** total, pumasa, bumagsak, wala pang result, may picture, may password
- [x] **Upload Exam List (CSV)** — auto-detect ng columns (name, program, result, address, cert no., grade, photo…)
- [x] **Auto QR per student** pagka-upload — may Print QR Card (isa-isa o lahat)
- [x] **Delete Failed** — isang pindot, mapupunta muna sa Basura (soft-delete, puwedeng i-restore)
- [x] **Edit per student:** picture (Drive link auto-convert o upload), Cert. No., grade,
      date of membership, membership status (Valid Until = +2 years, auto)
- [x] **Auto-generate password** — mismong formula niyo mula sa PDF
  (apelyido 3 letters + huling 3 ng Cert. No.), isa-isa o bulk para sa mga pumasa
- [x] **Profile page na kamukha ng Blogger page:** Poppins, teal tab buttons,
      Member Profile tab (picture 1200×630, STATUS/SINCE/VALID UNTIL),
      Membership Information tab (cert logo 96px, membership table, validity note),
      centered password modal + Access Granted modal (3 attempts)
- [x] **Programs:** NCB, CJB, CIAS, CSA, CPS, CFMA, CFAS, CFRS, CTP, CBLP, CAS
      (mula sa `certDictionary` sa PDF, kasama ang certification logos)
- [x] **Export CSV + Backup/Restore (JSON)** — puwedeng ibalik ang listahan sa Google Sheets
- [x] Validasyon: ang bumagsak o naburang profile ay **hindi na mabubuksan via QR**
      (“Profile Not Available” ang lalabas)
- [x] **Paste Google Sheets/Drive link** — i-paste lang ang link ng Excel/Sheet file ng
      passer list; ang system ang babasa ng program + result/status ng bawat student
      (kailangan naka-“Anyone with the link → Viewer” ang Sheet). Ina-update ang existing
      student pag ino-upload ulit ang listahan (walang duplicate).
- [x] **Auto-delete ng bumagsak pagka-upload** (checkbox, default naka-on) — ang bumagsak
      ay diretso sa Basura; puwede pa ring i-restore.
- [x] **QR Badges 2×2″ (gaya ng dating QR Badge Generator)** — dotted QR 600×600px PNG,
      pangalan + program sa ilalim; batch gallery na may select, single PNG download,
      at ZIP per Program → per Batch na may auto `LASTNAME` filenames (dedupe kasama).

## 4. Totoong limitasyon ng Phase 1 (maging tapat tayo)

- Naka-save ang data sa **browser lang** (localStorage) ng computer na ginamit.
  Ang QR link ay sa ngayon ay gagana sa parehong browser/device kung saan naka-save ang data.
  Para ma-scan ng telepono ng kahit sinong tao, kailangan ng **Phase 2/3 (server)**.
- Ang password sa profile ay **pang-screen lang sa browser** (gaya ng babala sa PDF code niyo:
  “public client-side password is NOT real access control”). Sa server phase, naka-hash na ito dapat.
- Ang in-upload na picture mula sa computer ay **pang-preview lang**; ang Drive public link
  ang ipapakita sa profile na binubuksan ng iba.

## 5. Sunod na phases

| Phase | Gagawin | Bakit |
|---|---|---|
| **2 — Supabase save** | I-save ang students sa `student_profiles` (SQL ready sa `supabase/`), staff login | Isa lang ang data, lahat ng staff pareho ang nakikita; QR link ay gagana kahit saang phone |
| **3 — Sync sa Sheets** | Auto-import mula sa `passers` sheet ng ACTI Control Center + export pabalik | Hindi na mag-a-upload ng CSV lagi |
| **4 — Dagdag** | QR sa certificate mismo, bulk print, email ng password sa student pag pumasa | Mas kumpleto ang verification |

## 6. Opening questions (sagutin niyo lang pag ready na)

1. Ang **address sa QR** — tama ba na ipakita ito sa Membership tab/card,
   o may iba pa kayong gustong ilaman ng QR (hal. buong detalye, o link lang)?
2. Pag bumagsak, **permanenteng delete** ba agad, o okay ang Basura/restore muna?
3. Go na ba sa **Phase 2 (Supabase)** para gumana na ang QR sa cellphone ng iba?

---

**Bottom line:** Wala nang Blogger, wala nang quota, wala nang Page ID.
Excel list in → QR para sa lahat → burahin ang bumagsak → picture + password para sa pumasa.
Ang system sa Control Center na ang bahala.
