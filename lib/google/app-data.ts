import { google } from "googleapis";
import { getGoogleAuth } from "./sheets";
import {
  normalizeFontSize,
  parseFontSize,
  type FontSize,
} from "../app-settings";

/**
 * Dedicated app-data spreadsheet. This must NOT default to GOOGLE_SHEET_ID:
 * the master member Sheet is never a fallback for settings or session state.
 */
export type AppDataRow = Record<string, string>;

export type ApplicationDocument = {
  application_id: string;
  passer_id: string;
  email: string;
  drive_file_id: string;
  file_url: string;
  file_name: string;
  created_at: string;
};

const SETTINGS_TAB = "app_settings";
const SESSIONS_TAB = "auth_sessions";
const DOCUMENTS_TAB = "application_documents";

const TAB_HEADERS: Record<string, string[]> = {
  [SETTINGS_TAB]: ["key", "value", "updated_at"],
  [SESSIONS_TAB]: ["email", "session_id", "issued_at"],
  [DOCUMENTS_TAB]: [
    "application_id",
    "passer_id",
    "email",
    "drive_file_id",
    "file_url",
    "file_name",
    "created_at",
  ],
};

function appDataSheetId(): string {
  return process.env.GOOGLE_APP_DATA_SHEET_ID?.trim() || "";
}

export function isAppDataConfigured(): boolean {
  return Boolean(appDataSheetId());
}

function client() {
  const spreadsheetId = appDataSheetId();
  if (!spreadsheetId) {
    throw new Error("GOOGLE_APP_DATA_SHEET_ID is not configured.");
  }
  if (
    process.env.GOOGLE_SHEET_ID?.trim() &&
    spreadsheetId === process.env.GOOGLE_SHEET_ID.trim()
  ) {
    throw new Error("Dedicated app-data Sheet must be different from the master member Sheet.");
  }
  return {
    spreadsheetId,
    sheets: google.sheets({ version: "v4", auth: getGoogleAuth() }),
  };
}

function normalizeEmail(value: unknown): string {
  return String(value || "").trim().toLowerCase();
}

export function safeDriveFileUrl(value: unknown, fileId: string): string {
  const fallback = fileId
    ? `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`
    : "";
  try {
    const url = new URL(String(value || ""));
    if (
      url.protocol === "https:" &&
      ["drive.google.com", "docs.google.com"].includes(url.hostname)
    ) {
      return url.toString();
    }
  } catch {
    // Use the Drive file ID fallback below.
  }
  return fallback;
}

function rowsFromValues(values: unknown[][]): AppDataRow[] {
  if (values.length < 2) return [];
  const headers = values[0].map((value) => String(value || "").trim());
  return values
    .slice(1)
    .filter((row) => row.some((cell) => String(cell || "").trim()))
    .map((row) => {
      const record: AppDataRow = {};
      headers.forEach((header, index) => {
        if (header) record[header] = String(row[index] ?? "");
      });
      return record;
    });
}

async function spreadsheetTitles(
  sheets: ReturnType<typeof google.sheets>,
  spreadsheetId: string,
): Promise<string[]> {
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  return (metadata.data.sheets || [])
    .map((sheet) => sheet.properties?.title)
    .filter((title): title is string => Boolean(title));
}

/** Read-only tab access. Missing tabs are treated as empty, never auto-created. */
async function readRows(tab: string): Promise<AppDataRow[]> {
  if (!isAppDataConfigured()) return [];
  const { sheets, spreadsheetId } = client();
  const titles = await spreadsheetTitles(sheets, spreadsheetId);
  if (!titles.includes(tab)) return [];
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: tab,
  });
  return rowsFromValues((response.data.values || []) as unknown[][]);
}

