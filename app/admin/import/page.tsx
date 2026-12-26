"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "@/components/Honeypot";

export default function ImportPage() {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const formData = new FormData(event.currentTarget as HTMLFormElement);
      const response = await apiFetch("/api/passers/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          website: String(formData.get("website") || ""),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import failed.");
      setMessage(
        `Imported ${data.imported} passer(s)${data.skipped ? `; skipped ${data.skipped} duplicate or invalid row(s)` : ""}.`,
      );
      setUrl("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold">Import Passers</h1>
      <p className="text-slate-600 mt-1 leading-6">
        Paste a publicly viewable or published Google Sheet link. The sheet needs
        <code className="mx-1 px-1 bg-slate-100 rounded">full name</code>,
        <code className="mx-1 px-1 bg-slate-100 rounded">email</code>,
        <code className="mx-1 px-1 bg-slate-100 rounded">program</code>, and
        <code className="mx-1 px-1 bg-slate-100 rounded">batch</code> columns.
        Program can be a code such as <strong>NCB</strong>; batch can be a label
        such as <strong>2026-Batch-1</strong>.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <Honeypot />
        <label htmlFor="sheet-url" className="block text-sm font-medium text-slate-700">
          Google Sheet link
        </label>
        <input
          id="sheet-url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://docs.google.com/spreadsheets/d/..."
          className="w-full border rounded-lg px-4 py-3 outline-none focus:ring-2 focus:ring-sky-500"
          required
        />
        <p className="text-xs text-slate-400">
          For a specific tab, add <code>sheet=TabName</code> as a query parameter
          to the link.
        </p>
        <button
          disabled={busy}
          className="rounded-lg bg-sky-700 text-white px-5 py-2 font-medium disabled:opacity-50"
        >
          {busy ? "Importing..." : "Import Passers"}
        </button>
      </form>
      {message && <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
