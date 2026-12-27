import type { Application, Payment } from "./types";

export type ApplicationWorkflowState =
  | "not_started"
  | "awaiting_proof"
  | "awaiting_review"
  | "needs_resubmission"
  | "approved";

export function paymentsForApplication(
  payments: Payment[],
  applicationId: string,
): Payment[] {
  // Sheets returns rows in append order. Keep the existing latest-payment
  // behavior while making the ownership boundary explicit.
  return payments.filter(
    (payment) => payment.application_id === applicationId,
  );
}

export function latestPaymentForApplication(
  payments: Payment[],
  applicationId: string,
): Payment | undefined {
  const ownPayments = paymentsForApplication(payments, applicationId);
  return ownPayments[ownPayments.length - 1];
}

export function isApplicationApproved(
  application: Application | null,
  payments: Payment[],
): boolean {
  if (!application) return false;
  if (application.status.trim().toLowerCase() === "approved") return true;
  return paymentsForApplication(payments, application.application_id).some(
    (payment) => payment.status.trim().toLowerCase() === "approved",
  );
}

export function getApplicationWorkflowState(
  application: Application | null,
  payments: Payment[],
): ApplicationWorkflowState {
  if (!application) return "not_started";
  if (isApplicationApproved(application, payments)) return "approved";

  const ownPayments = paymentsForApplication(payments, application.application_id);
  const latest = ownPayments[ownPayments.length - 1];
  if (latest?.status.trim().toLowerCase() === "pending") {
    return "awaiting_review";
  }
  if (
    latest?.status.trim().toLowerCase() === "rejected" ||
    application.status.trim().toLowerCase() === "rejected"
  ) {
    return "needs_resubmission";
  }
  if (!latest) return "awaiting_proof";
  return "awaiting_review";
}

/**
 * Editing is allowed before review or after a rejection, but never while a
 * proof is pending or after any proof for the application has been approved.
 */
export function canEditApplication(
  application: Application | null,
  payments: Payment[],
): boolean {
  if (!application || isApplicationApproved(application, payments)) return false;
  const ownPayments = paymentsForApplication(payments, application.application_id);
  if (ownPayments.some((payment) => payment.status.trim().toLowerCase() === "pending")) {
    return false;
  }
  const latest = ownPayments[ownPayments.length - 1];
  return !latest || latest.status.trim().toLowerCase() === "rejected";
}

export function canUploadProof(
  application: Application | null,
  payments: Payment[],
): boolean {
  return canEditApplication(application, payments);
}
