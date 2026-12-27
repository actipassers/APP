# APP — Membership & QR Profiles

A Next.js app (deployed on Vercel) that lets program **passers** sign in, apply
for membership, upload proof of payment, and access a public profile with a QR
code. Admins upload passers from Excel/CSV or a Google Sheet, edit per-program
bank accounts/fees, monitor applications, manage membership renewals, and manage
student profile pages.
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
- `/apply` — public application guide and synthetic sample PDF (no real member data)
- `/demo` — read-only fictional student and admin dashboard overviews (`?view=student` or `?view=admin`); no Google data or writes
- `/dashboard` — member: apply/edit testimonial, preview/save own application PDF, upload or replace proof, review feedback,
  document history, validity, and renewal/activity history
- `/p/[token]` — QR public profile with full name, program code, photo,
  validity summary, and Member Profile / Membership Information tabs. The
  public payload omits email, page title, LMS URL, and internal page IDs;
  full membership details remain protected by the published-page password
  when one is configured.
- `/admin/import` — compatibility route for an `.xlsx`/`.csv` passer file or a
  public Google Sheet link (maximum 5 MB / 5,000 rows); the same form is embedded
  in the separate Membership → Import Passers tab
- `/admin/programs` — edit per-program bank account + fee
- `/admin/settings` — admin-only session-policy information
- `/admin/monitoring` — Membership with Applications, Passers, and Activity log
  tabs, summary filters, search, filtered `.xlsx` export, combined application +
  proof review, scoped correction feedback, and audited passer corrections
- `/admin/tracking` — separate Upload, Tracking, and Email tabs for courier
  file imports, manual tracking updates, and private notification history
- `/api/admin/monitoring/export` — authenticated Excel export using the same
  search/status/program/batch filters as the Membership applications view
- `/api/admin/tracking/import` — admin-only CSV/XLSX tracking import with row
  validation, application matching, audit logs, and optional student notification
- `/api/admin/tracking/template` — admin-only synthetic tracking CSV template
- `/admin/renewals` — review expiring/expired members and renew memberships
- `/api/documents/[paymentId]` — authenticated PDF/image proof streaming;
  admins or the owning passer only
- `/admin/pages` — create, edit, preview, publish, and delete student pages
- `/plan` — HTML view of the architecture plan

## Tests
- `npm run test:membership` — renewal date, timezone, and 24-month rules
- `npm run test:security` — password hashing, access tokens, and public payload redaction
- `npm run test:proof-upload` — proof signatures, safe filenames, and nested Drive paths
- `npm run test:wif` — mocked Vercel OIDC → Google STS → service-account token exchange
- `npm run test:workflow` — application edit/resubmit/review states and document authorization
- `npm run test:operations` — combined review transitions, filters, XLSX/CSV import/export, and email templates
- `npm run test:sheets-workflow` — mocked Sheet migrations, review/tracking audits, and renewal replay protection
- `npm run test:routes` — mocked admin/student API authorization, validation, review, tracking, export, uploads, and PDF ownership
- `npm run test:app-features` — synthetic PDF generation, session revocation, and storage safeguards
- `npm run lint`, `npx tsc --noEmit`, and `npm run build`

## Operational notes
- The `activity_logs` and `notifications` tabs are created automatically when
  first used. They contain private workflow, membership, name-correction, and
  email-delivery audit events; neither is exposed through public profile payloads.
- Combined approval marks both the application and latest proof approved and
  renews membership once. Proof-only corrections leave the application pending/
  active; application-only corrections can leave a pending proof under review,
  while combined corrections require both to be replaced.
- The public `/directory` route and its navigation links have been removed.
  Public profile access is through the stable `/p/[token]` QR URLs only.
- Student editing is limited to the testimonial; the PATCH API rejects attempts
  to change ownership, status, program, batch, payment, or other fields.
- QR profiles show name, membership status, `valid_from`, and `valid_until`,
  without email or internal membership fields. If additional page membership
  content is password protected, that content remains locked; only the public
  validity summary is sent to the browser.
- Status and tracking emails use an optional administrator-configured HTTPS
  email relay (`EMAIL_API_URL`, `EMAIL_FROM`, and optional `EMAIL_API_KEY`). If
  it is not configured, workflows still save and the admin notification history
  records a skipped attempt. Tracking details are entered manually in Monitoring;
  no automatic courier/J&T API or shipment export is assumed.
- Google sign-in still requires the exact callback URL for each deployment to
  be authorized in Google Cloud Console; preview and production URLs are not
  interchangeable. The OAuth error screen displays the current deployment's
  callback URI for verification. A plain GET to `/api/auth/signin/google` is
  not a valid sign-in test; use the CSRF-protected sign-in button flow.

## Adding an admin
Add a row to the `admins` tab of the master sheet: `email, role` (role=admin).
See `SETUP.md` for the full Google Cloud setup.
