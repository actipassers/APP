import Link from "next/link";
import type { ReactNode } from "react";
import type {
  ActivityLog,
  Application,
  Membership,
  Passer,
  Payment,
  Program,
  RenewalLog,
} from "@/lib/types";
import {
  formatMembershipDate,
  getMembershipInfo,
} from "@/lib/membership";
import {
  canEditApplication,
  canResumeLegacyOnboarding,
  canUploadProof,
  getApplicationWorkflowState,
  isApplicationApproved,
  isDraftApplication,
  latestPaymentForApplication,
  type ApplicationWorkflowState,
} from "@/lib/workflow";
import { formatActivityAction, formatTimestamp } from "@/lib/format";
import ApplyForm from "./ApplyForm";
import ApplicationDetailsView from "./ApplicationDetailsView";
import ApplicationPdfActions from "./ApplicationPdfActions";
import Brand from "./Brand";
import PaymentInstructions from "./PaymentInstructions";
import MembershipOnboarding from "./MembershipOnboarding";
import ProofUpload from "./ProofUpload";
import SignOutButton from "./SignOutButton";
import StatusBadge from "./StatusBadge";

const workflowLabels: Record<ApplicationWorkflowState, string> = {
  not_started: "Not started",
  awaiting_proof: "Awaiting proof",
  awaiting_review: "Under review",
  needs_resubmission: "Needs attention",
  approved: "Approved",
};

