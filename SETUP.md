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
  - Production: `https://<your-vercel-domain>/api/auth/callback/google`
- Copy the **Client ID** and **Client Secret** into `.env.local` as
  `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

## 4. Service Account (server-side Sheets + Drive access)
- Create a **Service Account** under **Credentials**.
- Create and download its **JSON key**.
- Put the entire JSON value in `GOOGLE_SERVICE_ACCOUNT_JSON`.
- Optionally create an **API key** for `GOOGLE_SHEETS_API_KEY`; it is only a
  fallback for reading a shared import sheet. Public/published links also work
  through Google's public sheet endpoints.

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
  and `page_secrets` tabs and their headers when needed.
- Before the first sign-in, create an `admins` tab in the master Sheet with the
  header row `email | role`, then add your own row, for example
  `you@gmail.com | admin`. This initial row is necessary because an admin must
  already exist before the app can grant admin access.

## 6. NextAuth and public URLs
- `NEXTAUTH_SECRET`: a long random string, for example
  `openssl rand -base64 32`.
- `NEXTAUTH_URL`: `http://localhost:3000` locally; your Vercel domain in production.
- `PUBLIC_BASE_URL`: your public domain, used to make scannable QR links.
- `GOOGLE_FORM_URL` (optional): an existing Google Form URL for the testimonial
  survey fallback. The built-in testimonial field works without it.

## Membership renewals
- The `memberships` and `renewal_logs` tabs are created automatically; no extra
  Google Sheet setup is required.
- The default renewal period is **24 months**. Active members extend their
  existing expiry; expired members start a new period on the renewal date.
- Dates use **Asia/Manila**. Admin renewal requires an admin session and CSRF
  token; the honeypot field is only an additional bot check.

## Student pages
- Open **Admin → Student Pages** (`/admin/pages`) to create, edit, preview, and
  publish student profile pages.
- The app creates the `pages`, `page_logs`, and `page_secrets` tabs automatically.
- Public profiles use the existing `/p/[qr_token]` URL. Drafts do not replace
  the default public profile; deleted pages return 404.
- **Fail & delete** or **Delete** requires typing `DELETE` and admin confirmation.
  Only the page is hidden; passer/membership records and audit logs remain.
- Photo input accepts a publicly readable image URL; direct upload is not
  implemented yet.
- When creating or editing a page, admins can set, change, or remove a Membership
  Information password (8–200 characters). Only a scrypt hash is stored in `page_secrets`;
  public unlock uses CSRF, a honeypot check, and an HttpOnly signed access cookie
  valid for eight hours. Locked published-page responses do not include membership
  records or protected page fields in the browser's client/RSC payload.

## Add passers
Create a **publicly viewable** Google Sheet with columns `full name`, `email`,
`program` (a code such as `NCB`, or the full program name), and `batch` (for
example `2026-Batch-1`). `batch_name`, `batch number`, and their underscore
variants are also accepted. Paste its link into `/admin/import`. Both normal
shared links and **Publish to web** links are supported. To select a tab, append
`?sheet=TabName` to the link.

The import requires a batch for each new passer. For older master-Sheet rows
with a blank batch, fill in the `batch` cell in the `passers` tab before the
student uploads proof. The dashboard and upload API will ask for this instead of
choosing a batch automatically. On first use, the app appends the new `batch`
headers to `passers`, `applications`, and `payments` without changing existing
columns or data rows.

## Deploy (Vercel)
Import the repository into Vercel and add the same environment variables under
**Project → Settings → Environment Variables**. Push to the current branch and
Vercel will deploy automatically; no manual code upload to Blogger is needed.
