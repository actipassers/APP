import { google } from "googleapis";
import { randomUUID } from "crypto";
import { parse } from "csv-parse/sync";
import { PROGRAMS } from "../programs";
import {
  Program,
  Passer,
  Application,
  Payment,
  Membership,
  RenewalLog,
  ActivityLog,
  NotificationLog,
  StudentPage,
  PageLog,
  StudentPageStatus,
  ExamStatus,
  CorrectionScope,
  ReviewDecision,
} from "../types";
import {
  calculateRenewal,
  DEFAULT_RENEWAL_MONTHS,
  findMembershipForPasser,
} from "../membership";
import { getReviewTransition } from "../workflow";
import { hashPassword, verifyPassword } from "../password";
import { createWorkloadIdentityAuth } from "./workload-identity";

const SHEET_ID = process.env.GOOGLE_SHEET_ID || "";
const API_KEY = process.env.GOOGLE_SHEETS_API_KEY || "";

const TABS = {
  passers: "passers",
  programs: "programs",
  applications: "applications",
  payments: "payments",
  admins: "admins",
  memberships: "memberships",
  renewal_logs: "renewal_logs",
  activity_logs: "activity_logs",
  pages: "pages",
  page_logs: "page_logs",
  page_secrets: "page_secrets",
  notifications: "notifications",
} as const;

const HEADERS: Record<string, string[]> = {
  passers: [
    "passer_id",
    "program_code",
    "full_name",
    "email",
    "status",
    "qr_token",
    "imported_at",
    // Append new fields so existing Sheet columns and rows stay in place.
    "batch",
  ],
  programs: [
    "code",
    "display_name",
    "heading_label",
    "theme_color",
    "bank_name",
    "account_name",
    "account_number",
    "fee",
  ],
  applications: [
    "application_id",
    "passer_id",
    "email",
    "program_code",
    "status",
    "applied_at",
    "testimonial",
    "batch",
    // Append review metadata so existing Sheet columns and rows stay in place.
    "review_scope",
    "review_note",
    "reviewed_by",
    "reviewed_at",
    "tracking_number",
    "tracking_url",
    "tracking_status",
    "tracking_updated_at",
    "tracking_updated_by",
  ],
  payments: [
    "payment_id",
    "application_id",
    "email",
    "drive_file_id",
    "file_url",
    "status",
    "reviewed_by",
    "reviewed_at",
    "batch",
    "review_scope",
    "review_note",
  ],
  admins: ["email", "role"],
  memberships: [
    "membership_id",
    "passer_id",
    "email",
    "program_code",
    "valid_from",
    "valid_until",
    "renewal_period_months",
    "renewal_count",
    "last_renewed_at",
    "created_at",
    "updated_at",
    "notes",
  ],
  renewal_logs: [
    "log_id",
    "membership_id",
    "passer_id",
    "email",
    "admin_email",
    "old_valid_from",
    "old_valid_until",
    "new_valid_from",
    "new_valid_until",
    "period_months",
    "reason",
    "created_at",
    "idempotency_key",
  ],
  activity_logs: [
    "log_id",
    "entity_type",
    "entity_id",
    "passer_id",
    "email",
    "actor_email",
    "action",
    "old_value",
    "new_value",
    "note",
    "created_at",
  ],
  pages: [
    "page_id",
    "passer_id",
    "title",
    "photo_url",
    "lms_url",
    "profile_content",
    "membership_content",
    "status",
    "exam_status",
    "published_at",
    "created_at",
    "updated_at",
    "deleted_at",
  ],
  page_logs: [
    "log_id",
    "page_id",
    "passer_id",
    "admin_email",
    "action",
    "reason",
    "created_at",
  ],
  page_secrets: ["page_id", "password_hash", "updated_at"],
  notifications: [
    "notification_id",
    "entity_type",
    "entity_id",
    "passer_id",
    "email",
    "event",
    "recipient",
    "status",
    "provider",
    "error",
    "created_at",
  ],
};

type Row = Record<string, string>;

let _auth: ReturnType<typeof createWorkloadIdentityAuth> | null = null;
const knownTabs = new Set<string>();

function googleAuth() {
  if (!_auth) _auth = createWorkloadIdentityAuth();
  return _auth;
}

export function getGoogleAuth() {
  return googleAuth();
}

function client() {
  if (!SHEET_ID) throw new Error("GOOGLE_SHEET_ID is not configured.");
  return google.sheets({ version: "v4", auth: googleAuth() });
}

function colLetter(n: number) {
  let s = "";
  n++;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

async function ensureTab(tab: string) {
  if (knownTabs.has(tab)) return;
  const sheets = client();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: SHEET_ID,
    fields: "sheets.properties.title",
  });
  const titles = (meta.data.sheets || [])
    .map((sheet) => sheet.properties?.title)
    .filter((title): title is string => Boolean(title));
  if (!titles.includes(tab)) {
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SHEET_ID,
        requestBody: {
          requests: [{ addSheet: { properties: { title: tab } } }],
        },
      });
    } catch (error) {
      // Another request may have created the tab between the read and write.
      const retry = await sheets.spreadsheets.get({
        spreadsheetId: SHEET_ID,
        fields: "sheets.properties.title",
      });
      const retryTitles = (retry.data.sheets || [])
        .map((sheet) => sheet.properties?.title)
        .filter((title): title is string => Boolean(title));
      if (!retryTitles.includes(tab)) throw error;
    }
  }
  knownTabs.add(tab);
}

async function ensureHeaders(tab: string) {
  const headers = HEADERS[tab];
  if (!headers) throw new Error(`Unknown sheet tab: ${tab}`);
  await ensureTab(tab);
  const sheets = client();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: `${tab}!A1:Z1`,
  });
  const existing = (res.data.values?.[0] || []).map((value) => String(value));
  // Google can return trailing empty cells; they are not header changes.
  while (existing.length > 0 && !existing[existing.length - 1].trim()) {
    existing.pop();
  }
  const matches =
    existing.length >= headers.length &&
    headers.every((header, i) => existing[i] === header);
  if (matches) return;

  // A known prefix may be an older schema (before batch, review metadata, or
  // both). Append only the missing header cells; never shift existing columns.
  const isKnownPrefix =
    existing.length > 0 &&
    existing.length < headers.length &&
    existing.every((header, i) => header === headers[i]);
  if (isKnownPrefix) {
    const addedHeaders = headers.slice(existing.length);
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `${tab}!${colLetter(existing.length)}1:${colLetter(headers.length - 1)}1`,
      valueInputOption: "RAW",
      requestBody: { values: [addedHeaders] },
    });
    return;
  }

  if (existing.some((cell) => cell.trim())) {
    throw new Error(
      `The ${tab} tab has unexpected headers. Expected: ${headers.join(", ")}.`,
    );
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${tab}!A1:${colLetter(headers.length - 1)}1`,
    valueInputOption: "RAW",
    requestBody: { values: [headers] },
  });
}

async function readTab(tab: string): Promise<Row[]> {
  await ensureHeaders(tab);
  const res = await client().spreadsheets.values.get({
    spreadsheetId: SHEET_ID,
    range: tab,
  });
  const rows = res.data.values || [];
  if (rows.length < 2) return [];
  const header = rows[0].map((value) => String(value));
  return rows
    .slice(1)
    .filter((row) => row.some((cell) => String(cell).trim()))
    .map((row) => {
      const record: Row = {};
      header.forEach((key, i) => {
        record[key] = row[i] == null ? "" : String(row[i]);
      });
      return record;
    });
}

async function appendRows(tab: string, rows: string[][]) {
  if (rows.length === 0) return;
  await ensureHeaders(tab);
  await client().spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${tab}!A:A`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: rows },
  });
}

