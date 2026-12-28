"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ActivityLog, Passer, Program } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";
import {
  formatActivityAction,
  formatTimestamp,
} from "@/lib/format";
import {
  getApplicationWorkflowState,
  type ApplicationWorkflowState,
  type CorrectionScope,
} from "@/lib/workflow";
import {
  filterMonitorRows,
  filterMonitoringQueue,
  monitoringBatchOptions,
  monitoringProgramOptions,
  type MonitorRowData,
  type MonitoringQueueSelection,
} from "@/lib/monitoring";
import Honeypot from "./Honeypot";
import StatusBadge from "./StatusBadge";
import ApplicationDetailsView from "./ApplicationDetailsView";
import AdminStudentOverride from "./AdminStudentOverride";

export type { MonitorRowData } from "@/lib/monitoring";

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
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${workflowStyles[state]}`}
    >
      {workflowLabels[state]}
    </span>
  );
}

export default function MonitoringBoard({
  rows,
  logs,
  passers,
  programs,
  view = "applications",
}: {
  rows: MonitorRowData[];
  logs: ActivityLog[];
  passers: Passer[];
  programs: Program[];
  view?: "applications" | "activity";
}) {
  const [query, setQuery] = useState("");
  const [queueTab, setQueueTab] = useState<MonitoringQueueSelection>("queue");
  const [statusFilter, setStatusFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const router = useRouter();

  const programOptions = useMemo(
    () => monitoringProgramOptions(rows, programs),
    [programs, rows],
  );
  const batchOptions = useMemo(() => monitoringBatchOptions(rows), [rows]);

  const queueRows = useMemo(
    () => filterMonitoringQueue(rows, queueTab),
    [queueTab, rows],
  );
  const queueCounts = useMemo(() => ({
    queue: filterMonitoringQueue(rows, "queue").length,
    approved: filterMonitoringQueue(rows, "approved").length,
    reject: filterMonitoringQueue(rows, "reject").length,
  }), [rows]);

  const filteredRows = useMemo(
    () => filterMonitorRows(queueRows, {
      query,
      status: statusFilter,
      program: programFilter,
      batch: batchFilter,
    }),
    [batchFilter, programFilter, query, queueRows, statusFilter],
  );

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    params.set("queue", queueTab);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (programFilter !== "all") params.set("program", programFilter);
    if (batchFilter !== "all") params.set("batch", batchFilter);
    const queryString = params.toString();
    return `/api/admin/monitoring/export${queryString ? `?${queryString}` : ""}`;
  }, [batchFilter, programFilter, query, queueTab, statusFilter]);

  const counts = useMemo(() => {
    const states = rows.map((row) => getApplicationWorkflowState(row, row.payments));
    return {
      total: rows.length,
      awaitingProof: states.filter((state) => state === "awaiting_proof").length,
      awaitingReview: states.filter((state) => state === "awaiting_review").length,
      needsResubmission: states.filter((state) => state === "needs_resubmission").length,
      approved: states.filter((state) => state === "approved").length,
    };
  }, [rows]);

  function refresh() {
    router.refresh();
  }

  function selectStatus(status: string) {
    setStatusFilter(status);
    setQueueTab(
      status === "all"
        ? "all"
        : status === "approved"
          ? "approved"
          : status === "needs_resubmission"
            ? "reject"
            : "queue",
    );
  }

  return (
    <div className="space-y-6">
      {view === "applications" && (
        <>
          <div role="tablist" aria-label="Monitoring queues" className="flex flex-wrap gap-2 rounded-2xl border bg-white p-2 shadow-sm">
            {([
              ["queue", "Application Queue", queueCounts.queue],
              ["approved", "Approved", queueCounts.approved],
              ["reject", "Reject", queueCounts.reject],
            ] as const).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={queueTab === id}
                onClick={() => {
                  setQueueTab(id);
                  setStatusFilter("all");
                }}
                className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${queueTab === id ? "bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200" : "text-slate-600 hover:bg-slate-50"}`}
              >
                {label} <span className="ml-1 text-xs font-normal">({count})</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <SummaryCard
              label="All applications"
              value={counts.total}
              tone="slate"
              active={queueTab === "all" && statusFilter === "all"}
              onClick={() => selectStatus("all")}
            />
            <SummaryCard
              label="Awaiting proof"
              value={counts.awaitingProof}
              tone="sky"
              active={queueTab === "queue" && statusFilter === "awaiting_proof"}
              onClick={() => selectStatus("awaiting_proof")}
            />
            <SummaryCard
              label="Needs review"
              value={counts.awaitingReview}
              tone="amber"
              active={queueTab === "queue" && statusFilter === "awaiting_review"}
              onClick={() => selectStatus("awaiting_review")}
            />
            <SummaryCard
              label="Needs resubmission"
              value={counts.needsResubmission}
              tone="red"
              active={queueTab === "reject" && statusFilter === "needs_resubmission"}
              onClick={() => selectStatus("needs_resubmission")}
            />
            <SummaryCard
              label="Approved"
              value={counts.approved}
              tone="green"
              active={queueTab === "approved" && statusFilter === "approved"}
              onClick={() => selectStatus("approved")}
            />
          </div>

          <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-label="Filter applications">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_150px_150px]">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Search</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Name, email, Ref No., Member No., or tracking"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Status</span>
                <select
                  value={statusFilter}
                  onChange={(event) => selectStatus(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="all">All applications</option>
                  <option value="awaiting_proof">Awaiting proof</option>
                  <option value="awaiting_review">Needs review</option>
                  <option value="needs_resubmission">Needs resubmission</option>
                  <option value="approved">Approved</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Program</span>
                <select
                  value={programFilter}
                  onChange={(event) => setProgramFilter(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="all">All programs</option>
                  {programOptions.map((code) => (
                    <option key={code} value={code}>{code}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Batch</span>
                <select
                  value={batchFilter}
                  onChange={(event) => setBatchFilter(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="all">All batches</option>
                  {batchOptions.map((batch) => (
                    <option key={batch} value={batch}>{batch}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Showing {filteredRows.length} of {queueRows.length} applications in this view
              </p>
              <a
                href={exportUrl}
                download
                className="inline-flex rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100"
              >
                Download filtered Excel (.xlsx)
              </a>
            </div>
          </section>

          {filteredRows.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-white px-6 py-12 text-center shadow-sm">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-500">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-6 w-6">
                  <path d="M12 3 5 6v5c0 4.5 2.8 8.2 7 10 4.2-1.8 7-5.5 7-10V6l-7-3Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>
              <h2 className="mt-4 font-semibold text-slate-800">
                {rows.length === 0 ? "No membership applications yet" : "No applications match this view"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                {rows.length === 0
                  ? "Applications filed through the membership workflow will appear here."
                  : "Try another search or clear the filters to see all applications."}
              </p>
              {rows.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setQueueTab("all");
                    setStatusFilter("all");
                    setProgramFilter("all");
                    setBatchFilter("all");
                  }}
                  className="mt-4 rounded-xl border px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-4">
              {filteredRows.map((row) => (
                <MonitorCard
                  key={row.application_id}
                  row={row}
                  logs={logs}
                  passer={passers.find((passer) => passer.passer_id === row.passer_id)}
                  programs={programs}
                  onChanged={refresh}
                />
              ))}
            </div>
          )}
        </>
      )}

      {view === "activity" && (
        <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Recent membership activity</h2>
              <p className="mt-1 text-sm text-slate-500">A private audit trail for admins.</p>
            </div>
            <span className="text-xs text-slate-400">Latest first</span>
          </div>
          {logs.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No activity recorded yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {logs.slice(0, 20).map((log) => {
                const passer = passers.find((item) => item.passer_id === log.passer_id);
                return (
                  <div key={log.log_id} className="rounded-xl bg-slate-50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          {formatActivityAction(log.action)}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {passer?.full_name || log.email || log.passer_id || "Unknown passer"}
                        </p>
                      </div>
                      <time className="text-[11px] text-slate-400">
                        {formatTimestamp(log.created_at)}
                      </time>
                    </div>
                    {log.note && <p className="mt-2 text-sm leading-6 text-slate-600">{log.note}</p>}
                    {(log.action === "passer.name_corrected" || log.action === "application.admin_overridden" || log.action === "passer.admin_overridden") && (
                      <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-5 text-slate-500">
                        {log.old_value || "Previous value"} → {log.new_value || "New value"}
                      </pre>
                    )}
                    <p className="mt-2 text-[11px] text-slate-400">
                      By {log.actor_email || "system"}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function MonitorCard({
  row,
  logs,
  passer,
  programs,
  onChanged,
}: {
  row: MonitorRowData;
  logs: ActivityLog[];
  passer?: Passer;
  programs: Program[];
  onChanged: () => void;
}) {
  const [note, setNote] = useState("");
  const [correctionScope, setCorrectionScope] = useState<CorrectionScope>("proof");
  const [reviewWebsite, setReviewWebsite] = useState("");
  const [busy, setBusy] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const state = getApplicationWorkflowState(row, row.payments);
  const payment = row.pay;
  const rowLogs = logs
    .filter(
      (log) =>
        log.passer_id === row.passer_id ||
        log.entity_id === row.application_id ||
        log.entity_id === payment?.payment_id,
    )
    .slice(0, 6);
  const latestRejection = logs.find(
    (log) =>
      log.action === "payment.rejected" &&
      Boolean(payment) &&
      log.entity_id === payment?.payment_id,
  );
  const feedback = row.review_note || payment?.review_note || latestRejection?.note || "";
  const feedbackScope = row.review_scope || payment?.review_scope || "proof";

  async function review(decision: "approved" | "rejected") {
    if (!payment) return;
    if (decision === "rejected" && !note.trim()) {
      setError("Add a short reason so the student knows what to fix.");
      return;
    }
    setBusy(decision);
    setError("");
    setMessage("");
    try {
      const response = await apiFetch(`/api/applications/${encodeURIComponent(row.application_id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          scope: decision === "approved" ? "combined" : correctionScope,
          note,
          paymentId: payment.payment_id,
          website: reviewWebsite,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        notificationStatus?: string;
        duplicate?: boolean;
      };
      if (!response.ok) throw new Error(data.error || "Could not update review.");
      const emailNote = data.duplicate ? "" : data.notificationStatus === "sent"
        ? " Student email sent."
        : data.notificationStatus === "failed"
          ? " Review saved, but the student email could not be sent."
          : " Review saved; email is not configured.";
      setMessage(
        data.duplicate
          ? "Review already saved; no duplicate email was sent."
          : decision === "approved"
          ? `Application and proof approved; membership updated.${emailNote}`
          : correctionScope === "proof"
            ? `Proof returned for correction; the application remains active.${emailNote}`
            : `Application correction requested with feedback.${emailNote}`,
      );
      setNote("");
      setReviewWebsite("");
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update review.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-base font-semibold text-slate-900">{row.full_name}</h2>
          <p className="mt-1 break-all text-xs text-slate-500">{row.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WorkflowBadge state={state} />
          {payment && <StatusBadge status={payment.status} />}
        </div>
      </div>

      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <Detail label="Program" value={row.program_code} />
        <Detail label="Batch" value={row.batch || "Not assigned"} />
        <Detail label="Applied" value={formatTimestamp(row.applied_at, "Not recorded")} />
        <Detail label="Application" value={row.status} />
        <Detail label="Payment date" value={payment?.payment_date || "Not provided"} />
        <Detail label="Payment reference" value={payment?.payment_reference || "Not provided"} />
      </dl>

      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Testimonial</p>
        <p className="mt-1 whitespace-pre-wrap break-words leading-6 text-slate-700">
          {row.testimonial || "No testimonial provided."}
        </p>
      </div>

      <details className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
        <summary className="cursor-pointer font-medium text-slate-700">View complete application</summary>
        <div className="mt-3">
          <ApplicationDetailsView application={row} compact />
        </div>
      </details>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <a href={`/api/applications/${encodeURIComponent(row.application_id)}/pdf`} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline">
          Membership Application PDF ↗
        </a>
        {payment?.drive_file_id ? (
          <a href={`/api/documents/${encodeURIComponent(payment.payment_id)}`} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline">
            View proof securely ↗
          </a>
        ) : (
          <span className="text-slate-400">No proof uploaded</span>
        )}
        {row.signature_drive_file_id && (
          <a href={`/api/applications/${encodeURIComponent(row.application_id)}/signature`} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline">
            View enrollment signature ↗
          </a>
        )}
        {state === "approved" && (
          <a href={`/api/applications/${encodeURIComponent(row.application_id)}/membership-id`} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline">
            View membership ID ↗
          </a>
        )}
        {row.qr_token && (
          <Link href={`/p/${row.qr_token}`} target="_blank" className="font-medium text-teal-700 underline">
            View public profile
          </Link>
        )}
      </div>

      {(latestRejection || row.review_note || payment?.review_note) && state === "needs_resubmission" && (
        <div className="mt-4 rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">
            {feedbackScope === "proof"
              ? "Proof correction needed — application remains active"
              : "Application correction needed"}
          </p>
          <p className="mt-1 leading-6">{feedback || "Please review the admin feedback and resubmit."}</p>
        </div>
      )}

      {payment?.status === "pending" && row.status.toLowerCase() !== "rejected" ? (
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <Honeypot value={reviewWebsite} onChange={(event) => setReviewWebsite(event.target.value)} />
          <h3 className="text-sm font-bold text-amber-900">Review application &amp; proof together</h3>
          <p className="mt-1 text-xs leading-5 text-amber-800">
            One approval activates both. For corrections, choose whether only the proof or the application also needs changes.
          </p>
          <label className="mt-3 block text-xs font-semibold text-amber-900">
            If requesting corrections
            <select
              value={correctionScope}
              onChange={(event) => setCorrectionScope(event.target.value as CorrectionScope)}
              className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            >
              <option value="proof">Proof only — keep application active</option>
              <option value="application">Application only — proof stays under review</option>
              <option value="both">Application + proof — replace both</option>
            </select>
          </label>
          <label className="mt-3 block text-xs font-semibold text-amber-900">
            Review note
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Required when rejecting; optional when approving"
              className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-normal text-slate-700 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </label>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => review("approved")}
              className="btn-primary rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {busy === "approved" ? "Approving..." : "Approve application & proof"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => review("rejected")}
              className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {busy === "rejected" ? "Sending..." : "Request corrections"}
            </button>
          </div>
        </div>
      ) : state === "awaiting_proof" ? (
        <p className="mt-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-800">
          Waiting for the student to upload proof of payment.
        </p>
      ) : state === "needs_resubmission" ? (
        <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {feedbackScope === "application"
            ? "The student can correct the application while the current proof remains under review."
            : "The student can edit the application and upload a replacement proof."}
        </p>
      ) : null}

      {message && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <AdminStudentOverride
        row={row}
        passer={passer}
        programs={programs}
        onSaved={onChanged}
      />

      {rowLogs.length > 0 && (
        <details className="mt-4 rounded-xl border p-3 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">Status history ({rowLogs.length})</summary>
          <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
            {rowLogs.map((log) => (
              <li key={log.log_id} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-teal-500" />
                <p className="text-xs font-semibold text-slate-700">{formatActivityAction(log.action)}</p>
                {log.note && <p className="mt-0.5 text-xs leading-5 text-slate-500">{log.note}</p>}
                <time className="mt-0.5 block text-[11px] text-slate-400">{formatTimestamp(log.created_at)}</time>
              </li>
            ))}
          </ol>
        </details>
      )}
    </article>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="break-words text-xs font-medium text-slate-700">{value}</dd>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: number;
  tone: "slate" | "sky" | "amber" | "red" | "green";
  active: boolean;
  onClick: () => void;
}) {
  const styles = {
    slate: "text-slate-700",
    sky: "text-teal-700",
    amber: "text-amber-700",
    red: "text-red-700",
    green: "text-teal-700",
  };
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-sm ${active ? "border-teal-400 ring-2 ring-teal-100" : ""}`}
    >
      <div className={`text-xl font-semibold ${styles[tone]}`}>{value}</div>
      <div className="mt-1 text-xs font-medium leading-4 text-slate-500">{label}</div>
    </button>
  );
}
