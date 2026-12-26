# Google Sheets + Drive: keyless authentication plan

> **Status: proposal only.** This document does not authorize or implement a
> backend change. No code, credentials, Google resources, or Supabase resources
> have been changed as part of this plan.

## Fixed goal

Keep the application architecture as **Google Sheets for structured data and
Google Drive for proof-of-payment files**. Supabase is not the application
database or storage backend, and no Supabase migration is part of this plan.

- A proof-of-payment JPG, PNG, WebP, or PDF is uploaded to **Google Drive**.
- The `payments` Sheet row stores metadata/reference only: `payment_id`,
  `application_id`, `email`, `drive_file_id`, `file_url`, `status`,
  `reviewed_by`, and `reviewed_at`.
- The photo/PDF binary is never stored in a Sheet row or database blob.
- Google sign-in for application users remains separate from the server's
  authorization to read/write Sheets and Drive.

## Current blocker

`lib/google/sheets.ts` currently creates its Google API client from
`GOOGLE_SERVICE_ACCOUNT_JSON`, and `lib/google/drive.ts` reuses that client.
The organization policy `iam.disableServiceAccountKeyCreation` prevents
creating a service-account key. That policy must not be bypassed.

The OAuth client used for **Sign in with Google** does not, by itself, give the
server permission to access the private master Sheet or Drive folder. An API
key also cannot substitute for authorized access to private Sheet/Drive data.

## Discovery checkpoint — 2026-12-26

Confirmed through read-only inspection:

- The existing **ACTIAPP Web application** OAuth client exists.
- The visible authorized JavaScript origin is `http://localhost:3000`.
- The visible authorized redirect URI is
  `http://localhost:3000/api/auth/callback/google`, which is the current
  NextAuth Google sign-in callback, not a separate backend Sheets/Drive flow.
- The user has a client secret locally. It was not requested, collected, or
  stored by the agent; it must remain server-side and must never be committed
  or pasted into chat.
- Google Drive and Google Sheets connector credentials validate successfully.
  The connected Sheets account currently sees no accessible spreadsheets; this
  does not prove that a master Sheet does not exist elsewhere.
- A linked Vercel project was found. Project-level and team-shared environment
  variable lists returned empty; local application environment variables are
  also missing. No secret values were decrypted or read.
- The available connectors cannot inspect Google Cloud OAuth consent screens,
  OAuth-client permissions, or organization IAM policy.

Still required before implementation:

- OAuth consent-screen status and required Sheets/Drive scopes.
- Test-user or other authorization status for the dedicated Google account.
- The exact production and backend authorization redirect URIs.
- Authorization and sharing of the master Sheet and proof Drive folder with
  the selected account, without making proof files public.

No code, Google resource, Vercel configuration, or Supabase resource was
changed during this discovery checkpoint.

## Selected approach — service account + Workload Identity Federation

On 2026-12-26, the user selected the **service account + Workload Identity
Federation** route (referred to as “A” in the latest decision). This is a
planning selection only; it does not authorize creating a pool/provider,
granting IAM roles, or changing application code.

Vercel metadata confirms that OIDC token configuration is enabled in team
issuer mode. Vercel's GCP guide describes exchanging Vercel OIDC tokens through
a Google Workload Identity Pool/provider and impersonating a service account
without a service-account key:
https://vercel.com/docs/oidc/gcp

Google recommends granting access to specific external identities rather than
all-pool principals:
https://docs.cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation

Required setup, in order:

1. Confirm whether a Workload Identity Pool/provider already exists; obtain
   approval before creating one.
2. Verify required Google Cloud APIs and permissions; do not enable them
   without approval.
3. Reuse the existing service account; never create or download a key.
4. Configure the OIDC provider with the Vercel issuer/audience and
   `google.subject=assertion.sub`.
5. Grant `roles/iam.workloadIdentityUser` only to specific Vercel
   project/environment principals, with separate preview and production trust
   policies.
6. Grant least-privilege Sheets/Drive access to the service account or share
   the master Sheet/folder with it. The Policy Analyzer query returned no
   roles/permissions, so access is not currently verified.
7. Implement a server-side external-account authentication adapter and tests
   only after separate code approval.
8. Validate token exchange, Sheet reads/writes, Drive proof uploads,
   metadata-only payment rows, and the existing security/membership suites.

Current blockers: WIF pool/provider existence is unconfirmed, Policy Analyzer
returned no roles/permissions, Sheet/Drive sharing is unverified, and app
environment variables are missing.

