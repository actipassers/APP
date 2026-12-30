# 🏗️ Architecture Review — ACTI Control Center (Student Profiles)

**Date:** 2026-12-30 · **Branch:** `arena/43d3ff43-app` · **Status: Phase 1 (prototype) — hindi pa production-solid.**

> Tapat na sagot sa “solid na ba?”: **Bilang prototype/MVP, oo — gumagana ang daloy at
> na-test na. Bilang pangmatagalang system na maraming staff ang gagamit at may printed
> QR badges na, hindi pa.** Ang kulang ay hindi sa features, kundi sa **imbakan ng data**
> (nasa isang browser lang ngayon) at sa **permanenteng URL** ng QR. Nasa ibaba ang
> buong breakdown at ang steps para i-review niyo.

---

## 1. Ano ang meron ngayon (Phase 1)

Walang server, walang build step, walang login. Tatlong files lang ang nagpapatakbo:

| File | Tungkulin |
|---|---|
| `index.html` (284 lines) | Admin UI + public profile shell |
| `styles.css` (181 lines) | Control Center teal theme + profile styling |
| `app.js` (1,264 lines) | Lahat ng logic: import, storage, routing, QR badges, Excel/ZIP writers |
| `assets/qrcode-model.js` | Vendored QR library (MIT) para sa dotted 2×2 badges |

### Daloy ng data ngayon

```
Staff browser
┌─────────────────────────────────────────────────────────────┐
│  Google Sheets link / CSV file                              │
│        │  fetch o file-read                                │
│        ▼                                                    │
│  importRows() → students[] (bawat isa: Page URL + QR token) │
│        │                                                    │
│        ▼                                                    │
│  localStorage  (acti_control_students_v2)  ← ITO LANG ANG  │
│        │                              DATABASE NGAYON ⚠️   │
│        ▼                                                    │
│  Admin table / stats / form                                 │
│        │                                                    │
│        ├──► QR badge PNG/ZIP (QR = kasalukuyang URL)        │
│        ├──► Excel Database (.xlsx) download                 │
│        └──► Public page #/pages/<program>/<batch>/<name>    │
│             (binabasa rin mula sa localStorage ng browser)  │
└─────────────────────────────────────────────────────────────┘
```

### Steps ng daloy (staff workflow)

1. **Import** — paste Google Sheets link (naka-“Anyone with the link → Viewer”) o upload CSV.
2. **Auto page + QR** — bawat student gagawan ng Page URL (`#/pages/ncb/batch-154/juan-dela-cruz`) at QR token.
3. **Auto-delete failed** (checkbox, default on) — bumagsak → Basura (soft-delete, puwedeng i-restore).
4. **Re-upload = update** — parehong pangalan+program → ina-update ang result/cert/grade, walang duplicate.
5. **Edit passers** — picture (Drive link), Cert. No., grade, password (auto formula: apelyido-3 + Cert-last-3).
6. **QR Badges** — generate 2×2″ dotted badges → PNG per student o ZIP per Program → Batch.
7. **Scan ng QR** — bubukas ang public profile (Member Profile tab / naka-lock na Membership Information tab).
8. **Excel Database** — download ng buong database (.xlsx) bilang backup/report.

---

## 2. ✅ Ano ang solid na

- **Simpleng deployment:** static lang — puwedeng i-host kahit saan (Vercel/GitHub Pages/local), walang server na babagsak, walang build.
- **Matatag na URL scheme:** `#/pages/<program>/<batch>/<name>` may unique suffix sa collision; luma ring `#/p/<token>` routes gumagana pa — hindi masisira ang lumang QR.
- **Tolerant ang import:** auto-detect ng columns (maraming alias), dedupe/update sa re-upload, trash+restore imbes na permanent delete.
- **Na-test na ang output:** Excel writer (openpyxl-verified) at ZIP writer (PK-validated); import/auto-trash/link-fetch/badge flow may 24 jsdom checks na pumasa.
- **Walang gastos:** libre ang static hosting; Supabase free tier kasya sa scale natin.
- **Handa na ang schema sa papel:** `supabase/student_profiles.sql` aligned na sa fields ng app (kasama ang `page_slug`, hashed password plan, RLS rules).

