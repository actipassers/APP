import type { ActivityLog, Passer } from "@/lib/types";
import {
  DEMO_ACTIVITY_LOGS,
  DEMO_APPLICATIONS,
  DEMO_MEMBERSHIPS,
  DEMO_NOTIFICATIONS,
  DEMO_PASSERS,
  DEMO_PAYMENTS,
  DEMO_PROGRAMS,
  DEMO_REFERENCE_DATE,
  DEMO_STUDENT,
  DEMO_STUDENT_APPLICATION,
} from "@/lib/demo-data";
import { formatMembershipDate, getMembershipInfo } from "@/lib/membership";
import { buildMonitorRows } from "@/lib/monitoring";
import {
  getApplicationWorkflowState,
  type ApplicationWorkflowState,
} from "@/lib/workflow";
import { formatActivityAction, formatTimestamp } from "@/lib/format";
import StatusBadge from "./StatusBadge";

const workflowLabels: Record<ApplicationWorkflowState, string> = {
  not_started: "Not started",
  awaiting_proof: "Awaiting proof",
  awaiting_review: "Needs review",
  needs_resubmission: "Needs resubmission",
  approved: "Approved",
};

const workflowStyles: Record<ApplicationWorkflowState, string> = {
  not_started: "bg-slate-100 text-slate-600 ring-slate-200",
  awaiting_proof: "bg-sky-50 text-sky-700 ring-sky-200",
  awaiting_review: "bg-amber-50 text-amber-700 ring-amber-200",
  needs_resubmission: "bg-red-50 text-red-700 ring-red-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

function WorkflowBadge({ state }: { state: ApplicationWorkflowState }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${workflowStyles[state]}`}
    >
      {workflowLabels[state]}
    </span>
  );
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-lg font-bold text-slate-900">{value}</p>
      {detail && <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>}
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-slate-900 sm:text-3xl">
        {title}
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
    </div>
  );
}

function ActivityList({ logs, passers }: { logs: ActivityLog[]; passers: Passer[] }) {
  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      {logs.map((log) => {
        const passer = passers.find((item) => item.passer_id === log.passer_id);
        return (
          <div key={log.log_id} className="rounded-xl bg-slate-50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {formatActivityAction(log.action)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {passer?.full_name || log.email}
                </p>
              </div>
              <time className="text-[11px] text-slate-400">
                {formatTimestamp(log.created_at)}
              </time>
            </div>
            {log.note && (
              <p className="mt-2 text-sm leading-6 text-slate-600">{log.note}</p>
            )}
            <p className="mt-2 text-[11px] text-slate-400">
              By {log.actor_email || "sample system"}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function StudentView() {
  const passer = DEMO_STUDENT;
  const application = DEMO_STUDENT_APPLICATION;
  const program = DEMO_PROGRAMS.find((item) => item.code === passer.program_code)!;
  const payments = DEMO_PAYMENTS.filter(
    (payment) => payment.application_id === application.application_id,
  );
  const payment = payments[payments.length - 1];
  const membership = DEMO_MEMBERSHIPS.find(
    (item) => item.passer_id === passer.passer_id,
  ) || null;
  const membershipInfo = getMembershipInfo(membership, DEMO_REFERENCE_DATE);
  const workflow = getApplicationWorkflowState(application, payments);
  const ownLogs = DEMO_ACTIVITY_LOGS.filter(
    (log) => log.passer_id === passer.passer_id,
  );

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Fictional student record"
        title="Student dashboard overview"
        description="A read-only preview of membership validity, application progress, proof status, and the sample PDF. No real student data is loaded."
      />

      <section
        className="brand-dark relative overflow-hidden rounded-[2rem] border border-white/10 p-6 text-white shadow-lg shadow-teal-950/10 sm:p-8"
        style={{ borderTop: `4px solid ${program.theme_color}` }}
        aria-label="Sample student summary"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/20 via-transparent to-white/5"
        />
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
              Sample student
            </p>
            <h3 className="mt-2 text-2xl font-bold sm:text-3xl">{passer.full_name}</h3>
            <p className="mt-2 text-sm text-white/80">
              {program.display_name} · {passer.batch} · {passer.program_code}
            </p>
            <p className="mt-1 break-all text-xs text-white/65">{passer.email}</p>
          </div>
          <span className="inline-flex w-fit rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/20">
            SAMPLE DATA
          </span>
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Membership" value={membershipInfo.label} detail="Fictional validity dates" />
        <Metric
          label="Valid until"
          value={membership ? formatMembershipDate(membership.valid_until) : "Not set"}
          detail={membership ? `${membership.renewal_period_months}-month sample period` : "No sample membership"}
        />
        <Metric label="Application" value={workflowLabels[workflow]} detail={application.application_id} />
        <Metric label="Proof" value={payment?.status || "Not submitted"} detail="No file attached in this demo" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="demo-application-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="demo-application-heading" className="text-lg font-bold text-slate-900">
              Application
            </h3>
            <StatusBadge status={application.status} />
          </div>
          <p className="mt-3 text-sm font-medium text-slate-700">{application.program_code} · {application.batch}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
            {application.testimonial}
          </p>
          {application.tracking_number && (
            <div className="mt-4 rounded-xl bg-teal-50 p-3 text-xs leading-5 text-teal-800">
              <p className="font-semibold">Sample tracking: {application.tracking_number}</p>
              <p className="mt-1">{application.tracking_status}</p>
            </div>
          )}
          <a
            href="/api/public/membership-application-sample"
            target="_blank"
            rel="noreferrer"
            className="mt-5 inline-flex rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-sm font-semibold text-teal-800 transition hover:bg-teal-100"
          >
            Open synthetic sample PDF ↗
          </a>
          <p className="mt-2 text-xs leading-5 text-slate-400">
            This is the separate public placeholder PDF, not a real student document.
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="demo-proof-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="demo-proof-heading" className="text-lg font-bold text-slate-900">
              Proof of payment
            </h3>
            <StatusBadge status={payment?.status || "Not submitted"} />
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {payment
              ? "This fictional proof is shown only as a status. No image, PDF, or Drive file is attached."
              : "No proof has been submitted in this fictional record."}
          </p>
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-500">
            Upload, replacement, and document-preview controls are intentionally omitted from this read-only overview.
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="demo-validity-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="demo-validity-heading" className="text-lg font-bold text-slate-900">
            Membership validity
          </h3>
          <StatusBadge status={membershipInfo.label} />
        </div>
        {membership ? (
          <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Valid from</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-700">{formatMembershipDate(membership.valid_from)}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Valid until</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-700">{formatMembershipDate(membership.valid_until)}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Period</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-700">{membership.renewal_period_months} months</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Renewals</dt>
              <dd className="mt-1 text-sm font-semibold text-slate-700">{membership.renewal_count}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No fictional membership dates.</p>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="demo-student-activity-heading">
        <h3 id="demo-student-activity-heading" className="text-lg font-bold text-slate-900">
          Sample activity
        </h3>
        <p className="mt-1 text-sm text-slate-500">Fictional events only; nothing was saved or sent.</p>
        {ownLogs.length > 0 ? (
          <ActivityList logs={ownLogs} passers={DEMO_PASSERS} />
        ) : (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No sample activity for this student.</p>
        )}
      </section>
    </div>
  );
}

function AdminView() {
  const rows = buildMonitorRows(DEMO_APPLICATIONS, DEMO_PAYMENTS, DEMO_PASSERS);
  const states = rows.map((row) => getApplicationWorkflowState(row, row.payments));
  const counts = {
    total: rows.length,
    awaitingProof: states.filter((state) => state === "awaiting_proof").length,
    awaitingReview: states.filter((state) => state === "awaiting_review").length,
    needsResubmission: states.filter((state) => state === "needs_resubmission").length,
    approved: states.filter((state) => state === "approved").length,
  };

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Fictional operations data"
        title="Admin membership overview"
        description="A read-only summary of sample applications, proof statuses, membership dates, and activity. Review, export, and correction actions are intentionally disabled."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Metric label="Total applications" value={String(counts.total)} />
        <Metric label="Awaiting proof" value={String(counts.awaitingProof)} />
        <Metric label="Needs review" value={String(counts.awaitingReview)} />
        <Metric label="Needs resubmission" value={String(counts.needsResubmission)} />
        <Metric label="Approved" value={String(counts.approved)} />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="demo-admin-table-heading">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 id="demo-admin-table-heading" className="text-lg font-bold text-slate-900">
            Sample applications
          </h3>
          <p className="mt-1 text-sm text-slate-500">All names, emails, IDs, and dates below are fictional.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Student</th>
                <th className="px-4 py-3 font-medium">Program / batch</th>
                <th className="px-4 py-3 font-medium">Workflow</th>
                <th className="px-4 py-3 font-medium">Proof</th>
                <th className="px-4 py-3 font-medium">Membership</th>
                <th className="px-5 py-3 font-medium">Applied</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const membership = DEMO_MEMBERSHIPS.find(
                  (item) => item.passer_id === row.passer_id,
                ) || null;
                const membershipInfo = getMembershipInfo(membership, DEMO_REFERENCE_DATE);
                return (
                  <tr key={row.application_id} className="border-t border-slate-100 align-top">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">{row.full_name}</p>
                      <p className="mt-1 text-xs text-slate-400">{row.email}</p>
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      <p>{row.program_code}</p>
                      <p className="mt-1 text-xs text-slate-400">{row.batch || "No batch"}</p>
                    </td>
                    <td className="px-4 py-4">
                      <WorkflowBadge state={getApplicationWorkflowState(row, row.payments)} />
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={row.pay?.status || "No proof"} />
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={membershipInfo.label} />
                      {membership && (
                        <p className="mt-2 text-xs text-slate-400">Until {formatMembershipDate(membership.valid_until)}</p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">
                      {formatTimestamp(row.applied_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="demo-admin-activity-heading">
          <h3 id="demo-admin-activity-heading" className="text-lg font-bold text-slate-900">
            Recent sample activity
          </h3>
          <p className="mt-1 text-sm text-slate-500">A fictional audit trail for the overview.</p>
          <ActivityList logs={DEMO_ACTIVITY_LOGS} passers={DEMO_PASSERS} />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="demo-notifications-heading">
          <h3 id="demo-notifications-heading" className="text-lg font-bold text-slate-900">
            Sample notifications
          </h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">No email or tracking message was sent.</p>
          <div className="mt-4 space-y-3">
            {DEMO_NOTIFICATIONS.map((notification) => (
              <div key={notification.notification_id} className="rounded-xl bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-800">{notification.event}</p>
                  <StatusBadge status={notification.status} />
                </div>
                <p className="mt-2 break-all text-xs text-slate-500">{notification.recipient}</p>
                <p className="mt-2 text-xs leading-5 text-slate-500">{notification.error}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function DemoOverview({ view }: { view: "student" | "admin" }) {
  return view === "admin" ? <AdminView /> : <StudentView />;
}
