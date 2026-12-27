# APP — Membership + Passers Directory: Architecture Plan (v3)

> **Primary site:** Next.js on Vercel. **Backend:** Google Sheets + Google Drive.
> **Auth:** Google sign-in with the registered email. No Supabase replacement.
> **Blogger is excluded:** no Blogger page creation, synchronization, migration,
> or mirroring. The directory and profiles live in this app.

## 1. Decisions
- **Backend:** Google Sheets (data) + Google Drive (proof files).
- **Login:** Google OAuth; only registered passer/admin emails get access.
- **Import:** admin uploads `.xlsx`/`.csv` or pastes a published/shared Google Sheet link.
- **Display:** integrated in-app at `/directory` and `/p/[qr_token]`.
- **Student editing:** testimonial only; the application PATCH API rejects all
  other editable fields.
- **Public privacy:** directory and QR profiles show name, membership status,
  and valid-from/valid-until dates; email and internal membership fields stay
  hidden.
- **Deploy:** Vercel auto-deploy on `git push`; no manual Blogger upload.

## 2. Master Sheet tabs
- **passers**: `passer_id` | `program_code` | `full_name` | `email` | `status` | `qr_token` | `imported_at` | `batch`
- **applications**: `application_id` | `passer_id` | `email` | `program_code` | `status` | `applied_at` | `testimonial` | `batch` | `review_scope` | `review_note` | `reviewed_by` | `reviewed_at` | `tracking_number` | `tracking_url` | `tracking_status` | `tracking_updated_at` | `tracking_updated_by`
- **payments**: `payment_id` | `application_id` | `email` | `drive_file_id` | `file_url` | `status` | `reviewed_by` | `reviewed_at` | `batch` | `review_scope` | `review_note`
- **programs**: `code` | `display_name` | `heading_label` | `theme_color` | `bank_name` | `account_name` | `account_number` | `fee`
- **admins**: `email` | `role`
- **memberships**: `membership_id` | `passer_id` | `email` | `program_code` | `valid_from` | `valid_until` | `renewal_period_months` | `renewal_count` | `last_renewed_at` | `created_at` | `updated_at` | `notes`
- **renewal_logs**: `log_id` | `membership_id` | `passer_id` | `email` | `admin_email` | `old_valid_from` | `old_valid_until` | `new_valid_from` | `new_valid_until` | `period_months` | `reason` | `created_at` | `idempotency_key`
- **pages**: `page_id` | `passer_id` | `title` | `photo_url` | `lms_url` | `profile_content` | `membership_content` | `status` | `exam_status` | `published_at` | `created_at` | `updated_at` | `deleted_at`
- **page_logs**: `log_id` | `page_id` | `passer_id` | `admin_email` | `action` | `reason` | `created_at`
- **page_secrets**: `page_id` | `password_hash` | `updated_at` (scrypt hash only; never plain text)
- **activity_logs**: `log_id` | `entity_type` | `entity_id` | `passer_id` | `email` | `actor_email` | `action` | `old_value` | `new_value` | `note` | `created_at` (private audit only)
- **notifications**: `notification_id` | `entity_type` | `entity_id` | `passer_id` | `email` | `event` | `recipient` | `status` | `provider` | `error` | `created_at` (private delivery audit only)

The Sheets helper creates missing tabs and headers automatically. The `batch`
columns are appended during migration, so existing Sheet columns and rows are
not rewritten.

Proof binaries are stored under
`<GOOGLE_DRIVE_FOLDER_ID>/<program_code>/<batch>/`. The server-generated filename
uses the passer's last name, program code, and batch, for example
`DELA CRUZ_NCB_2026-Batch-1.pdf`. A missing batch prevents a new upload rather
than guessing a destination; existing Drive files are not reorganized.

## 3. Renewal rules (confirmed)
- **Default renewal period: 24 months (2 years).**
- Dates are date-only `YYYY-MM-DD` values; “today” uses **Asia/Manila**.
- Example: membership starting **December 31, 2026** with a 24-month period
  has `valid_until = December 31, 2028`.
- **Active/expiring member renewed before expiry:** keep the original
  `valid_from` and extend the old `valid_until` by the renewal period.
- **Expired member renewed after expiry:** start a new period from the renewal
  date instead of remaining expired.
- Statuses: `upcoming`, `active`, `expiring` (within 30 days), `expired`, and
  `none` (no membership date).
- Combined approval of the application and latest proof initializes membership
  validity. Re-approving an already approved payment does not extend it twice.
- Proof-only correction leaves the application pending/active. Application-only
  correction leaves a pending proof untouched; combined correction rejects both
  so the student can replace both. Feedback and audit events identify the scope.
- Every renewal writes a row to `renewal_logs` with the admin email, old/new
  dates, period, reason, and timestamp.