const workflowStyles: Record<ApplicationWorkflowState, string> = {
  not_started: "bg-slate-100 text-slate-600 ring-slate-200",
  awaiting_proof: "bg-sky-50 text-sky-700 ring-sky-200",
  awaiting_review: "bg-amber-50 text-amber-700 ring-amber-200",
  needs_resubmission: "bg-red-50 text-red-700 ring-red-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

export default function StudentDashboard({
  passer,
  program,
  application,
  payments,
  membership,
  logs,
  renewalLogs,
  surveyUrl,
  applicationPdfUrl = "",
  driveConfigured = false,
}: {
  passer: Passer;
  program?: Program;
  application: Application | null;
  payments: Payment[];
  membership: Membership | null;
  logs: ActivityLog[];
  renewalLogs: RenewalLog[];
  surveyUrl: string;
  applicationPdfUrl?: string;
  driveConfigured?: boolean;
}) {
  const workflow = getApplicationWorkflowState(application, payments);
  const approved = isApplicationApproved(application, payments);
  const canEdit = canEditApplication(application, payments);
  const canUpload = canUploadProof(application, payments);
  const latestPayment = application
    ? latestPaymentForApplication(payments, application.application_id)
    : undefined;
  const latestRejection = logs.find(
    (log) =>
      (log.action === "payment.rejected" &&
        Boolean(latestPayment) &&
        log.entity_id === latestPayment?.payment_id) ||
      (log.entity_id === application?.application_id &&
        ["application.rejected", "application.corrections_requested"].includes(log.action)),
  );
  const reviewScope = application?.review_scope || latestPayment?.review_scope ||
    (latestRejection?.action === "application.rejected" ? "application" : "proof");
  const reviewFeedback = application?.review_note || latestPayment?.review_note ||
    latestRejection?.note || "";
  const membershipInfo = getMembershipInfo(membership);
  const batch = [passer.batch, application?.batch]
    .map((value) => String(value || "").trim())
    .find(Boolean) || "";
  const trackingNumber = application?.tracking_number || "";
  const trackingStatus = application?.tracking_status || "";
  const trackingUrl = safeHttpUrl(application?.tracking_url);
  const resubmission =
    latestPayment?.status.toLowerCase() === "rejected" ||
    application?.status.toLowerCase() === "rejected";
  const documentPayments = [...payments].reverse();
  const membershipIdUrl = application
    ? `/api/applications/${encodeURIComponent(application.application_id)}/membership-id`
    : "";

  if (!application || isDraftApplication(application) || canResumeLegacyOnboarding(application, payments)) {
    return (
      <MembershipOnboarding
        passer={passer}
        program={program}
        application={application}
        payments={payments}
        surveyUrl={surveyUrl}
      />
    );
  }

  return (
    <main className="student-portal min-h-screen text-slate-800">
      <div className="brand-primary h-1.5" />
      <header className="sticky top-0 z-20 border-b border-white/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Brand />
          <nav aria-label="Student navigation" className="flex flex-wrap items-center gap-2 text-sm">
            <Link href="/dashboard" className="rounded-lg bg-teal-50 px-3 py-2 font-medium text-teal-800">
              My membership
            </Link>
            <SignOutButton className="rounded-lg px-3 py-2 font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900" />
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <section className="brand-hero relative overflow-hidden rounded-[2rem] border border-white/25 p-6 text-white shadow-sm sm:p-8">
          <div aria-hidden="true" className="student-hero-gloss pointer-events-none absolute inset-0" />
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">
                My membership
              </p>
              <h1 className="mt-2 break-words text-2xl font-bold sm:text-3xl">
                Welcome, {passer.full_name}
              </h1>
              <p className="mt-2 text-sm leading-6 text-teal-50">
                {program?.heading_label || program?.display_name || passer.program_code}
                {batch ? ` · ${batch}` : ""} · {passer.program_code}
              </p>
              <p className="mt-1 break-all text-xs text-white/70">{passer.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {program?.logo_drive_file_id && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/programs/${encodeURIComponent(program.code)}/logo?v=${encodeURIComponent(program.logo_updated_at || "")}`}
                  alt={`${program.display_name} partner logo`}
                  className="h-14 w-14 rounded-xl border border-white/40 bg-white object-contain p-1"
                />
              )}
              <span className={`inline-flex w-fit rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${workflowStyles[workflow]}`}>
                {workflowLabels[workflow]}
              </span>
            </div>
          </div>
        </section>

        {application && (trackingNumber || trackingStatus || trackingUrl) && (
          <section className="mt-5 rounded-2xl border border-teal-200 bg-teal-50 p-5" aria-labelledby="tracking-heading">
            <h2 id="tracking-heading" className="font-bold text-teal-900">Membership tracking</h2>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold text-teal-700">Status</dt>
                <dd className="mt-1 text-sm text-teal-900">{trackingStatus || "Tracking details provided"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-teal-700">Tracking number</dt>
                <dd className="mt-1 break-words text-sm text-teal-900">{trackingNumber || "Not provided"}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-teal-700">Courier link</dt>
                <dd className="mt-1 text-sm">
                  {trackingUrl ? (
                    <a href={trackingUrl} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline">
                      Track this application ↗
                    </a>
                  ) : "Not provided"}
                </dd>
              </div>
            </dl>
          </section>
        )}

        {!approved && workflow === "needs_resubmission" && (latestRejection || reviewFeedback) && (
          <section role="alert" className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-5">
            <h2 className="font-bold text-red-900">
              {reviewScope === "proof"
                ? "Action needed on your proof"
                : reviewScope === "application"
                  ? "Action needed on your application"
                  : "Action needed on your application and proof"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-red-800">
              {reviewFeedback || "Please review the admin feedback and resubmit."}
            </p>
            <p className="mt-2 text-xs text-red-700">
              {reviewScope === "proof"
                ? "Your application is still active. You can edit your testimonial and upload a replacement proof below; your previous document remains in your history."
                : reviewScope === "application" && latestPayment?.status.toLowerCase() === "pending"
                  ? "You can correct your testimonial below. Your current proof remains under review, so no replacement is needed unless the admin asks for one."
                  : "You can edit your testimonial and upload a replacement proof below when requested. Your previous document remains in your history."}
            </p>
          </section>
        )}

        <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="journey-heading">
          <h2 id="journey-heading" className="text-lg font-bold text-slate-900">Your membership journey</h2>
          <ol className="mt-4 grid gap-3 sm:grid-cols-3">
            <StepCard
              number={1}
              title="Testimonial"
              description={application?.testimonial
                ? `${application.testimonial.slice(0, 110)}${application.testimonial.length > 110 ? "…" : ""}`
                : "START HERE to share your experience"}
              done={Boolean(application?.testimonial.trim())}
              action={
                <a
                  href={canEdit ? "#application-testimonial" : "#application-testimonial-details"}
                  className="mt-3 inline-flex rounded-lg border border-teal-200 px-3 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                >
                  {application?.testimonial.trim() ? (canEdit ? "Edit testimonial" : "View testimonial") : "START HERE"}
                </a>
              }
            />
            <StepCard
              number={2}
              title="Proof of payment"
              description={latestPayment?.status === "pending" ? "Waiting for admin review" : resubmission ? "Replacement needed" : "Secure Drive upload"}
              done={approved || Boolean(latestPayment && latestPayment.status.toLowerCase() !== "rejected")}
            />
            <StepCard
              number={3}
              title="Application & review"
              description={approved || membershipInfo.isActive ? "Membership approved" : application ? "Application submitted; admin review and ID follow" : "Submit, review, and receive your ID"}
              done={approved || membershipInfo.isActive}
              action={
                !application || canEdit ? (
                  <button
                    type="submit"
                    form="membership-application-form"
                    className="btn-primary mt-3 w-full rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"
                  >
                    {application ? "Save Membership Application" : "Submit Membership Application"}
                  </button>
                ) : approved && membershipIdUrl ? (
                  <a
                    href={membershipIdUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex rounded-lg border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700"
                  >
                    View membership ID ↗
                  </a>
                ) : (
                  <span className="mt-3 block text-xs text-slate-400">Awaiting admin review</span>
                )
              }
            />
          </ol>
        </section>
        <p className="mt-3 text-xs leading-5 text-slate-400">
          Status and tracking emails are sent when notifications are configured. Your dashboard always shows the latest decision and feedback.
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="application-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="application-heading" className="text-lg font-bold text-slate-900">1. Application</h2>
                <p className="mt-1 text-sm text-slate-500">Your complete application and submission status.</p>
              </div>
              <StatusBadge status={application?.status || "not started"} />
            </div>
            <div className="mt-5">
              {!application ? (
                <ApplyForm
                  surveyUrl={surveyUrl}
                  initialEmail={passer.email}
                  program={program}
                  submitButtonInJourney
                />
              ) : canEdit ? (
                <ApplyForm
                  surveyUrl={surveyUrl}
                  application={application}
                  initialEmail={passer.email}
                  initialTestimonial={application.testimonial}
                  program={program}
                  editing
                  consentEditable={Boolean(application.picture_consent)}
                  submitButtonInJourney
                />
              ) : (
                <div>
                  <ApplicationDetailsView application={application} compact />
                  {workflow === "awaiting_review" && (
                    <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                      Your application is under review. You can edit it after the admin decision if changes are needed.
                    </p>
                  )}
                </div>
              )}
            </div>
            {application && (
              <ApplicationPdfActions
                applicationId={application.application_id}
                initialDriveUrl={applicationPdfUrl}
                driveConfigured={driveConfigured}
              />
            )}
          </section>

          <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="proof-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="proof-heading" className="text-lg font-bold text-slate-900">2. Proof of payment</h2>
                <p className="mt-1 text-sm text-slate-500">Upload a clear image or PDF up to 10 MB.</p>
              </div>
              {latestPayment && <StatusBadge status={latestPayment.status} />}
            </div>
            <div className="mt-5">
              <PaymentInstructions program={program} payment={latestPayment} />
            </div>
            <div className="mt-5">
              {!application ? (
                <EmptyNote>Apply for membership first, then upload your proof here.</EmptyNote>
              ) : approved ? (
                <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
                  <p className="font-semibold">Your proof has been approved.</p>
                  <p className="mt-1 leading-6">Your membership status and validity are shown below.</p>
                  {membershipIdUrl && (
                    <a href={membershipIdUrl} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs font-semibold text-emerald-800 underline">
                      View membership ID ↗
                    </a>
                  )}
                </div>
              ) : latestPayment?.status.toLowerCase() === "pending" ? (
                <EmptyNote tone="amber">
                  Your proof is waiting for admin review. You will see the decision and any feedback here.
                </EmptyNote>
              ) : canUpload ? (
                <ProofUpload resubmission={resubmission} />
              ) : application?.status.toLowerCase() === "rejected" ? (
                <EmptyNote tone="amber">
                  Save your application corrections first. You can then upload proof of payment here.
                </EmptyNote>
              ) : (
                <EmptyNote>Your administrator will update the next step when it is ready.</EmptyNote>
              )}
            </div>
          </section>
        </div>

        <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="documents-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="documents-heading" className="text-lg font-bold text-slate-900">Document history</h2>
              <p className="mt-1 text-sm text-slate-500">Your uploaded proof files and review status.</p>
            </div>
            <span className="text-xs text-slate-400">{payments.length} file{payments.length === 1 ? "" : "s"}</span>
          </div>
          {documentPayments.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No documents uploaded yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {documentPayments.map((payment) => {
                const submission = logs.find(
                  (log) =>
                    ["payment.submitted", "payment.resubmitted"].includes(log.action) &&
                    log.entity_id === payment.payment_id,
                );
                const review = logs.find(
                  (log) =>
                    ["payment.approved", "payment.rejected"].includes(log.action) &&
                    log.entity_id === payment.payment_id,
                );
                return (
                  <article key={payment.payment_id} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-800">Proof of payment</h3>
                      <StatusBadge status={payment.status} />
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-500">
                      {payment.reviewed_at
                        ? `Reviewed ${formatTimestamp(payment.reviewed_at)}`
                        : submission
                          ? `Submitted ${formatTimestamp(submission.created_at)}`
                          : "Submission date not recorded"}
                    </p>
                    {(payment.payment_date || payment.payment_reference) && (
                      <p className="mt-2 text-xs leading-5 text-slate-600">
                        Payment date: {payment.payment_date || "Not provided"} · Reference: {payment.payment_reference || "Not provided"}
                      </p>
                    )}
                    {review?.note && <p className="mt-2 text-xs leading-5 text-slate-600">{review.note}</p>}
                    {payment.drive_file_id && (
                      <a
                        href={`/api/documents/${encodeURIComponent(payment.payment_id)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-3 inline-flex rounded-lg border border-teal-200 px-3 py-2 text-xs font-medium text-teal-700 hover:bg-teal-50"
                      >
                        Open shared proof ↗
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <p className="mt-4 text-xs leading-5 text-slate-400">
            Proof files are stored in Drive and shared with your registered Google account and admins.
          </p>
        </section>

        <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="history-heading">
          <h2 id="history-heading" className="text-lg font-bold text-slate-900">Activity & renewal history</h2>
          <div className="mt-5 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-700">Recent activity</h3>
              {logs.length === 0 ? (
                <p className="mt-3 text-sm text-slate-400">No activity recorded yet.</p>
              ) : (
                <ol className="mt-3 space-y-4 border-l border-slate-200 pl-4">
                  {logs.slice(0, 8).map((log) => (
                    <li key={log.log_id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-teal-500" />
                      <p className="text-sm font-medium text-slate-700">{formatActivityAction(log.action)}</p>
                      {log.note && <p className="mt-1 text-xs leading-5 text-slate-500">{log.note}</p>}
                      <time className="mt-1 block text-[11px] text-slate-400">{formatTimestamp(log.created_at)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-700">Membership renewals</h3>
              {renewalLogs.length === 0 ? (
                <p className="mt-3 text-sm text-slate-400">No renewal history yet.</p>
              ) : (
                <ol className="mt-3 space-y-4 border-l border-slate-200 pl-4">
                  {renewalLogs.slice(0, 5).map((log) => (
                    <li key={log.log_id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-teal-500" />
                      <p className="text-sm font-medium text-slate-700">
                        Valid until {formatMembershipDate(log.new_valid_until)}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-slate-500">
                        {log.period_months} month{log.period_months === 1 ? "" : "s"}{log.reason ? ` · ${log.reason}` : ""}
                      </p>
                      <time className="mt-1 block text-[11px] text-slate-400">{formatTimestamp(log.created_at)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </section>

        {passer.qr_token && (
          <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Your public profile</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">View your profile, membership details, and downloadable QR code.</p>
            <Link href={`/p/${passer.qr_token}`} className="btn-primary mt-4 inline-flex rounded-xl px-4 py-2.5 text-sm font-medium">
              Open my profile & QR code
            </Link>
          </section>
        )}

        <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="validity-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="validity-heading" className="text-lg font-bold text-slate-900">Membership validity</h2>
              <p className="mt-1 text-sm text-slate-500">Dates use the Philippines calendar.</p>
            </div>
            <StatusBadge status={membershipInfo.label} />
          </div>
          {membership ? (
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <ValidityDetail label="Valid from" value={formatMembershipDate(membership.valid_from)} />
              <ValidityDetail label="Valid until" value={formatMembershipDate(membership.valid_until)} />
              <ValidityDetail label="Renewals" value={String(membership.renewal_count)} />
              <ValidityDetail
                label="Time remaining"
                value={membershipInfo.daysRemaining === null
                  ? "Not set"
                  : membershipInfo.daysRemaining < 0
                    ? `${Math.abs(membershipInfo.daysRemaining)} days overdue`
                    : `${membershipInfo.daysRemaining} days left`}
              />
            </dl>
          ) : (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
              No validity dates yet. Your administrator will issue your membership after review.
            </p>
          )}
          {membershipInfo.needsRenewal && membership && (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm leading-6 text-amber-800">
              Your membership needs renewal. Please contact your program administrator for the next step.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

function safeHttpUrl(value: string | undefined): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.toString() : "";
  } catch {
    return "";
  }
}

function ValidityDetail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-slate-700">{value}</dd>
    </div>
  );
}

function StepCard({
  number,
  title,
  description,
  done,
  action,
}: {
  number: number;
  title: string;
  description: string;
  done: boolean;
  action?: ReactNode;
}) {
  return (
    <li className={`rounded-xl border p-4 ${done ? "border-emerald-200 bg-emerald-50/60" : "border-slate-200 bg-slate-50"}`}>
      <div className="flex items-center gap-3">
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"}`}>
          {done ? "✓" : number}
        </span>
        <div>
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{description}</p>
        </div>
      </div>
      {action}
    </li>
  );
}

function EmptyNote({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "amber" }) {
  return (
    <p className={`rounded-xl p-4 text-sm leading-6 ${tone === "amber" ? "bg-amber-50 text-amber-800" : "bg-slate-50 text-slate-500"}`}>
      {children}
    </p>
  );
}
