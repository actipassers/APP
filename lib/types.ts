export type Role = "passer" | "admin" | null;

export interface Program {
  code: string;
  display_name: string;
  heading_label: string;
  theme_color: string;
  bank_name: string;
  account_name: string;
  account_number: string;
  fee: number;
}

export interface Passer {
  passer_id: string;
  program_code: string;
  batch: string;
  full_name: string;
  email: string;
  status: string;
  qr_token: string;
  imported_at: string;
}

export interface Application {
  application_id: string;
  passer_id: string;
  email: string;
  program_code: string;
  batch: string;
  status: string;
  applied_at: string;
  testimonial: string;
}

export interface Payment {
  payment_id: string;
  application_id: string;
  email: string;
  batch: string;
  drive_file_id: string;
  file_url: string;
  status: string;
  reviewed_by: string;
  reviewed_at: string;
}

export interface Membership {
  membership_id: string;
  passer_id: string;
  email: string;
  program_code: string;
  /** Date-only values in YYYY-MM-DD format, using Asia/Manila for "today". */
  valid_from: string;
  valid_until: string;
  renewal_period_months: number;
  renewal_count: number;
  last_renewed_at: string;
  created_at: string;
  updated_at: string;
  notes: string;
}

export interface RenewalLog {
  log_id: string;
  membership_id: string;
  passer_id: string;
  email: string;
  admin_email: string;
  old_valid_from: string;
  old_valid_until: string;
  new_valid_from: string;
  new_valid_until: string;
  period_months: number;
  reason: string;
  created_at: string;
}

/**
 * A private, authenticated audit event for membership workflows.
 * These logs are never included in public profile payloads.
 */
export interface ActivityLog {
  log_id: string;
  entity_type: "application" | "payment" | "passer" | "membership";
  entity_id: string;
  passer_id: string;
  email: string;
  actor_email: string;
  action: string;
  old_value: string;
  new_value: string;
  note: string;
  created_at: string;
}

export type StudentPageStatus = "draft" | "published" | "deleted";
export type ExamStatus = "not_set" | "passed" | "failed";

export interface StudentPage {
  page_id: string;
  passer_id: string;
  title: string;
  photo_url: string;
  lms_url: string;
  profile_content: string;
  membership_content: string;
  status: StudentPageStatus;
  exam_status: ExamStatus;
  published_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string;
}

export interface PageLog {
  log_id: string;
  page_id: string;
  passer_id: string;
  admin_email: string;
  action: "created" | "updated" | "published" | "unpublished" | "deleted";
  reason: string;
  created_at: string;
}

/** Admin-safe page data: never send internal/deleted flags to the browser. */
export type AdminStudentPage = Omit<StudentPage, "deleted_at"> & {
  has_page: true;
};
