# APP — ACTI Control Center: Student Profiles

Sariling system na natin ito (**hindi na Blogger**). Ang design ng dating Blogger
student page — mula sa PDF/code na ipinadala — ay dinala sa Control Center.

📋 Buong plano: [`PLAN.md`](PLAN.md)

## Daloy ng paggamit (para sa staff — walang coding)

1. **Upload Exam List** — sa Excel/Sheets, i-save/i-download bilang **CSV**, tapos
   i-upload dito. Kailangang may columns na kahit: `name, program, result, address`
   (dagdag: batch, email, membership_number, final_grade, date_of_membership, photo_url).
   Sample format: [`data/sample-exam-list.csv`](data/sample-exam-list.csv).
   **Lahat ay gagawan ng QR agad pagka-upload.**
2. **Markahan ang result** ng bawat student: ✅ Pumasa / ❌ Bumagsak / ⏳ Wala pa.
3. Pindutin ang **🗑️ Burahin ang mga Bumagsak** — mapupunta sila sa Basura
   (puwede pang i-restore doon kung nagkamali).
4. **Para sa mga pumasa:** i-Edit at lagyan ng **picture** (Google Drive link —
   awtomatikong aayusin dito), **Cert./Membership No.**, at **Final Grade**.
   Pindutin ang **🔑 Auto-generate** para sa password
   (formula niyo mismo: apelyido 3 letters + huling 3 ng Cert. No., hal. `Cru123`).
5. Pindutin ang **▦ QR** sa tabi ng student → **Print QR Card** o **Copy Profile Link**.
   Pag na-scan ang QR, bubukas ang profile page natin:
   **Member Profile** tab (picture, status, since, valid until) at
   **Membership Information** tab (cert logo, membership no., grade, address —
   naka-lock ng password modal).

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
| `assets/qrcode.min.js` | QR generator (MIT, davidshimjs — tingnan ang `assets/QRCODE-LICENSE.txt`) |
| `PLAN.md` | Plano ng buong project (Phase 1–4) |
| `data/sample-exam-list.csv` | Halimbawang exam list para sa upload |
| `supabase/student_profiles.sql` | SQL para sa Phase 2 (Supabase) |
