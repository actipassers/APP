# Google Cloud Setup (one-time)

The app uses **Google Sheets + Google Drive + Google sign-in**. No Supabase
upgrade is needed. Complete this setup once, then Vercel deploys on `git push`.

## 1. Create a Google Cloud project
Go to https://console.cloud.google.com/ and create a project.

## 2. Enable APIs
In **APIs & Services → Library**, enable **Google Sheets API** and **Google Drive API**.

## 3. OAuth consent + client ID (Sign in with Google)
- Open **APIs & Services → OAuth consent screen**, choose **External**, and fill
  in the app name, support email, and contact email.
- Add the `openid`, `.../auth/userinfo.email`, and `.../auth/userinfo.profile`
  scopes. While testing, add your Google email under **Test users**.
- Open **Credentials → Create Credentials → OAuth client ID** and choose **Web application**.
- Add these authorized redirect URIs:
  - Local: `http://localhost:3000/api/auth/callback/google`
  - Production: `https://acti-control-center.vercel.app/api/auth/callback/google`
- Copy the **Client ID** and **Client Secret** into `.env.local` as
  `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 4. Keyless backend identity (Service Account + WIF)

The backend no longer reads `GOOGLE_SERVICE_ACCOUNT_JSON`. It exchanges
Vercel's short-lived OIDC token through **Google Workload Identity
Federation (WIF)** and impersonates a service account for Sheets and Drive.
No service-account JSON key or private key is needed. Do not bypass the
organization policy that disables service-account key creation.

A Google Cloud administrator must configure and approve these resources:

1. Enable **IAM**, **Security Token Service**, and **IAM Credentials** APIs;
   keep **Google Sheets API** and **Google Drive API** enabled.
2. Reuse the approved existing service account, or have an administrator create
   a dedicated one. Never create or download a key for it.
3. Create or reuse a **Workload Identity Pool** and an **OIDC provider**. Use the
   Vercel issuer that matches the project's issuer mode: team mode uses
   `https://oidc.vercel.com/[TEAM_SLUG]`; global mode uses
   `https://oidc.vercel.com`. Map `google.subject` to `assertion.sub`.
   Select **Default audience** (recommended). A custom-audience token always
   uses the team issuer, even when the project uses global issuer mode.
4. On the target service account, grant **Workload Identity User**
   (`roles/iam.workloadIdentityUser`) to the specific Vercel project/environment
   principal(s), not to the whole pool. Use separate preview and production
   trust policies where appropriate. The console's **Grant access using Service
   Account impersonation** flow can create this binding.
5. Give that service account access to the master Sheet and proof Drive folder
   as **Editor**, or grant equivalent least-privilege resource access. Do not
   make proof files public.
6. Add the resulting non-secret values to Vercel as `GCP_PROJECT_NUMBER`,
   `GCP_SERVICE_ACCOUNT_EMAIL`, `GCP_WORKLOAD_IDENTITY_POOL_ID`, and
   `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID`. `GCP_PROJECT_ID` is optional for
   this app. `GCP_AUDIENCE` is optional: set it only when the provider's
   details show a default-audience URL different from the automatically derived
   `https://iam.googleapis.com/projects/.../providers/...` value.

Vercel injects its OIDC token automatically; do not put a token in `.env` or
Vercel environment variables. Local backend calls require Vercel's development
OIDC setup, or can be tested through a Vercel deployment.

Optionally create an **API key** for `GOOGLE_SHEETS_API_KEY`; it is only a
fallback for reading a shared import sheet. Public/published links also work
through Google's public sheet endpoints. An API key cannot authorize private
master-Sheet writes or Drive uploads.

## 5. Master Sheet + Drive folder
- Create a Google Sheet and copy its ID from
  `/spreadsheets/d/<ID>/edit` into `GOOGLE_SHEET_ID`.
- Create a Drive folder and copy its ID from `/folders/<ID>` into
  `GOOGLE_DRIVE_FOLDER_ID`. This is the root for proof uploads; the app creates
  `<program_code>/<batch>/` folders inside it as needed. Existing files are not
  moved or renamed.
- **Share both the master Sheet and Drive folder with the service account email
  as Editor.** The app creates missing `passers`, `programs`, `applications`,
  `payments`, `admins`, `memberships`, `renewal_logs`, `pages`, `page_logs`,
  `page_secrets`, `activity_logs`, and `notifications` tabs and their headers
  when needed. The app appends new columns without shifting existing data.
- Before the first sign-in, create an `admins` tab in the master Sheet with the
  header row `email | role`, then add your own row, for example
  `you@gmail.com | admin`. This initial row is necessary because an admin must
  already exist before the app can grant admin access.

### Optional synthetic app-data and application-PDF destinations

- `/apply` provides a public, synthetic sample PDF. It contains placeholder data
  only. Authenticated students can preview their own application PDF from the
  dashboard; the PDF endpoint checks the passer-ID ownership first.
- `GOOGLE_APP_DATA_SHEET_ID` is for an explicitly authorized, dedicated
  synthetic/non-production Sheet only. It stores session history and
  application-document metadata. It must never be the master member Sheet;
  the app refuses that configuration and has no master-Sheet fallback.
- `GOOGLE_APPLICATION_PDF_FOLDER_ID` is an optional, separately authorized Drive
  destination for generated application PDFs. It is not a personal-Drive upload
  flow. Application submission never uploads automatically; the student must
  choose **Save PDF** after reviewing the preview. No folder means preview only.

## 6. NextAuth and public URLs
- `NEXTAUTH_SECRET`: a long random string, for example
  `openssl rand -base64 32`. Verify that it is present in Vercel without
  displaying its value.
