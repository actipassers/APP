import type {
  Application,
  CorrectionScope,
  Payment,
  Passer,
  ReviewDecision,
} from "./types";

export type { CorrectionScope, ReviewDecision } from "./types";

export type ApplicationWorkflowState =
  | "not_started"
  | "awaiting_proof"
  | "awaiting_review"
  | "needs_resubmission"
  | "approved";

/**
 * The scope tells the student what needs to change. In particular, a proof
 * correction must not mark the application itself as rejected.
 */
export const CORRECTION_SCOPES: CorrectionScope[] = [
  "combined",
  "proof",
  "application",
  "both",
];

export function isDraftApplication(
  application: Pick<Application, "status"> | null | undefined,
): boolean {
  return application?.status.trim().toLowerCase() === "draft";
}

/**
 * Older dashboard forms could submit an application without the guided
 * testimonial/consent step. Only pending or submitted legacy records with
 * those missing values should resume onboarding; approved or rejected records
 * keep their existing review dashboard.
 */
export function isLegacyOnboardingIncomplete(
  application: Pick<Application, "status" | "testimonial" | "picture_consent"> | null | undefined,
): boolean {
  if (!application || isDraftApplication(application)) return false;
  const status = application.status.trim().toLowerCase();
  if (status !== "pending" && status !== "submitted") return false;
  const consent = String(application.picture_consent || "").trim().toLowerCase();
  return !String(application.testimonial || "").trim() || (consent !== "yes" && consent !== "no");
}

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

type PasserOwner = Pick<Passer, "passer_id" | "email">;

/**
 * Prefer the stable passer ID. Email is only a compatibility fallback for old
 * application rows that predate passer_id; it must not override a different
 * non-empty passer ID.
 */
export function ownsApplication(
  application: Pick<Application, "passer_id" | "email">,
  passer: PasserOwner,
): boolean {
  if (application.passer_id) return application.passer_id === passer.passer_id;
  return application.email.trim().toLowerCase() === passer.email.trim().toLowerCase();
}

/** Audit rows have the same legacy-email fallback, without cross-user leakage. */
export function ownsAuditRecord(
  record: { passer_id?: string; email: string },
  passer: PasserOwner,
): boolean {
  if (record.passer_id) return record.passer_id === passer.passer_id;
  return record.email.trim().toLowerCase() === passer.email.trim().toLowerCase();
}

/**
 * Choose a notification recipient without letting a stale email override a
 * stable owner ID. An unresolved ID-owned record returns an empty recipient so
 * the caller can skip delivery instead of emailing another person.
 */
export function notificationEmailForOwner(
  record: { passer_id?: string; email: string },
  passer: { email: string } | null,
): string {
  if (record.passer_id) return passer?.email.trim() || "";
  return record.email.trim();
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
  if (!application || isDraftApplication(application)) return false;
  const applicationStatus = application.status.trim().toLowerCase();
  // A rejected application must never be shown as approved because of an old
  // or inconsistent payment row. An explicit application approval is retained
  // for backwards compatibility with existing Sheet records.
  if (applicationStatus === "rejected") return false;
  if (applicationStatus === "approved") return true;
  // The latest payment fallback keeps old Sheet records usable. Looking at any
  // historical approved payment could incorrectly approve a newer replacement.
  const ownPayments = paymentsForApplication(payments, application.application_id);
  const latest = ownPayments[ownPayments.length - 1];
  return latest?.status.trim().toLowerCase() === "approved";
}

export function getApplicationWorkflowState(
  application: Application | null,
  payments: Payment[],
): ApplicationWorkflowState {
  if (!application) return "not_started";
  if (isDraftApplication(application)) {
    const latestDraftPayment = latestPaymentForApplication(
      payments,
      application.application_id,
    );
    if (!latestDraftPayment) return "awaiting_proof";
    return latestDraftPayment.status.trim().toLowerCase() === "rejected"
      ? "needs_resubmission"
      : "awaiting_review";
  }
  if (isApplicationApproved(application, payments)) return "approved";

  const ownPayments = paymentsForApplication(payments, application.application_id);
  const latest = ownPayments[ownPayments.length - 1];
  const applicationStatus = application.status.trim().toLowerCase();
  const paymentStatus = latest?.status.trim().toLowerCase();

  // Check rejection before pending status. This also handles an old record
  // where an application was rejected while its proof row is still pending.
  if (applicationStatus === "rejected" || paymentStatus === "rejected") {
    return "needs_resubmission";
  }
  if (paymentStatus === "pending") return "awaiting_review";
  if (!latest) return "awaiting_proof";
  return "awaiting_review";
}