async function ensureTab(tab: string): Promise<void> {
  const headers = TAB_HEADERS[tab];
  if (!headers) throw new Error(`Unknown app-data tab: ${tab}`);
  const { sheets, spreadsheetId } = client();
  let titles = await spreadsheetTitles(sheets, spreadsheetId);
  if (!titles.includes(tab)) {
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [{ addSheet: { properties: { title: tab } } }],
        },
      });
    } catch (error) {
      // Another request may have created the tab between the read and write.
      titles = await spreadsheetTitles(sheets, spreadsheetId);
      if (!titles.includes(tab)) throw error;
    }
  }

  const headerResponse = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${tab}!A1:Z1`,
  });
  const existing = (headerResponse.data.values?.[0] || [])
    .map((value) => String(value || ""))
    .filter((value) => value.trim());
  if (existing.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${tab}!A1:${String.fromCharCode(64 + headers.length)}1`,
      valueInputOption: "RAW",
      requestBody: { values: [headers] },
    });
    return;
  }
  if (headers.some((header, index) => existing[index] !== header)) {
    throw new Error(`The ${tab} tab has unexpected headers.`);
  }
}

async function appendRow(tab: string, values: string[]): Promise<void> {
  if (!isAppDataConfigured()) return;
  await ensureTab(tab);
  const { sheets, spreadsheetId } = client();
  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${tab}!A:A`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [values] },
  });
}

export async function getSetting(key: string): Promise<string> {
  const rows = await readRows(SETTINGS_TAB);
  const matches = rows.filter((row) => row.key === key);
  return matches[matches.length - 1]?.value || "";
}

export async function setSetting(key: string, value: string): Promise<void> {
  if (!isAppDataConfigured()) {
    throw new Error("Dedicated app-data Sheet is not configured.");
  }
  await appendRow(SETTINGS_TAB, [key, value, new Date().toISOString()]);
}

export async function getFontSize(): Promise<FontSize> {
  return normalizeFontSize(await getSetting("font_size"));
}

export async function saveFontSize(value: unknown): Promise<FontSize> {
  const fontSize = parseFontSize(value);
  if (!fontSize) throw new Error("Choose small, medium, or large font size.");
  await setSetting("font_size", fontSize);
  return fontSize;
}

/** Append-only login history makes the last Sheet row the active session. */
export async function registerSession(
  email: string,
  sessionId: string,
): Promise<boolean> {
  if (!isAppDataConfigured()) return false;
  await appendRow(SESSIONS_TAB, [
    normalizeEmail(email),
    sessionId,
    new Date().toISOString(),
  ]);
  return true;
}

export function latestRowForEmail(
  rows: AppDataRow[],
  email: string,
): AppDataRow | undefined {
  const normalized = normalizeEmail(email);
  const matches = rows.filter((row) => normalizeEmail(row.email) === normalized);
  return matches[matches.length - 1];
}

export async function getActiveSessionId(email: string): Promise<string | null> {
  if (!isAppDataConfigured()) return null;
  const rows = await readRows(SESSIONS_TAB);
  return latestRowForEmail(rows, email)?.session_id || null;
}

/** Revoke only the supplied session; a newer login is never revoked by accident. */
export async function revokeSession(
  email: string,
  sessionId: string,
): Promise<boolean> {
  if (!isAppDataConfigured()) return false;
  const active = await getActiveSessionId(email);
  if (active && active !== sessionId) return false;
  await appendRow(SESSIONS_TAB, [
    normalizeEmail(email),
    "",
    new Date().toISOString(),
  ]);
  return true;
}

export async function recordApplicationDocument(input: {
  application: { application_id: string; passer_id: string; email: string };
  driveFileId: string;
  fileUrl: string;
  fileName: string;
}): Promise<boolean> {
  if (!isAppDataConfigured()) return false;
  await appendRow(DOCUMENTS_TAB, [
    input.application.application_id,
    input.application.passer_id,
    normalizeEmail(input.application.email),
    input.driveFileId,
    input.fileUrl,
    input.fileName,
    new Date().toISOString(),
  ]);
  return true;
}

export async function getApplicationDocument(
  applicationId: string,
): Promise<ApplicationDocument | null> {
  if (!isAppDataConfigured()) return null;
  const rows = await readRows(DOCUMENTS_TAB);
  const matches = rows.filter(
    (row) => row.application_id === applicationId && row.drive_file_id,
  );
  const row = matches[matches.length - 1];
  if (!row) return null;
  return {
    application_id: row.application_id || "",
    passer_id: row.passer_id || "",
    email: normalizeEmail(row.email),
    drive_file_id: row.drive_file_id || "",
    file_url: safeDriveFileUrl(row.file_url, row.drive_file_id || ""),
    file_name: row.file_name || "",
    created_at: row.created_at || "",
  };
}
