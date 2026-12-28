"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function ProofUpload({
  resubmission = false,
  onContinue,
  continueLabel = "Next: Edit Apply Membership form",
}: {
  resubmission?: boolean;
  onContinue?: () => void;
  continueLabel?: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<string>("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Choose a proof file first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget as HTMLFormElement);
      form.set("file", file);
      const response = await apiFetch("/api/payments", {
        method: "POST",
        body: form,
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        notificationStatus?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || "Upload failed.");
      }
      setNotificationStatus(data.notificationStatus || "");
      setDone(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800" role="status">
        <p className="font-semibold">Proof uploaded for review.</p>
        <p className="mt-1 leading-6">
          {onContinue
            ? "Your proof is saved. Continue to the membership application; admin review follows submission."
            : "Your admin will review it and update your status here."}
        </p>
        {notificationStatus && (
          <p className="mt-2 text-xs">
            {notificationStatus === "sent"
              ? "A review confirmation email was sent."
              : notificationStatus === "failed"
                ? "The confirmation email could not be sent; your proof is still saved."
                : "Email notifications are not configured; your proof is saved on this dashboard."}
          </p>
        )}
        {onContinue && (
          <button type="button" onClick={onContinue} className="btn-primary mt-4 rounded-xl px-5 py-3 text-sm font-semibold">
            {continueLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Honeypot />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Payment date
          <input
            type="date"
            name="payment_date"
            required
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Payment reference
          <input
            type="text"
            name="payment_reference"
            required
            maxLength={200}
            placeholder="Reference or transaction number"
            className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </label>
      </div>
      <div>
        <label htmlFor={resubmission ? "replacement-proof" : "proof"} className="block text-sm font-medium text-slate-700">
          {resubmission ? "Replacement proof of payment" : "Proof of payment"}
        </label>
        <input
          id={resubmission ? "replacement-proof" : "proof"}
          type="file"
          accept="image/*,application/pdf"
          onChange={(event) => setFile(event.target.files?.[0] || null)}
          className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-medium file:text-slate-700 hover:file:bg-slate-200"
          required
        />
        <p className="mt-2 text-xs leading-5 text-slate-400">
          JPG, PNG, WebP, or PDF · maximum 10 MB
        </p>
        {file && <p className="mt-2 break-all text-xs text-teal-700">Selected: {file.name}</p>}
      </div>
      {resubmission && (
        <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">
          Upload a new file after following the admin&apos;s feedback. Your previous proof remains in your document history.
        </p>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button
        disabled={busy || !file}
        className="btn-primary w-full rounded-xl px-5 py-3 text-sm font-medium disabled:opacity-50 sm:w-auto"
      >
        {busy ? "Uploading..." : resubmission ? "Upload replacement proof" : "Upload Proof of Payment"}
      </button>
    </form>
  );
}