## 3. 🔴 Ano ang hindi pa solid (ranggo ng panganib)

| # | Problema | Bakit delikado | Kalubhaan |
|---|---|---|---|
| 1 | **Data nasa localStorage ng isang browser lang** | Pag nag-clear ng browser, nagpalit ng PC, o nasira ang laptop — **ubos ang listahan** maliban kung may manual JSON backup. Bawat staff ay may **sariling hiwalay na kopya** — hindi sila nagsi-sync. | 🔴 Critical |
| 2 | **QR ay nakaturo sa kasalukuyang URL** | Kapag lumipat tayo ng host/domain (hal. localhost → Vercel), **lahat ng na-print na QR badges ay mamamatay**. Dapat permanenteng URL muna bago mag-mass-print. | 🔴 Critical → 🟢 **Naayos 2026-12-30** (live na sa `acti-control-center.vercel.app`) |
| 3 | **Walang login/auth** | Sino mang may link ng site ay makakapasok sa admin at makakakita ng passwords (naka-plain text sa browser). Ang profile password ay **screen lock lang, hindi totoong security**. | 🔴 Critical |
| 4 | **Photos = Drive public links** | Kapag binago ng may-ari ang sharing ng Drive folder, mawawala ang mga picture. Depende sa setting na hindi natin kontrolado sa app. | 🟡 Medium |
| 5 | **Sheets import depende sa sharing setting** | “Anyone with the link → Viewer” dapat laging naka-on; `.xlsx` files ay kailangang i-convert muna sa Google Sheet. May malinaw namang error message pag pumalya. | 🟡 Medium |
| 6 | **Excel export may password column** | Tama para sa backup, pero delikado pag na-share nang mali. Kailangan ng ingat sa file handling. | 🟡 Medium |
| 7 | **`app.js` ay 1,264 lines sa isang file** | Ayos pa ngayon, pero habang dumadami ang features ay magiging mahirap i-maintain. Walang automated tests sa repo (ad-hoc lang sa labas). | 🟡 Medium |
| 8 | **Hash routing (`#/pages/…`)** | Gumagana sa static hosting, pero hindi ito “totoong” URL na lumalabas sa address bar nang malinis; fine para sa QR scanning, may kaunting limitasyon sa SEO/sharing previews. | 🟢 Low |

---

## 4. 🎯 Target architecture (Phase 2 — iminumungkahi)

```
                Permanent URL (Vercel)  ← QR badges dito nakaturo magpakailanman
                          │
        ┌─────────────────▼─────────────────┐
        │  Static site (index/styles/app)   │
        └──────┬──────────────────┬─────────┘
   Staff login │                  │ Public: basahin lang
               ▼                  ▼ ang PUMASA at hindi deleted
        ┌──────────────┐   ┌──────────────────────┐
        │ SUPABASE     │   │ SUPABASE (public     │
        │ Auth (staff) │   │ read via RLS policy) │
        └──────┬───────┘   └──────────────────────┘
               ▼
        ┌──────────────────────────────────┐
        │ Postgres: student_profiles       │  ← totoong database
        │ qr_token, page_slug, result,     │     (may backup ang Supabase)
        │ cert no., grade, password HASHED,│
        │ deleted_at (trash)               │
        └──────────────────────────────────┘
        Pictures: Google Drive links (for now)
                  o Supabase Storage bucket (mas kontrolado) — desisyon niyo
```

Hindi magbabago ang nakikita ng staff: parehong import (link/CSV), parehong badges,
parehong Excel download. Ang magbabago lang ay **saan naka-save ang data** at **sino
ang makakapasok**.

---

## 5. 📋 Steps para i-review / aprubahan niyo

