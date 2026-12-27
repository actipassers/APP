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
  StudentPage,
  PageLog,
  StudentPageStatus,
  ExamStatus,
} from "../types";
import {
  calculateRenewal,
  DEFAULT_RENEWAL_MONTHS,
} from "../membership";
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
};

// These are the headers used before batch was introduced. The migration only
// appends the new header cells; it never rewrites or removes existing data.
const LEGACY_HEADERS: Record<string, string[]> = {
  passers: HEADERS.passers.slice(0, -1),
  applications: HEADERS.applications.slice(0, -1),
  payments: HEADERS.payments.slice(0, -1),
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
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SHEET_ID,
      requestBody: {
        requests: [{ addSheet: { properties: { title: tab } } }],
      },
    });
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

  const legacy = LEGACY_HEADERS[tab];
  const isLegacyHeader =
    legacy &&
    existing.length === legacy.length &&
    legacy.every((header, i) => existing[i] === header) &&
    headers.slice(0, legacy.length).every((header, i) => header === legacy[i]);
  if (isLegacyHeader && legacy) {
    const addedHeaders = headers.slice(legacy.length);
    await sheets.spreadsheets.values.update({
      spreadsheetId: SHEET_ID,
      range: `${tab}!${colLetter(legacy.length)}1:${colLetter(headers.length - 1)}1`,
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
    status: text(row.status) || "pending",
    applied_at: text(row.applied_at),
    testimonial: text(row.testimonial),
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
    status: text(row.status) || "pending",
    reviewed_by: text(row.reviewed_by),
    reviewed_at: text(row.reviewed_at),
  };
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

function cleanPageUrl(value: unknown, label: string): string {
  const url = cleanPageText(value, 2000);
  if (!url) return "";
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error();
    return url;
  } catch {
    throw new Error(`${label} must be a valid http(s) URL.`);
  }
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

async function setPasserStatus(email: string, status: string) {
  const rows = await readTab(TABS.passers);
  const idx = rows.findIndex(
    (row) => text(row.email).toLowerCase() === email.toLowerCase(),
  );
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
): Promise<Membership | null> {
  const membership = (await listMemberships()).find(
    (row) => row.passer_id === passerId,
  );
  return membership || null;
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
  },
): Promise<{
  membership: Membership;
  previous: Membership | null;
  log: RenewalLog;
}> {
  const periodMonths = options.periodMonths ?? DEFAULT_RENEWAL_MONTHS;
  if (
    !Number.isInteger(periodMonths) ||
    periodMonths < 1 ||
    periodMonths > 120
  ) {
    throw new Error("Renewal period must be between 1 and 120 months.");
  }

  const rows = await readTab(TABS.memberships);
  const idx = rows.findIndex(
    (row) =>
      (text(row.passer_id) && text(row.passer_id) === passer.passer_id) ||
      text(row.email).toLowerCase() === passer.email.toLowerCase(),
  );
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
  await setPasserStatus(passer.email, "member");

  return { membership, previous, log };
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
    lms_url: cleanPageUrl(input.lms_url, "LMS URL"),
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
        : cleanPageUrl(patch.lms_url, "LMS URL"),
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
  const now = new Date().toISOString();
  const page: StudentPage = {
    ...previous,
    status: "deleted",
    exam_status: options.markFailed ? "failed" : previous.exam_status,
    published_at: "",
    updated_at: now,
    deleted_at: now,
  };
  await updateRow(TABS.pages, idx + 2, pageRow(page));
  await writePageLog(
    page,
    adminEmail,
    "deleted",
    options.reason ||
      (options.markFailed
        ? "Failed examinee — page deleted after admin confirmation"
        : "Page deleted after admin confirmation"),
  );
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
): Promise<{ imported: number; skipped: number }> {
  const existingEmails = new Set(
    (await listPassers()).map((passer) => passer.email.toLowerCase()),
  );
  const seen = new Set<string>();
  const validCodes = new Set(PROGRAMS.map((program) => program.code));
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
  let rows = (await readTab(TABS.programs)).map(toProgram);
  const existingCodes = new Set(rows.map((program) => program.code));
  const missing = PROGRAMS.filter((program) => !existingCodes.has(program.code));
  if (missing.length > 0) {
    await appendRows(TABS.programs, missing.map(programRow));
    rows = (await readTab(TABS.programs)).map(toProgram);
  }
  const order = new Map(PROGRAMS.map((program, index) => [program.code, index]));
  return rows.sort(
    (a, b) => (order.get(a.code) ?? 999) - (order.get(b.code) ?? 999),
  );
}

export async function upsertProgram(code: string, patch: Partial<Program>) {
  const rows = await readTab(TABS.programs);
  const idx = rows.findIndex(
    (row) => text(row.code).toUpperCase() === code.toUpperCase(),
  );
  if (idx < 0) throw new Error(`Program ${code} was not found.`);
  const merged: Record<string, unknown> = {
    ...rows[idx],
    ...patch,
    code: code.toUpperCase(),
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
  await appendRows(TABS.applications, [
    HEADERS.applications.map((header) =>
      text(rec[header as keyof Application]),
    ),
  ]);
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
  await updateRow(
    TABS.applications,
    idx + 2,
    HEADERS.applications.map((header) =>
      text(updated[header as keyof Application]),
    ),
  );
  await writeActivityLog({
    entity_type: "application",
    entity_id: applicationId,
    passer_id: previous.passer_id,
    email: previous.email,
    actor_email: actorEmail,
    action: "application.updated",
    old_value: previous.status,
    new_value: updated.status,
    note: "Testimonial updated; ready for proof review",
  });
  return updated;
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
  await appendRows(TABS.payments, [
    HEADERS.payments.map((header) => text(rec[header as keyof Payment])),
  ]);
  await setApplicationStatus(p.application_id, "submitted");
  const passer = p.passer_id ? null : await getPasserByEmail(p.email);
  await writeActivityLog({
    entity_type: "payment",
    entity_id: rec.payment_id,
    passer_id: p.passer_id || passer?.passer_id || "",
    email: rec.email,
    actor_email: rec.email,
    action: "payment.submitted",
    new_value: rec.status,
    note: "Proof of payment uploaded for admin review",
  });
  return rec;
}

export async function updatePaymentStatus(
  payment_id: string,
  status: "approved" | "rejected",
  reviewer: string,
  note = "",
) {
  const rows = await readTab(TABS.payments);
  const idx = rows.findIndex((row) => row.payment_id === payment_id);
  if (idx < 0) throw new Error(`Payment ${payment_id} was not found.`);
  const row = rows[idx];
  // Do not extend a membership twice when an admin clicks Approve again.
  if (row.status === "approved" && status === "approved") {
    return toPayment(row);
  }
  const reviewedAt = new Date().toISOString();
  const updated: Row = {
    ...row,
    status,
    reviewed_by: reviewer,
    reviewed_at: reviewedAt,
  };
  await updateRow(
    TABS.payments,
    idx + 2,
    HEADERS.payments.map((header) => text(updated[header])),
  );
  await setApplicationStatus(row.application_id, status);
  const passer = row.email ? await getPasserByEmail(row.email) : null;
  if (status === "approved" && row.email) {
    if (passer) {
      await renewMembershipForPasser(passer, {
        adminEmail: reviewer,
        reason: `Payment ${payment_id} approved`,
      });
    } else {
      await setPasserStatus(row.email, "member");
    }
  } else if (row.email) {
    await setPasserStatus(row.email, "imported");
  }
  await writeActivityLog({
    entity_type: "payment",
    entity_id: payment_id,
    passer_id: passer?.passer_id || "",
    email: row.email,
    actor_email: reviewer,
    action: status === "approved" ? "payment.approved" : "payment.rejected",
    old_value: text(row.status),
    new_value: status,
    note,
    created_at: reviewedAt,
  });
  return toPayment(updated);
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
