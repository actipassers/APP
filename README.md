# APP — Membership & Passers Directory

A Next.js app (deployed on Vercel) that lets program **passers** sign in, apply
for membership, upload proof of payment, and access a public profile with a QR
code. Admins import passers, edit per-program bank accounts/fees, monitor
applications, manage membership renewals, and manage student profile pages.
The default renewal period is **24 months**, using Asia/Manila dates.

## Stack
- **Next.js (App Router)** on **Vercel**
- **Google Sheets** = database (passers, applications, payments, programs,
  memberships, renewals, student pages, and private activity/audit logs)
- **Google Drive** = private file storage for payment proofs and authorized documents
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
- `/dashboard` — member: apply/edit, upload or replace proof, review feedback,
  document history, validity, and renewal/activity history
- `/directory` — public passers directory (grouped by program)
- `/p/[token]` — QR public profile with full name, program code, photo,
  validity summary, and Member Profile / Membership Information tabs. The
  public payload omits email, page title, LMS URL, and internal page IDs;
  full membership details remain protected by the published-page password
  when one is configured.
- `/admin/import` — paste a public Google Sheet link to import passers
- `/admin/programs` — edit per-program bank account + fee
- `/admin/monitoring` — summary cards, search/status/program filters, responsive
  application review cards, rejection feedback, activity history, and audited
  name corrections for any passer
- `/admin/renewals` — review expiring/expired members and renew memberships
- `/api/documents/[paymentId]` — authenticated PDF/image proof streaming;
  admins or the owning passer only
- `/admin/pages` — create, edit, preview, publish, and delete student pages
- `/plan` — HTML view of the architecture plan

## Tests
- `npm run test:membership` — renewal date, timezone, and 24-month rules
- `npm run test:security` — password hashing, access tokens, and public payload redaction
- `npm run test:proof-upload` — last-name/program/batch filenames and nested Drive paths
- `npm run test:wif` — mocked Vercel OIDC → Google STS → service-account token exchange
- `npm run test:workflow` — application edit/resubmit/review states and document authorization
- `npm run lint`, `npx tsc --noEmit`, and `npm run build`

## Operational notes
- The `activity_logs` tab is created automatically when first used. It contains
  private application, payment, membership, and name-correction audit events;
  it is never exposed through public profile payloads.
- `/directory` currently remains public and includes names, emails, statuses,
  batches, and profile links. Confirm the intended privacy policy before
  changing that visibility.
- While a QR profile's membership is locked, its public summary contains only
  `valid_from`; the full membership record is not sent to the browser.
- Courier/J&T export and tracking-email templates are not implemented. They
  require a separately approved courier/email integration and provider details.
- Google sign-in still requires the exact callback URL for each deployment to
  be authorized in Google Cloud Console; preview and production URLs are not
  interchangeable. The OAuth error screen displays the current deployment's
  callback URI for verification. A plain GET to `/api/auth/signin/google` is
  not a valid sign-in test; use the CSRF-protected sign-in button flow.

## Adding an admin
Add a row to the `admins` tab of the master sheet: `email, role` (role=admin).
See `SETUP.md` for the full Google Cloud setup.
