# APP — ACTI Student Profile Maker → Blogger

Isang simpleng system para makagawa ng **profile ng bawat student/passer** nang
**walang coding**, tapos i-post sa **Blogger**. Mag-fill lang ng form ang staff,
makikita ang live preview, tapos isang pindot para ma-copy ang Blogger HTML.

> 📋 Buong plano (bakit, ano ang phases, sino ang gagawa): basahin ang [`PLAN.md`](PLAN.md)
> ⚙️ One-time auto-post setup ng IT: [`docs/BLOGGER-SETUP.md`](docs/BLOGGER-SETUP.md)

## Mabilis na start (para sa staff — walang coding)

1. Buksan ang system (ang `index.html` — sa Vercel/live preview, o lokal).
2. Sa form: ilagay ang **pangalan, program, batch, bio**, at **public photo link**.
3. Tingnan ang **live preview** sa kanan — ayusin kung may mali.
4. Pindutin ang **💾 I-save ang Profile**.
5. Pindutin ang **📋 Copy Blogger HTML**.
6. Buksan ang **Blogger** → New Post → ✏️ pencil icon → **HTML view** → Paste (`Ctrl+V`) → **Publish**.
7. Bumalik sa system, i-mark ang profile bilang **Posted**, at i-paste ang Blogger link nito.

Maraming student na? Sa Google Sheets (*ACTI Control Center → passers*),
i-download bilang CSV (File → Download → CSV), tapos pindutin ang **📥 Import CSV**
sa taas ng system. Sample ng format: [`data/sample-passers.csv`](data/sample-passers.csv).

## Auto-post sa Blogger (Phase 2 — one-time setup ni IT)

Kung may Blog ID + access token, puwedeng direktang mag-post mula sa system
(**🚀 Publish via Blogger API**). Sundin ang [`docs/BLOGGER-SETUP.md`](docs/BLOGGER-SETUP.md).
Ang token ay naka-save lang sa browser na pinag-setup — hindi ito ipinapadala kahit saan
maliban sa mismong Blogger API ng Google.

## Saan naka-save ang data?

- **Phase 1 (ngayon):** sa browser ng gumagamit (`localStorage`). Gumamit ng
  **💾 Backup (JSON)** para may kopya sa computer. Huwag mag-clear ng browser data
  kung ayaw mawala ang hindi pa naka-backup.
- **Phase 3 (plano):** sa Supabase table na `student_profiles` na may staff login.
  Ready na ang SQL sa [`supabase/student_profiles.sql`](supabase/student_profiles.sql) —
  hindi pa ito tumatakbo sa inyong ACTIAPP project.

## Privacy

- Ang **email ay hindi ipino-post** sa Blogger (pang-internal lang ang field na ito).
- Kumuha ng **pahintulot ng student** bago i-post ang profile/photo niya.
- Ang photo link ay dapat **public** para makita ito ng iba (hal. Google Drive:
  *Share → Anyone with the link*). Ang direktang upload sa system ay pang-preview lang.

## Para kay IT — patakbuhin ito nang lokal

Walang kailangang i-install na framework. Pumili ng isa:

```bash
# Python (karaniwang available)
python3 -m http.server 8080
# tapos buksan ang http://localhost:8080

# o Node.js
npx serve .
```

Tapos buksan ang link sa browser. Ang mga file ay static lang:
`index.html`, `styles.css`, `app.js`.

## I-deploy sa Vercel (suggested)

Ang project na ito ay static — puwede itong i-deploy sa Vercel nang walang build settings:
import ang GitHub repo na ito bilang bagong Vercel project (framework: *Other*, build: wala,
output: project root). Ang live preview sa session na ito ay tumatakbo rin bilang static site.

## Files

| File | Para saan |
|---|---|
| `index.html` / `styles.css` / `app.js` | Ang system mismo (form + preview + Blogger publish) |
| `PLAN.md` | Plano ng buong project (Phase 1–4) sa Taglish |
| `docs/BLOGGER-SETUP.md` | One-time setup ng auto-post sa Blogger |
| `supabase/student_profiles.sql` | SQL para sa Phase 3 (Supabase `student_profiles`) |
| `data/sample-passers.csv` | Halimbawa ng CSV format para sa import |