## 4. Routes
| Route | Who | Purpose |
|---|---|---|
| `/admin/import` | Admin | Upload `.xlsx`/`.csv` or paste a public Google Sheet link → import passers. |
| `/admin/programs` | Admin | Edit per-program branding, bank account, and fee. |
| `/admin/monitoring` | Admin | Filter/export applications; combined application + proof review; scoped corrections; manual tracking and notification history. |
| `/api/admin/monitoring/export` | Admin API | Download the currently filtered results as `.xlsx`. |
| `/api/applications/[id]/review` | Admin API | Combined approval or proof/application/both correction transition. |
| `/api/applications/[id]/tracking` | Admin API | Save manual tracking details and send a tracking email. |
| `/admin/renewals` | Admin | Search/filter members; review expiry; Renew/Set validity. |
| `/admin/pages` | Admin | Manage student profile pages, publish status, preview, and confirmed deletion. |
| `/admin/pages/new` | Admin | Create a draft student page. |
| `/admin/pages/[pageId]/edit` | Admin | Edit page content, photo/LMS URLs, exam result, and publish status. |
| `/admin/pages/[pageId]/preview` | Admin | Preview draft or published content without changing public visibility. |
| `/api/admin/pages` | Admin API | Create/list student pages with admin + CSRF checks. |
| `/api/admin/pages/[pageId]` | Admin API | Update/publish or confirmed-delete a student page. |
| `/login` | Passer/admin | Google sign-in. |
| `/dashboard` | Passer | Apply/edit testimonial, upload proof, see membership status and validity dates. |
| `/directory` | Public | Names with membership status/validity dates, grouped by program; no emails. |
| `/p/[qr_token]` | Public | Public profile/certificate with QR and current membership validity. |
| `/api/admin/renewals/[passerId]` | Admin API | Authorized server-side renewal action. |

## 5. Admin student page manager (implemented)
- UI reference: the Blogger screenshots. **No Blogger API writes, sync status,
  migration, or mirroring.** Pages are managed in this own site.
- The `pages` tab stores stable `page_id`, `passer_id`, `title`, `photo_url`,
  `lms_url`, structured profile/membership content, `status` (draft/published/
  deleted), `exam_status`, timestamps, and `deleted_at`. Arbitrary Blogger HTML
  is not stored.
- The `page_logs` tab records create/update/publish/unpublish/delete actions,
  admin email, reason, and timestamp.
- `/admin/pages` lists passers and their page status. Create, edit, preview,
  publish/unpublish, and update use the existing `/p/[qr_token]` public URL, so
  changing a title does not change the URL.
- Published pages show Member Profile and Membership Information tabs, optional
  photo and LMS link, membership dates, exam result, and QR. Draft pages keep
  the existing default public profile; deleted pages return 404.
- **Failed examinee workflow (confirmed):** the admin can choose **Fail & delete**
  or **Delete**. The dialog requires typing `DELETE`; the API also requires
  `confirmDelete=true` and `confirmationText=DELETE`. Deletion is a soft delete:
  only the page is hidden, never the passer or membership record. Server-side
  admin authorization, CSRF protection, honeypot checks, and an audit log are
  required. No automatic deletion occurs without admin confirmation.
- Membership Information password protection is optional per page. The
  `page_secrets` tab stores only a scrypt hash; a successful public unlock sets
  an HttpOnly signed access cookie (eight hours) and requires CSRF + honeypot
  checks. While a published page is locked, full membership records and protected
  page fields are omitted from the client/RSC payload. The QR profile includes
  only the public validity dates and derived status—never email, membership IDs,
  renewal history, notes, or protected content.
- Optional later work: direct photo upload. Current photo input accepts a public
  image URL.

## 6. Security
- Backend Google access uses short-lived Vercel OIDC and Workload Identity Federation; no service-account JSON key or private key is stored in the repository.
- Admin mutations require a server-side admin session **and** a double-submit
  CSRF token (`/api/csrf` + `x-csrf-token`).
- Public and admin forms (apply, proof upload, import, renewal, and student
  pages) include honeypot checks where applicable. The honeypot is
  defense-in-depth only, not a substitute for authentication, CSRF protection,
  validation, or audit logging.

## 7. Tradeoffs
- Sheets API quotas are fine for an MVP with hundreds to low-thousands of
  members; Drive stores proof files.
- Public profile routes read only public membership fields; proofs remain in
  Drive with explicit sharing.

## 8. Implementation status
- Implemented: Google auth, Sheets/Drive helpers, Excel/CSV/Google Sheet import,
  applications, proofs, program branding, combined review/corrections, filtered
  XLSX export, manual tracking/status email relay, notification audit history,
  monitoring, directory/QR profiles, renewal board/API, membership status on
  dashboard/public profile, admin student page manager, page audit log,
  confirmed soft deletion, optional Membership Information password protection,
  CSRF checks, and honeypots.
- Optional later work: direct photo upload (section 5).