async function updateRow(tab: string, row: number, values: string[]) {
  await client().spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${tab}!A${row}:${colLetter(values.length - 1)}${row}`,
    valueInputOption: "RAW",
    requestBody: { values: [values] },
  });
}

/** Update related rows in one Sheets request to avoid split application/proof writes. */
async function updateRows(
  updates: { tab: string; row: number; values: string[] }[],
) {
  if (updates.length === 0) return;
  await client().spreadsheets.values.batchUpdate({
    spreadsheetId: SHEET_ID,
    requestBody: {
      valueInputOption: "RAW",
      data: updates.map(({ tab, row, values }) => ({
        range: `${tab}!A${row}:${colLetter(values.length - 1)}${row}`,
        majorDimension: "ROWS",
        values: [values],
      })),
    },
  });
}

async function setCell(tab: string, row: number, col: number, value: string) {
  await client().spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${tab}!${colLetter(col)}${row}`,
    valueInputOption: "RAW",
    requestBody: { values: [[value]] },
  });
}

async function rowIndexBy(
  tab: string,
  col: string,
  val: string,
): Promise<number | null> {
  const data = await readTab(tab);
  const idx = data.findIndex((row) => row[col] === val);
  return idx === -1 ? null : idx + 2;
}

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function toPasser(row: Row): Passer {
  return {
    passer_id: text(row.passer_id),
    program_code: text(row.program_code).toUpperCase(),
    batch: text(row.batch).trim(),
    full_name: text(row.full_name),
    email: text(row.email).toLowerCase(),
    status: text(row.status) || "imported",
    qr_token: text(row.qr_token),
    imported_at: text(row.imported_at),
  };
}

function toProgram(row: Row): Program {
  const rawFee = text(row.fee).trim();
  const parsedFee = Number(rawFee);
  return {
    code: text(row.code).toUpperCase(),
    display_name: text(row.display_name),
    heading_label: text(row.heading_label),
    theme_color: text(row.theme_color) || "#0E7490",
    bank_name: text(row.bank_name),
    account_name: text(row.account_name),
    account_number: text(row.account_number),
    fee: rawFee && Number.isFinite(parsedFee) ? parsedFee : 350,
  };
}

function toApplication(row: Row): Application {
  return {
    application_id: text(row.application_id),
    passer_id: text(row.passer_id),
    email: text(row.email).toLowerCase(),
    program_code: text(row.program_code).toUpperCase(),
    batch: text(row.batch).trim(),
    status: text(row.status).trim().toLowerCase() || "pending",
    applied_at: text(row.applied_at),
    testimonial: text(row.testimonial),
    review_scope: normalizeReviewScope(row.review_scope),
    review_note: text(row.review_note),
    reviewed_by: text(row.reviewed_by).toLowerCase(),
    reviewed_at: text(row.reviewed_at),
    tracking_number: text(row.tracking_number).trim(),
    tracking_url: text(row.tracking_url).trim(),
    tracking_status: text(row.tracking_status).trim(),
    tracking_updated_at: text(row.tracking_updated_at),
    tracking_updated_by: text(row.tracking_updated_by).toLowerCase(),
  };
}

function toPayment(row: Row): Payment {
  return {
    payment_id: text(row.payment_id),
    application_id: text(row.application_id),
    email: text(row.email).toLowerCase(),
    batch: text(row.batch).trim(),
    drive_file_id: text(row.drive_file_id),
    file_url: text(row.file_url),
    status: text(row.status).trim().toLowerCase() || "pending",
    reviewed_by: text(row.reviewed_by).toLowerCase(),
    reviewed_at: text(row.reviewed_at),
    review_scope: normalizeReviewScope(row.review_scope),
    review_note: text(row.review_note),
  };
}

function normalizeReviewScope(value: unknown): CorrectionScope | undefined {
  const scope = text(value).trim().toLowerCase();
  return ["combined", "proof", "application", "both"].includes(scope)
    ? (scope as CorrectionScope)
    : undefined;
}

function toMembership(row: Row): Membership {
  const period = Number.parseInt(text(row.renewal_period_months), 10);
  const count = Number.parseInt(text(row.renewal_count), 10);
  return {
    membership_id: text(row.membership_id),
    passer_id: text(row.passer_id),
    email: text(row.email).toLowerCase(),
    program_code: text(row.program_code).toUpperCase(),
    valid_from: text(row.valid_from),
    valid_until: text(row.valid_until),
    renewal_period_months:
      Number.isFinite(period) && period > 0 ? period : DEFAULT_RENEWAL_MONTHS,
    renewal_count: Number.isFinite(count) && count >= 0 ? count : 0,
    last_renewed_at: text(row.last_renewed_at),
    created_at: text(row.created_at),
    updated_at: text(row.updated_at),
    notes: text(row.notes),
  };
}

function membershipRow(membership: Membership): string[] {
  return HEADERS.memberships.map((header) => {
    const value = membership[header as keyof Membership];
    return value == null ? "" : String(value);
  });
}

function renewalLogRow(log: RenewalLog): string[] {
  return HEADERS.renewal_logs.map((header) => {
    const value = log[header as keyof RenewalLog];
    return value == null ? "" : String(value);
  });
}

function toRenewalLog(row: Row): RenewalLog {
  const period = Number.parseInt(text(row.period_months), 10);
  return {
    log_id: text(row.log_id),
    membership_id: text(row.membership_id),
    passer_id: text(row.passer_id),
    email: text(row.email).toLowerCase(),
    admin_email: text(row.admin_email).toLowerCase(),
    old_valid_from: text(row.old_valid_from),
    old_valid_until: text(row.old_valid_until),
    new_valid_from: text(row.new_valid_from),
    new_valid_until: text(row.new_valid_until),
    period_months:
      Number.isFinite(period) && period > 0 ? period : DEFAULT_RENEWAL_MONTHS,
    reason: text(row.reason),
    created_at: text(row.created_at),
    idempotency_key: text(row.idempotency_key),
  };
}

function toActivityLog(row: Row): ActivityLog {
  const rawType = text(row.entity_type).toLowerCase();
  const entityType: ActivityLog["entity_type"] = [
    "application",
    "payment",
    "passer",
    "membership",
  ].includes(rawType)
    ? (rawType as ActivityLog["entity_type"])
    : "application";
  return {
    log_id: text(row.log_id),
    entity_type: entityType,
    entity_id: text(row.entity_id),
    passer_id: text(row.passer_id),
    email: text(row.email).toLowerCase(),
    actor_email: text(row.actor_email).toLowerCase(),
    action: text(row.action),
    old_value: text(row.old_value),
    new_value: text(row.new_value),
    note: text(row.note),
    created_at: text(row.created_at),
  };
}

function activityLogRow(log: ActivityLog): string[] {
  return HEADERS.activity_logs.map((header) => {
    const value = log[header as keyof ActivityLog];
    return value == null ? "" : String(value);
  });
}

function applicationRow(application: Application): string[] {
  return HEADERS.applications.map((header) =>
    text(application[header as keyof Application]),
  );
}

function paymentRow(payment: Payment): string[] {
  return HEADERS.payments.map((header) =>
    text(payment[header as keyof Payment]),
  );
}

function notificationLogRow(log: NotificationLog): string[] {
  return HEADERS.notifications.map((header) =>
    text(log[header as keyof NotificationLog]),
  );
}

async function writeActivityLog(input: {
  entity_type: ActivityLog["entity_type"];
  entity_id: string;
  passer_id?: string;
  email: string;
  actor_email: string;
  action: string;
  old_value?: string;
  new_value?: string;
  note?: string;
  created_at?: string;
}): Promise<ActivityLog> {
  const now = input.created_at || new Date().toISOString();
  const log: ActivityLog = {
    log_id: `AL_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    passer_id: input.passer_id || "",
    email: input.email.toLowerCase(),
    actor_email: input.actor_email.toLowerCase(),
    action: input.action,
    old_value: text(input.old_value).trim().slice(0, 2000),
    new_value: text(input.new_value).trim().slice(0, 2000),
    note: text(input.note).trim().slice(0, 1000),
    created_at: now,
  };
  await appendRows(TABS.activity_logs, [activityLogRow(log)]);
  return log;
}

/** Record delivery attempts without exposing credentials or message contents. */
export async function writeNotificationLog(input: {
  entity_type: NotificationLog["entity_type"];
  entity_id: string;
  passer_id?: string;
  email: string;
  event: string;
  recipient: string;
  status: NotificationLog["status"];
  provider?: string;
  error?: string;
  created_at?: string;
}): Promise<NotificationLog> {
  const log: NotificationLog = {
    notification_id: `N_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    passer_id: input.passer_id || "",
    email: input.email.toLowerCase(),
    event: text(input.event).trim().slice(0, 100),
    recipient: input.recipient.toLowerCase(),
    status: input.status,
    provider: text(input.provider || "email-relay").trim().slice(0, 100),
    error: text(input.error).trim().slice(0, 500),
    created_at: input.created_at || new Date().toISOString(),
  };
  await appendRows(TABS.notifications, [notificationLogRow(log)]);
  return log;
}

