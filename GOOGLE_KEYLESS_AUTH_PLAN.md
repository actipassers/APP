# Google Sheets + Drive: keyless authentication

> **Status: implemented in the working tree; live deployment is blocked pending
> Google IAM/resource configuration and Vercel environment values.** Local
> mocked tests and the production build pass. No live Google token exchange,
> Sheet/Drive operation, OAuth callback, or deployed HTTP smoke test has been
> verified.

## Fixed goal

Keep the application architecture as **Google Sheets for structured data and
Google Drive for proof-of-payment files**. Supabase is not the application
database or storage backend, and no Supabase migration is part of this work.

- A proof-of-payment JPG, PNG, WebP, or PDF is uploaded to **Google Drive**.
- The `payments` Sheet row stores metadata/reference only, including
  `payment_id`, `application_id`, `email`, `drive_file_id`, `file_url`,
  `status`, `reviewed_by`, `reviewed_at`, and `batch`.
- Proof binaries are never stored in a Sheet row or database blob.
- Google sign-in for application users remains separate from the server's
  authorization to read/write Sheets and Drive.

## Decision and history

On 2026-12-26, Google Cloud reported that service-account key creation was
disabled by organization policy `iam.disableServiceAccountKeyCreation`. No JSON
key was created or shared, and the policy was not bypassed. The earlier idea of
adding a JSON key directly to the Vercel dashboard was superseded when the user
explicitly chose **service account + Workload Identity Federation (WIF)** and
then approved **WIF implementation**.

The approved route is keyless WIF through a service account. It does not create
or require a service-account JSON key. Google Cloud administrator setup is still
required; WIF is not a guaranteed workaround for Sheets/Drive permissions.

## Implemented adapter

- `lib/google/workload-identity.ts` creates a `GoogleAuth` backed by
  `ExternalAccountClient`/`IdentityPoolClient` and a programmatic subject-token
  supplier. It does not parse `GOOGLE_SERVICE_ACCOUNT_JSON`.
- `lib/google/sheets.ts` lazily creates that auth object behind the existing
  `getGoogleAuth()` interface. `lib/google/drive.ts` continues to reuse the same
  interface.
- `@vercel/oidc` obtains Vercel's OIDC token only when Google auth needs to
  refresh a token. It is not read during module initialization.
- The Google STS audience is
  `//iam.googleapis.com/projects/<project-number>/locations/global/workloadIdentityPools/<pool-id>/providers/<provider-id>`.
- The Vercel custom-audience exchange uses the equivalent
  `https://iam.googleapis.com/...` URL by default. `GCP_AUDIENCE` can override
  it with the exact default-audience URL shown in the Google provider details.
- The federated token is exchanged through
  `https://iamcredentials.googleapis.com/.../generateAccessToken` for the
  configured service account. Google auth caches the resulting short-lived
  access token and refreshes it when needed.
- The required backend settings are `GCP_PROJECT_NUMBER`,
  `GCP_SERVICE_ACCOUNT_EMAIL`, `GCP_WORKLOAD_IDENTITY_POOL_ID`, and
  `GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID`. `GCP_PROJECT_ID` is optional for
  this app's Sheets/Drive calls. Vercel injects its OIDC token automatically;
  do not store that token in source, `.env`, or chat.
- `package.json` requires Node.js 22 or newer for `@vercel/oidc`. The connected
  Vercel project reports Node 26.x, which satisfies this requirement.

NextAuth Google sign-in still separately uses `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`. The WIF adapter does not replace or expose that OAuth
client secret.

## Google/Vercel configuration still required

No Google pool, provider, service-account key, IAM binding, or Vercel WIF
environment variable was created by the adapter implementation. An
administrator must complete the following before live deployment:

1. Confirm or create a dedicated Workload Identity Pool and OIDC provider with
   the approval required by the Google organization. Use the Vercel issuer
   matching the project's issuer mode: team mode uses
   `https://oidc.vercel.com/[TEAM_SLUG]`; global mode uses
   `https://oidc.vercel.com`. Map `google.subject` to `assertion.sub` and select
   **Default audience** (recommended). A custom-audience token always uses the
   team issuer, even when the project uses global issuer mode.
2. Enable the IAM, Security Token Service, and IAM Credentials APIs with the
   required administrator approval. Keep Sheets and Drive APIs enabled.
