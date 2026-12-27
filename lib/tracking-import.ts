import type { Application } from "./types";
import { tableToRecords } from "./passers-import";

export type TrackingImportItem = {
  rowNumber: number;
  applicationId: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingStatus?: string;
};

export type TrackingImportResult = {
  items: TrackingImportItem[];
  skipped: number;
  errors: string[];
};

function normalizeKey(value: unknown): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function field(record: Record<string, unknown>, ...names: string[]): unknown {
  const normalized: Record<string, unknown> = {};
  Object.entries(record).forEach(([key, value]) => {
    normalized[normalizeKey(key)] = value;
  });
  for (const name of names) {
    const value = normalized[normalizeKey(name)];
    if (value != null && String(value).trim()) return value;
  }
  return "";
}

function text(value: unknown): string {
  return String(value || "").trim();
}

function validTrackingText(value: string, maxLength: number): boolean {
  return (
    value.length <= maxLength &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function validTrackingUrl(value: string): boolean {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/**
 * Map a tracking CSV/XLSX table to explicit application updates. A row must
 * identify exactly one application; ambiguous email-only rows are rejected.
 */
export function mapTrackingRecords(
  values: unknown[][],
  applications: Application[],
): TrackingImportResult {
  const records = tableToRecords(values);
  const items: TrackingImportItem[] = [];
  const errors: string[] = [];
  const seenApplications = new Set<string>();
  let skipped = 0;

  const addError = (rowNumber: number, message: string) => {
    skipped += 1;
    if (errors.length < 20) errors.push(`Row ${rowNumber}: ${message}`);
  };

  records.forEach((record, index) => {
    const rowNumber = index + 2;
    const applicationId = text(field(record, "application_id", "application id", "ref no", "reference no", "reference number"));
    const passerId = text(field(record, "passer_id", "passer id"));
    const memberNo = text(field(record, "member_no", "member number"));
    const email = text(field(record, "email", "email address")).toLowerCase();
    const trackingNumber = text(field(record, "tracking_number", "tracking number", "waybill", "waybill number"));
    const trackingUrl = text(field(record, "tracking_url", "tracking url", "tracking link"));
    const trackingStatus = text(field(record, "tracking_status", "tracking status", "shipment status"));

    if (!applicationId && !passerId && !memberNo && !email) {
      addError(rowNumber, "Provide application_id, passer_id, member_no, or email.");
      return;
    }
    if (email && (email.length > 254 || /[\u0000-\u001f\u007f]/.test(email))) {
      addError(rowNumber, "Invalid email.");
      return;
    }
    if (!validTrackingText(trackingNumber, 100) || !validTrackingText(trackingStatus, 50)) {
      addError(rowNumber, "Tracking number or status is too long or contains invalid characters.");
      return;
    }
    if (!validTrackingUrl(trackingUrl) || trackingUrl.length > 2000) {
      addError(rowNumber, "Tracking URL must be a valid HTTPS URL.");
      return;
    }
    if (!trackingNumber && !trackingUrl && !trackingStatus) {
      addError(rowNumber, "Provide at least one tracking detail.");
      return;
    }

    const candidates = applications.filter((application) => {
      if (applicationId && application.application_id !== applicationId) return false;
      if (passerId && application.passer_id !== passerId) return false;
      if (
        memberNo &&
        application.application_id !== memberNo &&
        application.passer_id !== memberNo
      ) return false;
      if (email && application.email.trim().toLowerCase() !== email) return false;
      return true;
    });
    if (candidates.length !== 1) {
      addError(
        rowNumber,
        candidates.length === 0
          ? "Application not found; check the identifier and email."
          : "Multiple applications match; use application_id.",
      );
      return;
    }

    const application = candidates[0];
    if (seenApplications.has(application.application_id)) {
      addError(rowNumber, `Duplicate update for ${application.application_id}.`);
      return;
    }
    seenApplications.add(application.application_id);
    items.push({
      rowNumber,
      applicationId: application.application_id,
      ...(trackingNumber ? { trackingNumber } : {}),
      ...(trackingUrl ? { trackingUrl } : {}),
      ...(trackingStatus ? { trackingStatus } : {}),
    });
  });

  return { items, skipped, errors };
}