/**
 * Editing is allowed before review or after a rejection, but never while a
 * proof is pending or after the current proof has been approved. An explicitly
 * approved application remains approved for legacy Sheet compatibility.
 * Application-only corrections may still edit the testimonial while an old
 * proof is pending; proof upload has the stricter check below.
 */
export function canEditApplication(
  application: Application | null,
  payments: Payment[],
): boolean {
  if (!application || isApplicationApproved(application, payments)) return false;
  // Drafts are finalized through the full-form PATCH route, even while their
  // proof is pending. Other application types retain the normal review lock.
  if (isDraftApplication(application)) return true;
  // An application-only correction must remain editable while the existing
  // proof is still under review. The proof itself stays locked; only the
  // testimonial is changed until the administrator makes the next decision.
  if (application.status.trim().toLowerCase() === "rejected") return true;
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
  if (!application || isApplicationApproved(application, payments)) return false;
  const ownPayments = paymentsForApplication(payments, application.application_id);
  // A pending proof must be decided before a replacement can be uploaded.
  if (ownPayments.some((payment) => payment.status.trim().toLowerCase() === "pending")) {
    return false;
  }
  const latest = ownPayments[ownPayments.length - 1];
  if (isDraftApplication(application)) {
    // The guided draft stays a draft while proof is collected. Its first proof,
    // and a replacement after a rejected proof, must not be blocked by the
    // legacy "rejected application" rule below.
    return !latest || latest.status.trim().toLowerCase() === "rejected";
  }
  // A rejected submitted application must be corrected and resubmitted before a
  // new proof can move it back to submitted.
  if (application.status.trim().toLowerCase() === "rejected") return false;
  return !latest || latest.status.trim().toLowerCase() === "rejected";
}

/**
 * A legacy pending/submitted row can rejoin the guided flow only while its
 * missing onboarding fields are editable and it has no proof history. Existing
 * review feedback, approved records, and rejected historical proof stay locked.
 */
export function canResumeLegacyOnboarding(
  application: Application | null,
  payments: Payment[],
): boolean {
  if (!application || !isLegacyOnboardingIncomplete(application)) return false;
  if (
    application.review_note ||
    application.reviewed_by ||
    application.reviewed_at ||
    application.review_scope
  ) return false;
  if (paymentsForApplication(payments, application.application_id).length > 0) return false;
  return canEditApplication(application, payments) && canUploadProof(application, payments);
}

/**
 * Select the one owned row that all student workflow entry points must use.
 * A locked non-draft row takes precedence over a draft so an old approved,
 * rejected, complete, or pending-review record cannot be bypassed accidentally.
 * The passer boundary is enforced here as well as by the route callers.
 */
export function selectStudentApplication(
  applications: Application[],
  payments: Payment[],
  passer: PasserOwner,
): Application | null {
  const sorted = applications
    .filter((application) => ownsApplication(application, passer))
    .sort((a, b) => String(b.applied_at || "").localeCompare(String(a.applied_at || "")));
  const nonDraft = sorted.filter((application) => !isDraftApplication(application));
  const locked = nonDraft.find(
    (application) => !canResumeLegacyOnboarding(application, payments),
  );
  if (locked) return locked;
  return sorted.find(isDraftApplication) || nonDraft[0] || null;
}

/** Pure status transition shared by the Sheets review service and tests. */
export function getReviewTransition(input: {
  applicationStatus: string;
  paymentStatus?: string;
  decision: ReviewDecision;
  scope: CorrectionScope;
}): {
  applicationStatus: string;
  paymentStatus: string;
  changesPayment: boolean;
} {
  const changesPayment = input.decision === "approved" || input.scope !== "application";
  return {
    applicationStatus: input.decision === "approved"
      ? "approved"
      : input.scope === "proof"
        ? input.applicationStatus.trim().toLowerCase() === "rejected"
          ? "rejected"
          : "pending"
        : "rejected",
    paymentStatus: changesPayment
      ? input.decision === "approved"
        ? "approved"
        : "rejected"
      : input.paymentStatus || "",
    changesPayment,
  };
}

export function normalizeCorrectionScope(
  value: unknown,
  fallback: CorrectionScope = "proof",
): CorrectionScope {
  return CORRECTION_SCOPES.includes(value as CorrectionScope)
    ? (value as CorrectionScope)
    : fallback;
}

export function isProofOnlyCorrection(scope: CorrectionScope): boolean {
  return scope === "proof";
}
