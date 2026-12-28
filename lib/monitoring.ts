import type {
  Application,
  Passer,
  Payment,
  Program,
} from "./types";
import { getApplicationWorkflowState, isDraftApplication } from "./workflow";
import { APPLICATION_DETAIL_FIELDS } from "./application-fields";

export type MonitoringQueueTab = "queue" | "approved" | "reject";
export type MonitoringQueueSelection = MonitoringQueueTab | "all";

/** Queue contains active work; rejected application/proof records stay visible in Reject. */
export function monitoringQueueTabForRow(row: MonitorRowData): MonitoringQueueTab {
  if (getApplicationWorkflowState(row, row.payments) === "approved") return "approved";
  const applicationStatus = row.status.trim().toLowerCase();
  const paymentStatus = row.pay?.status.trim().toLowerCase();
  return applicationStatus === "rejected" || paymentStatus === "rejected"
    ? "reject"
    : "queue";
}

/** "all" preserves the legacy unscoped view/export; named tabs scope the rows. */
export function filterMonitoringQueue(
  rows: MonitorRowData[],
  tab: MonitoringQueueSelection,
): MonitorRowData[] {
  if (tab === "all") return rows;
  return rows.filter((row) => monitoringQueueTabForRow(row) === tab);
}

export type MonitorRowData = Application & {
  pay?: Payment;
  payments: Payment[];
  full_name: string;
  qr_token: string;
};

export type MonitoringFilters = {
  query: string;
  status: string;
  program: string;
  batch: string;
};

export const EMPTY_MONITORING_FILTERS: MonitoringFilters = {
  query: "",
  status: "all",
  program: "all",
  batch: "all",
};

/** Build the same admin rows for the page and the Excel export. */
export function buildMonitorRows(
  applications: Application[],
  payments: Payment[],
  passers: Passer[],
): MonitorRowData[] {
  return applications
    .filter((application) => !isDraftApplication(application))
    .sort((a, b) => b.applied_at.localeCompare(a.applied_at))
    .map((application) => {
      const ownPayments = payments.filter(
        (payment) => payment.application_id === application.application_id,
      );
      const payment = ownPayments[ownPayments.length - 1];
      const passer = passers.find((item) =>
        application.passer_id
          ? item.passer_id === application.passer_id
          : item.email.trim().toLowerCase() === application.email.trim().toLowerCase(),
      );
      const batch = [
        application.batch,
        payment?.batch,
        passer?.batch,
      ]
        .map((value) => String(value || "").trim())
        .find(Boolean) || "";
      return {
        ...application,
        batch,
        pay: payment,
        payments: ownPayments,
        full_name: passer?.full_name || application.email,
        qr_token: passer?.qr_token || "",
      };
    });
}

export function filterMonitorRows(
  rows: MonitorRowData[],
  filters: MonitoringFilters,
): MonitorRowData[] {
  const normalizedQuery = filters.query.trim().toLowerCase();
  return rows.filter((row) => {
    const state = getApplicationWorkflowState(row, row.payments);
    const matchesQuery =
      !normalizedQuery ||
      [
        row.full_name,
        row.email,
        row.application_id,
        row.passer_id,
        row.program_code,
        row.batch,
        row.tracking_number,
        row.tracking_status,
      ].some((value) => String(value || "").toLowerCase().includes(normalizedQuery));
    const matchesStatus = filters.status === "all" || state === filters.status;
    const matchesProgram =
      filters.program === "all" ||
      row.program_code.toLowerCase() === filters.program.toLowerCase();
    const matchesBatch =
      filters.batch === "all" || row.batch === filters.batch;
    return matchesQuery && matchesStatus && matchesProgram && matchesBatch;
  });
}

export function monitoringProgramOptions(
  rows: MonitorRowData[],
  programs: Program[],
): string[] {
  const codes = new Set(programs.map((program) => program.code));
  rows.forEach((row) => codes.add(row.program_code));
  return Array.from(codes).sort((a, b) => a.localeCompare(b));
}

export function monitoringBatchOptions(rows: MonitorRowData[]): string[] {
  return Array.from(new Set(rows.map((row) => row.batch).filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Admin-only columns for the filtered Excel download. */
export function monitoringExportRow(row: MonitorRowData) {
  return {
    "Full name": row.full_name,
    Email: row.email,
    Program: row.program_code,
    Batch: row.batch || "Not assigned",
    "Workflow status": getApplicationWorkflowState(row, row.payments),
    "Application status": row.status,
    "Proof status": row.pay?.status || "No proof uploaded",
    "Applied at": row.applied_at,
    "Reviewed at": row.reviewed_at || row.pay?.reviewed_at || "",
    "Reviewed by": row.reviewed_by || row.pay?.reviewed_by || "",
    "Correction scope": row.review_scope || row.pay?.review_scope || "",
    "Review feedback": row.review_note || row.pay?.review_note || "",
    "Tracking status": row.tracking_status || "",
    "Tracking number": row.tracking_number || "",
    "Tracking URL": row.tracking_url || "",
    Testimonial: row.testimonial,
    ...Object.fromEntries(
      APPLICATION_DETAIL_FIELDS.map((field) => [
        field.label,
        row[field.key] || "",
      ]),
    ),
    "Payment date": row.pay?.payment_date || "",
    "Payment reference": row.pay?.payment_reference || "",
    "Enrollment signature Drive file": row.signature_drive_file_id || "",
  };
}
