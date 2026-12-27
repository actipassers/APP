"use client";

import { useEffect, useMemo, useState } from "react";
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
  monitoringBatchOptions,
  monitoringProgramOptions,
  type MonitorRowData,
} from "@/lib/monitoring";
import Honeypot from "./Honeypot";
import StatusBadge from "./StatusBadge";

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
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${workflowStyles[state]}`}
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
}: {
  rows: MonitorRowData[];
  logs: ActivityLog[];
  passers: Passer[];
  programs: Program[];
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [programFilter, setProgramFilter] = useState("all");
  const [batchFilter, setBatchFilter] = useState("all");
  const router = useRouter();

  const programOptions = useMemo(
    () => monitoringProgramOptions(rows, programs),
    [programs, rows],
  );
  const batchOptions = useMemo(() => monitoringBatchOptions(rows), [rows]);

  const filteredRows = useMemo(
    () => filterMonitorRows(rows, {
      query,
      status: statusFilter,
      program: programFilter,
      batch: batchFilter,
    }),
    [batchFilter, programFilter, query, rows, statusFilter],
  );

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (programFilter !== "all") params.set("program", programFilter);
    if (batchFilter !== "all") params.set("batch", batchFilter);
    const queryString = params.toString();
    return `/api/admin/monitoring/export${queryString ? `?${queryString}` : ""}`;
  }, [batchFilter, programFilter, query, statusFilter]);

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

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <SummaryCard label="Total applications" value={counts.total} tone="slate" />
        <SummaryCard label="Awaiting proof" value={counts.awaitingProof} tone="sky" />
        <SummaryCard label="Needs review" value={counts.awaitingReview} tone="amber" />
        <SummaryCard label="Needs resubmission" value={counts.needsResubmission} tone="red" />
        <SummaryCard label="Approved" value={counts.approved} tone="green" />
      </div>

      <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-label="Filter applications">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_150px_150px]">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">Search</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, email, program, or batch"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-600">Status</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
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
            Showing {filteredRows.length} of {rows.length} applications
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
        <div className="rounded-2xl border border-dashed bg-white p-8 text-center">
          <h2 className="font-semibold text-slate-800">No applications match</h2>
          <p className="mt-2 text-sm text-slate-500">Try another search or clear the filters.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setStatusFilter("all");
              setProgramFilter("all");
              setBatchFilter("all");
            }}
            className="mt-4 rounded-xl border px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {filteredRows.map((row) => (
            <MonitorCard
              key={row.application_id}
              row={row}
              logs={logs}
              onChanged={refresh}
            />
          ))}
        </div>
      )}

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
                  {log.action === "passer.name_corrected" && (
                    <p className="mt-2 text-xs text-slate-500">
                      {log.old_value || "Previous name"} → {log.new_value || "New name"}
                    </p>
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
    </div>
  );
}

function MonitorCard({
  row,
  logs,
  onChanged,
}: {
  row: MonitorRowData;
  logs: ActivityLog[];
  onChanged: () => void;
}) {
  const [note, setNote] = useState("");
  const [correctionScope, setCorrectionScope] = useState<CorrectionScope>("proof");
  const [reviewWebsite, setReviewWebsite] = useState("");
  const [busy, setBusy] = useState<"approved" | "rejected" | "name" | "tracking" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [correcting, setCorrecting] = useState(false);
  const [fullName, setFullName] = useState(row.full_name);
  const [reason, setReason] = useState("");
  const [trackingNumber, setTrackingNumber] = useState(row.tracking_number || "");
  const [trackingUrl, setTrackingUrl] = useState(row.tracking_url || "");
  const [trackingStatus, setTrackingStatus] = useState(row.tracking_status || "");
  const state = getApplicationWorkflowState(row, row.payments);
  const payment = row.pay;
  useEffect(() => {
    setTrackingNumber(row.tracking_number || "");
    setTrackingUrl(row.tracking_url || "");
    setTrackingStatus(row.tracking_status || "");
  }, [row.tracking_number, row.tracking_status, row.tracking_url]);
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

  async function updateTracking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("tracking");
    setError("");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await apiFetch(`/api/applications/${encodeURIComponent(row.application_id)}/tracking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingNumber,
          trackingUrl,
          trackingStatus,
          website: String(formData.get("website") || ""),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        notificationStatus?: string;
        duplicate?: boolean;
      };
      if (!response.ok) throw new Error(data.error || "Could not save tracking details.");
      setMessage(
        data.duplicate
          ? "Tracking details already saved; no duplicate email was sent."
          : data.notificationStatus === "sent"
            ? "Tracking details saved and student email sent."
            : data.notificationStatus === "failed"
              ? "Tracking details saved, but the student email could not be sent."
              : "Tracking details saved; email is not configured.",
      );
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save tracking details.");
    } finally {
      setBusy(null);
    }
  }

  async function correctName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("name");
    setError("");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await apiFetch(`/api/admin/passers/${encodeURIComponent(row.passer_id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          reason,
          website: String(formData.get("website") || ""),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not correct name.");
      setMessage("Name corrected and added to the audit log.");
      setCorrecting(false);
      setReason("");
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not correct name.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="break-words text-lg font-bold text-slate-900">{row.full_name}</h2>
          <p className="mt-1 break-all text-xs text-slate-500">{row.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <WorkflowBadge state={state} />
          {payment && <StatusBadge status={payment.status} />}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Detail label="Program" value={row.program_code} />
        <Detail label="Batch" value={row.batch || "Not assigned"} />
        <Detail label="Applied" value={formatTimestamp(row.applied_at, "Not recorded")} />
        <Detail label="Application" value={row.status} />
      </dl>

      {row.testimonial && (
        <details className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">View testimonial</summary>
          <p className="mt-2 whitespace-pre-wrap leading-6 text-slate-600">{row.testimonial}</p>
        </details>
      )}

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {payment?.drive_file_id ? (
          <a href={`/api/documents/${encodeURIComponent(payment.payment_id)}`} target="_blank" rel="noreferrer" className="font-medium text-teal-700 underline">
            View proof securely ↗
          </a>
        ) : (
          <span className="text-slate-400">No proof uploaded</span>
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

      <details className="mt-5 rounded-xl border p-4">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          Tracking / courier details
        </summary>
        <p className="mt-2 text-xs leading-5 text-slate-500">
          Optional manual tracking details for the membership application. Saving also sends a tracking email when the relay is configured; no courier API is called automatically.
        </p>
        <form onSubmit={updateTracking} className="mt-3 space-y-3">
          <Honeypot />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-slate-600">
              Tracking number
              <input
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
                maxLength={100}
                placeholder="e.g. JT123456789"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal outline-none focus:border-teal-500"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Tracking status
              <input
                value={trackingStatus}
                onChange={(event) => setTrackingStatus(event.target.value)}
                maxLength={50}
                placeholder="e.g. Out for delivery"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal outline-none focus:border-teal-500"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Tracking URL
              <input
                type="url"
                value={trackingUrl}
                onChange={(event) => setTrackingUrl(event.target.value)}
                maxLength={2000}
                placeholder="https://courier.example/track/..."
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal outline-none focus:border-teal-500"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-50"
          >
            {busy === "tracking" ? "Saving..." : "Save & email tracking update"}
          </button>
        </form>
      </details>

      <div className="mt-5 border-t pt-4">
        {correcting ? (
          <form onSubmit={correctName} className="space-y-3 rounded-xl bg-slate-50 p-4">
            <Honeypot />
            <h3 className="text-sm font-bold text-slate-800">Correct passer name</h3>
            <label className="block text-xs font-semibold text-slate-600">
              Full name
              <input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
                minLength={2}
                maxLength={200}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Reason for correction
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={2}
                maxLength={1000}
                placeholder="e.g. Corrected spelling after verifying the student record"
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy !== null} className="btn-primary rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
                {busy === "name" ? "Saving..." : "Save correction"}
              </button>
              <button type="button" onClick={() => setCorrecting(false)} className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-600">
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCorrecting(true);
              setFullName(row.full_name);
              setError("");
            }}
            className="text-sm font-medium text-teal-700 underline"
          >
            Correct name
          </button>
        )}
      </div>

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
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-xs font-medium text-slate-700">{value}</dd>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "slate" | "sky" | "amber" | "red" | "green";
}) {
  const styles = {
    slate: "bg-slate-50 text-slate-700 ring-slate-200",
    sky: "bg-sky-50 text-sky-700 ring-sky-200",
    amber: "bg-amber-50 text-amber-700 ring-amber-200",
    red: "bg-red-50 text-red-700 ring-red-200",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  };
  return (
    <div className={`rounded-2xl p-4 ring-1 ring-inset ${styles[tone]}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="mt-1 text-[11px] font-medium leading-4">{label}</div>
    </div>
  );
}