## Options to evaluate

### Option 1. User-authorized OAuth for the server backend

This is the first option to investigate **if the existing Google project and
authorized Google account permit it**. It avoids a service-account JSON key,
but it is not secret-free: an OAuth client secret and a refresh token may still
be required.

1. Use a separately controlled OAuth client and a one-time backend
   authorization flow. Do not confuse this with the public NextAuth sign-in
   flow or reuse a user's browser session as a backend credential.
2. A specifically authorized Google account must have the required access to
   the master Sheet and Drive folder. A personal project/account is not
   approved by this plan.
3. Request only the scopes needed after checking the actual API operations.
   Request offline access only for the server flow, and handle the refresh
   token according to Google's OAuth rules.
4. Store the refresh token only in an approved server-side secret store or
   encrypted server configuration. Never commit it, log it, or send it to the
   browser.
5. Refresh short-lived access tokens automatically and handle expiration,
   revocation, and re-authorization. Google Workspace policy may restrict
   sensitive or restricted scopes and may still require administrator action.

**Advantage:** no service-account key file.
**Limitations:** OAuth consent, client credentials, refresh-token lifecycle,
and possible Workspace admin restrictions remain.

### Option 2. Service account + Workload Identity Federation

Workload Identity Federation can exchange an external OIDC identity for
short-lived Google credentials without creating a service-account key. It may
optionally use service-account impersonation when an API requires that identity.

This is **not a guaranteed workaround** for Sheets/Drive. It requires a
Workload Identity Pool/provider, identity mappings, IAM grants, and possibly a
service account and Service Account Credentials/API access. Those permissions
may require the organization administrator. The organization policy and the
actual Sheets/Drive API support must be checked before choosing this route.

**Advantage:** short-lived credentials and no service-account key file.
**Limitations:** more Google Cloud/IAM setup, and it may still require admin
approval. No policy bypass is included.

### Not a solution by itself: an API key

`GOOGLE_SHEETS_API_KEY` may remain an optional fallback for a specifically
public/shared import Sheet. It must not be treated as a replacement for
authorized private Sheet writes or Drive uploads.

## Proposed sequence

1. **Inventory only:** identify what permissions and OAuth resources already
   exist in the authorized Google project. Do not print or copy secrets.
2. **Check option A first:** determine whether user-authorized OAuth is
   permitted for the existing organization project/account. Obtain explicit
   approval before creating or using any personal project/account.
3. **If option A is not permitted:** record the exact IAM/organization-policy
   permissions needed to evaluate option B. Do not attempt to bypass the
   policy or create keys.
4. **After a separate implementation approval:** add an authentication
   adapter behind the existing Sheets/Drive helper interface. Keep the current
   application routes and data model intact unless a separate change is
   requested.
5. **Validate before deployment:** test Sheet reads/writes, proof upload to a
   test Drive folder, metadata-only payment rows, token refresh/revocation,
   Vercel environment configuration, and the existing security/membership
   test suites.

## Implementation guardrails for the later approved change

- No service-account private key may be committed or required by the chosen
  keyless path.
- No credentials or refresh tokens may appear in source code, `.env` files
  committed to Git, browser payloads, or logs.
- Keep Drive as the only location for proof file binaries; keep Sheets as
  metadata/reference only.
- Do not migrate data to Supabase, create Supabase storage, or use a personal
  Google project/account without separate explicit approval.
- Preserve the existing admin authorization, CSRF, honeypot, scrypt password
  hashing, signed HttpOnly access cookie, and locked-profile payload redaction.
- Live Google integration remains unverified until valid application
  credentials and permissions are configured and tested.

## Decision gates before implementation

- Is user-authorized OAuth allowed in the existing organization Google
  project/account?
- If not, are the required Workload Identity/IAM permissions available without
  changing organization policy?
- Which exact Google account/project and Sheet/Drive resources are authorized
  for testing?

Until those gates are answered, the correct next action is **configuration and
permission discovery only**, not a code migration.

## References

- Google OAuth web-server flow and offline access:
  https://developers.google.com/identity/protocols/oauth2/web-server
- Google OAuth scopes:
  https://developers.google.com/identity/protocols/oauth2/scopes
- Workload Identity Federation overview:
  https://cloud.google.com/iam/docs/workload-identity-federation
- Service-account key creation and organization policy:
  https://docs.cloud.google.com/iam/docs/keys-create-delete