function toStudentPage(row: Row): StudentPage {
  const rawStatus = text(row.status).toLowerCase();
  const status: StudentPageStatus = ["draft", "published", "deleted"].includes(
    rawStatus,
  )
    ? (rawStatus as StudentPageStatus)
    : "draft";
  const rawExamStatus = text(row.exam_status).toLowerCase();
  const exam_status: ExamStatus = ["passed", "failed"].includes(rawExamStatus)
    ? (rawExamStatus as ExamStatus)
    : "not_set";
  return {
    page_id: text(row.page_id),
    passer_id: text(row.passer_id),
    title: text(row.title),
    photo_url: text(row.photo_url),
    lms_url: text(row.lms_url),
    profile_content: text(row.profile_content),
    membership_content: text(row.membership_content),
    status,
    exam_status,
    published_at: text(row.published_at),
    created_at: text(row.created_at),
    updated_at: text(row.updated_at),
    deleted_at: text(row.deleted_at),
  };
}

function pageRow(page: StudentPage): string[] {
  return HEADERS.pages.map((header) => {
    const value = page[header as keyof StudentPage];
    return value == null ? "" : String(value);
  });
}

function pageLogRow(log: PageLog): string[] {
  return HEADERS.page_logs.map((header) => {
    const value = log[header as keyof PageLog];
    return value == null ? "" : String(value);
  });
}

function cleanPageText(value: unknown, maxLength: number): string {
  return text(value).trim().slice(0, maxLength);
}

function cleanPageUrl(
  value: unknown,
  label: string,
  { allowHttp = true }: { allowHttp?: boolean } = {},
): string {
  const raw = text(value);
  if (raw.length > 2000) {
    throw new Error(`${label} is too long.`);
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    throw new Error(`${label} contains invalid characters.`);
  }
  const url = raw.trim();
  if (!url) return "";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${label} must be a valid URL.`);
  }
  if (
    parsed.protocol !== "https:" &&
    !(allowHttp && parsed.protocol === "http:")
  ) {
    throw new Error(
      `${label} must be a valid ${allowHttp ? "http(s)" : "HTTPS"} URL.`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not contain credentials.`);
  }
  return url;
}

function cleanPhotoUrl(value: unknown): string {
  const url = cleanPageUrl(value, "Photo URL");
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "drive.google.com") {
      const id =
        parsed.pathname.match(/\/file\/d\/([^/]+)/)?.[1] ||
        parsed.searchParams.get("id");
      if (id) {
        return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}`;
      }
    }
  } catch {
    // cleanPageUrl already validated the URL.
  }
  return url;
}

async function writePageLog(
  page: StudentPage,
  adminEmail: string,
  action: PageLog["action"],
  reason: string,
) {
  const log: PageLog = {
    log_id: `PL_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    page_id: page.page_id,
    passer_id: page.passer_id,
    admin_email: adminEmail.toLowerCase(),
    action,
    reason: cleanPageText(reason, 500) || "Admin page update",
    created_at: new Date().toISOString(),
  };
  await appendRows(TABS.page_logs, [pageLogRow(log)]);
  return log;
}

async function setPasserStatus(
  passer: Pick<Passer, "passer_id" | "email">,
  status: string,
) {
  const rows = await readTab(TABS.passers);
  // A non-empty passer ID is authoritative. Email is only a compatibility
  // fallback for legacy rows that do not have an ID of their own.
  let idx = passer.passer_id
    ? rows.findIndex((row) => text(row.passer_id) === passer.passer_id)
    : -1;
  if (idx < 0) {
    idx = rows.findIndex(
      (row) =>
        !text(row.passer_id) &&
        text(row.email).toLowerCase() === passer.email.toLowerCase(),
    );
  }
  if (idx < 0) return;
  const sheetRow = idx + 2;
  await setCell(
    TABS.passers,
    sheetRow,
    HEADERS.passers.indexOf("status"),
    status,
  );
}

// ---------- Passers ----------
export async function getPasserByEmail(email: string): Promise<Passer | null> {
  const normalized = email.toLowerCase();
  const passer = (await listPassers()).find(
    (row) => row.email.toLowerCase() === normalized,
  );
  return passer || null;
}

export async function getPasserByToken(token: string): Promise<Passer | null> {
  const passer = (await listPassers()).find((row) => row.qr_token === token);
  return passer || null;
}

export async function getPasserById(passerId: string): Promise<Passer | null> {
  const passer = (await listPassers()).find(
    (row) => row.passer_id === passerId,
  );
  return passer || null;
}

/** Correct a passer name while preserving the original value in the audit log. */
export async function updatePasserName(
  passerId: string,
  fullName: string,
  adminEmail: string,
  reason = "Admin name correction",
): Promise<Passer> {
  const name = text(fullName).trim().replace(/\s+/g, " ");
  if (
    name.length < 2 ||
    name.length > 200 ||
    /[\u0000-\u001f\u007f]/.test(name)
  ) {
    throw new Error("Enter a valid full name between 2 and 200 characters.");
  }
  const rows = await readTab(TABS.passers);
  const idx = rows.findIndex((row) => text(row.passer_id) === passerId);
  if (idx < 0) throw new Error("Passer not found.");
  const previous = toPasser(rows[idx]);
  const updated: Passer = { ...previous, full_name: name };
  await updateRow(
    TABS.passers,
    idx + 2,
    HEADERS.passers.map((header) =>
      text(updated[header as keyof Passer]),
    ),
  );
  await writeActivityLog({
    entity_type: "passer",
    entity_id: passerId,
    passer_id: passerId,
    email: previous.email,
    actor_email: adminEmail,
    action: "passer.name_corrected",
    old_value: previous.full_name,
    new_value: name,
    note: reason || "Admin name correction",
  });
  return updated;
}

export async function listPassers(): Promise<Passer[]> {
  return (await readTab(TABS.passers))
    .filter((row) => text(row.email).trim())
    .map(toPasser);
}

// ---------- Memberships and renewals ----------
export async function listMemberships(): Promise<Membership[]> {
  return (await readTab(TABS.memberships))
    .filter((row) => text(row.passer_id).trim() || text(row.email).trim())
    .map(toMembership);
}

export async function getMembershipByPasserId(
  passerId: string,
  email?: string,
): Promise<Membership | null> {
  const memberships = await listMemberships();
  return findMembershipForPasser(memberships, {
    passer_id: passerId,
    email: email || "",
  });
}

export async function getMembershipByEmail(
  email: string,
): Promise<Membership | null> {
  const normalized = email.toLowerCase();
  const membership = (await listMemberships()).find(
    (row) => row.email.toLowerCase() === normalized,
  );
  return membership || null;
}

export async function listRenewalLogs(limit = 100): Promise<RenewalLog[]> {
  return (await readTab(TABS.renewal_logs))
    .map(toRenewalLog)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, Math.max(0, limit));
}

export async function listActivityLogs(limit = 200): Promise<ActivityLog[]> {
  return (await readTab(TABS.activity_logs))
    .map(toActivityLog)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, Math.max(0, limit));
}

