"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { NotificationLog } from "@/lib/types";
import type { MonitorRowData } from "@/lib/monitoring";
import { apiFetch } from "@/lib/client-api";
import { formatTimestamp } from "@/lib/format";
import Honeypot from "./Honeypot";
import NotificationHistory from "./NotificationHistory";

type TrackingTab = "upload" | "tracking" | "email";

type ImportResult = {
  updated?: number;
  emailed?: number;
  skipped?: number;
  failed?: number;
  errors?: string[];
};

const tabs: { id: TrackingTab; label: string }[] = [
  { id: "upload", label: "Upload" },
  { id: "tracking", label: "Tracking" },
  { id: "email", label: "Email" },
];

export default function TrackingWorkspace({
  rows,
  notifications,
}: {
  rows: MonitorRowData[];
  notifications: NotificationLog[];
}) {
  const [activeTab, setActiveTab] = useState<TrackingTab>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [importError, setImportError] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(rows[0]?.application_id || "");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [trackingStatus, setTrackingStatus] = useState("");
  const [website, setWebsite] = useState("");
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [trackingMessage, setTrackingMessage] = useState("");
  const [trackingError, setTrackingError] = useState("");

  const selected = rows.find((row) => row.application_id === selectedId);
  const currentTrackingUrl = safeHttpsUrl(selected?.tracking_url);

  useEffect(() => {
    if (rows.length === 0) {
      if (selectedId) setSelectedId("");
      return;
    }
    if (!rows.some((row) => row.application_id === selectedId)) {
      setSelectedId(rows[0].application_id);
    }
  }, [rows, selectedId]);

  useEffect(() => {
    setTrackingNumber(selected?.tracking_number || "");
    setTrackingUrl(selected?.tracking_url || "");
    setTrackingStatus(selected?.tracking_status || "");
    setWebsite("");
  }, [
    selected?.application_id,
    selected?.tracking_number,
    selected?.tracking_status,
    selected?.tracking_url,
  ]);

  useEffect(() => {
    setTrackingMessage("");
    setTrackingError("");
  }, [selected?.application_id]);

  const filteredRows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return rows;
    return rows.filter((row) =>
      [
        row.full_name,
        row.email,
        row.application_id,
        row.passer_id,
        row.program_code,
        row.batch,
        row.tracking_number,
        row.tracking_status,
      ].some((value) => String(value || "").toLowerCase().includes(normalized)),
    );
  }, [query, rows]);

  const emailCounts = useMemo(() => ({
    sent: notifications.filter((item) => item.status === "sent").length,
    failed: notifications.filter((item) => item.status === "failed").length,
    skipped: notifications.filter((item) => item.status === "skipped").length,
  }), [notifications]);

  async function submitImport(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setImportError("Choose a CSV or XLSX tracking file first.");
      return;
    }
    setImportBusy(true);
    setImportMessage("");
    setImportError("");
    setImportErrors([]);
    setImportResult(null);
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    formData.set("file", file);
    try {
      const response = await apiFetch("/api/admin/tracking/import", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => ({}))) as ImportResult & {
        error?: string;
      };
      if (!response.ok) {
        setImportErrors(data.errors || []);
        throw new Error(data.error || "Tracking import failed.");
      }
      setImportResult(data);
      setImportErrors(data.errors || []);
      setImportMessage(
        `Updated ${data.updated || 0} application(s); ${data.emailed || 0} student email(s) sent.`,
      );
      setFile(null);
      formElement.reset();
      router.refresh();
    } catch (cause) {
      setImportError(cause instanceof Error ? cause.message : "Tracking import failed.");
    } finally {
      setImportBusy(false);
    }
  }

  async function submitTracking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setTrackingBusy(true);
    setTrackingMessage("");
    setTrackingError("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await apiFetch(
        `/api/applications/${encodeURIComponent(selected.application_id)}/tracking`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            trackingNumber,
            trackingUrl,
            trackingStatus,
            website: String(formData.get("website") || ""),
          }),
        },
      );
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        notificationStatus?: string;
        duplicate?: boolean;
      };
      if (!response.ok) throw new Error(data.error || "Could not save tracking details.");
      setTrackingMessage(
        data.duplicate
          ? "Tracking details already saved; no duplicate email was sent."
          : data.notificationStatus === "sent"
            ? "Tracking details saved and student email sent."
            : data.notificationStatus === "failed"
              ? "Tracking details saved, but the student email could not be sent."
              : "Tracking details saved; email is not configured.",
      );
      setWebsite("");
      router.refresh();
    } catch (cause) {
      setTrackingError(cause instanceof Error ? cause.message : "Could not save tracking details.");
    } finally {
      setTrackingBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Tracking and email views"
        className="flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`tracking-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`tracking-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? "bg-[#0e90a2] text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`tracking-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tracking-tab-${activeTab}`}
      >
        {activeTab === "upload" && (
          <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="tracking-upload-heading">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 id="tracking-upload-heading" className="text-lg font-bold text-slate-900">
                  Upload tracking file
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
                  Update existing applications from a CSV or XLSX file. Each row must match one application; no courier API is called automatically.
                </p>
              </div>
              <a
                href="/api/admin/tracking/template"
                download
                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <span aria-hidden="true">↓</span>
                Tracking template
              </a>
            </div>

            <div className="mt-5 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
              <p className="font-semibold text-slate-700">Recommended columns</p>
              <p className="mt-1">
                <code>application_id</code>, <code>tracking_number</code>, <code>tracking_url</code>, and <code>tracking_status</code>.
                An email or passer ID can be used as an additional identifier when it matches one application.
                Blank tracking fields leave existing values unchanged.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                The template contains synthetic example data only. Files are limited to 5 MB and 500 rows.
              </p>
            </div>

            <form onSubmit={submitImport} className="mt-5 space-y-4">
              <Honeypot />
              <label htmlFor="tracking-file" className="block text-sm font-medium text-slate-700">
                CSV or XLSX file
                <input
                  id="tracking-file"
                  name="file"
                  type="file"
                  accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(event) => {
                    setFile(event.target.files?.[0] || null);
                    setImportError("");
                    setImportMessage("");
                    setImportErrors([]);
                  }}
                  className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-medium file:text-slate-700"
                  required
                />
              </label>
              <button
                type="submit"
                disabled={importBusy || !file}
                className="btn-primary rounded-xl px-5 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                {importBusy ? "Uploading..." : "Upload tracking"}
              </button>
            </form>

            {importResult && (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Tracking import summary">
                <ImportStat label="Updated" value={importResult.updated || 0} />
                <ImportStat label="Emails sent" value={importResult.emailed || 0} />
                <ImportStat label="Skipped" value={importResult.skipped || 0} />
                <ImportStat label="Failed" value={importResult.failed || 0} />
              </div>
            )}
            {importMessage && (
              <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                {importMessage}
              </p>
            )}
            {importError && (
              <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {importError}
              </p>
            )}
            {importErrors.length > 0 && (
              <ul className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                {importErrors.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
          </section>
        )}

        {activeTab === "tracking" && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="tracking-list-heading">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <h2 id="tracking-list-heading" className="text-lg font-bold text-slate-900">Applications</h2>
                  <p className="mt-1 text-sm text-slate-500">Choose an application to edit its tracking details.</p>
                </div>
                <span className="text-xs text-slate-400">{filteredRows.length} shown</span>
              </div>
              <label className="mt-4 block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">Search</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Name, email, Ref No., Member No., or tracking"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                />
              </label>
              {filteredRows.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed bg-slate-50 p-6 text-center">
                  <p className="text-sm font-semibold text-slate-700">No applications match</p>
                  <p className="mt-1 text-sm text-slate-500">Try another search or clear the search field.</p>
                  <button type="button" onClick={() => setQuery("")} className="mt-3 text-sm font-medium text-teal-700 underline">
                    Clear search
                  </button>
                </div>
              ) : (
                <ul className="mt-4 max-h-[32rem] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100">
                  {filteredRows.map((row) => {
                    const active = selectedId === row.application_id;
                    return (
                      <li key={row.application_id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(row.application_id)}
                          className={`block w-full px-4 py-3 text-left transition ${active ? "bg-teal-50" : "hover:bg-slate-50"}`}
                          aria-pressed={active}
                        >
                          <span className="flex items-start justify-between gap-3">
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-slate-800">{row.full_name}</span>
                              <span className="mt-0.5 block break-all text-xs text-slate-400">{row.application_id} · {row.email}</span>
                            </span>
                            <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                              {row.tracking_status || "No tracking"}
                            </span>
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {row.tracking_number || "No tracking number"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="tracking-editor-heading">
              {selected ? (
                <>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Tracking editor</p>
                    <h2 id="tracking-editor-heading" className="mt-2 text-lg font-bold text-slate-900">{selected.full_name}</h2>
                    <p className="mt-1 break-all text-xs text-slate-500">{selected.application_id} · {selected.email}</p>
                  </div>
                  <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                    Saving uses the existing tracking workflow and attempts a student email when the relay is configured.
                    {selected.tracking_updated_at ? ` Last updated ${formatTimestamp(selected.tracking_updated_at)}.` : ""}
                  </p>
                  <form onSubmit={submitTracking} className="mt-4 space-y-4">
                    <Honeypot value={website} onChange={(event) => setWebsite(event.target.value)} />
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-600">
                        Tracking number
                        <input
                          value={trackingNumber}
                          onChange={(event) => setTrackingNumber(event.target.value)}
                          maxLength={100}
                          placeholder="e.g. TRACK123"
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                        />
                      </label>
                      <label className="block text-xs font-semibold text-slate-600">
                        Tracking status
                        <input
                          value={trackingStatus}
                          onChange={(event) => setTrackingStatus(event.target.value)}
                          maxLength={50}
                          placeholder="e.g. Out for delivery"
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                        />
                      </label>
                    </div>
                    <label className="block text-xs font-semibold text-slate-600">
                      Tracking URL
                      <input
                        type="url"
                        value={trackingUrl}
                        onChange={(event) => setTrackingUrl(event.target.value)}
                        maxLength={2000}
                        placeholder="https://courier.example/track/..."
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={trackingBusy}
                      className="btn-primary rounded-xl px-5 py-2.5 text-sm font-medium disabled:opacity-50"
                    >
                      {trackingBusy ? "Saving..." : "Save & email tracking update"}
                    </button>
                  </form>
                  {trackingMessage && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{trackingMessage}</p>}
                  {trackingError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{trackingError}</p>}
                  {currentTrackingUrl && (
                    <a href={currentTrackingUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block text-sm font-medium text-teal-700 underline">
                      Open current tracking link ↗
                    </a>
                  )}
                </>
              ) : (
                <div className="py-10 text-center">
                  <h2 id="tracking-editor-heading" className="text-lg font-bold text-slate-800">No application selected</h2>
                  <p className="mt-2 text-sm text-slate-500">Choose an application from the list or return to Membership.</p>
                  <Link href="/admin/monitoring" className="mt-4 inline-block text-sm font-medium text-teal-700 underline">Open Membership</Link>
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === "email" && (
          <div className="space-y-6">
            <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="email-settings-heading">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 id="email-settings-heading" className="text-lg font-bold text-slate-900">Email notifications</h2>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
                    Tracking updates automatically attempt to notify the student through the configured HTTPS email relay. Delivery attempts are private to admins.
                  </p>
                </div>
                <button type="button" onClick={() => setActiveTab("tracking")} className="shrink-0 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100">
                  Open tracking editor
                </button>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3">
                <ImportStat label="Sent" value={emailCounts.sent} />
                <ImportStat label="Failed" value={emailCounts.failed} />
                <ImportStat label="Skipped" value={emailCounts.skipped} />
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">
                Skipped usually means the email relay is not configured or the recipient could not be resolved. Review the delivery details below.
              </p>
            </section>
            <NotificationHistory notifications={notifications} />
          </div>
        )}
      </div>
    </div>
  );
}

function safeHttpsUrl(value: string | undefined): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

function ImportStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
      <div className="text-xl font-semibold text-slate-800">{value}</div>
      <div className="mt-1 text-xs font-medium text-slate-500">{label}</div>
    </div>
  );
}
