# APP — ACTI Control Center: Student Profiles

Sariling system na natin ito (**hindi na Blogger**). Ang design ng dating Blogger
student page — mula sa PDF/code na ipinadala — ay dinala sa Control Center.

🌐 **Live:** https://acti-control-center.vercel.app — ito ang permanenteng address na
itinuturo ng lahat ng QR badges (huwag palitan ang domain/project name).
Architecture review + desisyon: [`ARCHITECTURE.md`](ARCHITECTURE.md).

📋 Buong plano: [`PLAN.md`](PLAN.md)

## Daloy ng paggamit (para sa staff — walang coding)

1. **Maglagay ng Exam List / Result** — dalawang paraan:
   - **I-paste ang Google Sheets link**: sa Sheets → **Share → “Anyone with the link →
     Viewer”** → copy link → i-paste sa “🌐 I-paste ang Google Drive / Sheets link” box →
     **🌐 Basahin ang Link**. Ang system na ang magbabasa ng program at result/status
     ng bawat student. (Kung `.xlsx` file sa Drive ang link, buksan muna ito bilang
     Google Sheet sa Drive, tapos yung `docs.google.com/spreadsheets/…` link ang i-paste.)
   - **Upload CSV file** (mula sa Excel/Sheets, naka-save bilang CSV).
     Kailangang may columns na kahit: `name, program, result, address`
     (dagdag: batch, email, membership_number, final_grade, date_of_membership, photo_url).
     Sample format: [`data/sample-exam-list.csv`](data/sample-exam-list.csv).
   **Lahat ay gagawan ng Page + QR agad.** Pag ino-upload ulit ang parehong listahan
   (hal. may result na), **ina-update** ang existing student imbes na mag-duplicate.
2. **Markahan ang result** ng bawat student: ✅ Pumasa / ❌ Bumagsak / ⏳ Wala pa.
3. **Auto-delete ng bumagsak:** kung naka-check ang “Awtomatikong burahin ang mga
   Bumagsak pagka-upload” (default), ang bumagsak ay diretso nang mapupunta sa
   Basura pagka-upload — gagawan sila ng page sandali tapos tatanggalin. Puwede
   ring pindutin ang **🗑️ Burahin ang mga Bumagsak** (mapupunta sa Basura,
   puwede pang i-restore doon kung nagkamali).
4. **Para sa mga pumasa:** i-Edit at lagyan ng **picture** (Google Drive link —
   awtomatikong aayusin dito), **Cert./Membership No.**, at **Final Grade**.
   Pindutin ang **🔑 Auto-generate** para sa password
   (formula niyo mismo: apelyido 3 letters + huling 3 ng Cert. No., hal. `Cru123`).
5. **Pages muna bago QR:** bawat student ay may sariling **Page URL** —
   hal. `#/pages/ncb/batch-154/juan-dela-cruz` (program / batch / pangalan).
   Pindutin ang **▦ Page + QR** → ang QR ay magtuturo sa page URL na iyon.
   Pag na-scan ang QR, bubukas ang profile page natin (all-teal, professional):
   **Member Profile** tab (picture, status, since, valid until) at
   **Membership Information** tab (cert logo, membership no., grade, address —
   naka-lock ng password modal). Ang lumang `#/p/<token>` links ay gumagana pa rin.
6. **QR Badges (2×2 inch)**: sa **▦ QR Badges** section, pindutin ang
   **🎨 Generate QR Badges** — ipapakita ang dotted-QR badge ng bawat aktibong
   student (katulad ng design ng dating QR Badge Generator: 600×600px PNG,
   pangalan + program sa ilalim ng QR). Puwedeng pumili (checkbox), mag-download
   ng **PNG** bawat isa, o **📦 Download All ZIP** — nakaayos ang ZIP per
   Program → per Batch, at ang filename ay auto `LASTNAME…​.png` (may dedupe
   gaya ng dating tool).

## 📊 Excel Database

Pindutin ang **📊 Excel Database (.xlsx)** sa taas para ma-download ang buong
database bilang Excel file: may **Summary** sheet (bawat Program × Batch),
**Database_All** sheet (lahat ng student), at **isang sheet bawat program**
(NCB, CJB, …). Kasama ang Page URL, QR Token, result, address, Cert. No.,
grade, password, photo URL, at ang Drive folder path. Sample: [`data/ACTI-Student-Database-SAMPLE.xlsx`](data/ACTI-Student-Database-SAMPLE.xlsx).
⚠️ May password column ang Excel — ingatan at huwag i-share nang basta-basta.

## 📁 Drive folders (per Program → per Batch)

Ang ayos na sinusunod natin sa Google Drive:

```
ACTI Student Pages / NCB — National Certified Bookkeeper / Batch 154 / Dela Cruz, Juan / <photo>
```

Sa Edit form, ipinapakita ng system ang eksaktong folder path at ang inaasahang
pangalan ng photo file (hal. `ncb_batch-154_cruz-juan.jpg`) para consistent ang
pag-save ng mga picture. Ang system ay **hindi** gumagalaw sa Drive niyo —
binibigay lang nito ang tamang ayos/pangalan; ang staff ang maglalagay ng file
at magse-share ng link (“Anyone with the link can view”).

## Saan naka-save ang data?

- **Phase 1 (ngayon):** sa browser (`localStorage`). Gumamit ng **💾 Backup** bago mag-clear ng browser.
  Ang QR/profile link ay ngayon ay gagana sa parehong browser/device.
- **Phase 2/3 (plano):** Supabase `student_profiles` + staff login, para gumana ang QR
  sa cellphone ng kahit sino. SQL ay ready sa [`supabase/student_profiles.sql`](supabase/student_profiles.sql).

## Privacy / paalala

- Ang password sa profile page ay **pang-screen lang sa browser** ngayon (hindi totoong security).
  Sa server phase ay iha-hash ito.
- Kumuha ng **pahintulot ng student** bago i-post/i-print ang profile at address niya.
- Ang picture link ay dapat public sa Drive (**Anyone with the link can view**).
  Ang direktang upload mula sa computer ay pang-preview lang.

## Patakbuhin nang lokal (para kay IT)

Walang framework o build. Pumili ng isa:

```bash
python3 -m http.server 8080
# o
npx serve .
```

Tapos buksan ang `http://localhost:8080`.

## I-deploy sa Vercel (suggested)

Static site lang ito — i-import ang repo sa Vercel bilang *Other* framework,
walang build command, output = project root.

## Files

| File | Para saan |
|---|---|
| `index.html` / `styles.css` / `app.js` | Control Center + profile page (QR route `#/p/<token>`) |
| `assets/qrcode-model.js` | QR generator (MIT, Kazuhiko Arase — tingnan ang `assets/QRCODE-MODEL-LICENSE.txt`), ginamit para sa dotted 2×2 badges |
| `PLAN.md` | Plano ng buong project (Phase 1–4) |
| `data/sample-exam-list.csv` | Halimbawang exam list para sa upload |
| `data/ACTI-Student-Database-SAMPLE.xlsx` | Halimbawang Excel database (Summary + per-program sheets) |
| `supabase/student_profiles.sql` | SQL para sa Phase 2 (Supabase) |