- `NEXTAUTH_URL`: `http://localhost:3000` locally;
  `https://acti-control-center.vercel.app` in production.
- `PUBLIC_BASE_URL`: `https://acti-control-center.vercel.app` in production,
  used to make scannable QR links.
- Verify that `GOOGLE_CLIENT_SECRET` is present and readable by the server-side
  NextAuth route without exposing its value. This OAuth secret is separate from
  the keyless backend WIF identity.
- `GOOGLE_FORM_URL` (optional): an existing Google Form URL for the testimonial
  survey fallback. The built-in testimonial field works without it.

## Membership renewals
- The `memberships` and `renewal_logs` tabs are created automatically; no extra
  Google Sheet setup is required.
- The default renewal period is **24 months**. Active members extend their
  existing expiry; expired members start a new period on the renewal date.
- Dates use **Asia/Manila**. Admin renewal requires an admin session and CSRF
  token; the honeypot field is only an additional bot check. The renewal UI keeps
  and reuses an idempotency key after a failed request so a retry does not extend
  the membership twice.

## Student pages
- Open **Admin → Student Pages** (`/admin/pages`) to create, edit, preview, and
  publish student profile pages.
- The app creates the `pages`, `page_logs`, and `page_secrets` tabs automatically.
- Public profiles use the existing `/p/[qr_token]` URL. Drafts do not replace
  the default public profile; deleted pages return 404.
- **Fail & delete page + QR** requires typing `DELETE` and admin confirmation.
  It marks the exam failed, deletes the page, and revokes the old QR/public
  profile URL. **Delete** keeps the existing page-only behavior. Passer and
  membership records, as well as page/QR audit logs, remain intact.
- Photo input accepts a publicly readable image URL; direct upload is not
  implemented yet.
- When creating or editing a page, admins can set, change, or remove a Membership
  Information password (8–200 characters). Only a scrypt hash is stored in `page_secrets`;
  public unlock uses CSRF, a honeypot check, and an HttpOnly signed access cookie
  valid for eight hours. Locked published-page responses do not include membership
  records or protected page fields in the browser's client/RSC payload.

## Add passers
Open **Membership → Passers → Import Passers** to upload an `.xlsx`/`.csv`
file directly, or use the direct `/admin/import` compatibility route. You can also create a
**publicly viewable** Google Sheet with columns `full name`, `email`, `program` (a code such
as `NCB`, or the full program name), and `batch` (for example
`2026-Batch-1`). `batch_name`, `batch number`, and their underscore variants are
also accepted. Paste a Sheet link into the embedded import form or `/admin/import` when using that method.
Both normal shared links and **Publish to web** links are supported. To select a
tab, append `?sheet=TabName` to the link.

The import requires a batch for each new passer. For older master-Sheet rows
with a blank batch, fill in the `batch` cell in the `passers` tab before the
student uploads proof. The dashboard and upload API will ask for this instead of
choosing a batch automatically. On first use, the app appends the new `batch`
headers to `passers`, `applications`, and `payments` without changing existing
columns or data rows.

## Excel/CSV passer import

Open **Membership → Passers → Import Passers**, or the direct `/admin/import`
compatibility route. Choose **Excel / CSV file** to
upload an `.xlsx` or `.csv` file directly, or choose **Google Sheet link** for
the existing public-sheet workflow. The first worksheet/CSV is used. Required
headers are `full name`, `email`, `program`, and `batch`; common name/program/
batch aliases are accepted. Files are limited to 5 MB and 5,000 data rows.
Duplicates and invalid rows are skipped and reported. This imports passers, not
administrator accounts; administrator access remains a separate `admins` tab
row with `role=admin`.

## Optional status and tracking email

Set these Vercel environment variables to enable student emails:

- `EMAIL_API_URL`: an HTTPS endpoint operated by your email provider/relay.
- `EMAIL_FROM`: the verified sender email address.
- `EMAIL_API_KEY` (optional): bearer token required by the relay.

The app sends an HTTP `POST` with `Content-Type: application/json` and this
payload shape (the relay can adapt it to its provider):

```json
{
  "from": "membership@example.com",
  "to": "student@example.com",
  "subject": "Your membership application needs corrections",
  "text": "Plain-text message",
  "html": "<p>HTML message</p>",
  "event": "application.rejected",
  "trackingNumber": "",
  "trackingUrl": ""
}
```

If `EMAIL_API_KEY` is present, the app also sends `Authorization: Bearer ...`.
The endpoint must return a 2xx response for delivery to be recorded as `sent`.
Do not put provider secrets in source control. Without these values, application
and proof workflows still succeed, but no email is sent and the attempt is
recorded as `skipped` in **Admin → Tracking & Email → Email**.

Administrators can use **Admin → Tracking & Email → Tracking** to enter a
tracking number, status, and HTTPS tracking URL for one application. The
**Upload** tab accepts a CSV/XLSX file using the synthetic template as a format
guide. Saving sends a `tracking.updated` email when the relay is configured.
This is manual tracking metadata, not an automatic courier/J&T integration or
shipment export.

## Deploy (Vercel)
Import the repository into Vercel and add the same environment variables under
**Project → Settings → Environment Variables**. The WIF helper requires
**Node.js 22 or newer**, declared in `package.json`; keep the Vercel project's
Node runtime at 22 or newer. Push to the current branch and Vercel will deploy
automatically; no manual code upload to Blogger is needed. A successful
deployment does not prove Google access: run a
Sheet read/write and a test Drive upload only after the WIF/IAM setup above.
