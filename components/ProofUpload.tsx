"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function ProofUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget as HTMLFormElement);
      form.set("file", file);
      const response = await apiFetch("/api/payments", {
        method: "POST",
        body: form,
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Upload failed.");
      }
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
      <p className="text-green-700 text-sm font-medium">
        Proof uploaded. Awaiting admin review.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Honeypot />
      <input
        type="file"
        accept="image/*,application/pdf"
        onChange={(event) => setFile(event.target.files?.[0] || null)}
        className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-medium file:text-slate-700 hover:file:bg-slate-200"
        required
      />
      <p className="text-xs text-slate-400">PNG, JPG, or PDF · maximum 10 MB</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button
        disabled={busy || !file}
        className="rounded-lg bg-sky-700 text-white px-5 py-2 font-medium disabled:opacity-50"
      >
        {busy ? "Uploading..." : "Upload Proof of Payment"}
      </button>
    </form>
  );
}