export async function listNotificationLogs(
  limit = 100,
): Promise<NotificationLog[]> {
  return (await readTab(TABS.notifications))
    .filter((row) => text(row.notification_id).trim())
    .map((row) => ({
      notification_id: text(row.notification_id),
      entity_type: text(row.entity_type).toLowerCase() === "payment"
        ? ("payment" as const)
        : ("application" as const),
      entity_id: text(row.entity_id),
      passer_id: text(row.passer_id),
      email: text(row.email).toLowerCase(),
      event: text(row.event),
      recipient: text(row.recipient).toLowerCase(),
      status: (["sent", "skipped", "failed"].includes(text(row.status))
        ? text(row.status)
        : "failed") as NotificationLog["status"],
      provider: text(row.provider),
      error: text(row.error),
      created_at: text(row.created_at),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, Math.max(0, limit));
}

/**
 * Create or extend a membership and write an audit record. The caller must
 * already have verified an admin session for manual renewals.
 */
export async function renewMembershipForPasser(
  passer: Passer,
  options: {
    adminEmail: string;
    periodMonths?: number;
    reason?: string;
    idempotencyKey?: string;
  },
): Promise<{
  membership: Membership;
  previous: Membership | null;
  log: RenewalLog;
  replayed: boolean;
}> {
  const rawIdempotencyKey = options.idempotencyKey;
  if (
    rawIdempotencyKey !== undefined &&
    (typeof rawIdempotencyKey !== "string" ||
      rawIdempotencyKey.length > 200 ||
      /[\u0000-\u001f\u007f]/.test(rawIdempotencyKey))
  ) {
    throw new Error("Invalid idempotency key.");
  }
  const idempotencyKey = rawIdempotencyKey?.trim() || "";
  const periodMonths = options.periodMonths ?? DEFAULT_RENEWAL_MONTHS;
  if (
    !Number.isInteger(periodMonths) ||
    periodMonths < 1 ||
    periodMonths > 120
  ) {
    throw new Error("Renewal period must be between 1 and 120 months.");
  }

  if (idempotencyKey) {
    const existingLogs = await readTab(TABS.renewal_logs);
    const existingLog = existingLogs.find(
      (row) => text(row.idempotency_key) === idempotencyKey,
    );
    if (existingLog) {
      if (text(existingLog.passer_id) !== passer.passer_id) {
        throw new Error("The idempotency key belongs to a different passer.");
      }
      const membership = await getMembershipByPasserId(
        passer.passer_id,
        passer.email,
      );
      if (!membership) {
        throw new Error("A renewal was already recorded but its membership is missing. Please repair it manually.");
      }
      return { membership, previous: null, log: toRenewalLog(existingLog), replayed: true };
    }
  }

  const rows = await readTab(TABS.memberships);
  // Never let a matching email override a different non-empty passer ID.
  // The email fallback is only for legacy membership rows with a blank ID.
  let idx = passer.passer_id
    ? rows.findIndex((row) => text(row.passer_id) === passer.passer_id)
    : -1;
  if (idx < 0) {
    idx = rows.findIndex(
      (row) =>
        !text(row.passer_id) &&
        text(row.email).toLowerCase() === passer.email.toLowerCase(),
    );
  }
  const previous = idx >= 0 ? toMembership(rows[idx]) : null;
  const renewal = calculateRenewal(previous, periodMonths);
  const now = new Date().toISOString();
  const membership: Membership = {
    membership_id:
      previous?.membership_id ||
      `M_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    passer_id: passer.passer_id,
    email: passer.email,
    program_code: passer.program_code,
    valid_from: renewal.validFrom,
    valid_until: renewal.validUntil,
    renewal_period_months: periodMonths,
    renewal_count: (previous?.renewal_count || 0) + 1,
    last_renewed_at: now,
    created_at: previous?.created_at || now,
    updated_at: now,
    notes: previous?.notes || "",
  };

  const values = membershipRow(membership);
  if (idx >= 0) {
    await updateRow(TABS.memberships, idx + 2, values);
  } else {
    await appendRows(TABS.memberships, [values]);
  }

  const log: RenewalLog = {
    log_id: `RL_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    membership_id: membership.membership_id,
    passer_id: passer.passer_id,
    email: passer.email,
    admin_email: options.adminEmail.toLowerCase(),
    old_valid_from: previous?.valid_from || "",
    old_valid_until: previous?.valid_until || "",
    new_valid_from: membership.valid_from,
    new_valid_until: membership.valid_until,
    period_months: periodMonths,
    reason:
      options.reason ||
      (previous ? "Admin renewal" : "Initial membership activation"),
    created_at: now,
    idempotency_key: idempotencyKey,
  };
  await appendRows(TABS.renewal_logs, [renewalLogRow(log)]);
  await writeActivityLog({
    entity_type: "membership",
    entity_id: membership.membership_id,
    passer_id: passer.passer_id,
    email: passer.email,
    actor_email: options.adminEmail,
    action: previous ? "membership.renewed" : "membership.activated",
    old_value: previous?.valid_until || "",
    new_value: membership.valid_until,
    note: log.reason,
    created_at: now,
  });
  await setPasserStatus(passer, "member");

  return { membership, previous, log, replayed: false };
}

// ---------- Student pages ----------
export type StudentPagePatch = Partial<
  Pick<
    StudentPage,
    | "title"
    | "photo_url"
    | "lms_url"
    | "profile_content"
    | "membership_content"
    | "status"
    | "exam_status"
  >
> & { reason?: string };

function toPageLog(row: Row): PageLog {
  const rawAction = text(row.action).toLowerCase();
  const action: PageLog["action"] = [
    "created",
    "updated",
    "published",
    "unpublished",
    "deleted",
  ].includes(rawAction)
    ? (rawAction as PageLog["action"])
    : "updated";
  return {
    log_id: text(row.log_id),
    page_id: text(row.page_id),
    passer_id: text(row.passer_id),
    admin_email: text(row.admin_email).toLowerCase(),
    action,
    reason: text(row.reason),
    created_at: text(row.created_at),
  };
}

export async function listStudentPages(
  includeDeleted = false,
): Promise<StudentPage[]> {
  const pages = (await readTab(TABS.pages))
    .filter((row) => text(row.page_id).trim() && text(row.passer_id).trim())
    .map(toStudentPage);
  return includeDeleted
    ? pages
    : pages.filter((page) => page.status !== "deleted");
}

export async function getStudentPageById(
  pageId: string,
  includeDeleted = false,
): Promise<StudentPage | null> {
  const pages = await listStudentPages(includeDeleted);
  return pages.find((page) => page.page_id === pageId) || null;
}

export async function getStudentPageByPasserId(
  passerId: string,
  includeDeleted = false,
): Promise<StudentPage | null> {
  const pages = (await listStudentPages(true))
    .filter((page) => page.passer_id === passerId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const active = pages.find((page) => page.status !== "deleted");
  if (active) return active;
  if (includeDeleted) return pages[0] || null;
  return null;
}

export async function listPageLogs(limit = 50): Promise<PageLog[]> {
  return (await readTab(TABS.page_logs))
    .map(toPageLog)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}

export async function createStudentPage(
  input: { passer_id: string } & StudentPagePatch,
  adminEmail: string,
): Promise<StudentPage> {
  const passer = await getPasserById(input.passer_id);
  if (!passer) throw new Error("Passer not found.");
  const existing = await getStudentPageByPasserId(passer.passer_id);
  if (existing) throw new Error("This passer already has an active page.");

  const now = new Date().toISOString();
  const page: StudentPage = {
    page_id: `PG_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    passer_id: passer.passer_id,
    title:
      cleanPageText(input.title, 200) ||
      `${passer.full_name} · ${passer.program_code}`,
    photo_url: cleanPhotoUrl(input.photo_url),
    lms_url: cleanPageUrl(input.lms_url, "LMS URL", { allowHttp: false }),
    profile_content: cleanPageText(input.profile_content, 10000),
    membership_content: cleanPageText(input.membership_content, 10000),
    status: "draft",
    exam_status: input.exam_status || "not_set",
    published_at: "",
    created_at: now,
    updated_at: now,
    deleted_at: "",
  };
  if (!["not_set", "passed", "failed"].includes(page.exam_status)) {
    throw new Error("Invalid exam status.");
  }
  await appendRows(TABS.pages, [pageRow(page)]);
  await writePageLog(page, adminEmail, "created", input.reason || "Created student page");
  return page;
}

export async function updateStudentPage(
  pageId: string,
  patch: StudentPagePatch,
  adminEmail: string,
): Promise<StudentPage> {
  const rows = await readTab(TABS.pages);
  const idx = rows.findIndex(
    (row) => text(row.page_id) === pageId && text(row.status).toLowerCase() !== "deleted",
  );
  if (idx < 0) throw new Error("Student page not found.");
  const previous = toStudentPage(rows[idx]);
  const now = new Date().toISOString();
  const status = patch.status || previous.status;
  if (!["draft", "published"].includes(status)) {
    throw new Error("Invalid page status. Use the delete action to remove a page.");
  }
  const examStatus = patch.exam_status || previous.exam_status;
  if (!["not_set", "passed", "failed"].includes(examStatus)) {
    throw new Error("Invalid exam status.");
  }
  const title = patch.title === undefined ? previous.title : cleanPageText(patch.title, 200);
  if (!title) throw new Error("Page title is required.");

  const page: StudentPage = {
    ...previous,
    title,
    photo_url:
      patch.photo_url === undefined
        ? previous.photo_url
        : cleanPhotoUrl(patch.photo_url),
    lms_url:
      patch.lms_url === undefined
        ? previous.lms_url
        : cleanPageUrl(patch.lms_url, "LMS URL", { allowHttp: false }),
    profile_content:
      patch.profile_content === undefined
        ? previous.profile_content
        : cleanPageText(patch.profile_content, 10000),
    membership_content:
      patch.membership_content === undefined
        ? previous.membership_content
        : cleanPageText(patch.membership_content, 10000),
    status,
    exam_status: examStatus,
    published_at:
      status === "published"
        ? previous.status === "published"
          ? previous.published_at || now
          : now
        : "",
    updated_at: now,
    deleted_at: "",
  };
  await updateRow(TABS.pages, idx + 2, pageRow(page));
  const action: PageLog["action"] =
    status === "published" && previous.status !== "published"
      ? "published"
      : status === "draft" && previous.status === "published"
        ? "unpublished"
        : "updated";
  await writePageLog(page, adminEmail, action, patch.reason || `Page ${action}`);
  return page;
}

export async function deleteStudentPage(
  pageId: string,
  adminEmail: string,
  options: { reason?: string; markFailed?: boolean } = {},
): Promise<StudentPage> {
  const rows = await readTab(TABS.pages);
  const idx = rows.findIndex(
    (row) => text(row.page_id) === pageId && text(row.status).toLowerCase() !== "deleted",
  );
  if (idx < 0) throw new Error("Student page not found or already deleted.");
  const previous = toStudentPage(rows[idx]);

  let previousPasser: Passer | null = null;
  let passerIdx = -1;
  if (options.markFailed) {
    const passerRows = await readTab(TABS.passers);
    passerIdx = passerRows.findIndex(
      (row) => text(row.passer_id) === previous.passer_id,
    );
    if (passerIdx < 0) {
      throw new Error("Passer record not found; page and QR were not changed.");
    }
    previousPasser = toPasser(passerRows[passerIdx]);
  }

  const now = new Date().toISOString();
  const page: StudentPage = {
    ...previous,
    status: "deleted",
    exam_status: options.markFailed ? "failed" : previous.exam_status,
    published_at: "",
    updated_at: now,
    deleted_at: now,
  };
  const updates: { tab: string; row: number; values: string[] }[] = [
    { tab: TABS.pages, row: idx + 2, values: pageRow(page) },
  ];

  // Failed-student deletion revokes only the public QR/profile access. The
  // passer and membership rows remain intact for records and audit history.
  if (previousPasser?.qr_token) {
    const updatedPasser: Passer = { ...previousPasser, qr_token: "" };
    updates.push({
      tab: TABS.passers,
      row: passerIdx + 2,
      values: HEADERS.passers.map((header) =>
        text(updatedPasser[header as keyof Passer]),
      ),
    });
  }

  // Update the page and QR in one Sheets batch so a failed-student request
  // cannot intentionally leave only half of the confirmed action behind.
  await updateRows(updates);
  await writePageLog(
    page,
    adminEmail,
    "deleted",
    options.reason ||
      (options.markFailed
        ? "Failed examinee — page deleted and QR/public profile revoked"
        : "Page deleted after admin confirmation"),
  );
  if (previousPasser?.qr_token) {
    await writeActivityLog({
      entity_type: "passer",
      entity_id: previousPasser.passer_id,
      passer_id: previousPasser.passer_id,
      email: previousPasser.email,
      actor_email: adminEmail,
      action: "passer.qr_revoked",
      old_value: "Previous QR token",
      new_value: "",
      note: `Failed student page ${pageId} deleted; QR/public profile revoked`,
      created_at: now,
    });
  }
  return page;
}

// ---------- Student page password protection ----------
export async function getPagePasswordHash(pageId: string): Promise<string> {
  const rows = await readTab(TABS.page_secrets);
  const row = rows.find((item) => text(item.page_id) === pageId);
  return text(row?.password_hash);
}

async function writePageSecret(pageId: string, passwordHash: string) {
  const rows = await readTab(TABS.page_secrets);
  const idx = rows.findIndex((row) => text(row.page_id) === pageId);
  const values = [pageId, passwordHash, new Date().toISOString()];
  if (idx >= 0) {
    await updateRow(TABS.page_secrets, idx + 2, values);
  } else if (passwordHash) {
    await appendRows(TABS.page_secrets, [values]);
  }
}

export async function setPagePassword(
  pageId: string,
  password: string,
  adminEmail: string,
) {
  const page = await getStudentPageById(pageId);
  if (!page) throw new Error("Student page not found.");
  const passwordHash = hashPassword(password);
  await writePageSecret(pageId, passwordHash);
  await writePageLog(page, adminEmail, "updated", "Membership password updated");
}

export async function removePagePassword(pageId: string, adminEmail: string) {
  const page = await getStudentPageById(pageId);
  if (!page) throw new Error("Student page not found.");
  await writePageSecret(pageId, "");
  await writePageLog(page, adminEmail, "updated", "Membership password removed");
}

export async function addPassers(
  items: {
    program_code: string;
    full_name: string;
    email: string;
    batch?: string;
  }[],
  options: { validProgramCodes?: string[] } = {},
): Promise<{ imported: number; skipped: number }> {
  const existingEmails = new Set(
    (await listPassers()).map((passer) => passer.email.toLowerCase()),
  );
  const seen = new Set<string>();
  const validCodes = new Set(
    options.validProgramCodes || PROGRAMS.map((program) => program.code),
  );
  const rows: string[][] = [];
  let skipped = 0;
  const now = new Date().toISOString();

  for (const item of items) {
    const email = item.email.trim().toLowerCase();
    const code = item.program_code.trim().toUpperCase();
    const name = item.full_name.trim();
    const batch = String(item.batch || "").trim();
    if (
      !email ||
      !name ||
      !batch ||
      !validCodes.has(code) ||
      existingEmails.has(email) ||
      seen.has(email)
    ) {
      skipped++;
      continue;
    }
    seen.add(email);
    const record: Passer = {
      passer_id: `P_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
      program_code: code,
      batch,
      full_name: name,
      email,
      status: "imported",
      qr_token: randomUUID(),
      imported_at: now,
    };
    rows.push(
      HEADERS.passers.map((header) =>
        text(record[header as keyof Passer]),
      ),
    );
  }

  await appendRows(TABS.passers, rows);
  return { imported: rows.length, skipped };
}

// ---------- Admins ----------
export async function listAdminEmails(): Promise<string[]> {
  return (await readTab(TABS.admins))
    .filter((row) => text(row.role).toLowerCase() === "admin")
    .map((row) => text(row.email).toLowerCase())
    .filter(Boolean);
}

export async function isAdminEmail(email: string): Promise<boolean> {
  return (await listAdminEmails()).includes(email.toLowerCase());
}

// ---------- Programs ----------
function programRow(program: Program): string[] {
  return [
    program.code,
    program.display_name,
    program.heading_label,
    program.theme_color,
    program.bank_name,
    program.account_name,
    program.account_number,
    String(program.fee),
  ];
}

export async function getPrograms(): Promise<Program[]> {
  // Reads must be side-effect-free: public profile pages call this
  // function and must never append seed rows or race to duplicate them.
  const byCode = new Map<string, Program>();
  for (const program of (await readTab(TABS.programs)).map(toProgram)) {
    if (program.code) byCode.set(program.code, program);
  }
  for (const seed of PROGRAMS) {
    if (!byCode.has(seed.code)) byCode.set(seed.code, seed);
  }
  const order = new Map(PROGRAMS.map((program, index) => [program.code, index]));
  return Array.from(byCode.values()).sort(
    (a, b) => (order.get(a.code) ?? 999) - (order.get(b.code) ?? 999),
  );
}

export async function upsertProgram(code: string, patch: Partial<Program>) {
  const rows = await readTab(TABS.programs);
  const normalizedCode = code.trim().toUpperCase();
  const idx = rows.findIndex(
    (row) => text(row.code).toUpperCase() === normalizedCode,
  );
  if (idx < 0) {
    // The admin editor can persist a seed default on its first edit. Custom
    // programs still require an existing row rather than being created here.
    const seed = PROGRAMS.find((program) => program.code === normalizedCode);
    if (!seed) throw new Error(`Program ${code} was not found.`);
    await appendRows(TABS.programs, [programRow({ ...seed, ...patch, code: seed.code })]);
    return;
  }
  const merged: Record<string, unknown> = {
    ...rows[idx],
    ...patch,
    code: normalizedCode,
  };
  await updateRow(
    TABS.programs,
    idx + 2,
    HEADERS.programs.map((header) => text(merged[header])),
  );
}

// ---------- Applications ----------
export async function listApplications(): Promise<Application[]> {
  return (await readTab(TABS.applications))
    .filter((row) => text(row.email).trim())
    .map(toApplication);
}

export async function getApplicationById(
  applicationId: string,
): Promise<Application | null> {
  const application = (await listApplications()).find(
    (item) => item.application_id === applicationId,
  );
  return application || null;
}

export async function addApplication(a: {
  passer_id: string;
  email: string;
  program_code: string;
  batch?: string;
  testimonial?: string;
}): Promise<Application> {
  const rec: Application = {
    application_id: `A_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    passer_id: a.passer_id,
    email: a.email.toLowerCase(),
    program_code: a.program_code.toUpperCase(),
    batch: String(a.batch || "").trim(),
    status: "pending",
    applied_at: new Date().toISOString(),
    testimonial: a.testimonial || "",
  };
  await appendRows(TABS.applications, [applicationRow(rec)]);
  await writeActivityLog({
    entity_type: "application",
    entity_id: rec.application_id,
    passer_id: rec.passer_id,
    email: rec.email,
    actor_email: rec.email,
    action: "application.submitted",
    new_value: rec.status,
    note: "Membership application submitted",
    created_at: rec.applied_at,
  });
  return rec;
}

/** Update the editable testimonial without creating a duplicate application. */
export async function updateApplicationTestimonial(
  applicationId: string,
  testimonial: string,
  actorEmail: string,
): Promise<Application> {
  const rows = await readTab(TABS.applications);
  const idx = rows.findIndex(
    (row) => text(row.application_id) === applicationId,
  );
  if (idx < 0) throw new Error("Application not found.");
  const previous = toApplication(rows[idx]);
  const updated: Application = {
    ...previous,
    testimonial: text(testimonial).trim().slice(0, 2000),
    // A new proof upload will move this back to submitted.
    status: "pending",
  };
  await updateRow(TABS.applications, idx + 2, applicationRow(updated));
  await writeActivityLog({
    entity_type: "application",
    entity_id: applicationId,
    passer_id: previous.passer_id,
    email: previous.email,
    actor_email: actorEmail,
    action: previous.status.toLowerCase() === "rejected"
      ? "application.resubmitted"
      : "application.updated",
    old_value: previous.status,
    new_value: updated.status,
    note: previous.status.toLowerCase() === "rejected"
      ? "Application corrections resubmitted; ready for admin review"
      : "Testimonial updated; ready for proof review",
  });
  return updated;
}

export type ApplicationTrackingUpdate = {
  application: Application;
  changed: boolean;
};

export async function updateApplicationTracking(
  applicationId: string,
  input: {
    trackingNumber?: string;
    trackingUrl?: string;
    trackingStatus?: string;
  },
  adminEmail: string,
): Promise<ApplicationTrackingUpdate> {
  for (const [key, maxLength] of [
    ["trackingNumber", 100],
    ["trackingUrl", 2000],
    ["trackingStatus", 50],
  ] as const) {
    const value = input[key];
    if (value === undefined) continue;
    if (typeof value !== "string") {
      throw new Error(`${key} must be text.`);
    }
    if (value.length > maxLength) {
      throw new Error(`${key} is too long.`);
    }
    if (/[\u0000-\u001f\u007f]/.test(value)) {
      throw new Error("Tracking details contain invalid characters.");
    }
  }
  const rows = await readTab(TABS.applications);
  const idx = rows.findIndex(
    (row) => text(row.application_id) === applicationId,
  );
  if (idx < 0) throw new Error("Application not found.");
  if (
    input.trackingNumber === undefined &&
    input.trackingUrl === undefined &&
    input.trackingStatus === undefined
  ) {
    throw new Error("Provide a tracking number, URL, or status.");
  }
  const previous = toApplication(rows[idx]);
  const trackingNumber = input.trackingNumber === undefined
    ? previous.tracking_number || ""
    : cleanPageText(input.trackingNumber, 100);
  const trackingStatus = input.trackingStatus === undefined
    ? previous.tracking_status || ""
    : cleanPageText(input.trackingStatus, 50);
  if (
    /[\u0000-\u001f\u007f]/.test(trackingNumber) ||
    /[\u0000-\u001f\u007f]/.test(trackingStatus)
  ) {
    throw new Error("Tracking details contain invalid characters.");
  }
  const trackingUrl = input.trackingUrl === undefined
    ? previous.tracking_url || ""
    : cleanPageUrl(input.trackingUrl, "Tracking URL", { allowHttp: false });
  if (!trackingNumber && !trackingUrl && !trackingStatus) {
    throw new Error("Provide at least one tracking detail.");
  }
  if (
    trackingNumber === (previous.tracking_number || "") &&
    trackingUrl === (previous.tracking_url || "") &&
    trackingStatus === (previous.tracking_status || "")
  ) {
    return { application: previous, changed: false };
  }
  const now = new Date().toISOString();
  const updated: Application = {
    ...previous,
    tracking_number: trackingNumber,
    tracking_url: trackingUrl,
    tracking_status: trackingStatus,
    tracking_updated_at: now,
    tracking_updated_by: adminEmail.toLowerCase(),
  };
  await updateRow(TABS.applications, idx + 2, applicationRow(updated));
  await writeActivityLog({
    entity_type: "application",
    entity_id: applicationId,
    passer_id: previous.passer_id,
    email: previous.email,
    actor_email: adminEmail,
    action: "application.tracking_updated",
    old_value: previous.tracking_number || previous.tracking_status || "",
    new_value: updated.tracking_number || updated.tracking_status || "",
    note: `Tracking details updated${updated.tracking_status ? ` · ${updated.tracking_status}` : ""}`,
    created_at: now,
  });
  return { application: updated, changed: true };
}

export async function setApplicationStatus(
  application_id: string,
  status: string,
) {
  const idx = await rowIndexBy(
    TABS.applications,
    "application_id",
    application_id,
  );
  if (idx == null) return;
  await setCell(
    TABS.applications,
    idx,
    HEADERS.applications.indexOf("status"),
    status,
  );
}

// ---------- Payments ----------
export async function listPayments(): Promise<Payment[]> {
  return (await readTab(TABS.payments))
    .filter((row) => text(row.email).trim())
    .map(toPayment);
}

export async function getPaymentById(paymentId: string): Promise<Payment | null> {
  const payment = (await listPayments()).find(
    (item) => item.payment_id === paymentId,
  );
  return payment || null;
}

export async function addPayment(p: {
  application_id: string;
  passer_id?: string;
  email: string;
  batch?: string;
  drive_file_id: string;
  file_url: string;
  resubmission?: boolean;
}): Promise<Payment> {
  const rec: Payment = {
    payment_id: `PAY_${randomUUID().replaceAll("-", "").slice(0, 12)}`,
    application_id: p.application_id,
    email: p.email.toLowerCase(),
    batch: String(p.batch || "").trim(),
    drive_file_id: p.drive_file_id,
    file_url: p.file_url,
    status: "pending",
    reviewed_by: "",
    reviewed_at: "",
  };
  await appendRows(TABS.payments, [paymentRow(rec)]);
  await setApplicationStatus(p.application_id, "submitted");
  const passer = p.passer_id ? null : await getPasserByEmail(p.email);
  await writeActivityLog({
    entity_type: "payment",
    entity_id: rec.payment_id,
    passer_id: p.passer_id || passer?.passer_id || "",
    email: rec.email,
    actor_email: rec.email,
    action: p.resubmission ? "payment.resubmitted" : "payment.submitted",
    new_value: rec.status,
    note: p.resubmission
      ? "Replacement proof of payment uploaded for admin review"
      : "Proof of payment uploaded for admin review",
  });
  return rec;
}

export type ApplicationReviewResult = {
  application: Application;
  payment: Payment | null;
  passer: Passer | null;
  membership: Membership | null;
  previousApplication: Application;
  previousPayment: Payment | null;
  decision: ReviewDecision;
  scope: CorrectionScope;
  changed: boolean;
};

/**
 * Apply one admin decision to the application and its latest proof. A proof-only
 * correction leaves the application pending/active; only an application-scoped
 * correction marks the application rejected. Approval initializes or renews
 * membership once and records both sides of the decision.
 */
export async function reviewApplicationAndProof(input: {
  applicationId?: string;
  paymentId?: string;
  decision: ReviewDecision;
  scope?: CorrectionScope;
  reviewer: string;
  note?: string;
}): Promise<ApplicationReviewResult> {
  if (!input.applicationId && !input.paymentId) {
    throw new Error("Application or payment ID is required.");
  }
  if (!["approved", "rejected"].includes(input.decision)) {
    throw new Error("Invalid review decision.");
  }
  const scope = input.scope || (input.decision === "approved" ? "combined" : "proof");
  if (!["combined", "proof", "application", "both"].includes(scope)) {
    throw new Error("Invalid correction scope.");
  }
  const reviewer = input.reviewer.trim().toLowerCase();
  if (!reviewer) throw new Error("Reviewer email is required.");
  const note = text(input.note).trim().slice(0, 1000);
  if (input.decision === "rejected" && !note) {
    throw new Error("Add a short reason so the student knows what to fix.");
  }

  const applicationRows = await readTab(TABS.applications);
  const paymentRows = await readTab(TABS.payments);
  const requestedPaymentIndex = input.paymentId
    ? paymentRows.findIndex((row) => text(row.payment_id) === input.paymentId)
    : -1;
  if (input.paymentId && requestedPaymentIndex < 0) {
    throw new Error(`Payment ${input.paymentId} was not found.`);
  }
  const requestedPayment = requestedPaymentIndex >= 0
    ? toPayment(paymentRows[requestedPaymentIndex])
    : null;
  const applicationIndex = input.applicationId
    ? applicationRows.findIndex(
        (row) => text(row.application_id) === input.applicationId,
      )
    : applicationRows.findIndex(
        (row) => text(row.application_id) === requestedPayment?.application_id,
      );
  if (applicationIndex < 0) throw new Error("Application not found.");
  const previousApplication = toApplication(applicationRows[applicationIndex]);
  if (requestedPayment && requestedPayment.application_id !== previousApplication.application_id) {
    throw new Error("The payment does not belong to this application.");
  }

  const ownPaymentIndexes = paymentRows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => text(row.application_id) === previousApplication.application_id)
    .map(({ index }) => index);
  const latestPaymentIndex = ownPaymentIndexes[ownPaymentIndexes.length - 1] ?? -1;
  const paymentIndex = input.paymentId ? requestedPaymentIndex : latestPaymentIndex;
  if (paymentIndex >= 0 && paymentIndex !== latestPaymentIndex) {
    throw new Error("A newer proof has already been uploaded. Review the latest proof instead.");
  }
  const previousPayment = paymentIndex >= 0 ? toPayment(paymentRows[paymentIndex]) : null;
  if (input.decision === "approved" && !previousPayment) {
    throw new Error("Upload proof of payment before approving the application.");
  }
  if (input.decision === "rejected" && scope === "proof" && !previousPayment) {
    throw new Error("There is no proof to correct. Choose an application correction instead.");
  }

  const applicationApproved = previousApplication.status.trim().toLowerCase() === "approved";
  const paymentApproved = previousPayment?.status.trim().toLowerCase() === "approved";
  if (
    input.decision === "approved" &&
    previousPayment?.status.trim().toLowerCase() === "rejected" &&
    !applicationApproved
  ) {
    throw new Error("Upload a replacement proof before approving the application.");
  }
  if ((applicationApproved || paymentApproved) && input.decision === "rejected") {
    throw new Error("An approved application or proof cannot be rejected.");
  }
  if (previousApplication.status.trim().toLowerCase() === "rejected" && input.decision === "approved") {
    throw new Error("The student must correct and resubmit the application before approval.");
  }

  // Application-only feedback leaves a pending proof untouched. Proof and
  // combined corrections reject the proof so a replacement can be uploaded.
  const transition = getReviewTransition({
    applicationStatus: previousApplication.status,
    paymentStatus: previousPayment?.status,
    decision: input.decision,
    scope,
  });
  const nextApplicationStatus = transition.applicationStatus;
  const nextPaymentStatus = transition.paymentStatus;
  const changesPayment = transition.changesPayment;
  const reviewedAt = new Date().toISOString();

  // Resolve the owner before writing anything. A stable passer ID always wins;
  // email is only a fallback for legacy applications with a blank passer_id.
  const passer = previousApplication.passer_id
    ? await getPasserById(previousApplication.passer_id)
    : previousApplication.email
      ? await getPasserByEmail(previousApplication.email)
      : null;
  if (input.decision === "approved" && !passer) {
    throw new Error("The application passer could not be found; approval was not saved.");
  }
  const updatedApplication: Application = {
    ...previousApplication,
    status: nextApplicationStatus,
    review_scope: scope,
    review_note: note,
    reviewed_by: reviewer,
    reviewed_at: reviewedAt,
  };
  const updatedPayment: Payment | null = previousPayment
    ? changesPayment
      ? {
          ...previousPayment,
          status: nextPaymentStatus,
          reviewed_by: reviewer,
          reviewed_at: reviewedAt,
          review_scope: scope,
          review_note: note,
        }
      : previousPayment
    : null;

  // Repeating the same decision is a no-op, which makes double clicks safe.
  const unchanged =
    previousApplication.status === updatedApplication.status &&
    previousApplication.review_scope === updatedApplication.review_scope &&
    previousApplication.review_note === updatedApplication.review_note &&
    previousPayment?.status === updatedPayment?.status &&
    previousPayment?.review_scope === updatedPayment?.review_scope &&
    previousPayment?.review_note === updatedPayment?.review_note;
  if (!unchanged) {
    const rowUpdates: { tab: string; row: number; values: string[] }[] = [
      {
        tab: TABS.applications,
        row: applicationIndex + 2,
        values: applicationRow(updatedApplication),
      },
    ];
    if (changesPayment && previousPayment && updatedPayment && paymentIndex >= 0) {
      rowUpdates.push({
        tab: TABS.payments,
        row: paymentIndex + 2,
        values: paymentRow(updatedPayment),
      });
    }
    await updateRows(rowUpdates);
  }

  let membership: Membership | null = null;
  let membershipChanged = false;
  if (input.decision === "approved") {
    const alreadyApproved = applicationApproved || paymentApproved;
    const existingMembership = passer
      ? await getMembershipByPasserId(passer.passer_id, passer.email)
      : null;
    // If an older record already has one approved side, do not extend it a
    // second time. Repair only a missing membership record.
    if (passer && (!alreadyApproved || !existingMembership)) {
      const renewed = await renewMembershipForPasser(passer, {
        adminEmail: reviewer,
        reason: `Combined application and proof approval ${previousApplication.application_id}`,
        idempotencyKey: `combined-review:${previousApplication.application_id}:${previousPayment?.payment_id || "no-proof"}`,
      });
      membership = renewed.membership;
      membershipChanged = true;
    }
  }

  const changed = !unchanged || membershipChanged;
  if (!changed) {
    return {
      application: previousApplication,
      payment: previousPayment,
      passer,
      membership,
      previousApplication,
      previousPayment,
      decision: input.decision,
      scope,
      changed: false,
    };
  }

  const feedback = note || (input.decision === "approved"
    ? "Application and proof of payment approved."
    : scope === "proof"
      ? "Please upload a corrected proof of payment. Your application remains active."
      : scope === "application"
        ? "Please correct your application. Your current proof remains under review."
        : "Please correct the application and upload a replacement proof.");
  if (changesPayment && updatedPayment) {
    await writeActivityLog({
      entity_type: "payment",
      entity_id: updatedPayment.payment_id,
      passer_id: previousApplication.passer_id,
      email: previousApplication.email,
      actor_email: reviewer,
      action: input.decision === "approved" ? "payment.approved" : "payment.rejected",
      old_value: previousPayment?.status || "",
      new_value: updatedPayment.status,
      note: feedback,
      created_at: reviewedAt,
    });
  }
  await writeActivityLog({
    entity_type: "application",
    entity_id: previousApplication.application_id,
    passer_id: previousApplication.passer_id,
    email: previousApplication.email,
    actor_email: reviewer,
    action: input.decision === "approved"
      ? "application.approved"
      : scope === "proof"
        ? "application.corrections_requested"
        : "application.rejected",
    old_value: previousApplication.status,
    new_value: updatedApplication.status,
    note: feedback,
    created_at: reviewedAt,
  });

  return {
    application: updatedApplication,
    payment: updatedPayment,
    passer,
    membership,
    previousApplication,
    previousPayment,
    decision: input.decision,
    scope,
    changed: true,
  };
}

/** Backwards-compatible payment endpoint; rejection now defaults to proof only. */
export async function updatePaymentStatus(
  payment_id: string,
  status: ReviewDecision,
  reviewer: string,
  note = "",
): Promise<Payment> {
  const result = await reviewApplicationAndProof({
    paymentId: payment_id,
    decision: status,
    scope: status === "approved" ? "combined" : "proof",
    reviewer,
    note,
  });
  if (!result.payment) throw new Error("Payment was not found.");
  return result.payment;
}

// ---------- Public import ----------
type PublicSheetLink = {
  kind: "standard" | "published";
  id: string;
  parameter: string;
};

function parsePublicSheetLink(value: string): PublicSheetLink {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a valid Google Sheets link.");
  }
  if (url.hostname !== "docs.google.com") {
    throw new Error("The link must be a docs.google.com spreadsheet link.");
  }
  const published = url.pathname.match(/\/spreadsheets\/d\/e\/([\w-]+)/);
  const standard = url.pathname.match(/\/spreadsheets\/d\/([\w-]+)/);
  const id = published?.[1] || standard?.[1];
  if (!id) throw new Error("Invalid Google Sheets link.");
  const sheet = url.searchParams.get("sheet");
  const gid =
    url.searchParams.get("gid") || url.hash.match(/gid=(\d+)/)?.[1];
  const parameter = sheet
    ? `&sheet=${encodeURIComponent(sheet)}`
    : gid
      ? `&gid=${encodeURIComponent(gid)}`
      : "";
  return {
    kind: published ? "published" : "standard",
    id,
    parameter,
  };
}

function rowsFromValues(values: any[][]): { headers: string[]; rows: Row[] } {
  if (!values.length) return { headers: [], rows: [] };
  const headers = values[0].map((header, index) => {
    const normalized = text(header).trim().toLowerCase();
    return normalized || `column_${index + 1}`;
  });
  const rows = values
    .slice(1)
    .filter((row) => row.some((cell) => text(cell).trim()))
    .map((row) => {
      const record: Row = {};
      headers.forEach((header, index) => {
        record[header] = text(row[index]);
      });
      return record;
    });
  return { headers, rows };
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!response.ok) {
    throw new Error(`Google returned ${response.status} while reading the sheet.`);
  }
  return response.text();
}

async function readWithGviz(
  id: string,
  parameter: string,
): Promise<{ headers: string[]; rows: Row[] }> {
  const body = await fetchText(
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:json&headers=1${parameter}`,
  );
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Invalid Google sheet response.");
  const payload = JSON.parse(body.slice(start, end + 1));
  if (payload.status === "error") {
    throw new Error(payload.errors?.[0]?.detailed_error || "Sheet could not be read.");
  }
  const table = payload.table;
  if (!table) return { headers: [], rows: [] };
  const labels = (table.cols || []).map((col: any, index: number) =>
    text(col.label || col.id || `column_${index + 1}`),
  );
  const data = (table.rows || []).map((row: any) =>
    (row.c || []).map((cell: any) => text(cell?.f ?? cell?.v ?? "")),
  );
  const first = data[0] || [];
  const genericLabels = labels.every(
    (label: string) => !label || /^column_\d+$/i.test(label),
  );
  const firstLooksLikeHeader = first.some((cell: string) =>
    /^(full name|full_name|name|email|program|program_code|batch|batch_name|batch number|batch_number)$/i.test(cell.trim()),
  );
  const values = genericLabels || firstLooksLikeHeader
    ? [first, ...data.slice(1)]
    : [labels.length ? labels : first, ...data];
  return rowsFromValues(values);
}

async function readWithCsv(
  url: string,
): Promise<{ headers: string[]; rows: Row[] }> {
  const body = await fetchText(url);
  const values = parse(body, {
    bom: true,
    skip_empty_lines: true,
    relax_column_count: true,
  }) as string[][];
  return rowsFromValues(values);
}

async function readWithApi(
  id: string,
  sheet?: string | null,
): Promise<{ headers: string[]; rows: Row[] }> {
  if (!API_KEY) throw new Error("No Sheets API key configured.");
  const sheets = google.sheets({ version: "v4" });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: id,
    range: sheet ? `${sheet}!A:Z` : "A:Z",
    key: API_KEY,
  });
  return rowsFromValues((res.data.values || []) as any[][]);
}

export async function readPublicSheet(
  value: string,
): Promise<{ headers: string[]; rows: Row[] }> {
  const link = parsePublicSheetLink(value);
  if (link.kind === "published") {
    try {
      return await readWithCsv(
        `https://docs.google.com/spreadsheets/d/e/${link.id}/pub?output=csv${link.parameter}`,
      );
    } catch (error) {
      throw new Error(
        `Could not read the published sheet. Check that it is published to the web. ${text((error as Error).message)}`,
      );
    }
  }

  try {
    return await readWithGviz(link.id, link.parameter);
  } catch (gvizError) {
    const sheet = new URL(value).searchParams.get("sheet");
    if (API_KEY && !new URL(value).hash) {
      try {
        return await readWithApi(link.id, sheet);
      } catch {
        // Fall through to the public export endpoint.
      }
    }
    try {
      return await readWithCsv(
        `https://docs.google.com/spreadsheets/d/${link.id}/export?format=csv${link.parameter}`,
      );
    } catch {
      throw new Error(
        `Could not read this sheet. Make it publicly viewable and try again. ${text((gvizError as Error).message)}`,
      );
    }
  }
}
