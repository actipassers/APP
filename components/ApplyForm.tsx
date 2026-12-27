"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function ApplyForm({
  surveyUrl = "",
  initialTestimonial = "",
  editing = false,
}: {
  surveyUrl?: string;
  initialTestimonial?: string;
  editing?: boolean;
}) {
  const [testimonial, setTestimonial] = useState(initialTestimonial);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<string>("");
  const [pdfResult, setPdfResult] = useState<{
    previewUrl?: string;
  } | null>(null);
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    if (!done) setTestimonial(initialTestimonial);
  }, [done, initialTestimonial]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const formData = new FormData(event.currentTarget as HTMLFormElement);
      const response = await apiFetch("/api/applications", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testimonial,
          website: String(formData.get("website") || ""),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        notificationStatus?: string;
        applicationPdf?: {
          previewUrl?: string;
        };
      };
      if (!response.ok) {
        throw new Error(data.error || (editing ? "Could not save changes." : "Failed to apply."));
      }
      setNotificationStatus(data.notificationStatus || "");
      setPdfResult(data.applicationPdf || null);
      setDone(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : editing ? "Could not save changes." : "Failed to apply.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800" role="status">
        <p className="font-semibold">
          {editing ? "Testimonial saved." : "Application submitted."}
        </p>
        <p className="mt-1 leading-6">
          {editing
            ? "Your updated testimonial is now visible to the review team."
            : "Next, upload your proof of payment below."}
        </p>
        {!editing && notificationStatus && (
          <p className="mt-2 text-xs">
            {notificationStatus === "sent"
              ? "A confirmation email was sent."
              : notificationStatus === "failed"
                ? "The confirmation email could not be sent; your application is still saved."
                : "Email notifications are not configured; your application is saved on this dashboard."}
          </p>
        )}
        {!editing && pdfResult?.previewUrl && (
          <a
            href={pdfResult.previewUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block text-xs font-semibold text-teal-800 underline"
          >
            Preview your application PDF ↗
          </a>
        )}
        {!editing && pdfResult?.previewUrl && (
          <p className="mt-2 text-xs leading-5 text-teal-800">
            You can save a PDF copy from your dashboard after reviewing it.
          </p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Honeypot />
      <div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={editing ? "edit-testimonial" : "testimonial"} className="block text-sm font-medium text-slate-700">
            Testimonial <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <span className="text-[11px] text-slate-400">{testimonial.length}/2000</span>
        </div>
        <textarea
          id={editing ? "edit-testimonial" : "testimonial"}
          value={testimonial}
          onChange={(event) => setTestimonial(event.target.value)}
          rows={5}
          maxLength={2000}
          placeholder="Share your experience as a passer..."
          className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm leading-6 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />
        <p className="mt-1 text-xs leading-5 text-slate-400">
          Only your testimonial can be edited here. You can update it before
          approval or after a rejection.
        </p>
      </div>
      {surveyUrl && (
        <a
          href={surveyUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-sm font-medium text-teal-700 underline"
        >
          Or open our Google Form testimonial survey ↗
        </a>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button
        disabled={busy}
        className="btn-primary w-full rounded-xl px-5 py-3 text-sm font-medium disabled:opacity-50 sm:w-auto"
      >
        {busy ? "Saving..." : editing ? "Save testimonial" : "Apply for Membership"}
      </button>
    </form>
  );
}