| Step | Gagawin | Bakit | Decision na kailangan |
|---|---|---|---|
| **1** | **I-deploy sa Vercel** (permanenteng URL, hal. `acti.vercel.app` o sariling domain) | I-lock ang QR target **bago** mag-print ng kahit anong badge | ✅ **DONE 2026-12-30:** live sa **https://acti-control-center.vercel.app** (production deployment `dpl_Hzv7HVGUptANHvcCH5cSjj15QD8h` mula sa `arena/43d3ff43-app`). ⚠️ Ang arena branch ay **hindi** auto-deploy sa production (ang `main` ang auto) — bawat code update ay kailangang i-redeploy sa production, o i-merge sa `main`. |
| **2** | **I-run ang SQL** sa Supabase `ACTIAPP` (`supabase/student_profiles.sql`, one-time) | Gawin ang totoong database table | Go — kayo bilang IT ang magra-run, o i-guide ko kayo step-by-step |
| **3** | **Ikonekta ang app sa Supabase** — staff login + save/load ng students sa DB | Mawala ang “isang browser lang ang data” na panganib; lahat ng staff iisa ang nakikita | Sino ang mga staff na dapat magkaroon ng login? (may 3 staff records na sa ACTIAPP) |
| **4** | **Passwords hashed sa server**; public page via RLS (passed + not-deleted lang ang nababasa) | Totoong security; bumagsak/nabura ay hindi mabubuksan kahit i-URL hulaan | Go (automatic na kasama sa design ng SQL) |
| **5** | **Desisyon sa pictures:** manatiling Drive links, o lipat sa Supabase Storage | Drive = simple, libre, pero depende sa sharing ng may-ari. Storage = kontrolado, may gastos sa oras | ✅ **Desisyon (2026-12-30): A) Drive links lang.** Hindi muna Supabase Storage. |
| **6** | **Backup routine** hanggang live ang DB: regular na Excel Database + JSON backup download | Proteksyon habang nasa Phase 1 pa lang | Sino ang magba-backup at gaano kadalas? |
| **7** | **Dry-run sa totoong listahan** — isang batch munang i-import, i-scan ang QR gamit ang phone, i-check ang profile | Patunay bago ang mass printing | Kailan? Aling batch ang pang-dry-run? |

**Desisyon ng user (2026-12-30):**
- 🖼️ **Pictures: Drive links lang** (Step 5 = A). Walang Supabase Storage.
- 🔐 **Student login/accounts: HOLD.** Walang sign-up o login ang students — mananatili
  ang QR scan + profile password (gaya ng dati). Ang dating portal na may student login
  ang dating nakalagay sa production URL na ito; pinalitan ito ng app na ito noong
  2026-12-30. Naka-keep pa ang code ng luma sa branch `arena/2b0bd397-app`
  (production deployment `dpl_BE3j17B5tx3PnkNtP3TJyNYubKHh`) at puwedeng ibalik kung kailangan.
- 🚀 **Step 1 (Vercel permanent URL): DONE** — https://acti-control-center.vercel.app
- ⏭️ **Next:** Steps 2–4 (SQL + staff login + DB sync) — pag sinabing “go”, saka lang gagawin.
  ⚠️ Hanggang hindi pa naka-connect sa Supabase, ang laman ng profile ay manggagaling sa
  **browser ng nag-i-import** — kaya **huwag munang mamahagi ng printed QR badges**;
  ang QR ay bubuksan lang ang site, pero “Profile Not Available” ang makikita sa ibang
  device/browser na walang laman ang localStorage.

**Inirerekomenda kong pagkakasunod:** Step 1 ✅ → 2 → 3/4 (isang trabahuan) → 7 (dry-run)
→ saka lang mag-mass-print ng badges. Ang Step 5 puwedeng ipagpaliban.

---

## 6. ❓ Mga tanong para sa review niyo

1. Aprubado ba ang target architecture (Vercel + Supabase) o may gusto kayong baguhin?
2. Pictures: Drive links muna, o Supabase Storage agad?
3. Sino-sino ang bibigyan ng staff login sa admin?
4. May sariling domain ba tayo (hal. `acti-passers.com` — dati niyo itong gamit), o Vercel subdomain muna?
5. Habang hindi pa live ang DB: sino ang magda-download ng backup, at gaano kadalas?
