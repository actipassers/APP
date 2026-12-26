# APP — Membership & Passers Directory

A Next.js app (deployed on Vercel) that lets program **passers** sign in, apply
for membership, upload proof of payment, and access a public profile with a QR
code. Admins import passers, edit per-program bank accounts/fees, monitor
applications, manage membership renewals, and manage student profile pages.
The default renewal period is **24 months**, using Asia/Manila dates.

## Stack
- **Next.js (App Router)** on **Vercel**
- **Google Sheets** = database (passers, applications, payments, programs,
  memberships, renewals, student pages, and audit logs)
- **Google Drive** = file storage (proofs + application PDFs)
- **Google sign-in** (OAuth) restricted to imported passer emails
- **Poppins** font everywhere

The seed programs are NCB/CJB (NCBI), CFRS/CPS/CFMA/CFAS (IAT), CBLP/CTP
(IBPTP), CAS (CAIP), and CIAS/CSA (ACIAS). Every program starts at **₱350**;
admins can edit the bank details and fee in `/admin/programs`.

Proof uploads are organized in Drive as `<program_code>/<batch>/` beneath the
configured root folder. The server names files with the passer's last name,
program code, and batch; Sheets stores only the payment metadata and Drive file
reference.

## Quick start (local)
1. `cp .env.example .env.local` and fill in the values (see `SETUP.md`).
2. `npm install`
3. `npm run dev` → http://localhost:3000

## Key routes
- `/` — landing
- `/login` — Google sign-in (passers + admins)
- `/dashboard` — member: apply, testimonial, upload proof, see status
- `/directory` — public passers directory (grouped by program)
- `/p/[token]` — public profile / certificate page (what the QR points to)
- `/admin/import` — paste a public Google Sheet link to import passers
- `/admin/programs` — edit per-program bank account + fee
- `/admin/monitoring` — review applications + proof of payment
- `/admin/renewals` — review expiring/expired members and renew memberships
- `/admin/pages` — create, edit, preview, publish, and delete student pages
- `/plan` — HTML view of the architecture plan

## Tests
- `npm run test:membership` — renewal date, timezone, and 24-month rules
- `npm run test:security` — password hashing, access tokens, and public payload redaction
- `npm run test:proof-upload` — last-name/program/batch filenames and nested Drive paths
- `npm run test:wif` — mocked Vercel OIDC → Google STS → service-account token exchange
- `npm run lint`, `npx tsc --noEmit`, and `npm run build`

## Adding an admin
Add a row to the `admins` tab of the master sheet: `email, role` (role=admin).
See `SETUP.md` for the full Google Cloud setup.
