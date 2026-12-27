"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/client-api";

export default function ApplicationPdfActions({
  applicationId,
  initialDriveUrl = "",
  driveConfigured = false,
}: {
  applicationId: string;
  initialDriveUrl?: string;
  driveConfigured?: boolean;
}) {
  const [driveUrl, setDriveUrl] = useState(initialDriveUrl);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const previewUrl = `/api/applications/${encodeURIComponent(applicationId)}/pdf`;

  async function saveToDrive() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await apiFetch(previewUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: Boolean(driveUrl) }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        driveUrl?: string;
        duplicate?: boolean;
        metadataSaved?: boolean;
      };
      if (!response.ok) throw new Error(data.error || "Could not save PDF to Drive.");
      if (data.driveUrl) setDriveUrl(data.driveUrl);
      setMessage(
        data.duplicate
          ? "This application PDF is already saved in the configured Drive folder."
          : "Application PDF saved to the configured Drive folder.",
      );
      if (data.metadataSaved === false) {
        setMessage("PDF saved in Drive; document metadata is pending synchronization.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save PDF to Drive.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-2">
        <a
          href={previewUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 transition hover:bg-teal-100"
        >
          Preview application PDF ↗
        </a>
        {(driveConfigured || driveUrl) && (
          <button
            type="button"
            onClick={saveToDrive}
            disabled={busy}
            className="inline-flex rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-wait disabled:opacity-50"
          >
            {busy ? "Saving PDF..." : driveUrl ? "Save a new PDF copy" : "Save PDF to configured Drive folder"}
          </button>
        )}
      </div>
      {driveUrl && (
        <a
          href={driveUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block break-all text-xs font-medium text-teal-700 underline"
        >
          Open saved PDF in Drive ↗
        </a>
      )}
      {!driveConfigured && !driveUrl && (
        <p className="text-xs leading-5 text-slate-400">
          No destination Drive folder is configured. You can still preview the PDF; nothing is uploaded automatically.
        </p>
      )}
      {message && <p role="status" className="text-xs leading-5 text-emerald-700">{message}</p>}
      {error && <p role="alert" className="text-xs leading-5 text-red-700">{error}</p>}
    </div>
  );
}