3. Reuse the approved service account, or have an administrator create a
   dedicated one. Never create/download a key for it.
4. Grant `roles/iam.workloadIdentityUser` on the target service account only to
   specific Vercel project/environment principals, not to the whole pool. Use
   separate preview and production trust policies where appropriate. The
   console's **Grant access using Service Account impersonation** flow can create
   this binding.
5. Give the service account least-privilege access to the existing master Sheet
   and Drive folder. Do not make proof files public or move existing resources.
6. Add the non-secret Google resource values to Vercel using the names above.
   Do not invent IDs; copy them from the Google provider/service-account
   details. Add `GCP_AUDIENCE` only if the provider's exact default-audience URL
   differs from the derived value.

The connected Vercel project currently reports OIDC enabled in team-issuer mode
with issuer `https://oidc.vercel.com/acti5`. Its production OIDC subject is
`owner:acti5:project:acti-control-center:environment:production`; the preview
subject uses `environment:preview`. These values must match the Google provider
and IAM trust configuration. The WIF `GCP_*` variables are not currently present
in the project metadata.

## Verification completed

The following all exited successfully after the adapter change:

- `npm run test:proof-upload`
- `npm run test:membership`
- `npm run test:security`
- `npm run test:wif` — mocked Vercel OIDC → Google STS → service-account
  impersonation, including lazy lookup, audience/scope assertions, and caching
- `npm run lint`
- `npx tsc --noEmit`
- `npm run build`

A local production-server smoke test with a throwaway local NextAuth secret
returned 200 for `/`, `/login`, `/api/auth/session`, `/api/csrf`, and
`/directory`; `/dashboard` returned 307 and unauthenticated POST `/api/payments`
returned 401. This is not a live Google integration test.

Still required after configuration: real Vercel OIDC token exchange, a Sheet
read/write, a test Drive upload, the production Google OAuth callback, and a
successful deployed HTTP smoke test. Do not treat mocked tests or a READY
deployment as proof of those operations.

## Preserved application and security behavior

- Drive uploads continue to use `<program_code>/<batch>/` beneath
  `GOOGLE_DRIVE_FOLDER_ID`. Server-side filenames currently use
  `LASTNAME_PROGRAM_BATCH.ext`; unresolved missing batches are blocked. The
  exact separator, duplicate-last-name handling, and legacy missing-batch policy
  remain unconfirmed and are not changed by this authentication work.
- Sheets remains the structured metadata store; Drive remains the non-public
  proof-binary store. Existing Google resources must be reused.
- Membership Information page access retains the optional password, scrypt hash
  only, locked-props/RSC redaction, CSRF/honeypot unlock, signed HttpOnly cookie
  with an eight-hour lifetime, server-side expiry/replay rejection, and
  invalidation after password changes.
- Draft/default profiles, published `/p/[qr_token]` pages, confirmed soft
  deletion, and 24-month Asia/Manila renewals are unchanged.
- Existing admin authorization, CSRF, honeypot, and password-redaction behavior
  is unchanged.

## Vercel settings to verify securely

- Production `NEXTAUTH_URL` is configured as
  `https://acti-control-center.vercel.app`.
- The production Google OAuth callback must be
  `https://acti-control-center.vercel.app/api/auth/callback/google`.
- `PUBLIC_BASE_URL` was verified in Production as
  `https://acti-control-center.vercel.app`; only that public URL was decrypted.
- `NEXTAUTH_SECRET` has a sensitive metadata entry, but its value was not
  decrypted. Verify its presence/strength in the Vercel dashboard without
  displaying it.
- `GOOGLE_CLIENT_SECRET` remains flagged `readable-secret` by Vercel metadata.
  It was not decrypted or changed. Review/rotate or change its visibility through
  the dashboard as appropriate; do not paste it into chat or source control.

## References

- Vercel GCP OIDC guide:
  https://vercel.com/docs/oidc/gcp
- Vercel OIDC reference:
  https://vercel.com/docs/oidc/reference
- Google service-account impersonation:
  https://docs.cloud.google.com/iam/docs/service-account-impersonation
- Google WIF credential configuration and grants:
  https://cloud.google.com/iam/docs/workload-download-cred-and-grant-access
- Google WIF best practices:
  https://cloud.google.com/iam/docs/best-practices-for-using-workload-identity-federation
