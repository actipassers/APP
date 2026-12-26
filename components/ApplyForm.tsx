"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function ApplyForm({ surveyUrl = "" }: { surveyUrl?: string }) {
  const [testimonial, setTestimonial] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const formData = new FormData(event.currentTarget as HTMLFormElement);
      const response = await apiFetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          testimonial,
          website: String(formData.get("website") || ""),
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Failed to apply.");
      }
      setDone(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Failed to apply.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <p className="text-green-700 text-sm font-medium">
        Application submitted. Upload your proof of payment below.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Honeypot />
      <label htmlFor="testimonial" className="block text-sm font-medium text-slate-700">
        Testimonial <span className="font-normal text-slate-400">(optional)</span>
      </label>
      <textarea
        id="testimonial"
        value={testimonial}
        onChange={(event) => setTestimonial(event.target.value)}
        rows={4}
        maxLength={2000}
        placeholder="Share your experience as a passer..."
        className="w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500"
      />
      {surveyUrl && (
        <a
          href={surveyUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-block text-sm text-sky-700 underline"
        >
          Or open our Google Form testimonial survey ↗
        </a>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button
        disabled={busy}
        className="rounded-lg bg-sky-700 text-white px-5 py-2 font-medium disabled:opacity-50"
      >
        {busy ? "Submitting..." : "Apply for Membership"}
      </button>
    </form>
  );
}
