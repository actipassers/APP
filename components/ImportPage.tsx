"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function ImportPage({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "sheet">("file");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    setErrors([]);
    try {
      const formElement = event.currentTarget;
      const formData = new FormData(formElement);
      let response: Response;
      if (mode === "file") {
        if (!file) throw new Error("Choose an .xlsx or .csv file first.");
        formData.set("file", file);
        response = await apiFetch("/api/passers/import", {
          method: "POST",
          body: formData,
        });
      } else {
        response = await apiFetch("/api/passers/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url,
            website: String(formData.get("website") || ""),
          }),
        });
      }
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        errors?: string[];
        imported?: number;
        skipped?: number;
      };
      if (!response.ok) {
        setErrors(data.errors || []);
        throw new Error(data.error || "Import failed.");
      }
      setMessage(
        `Imported ${data.imported || 0} passer(s)${data.skipped ? `; skipped ${data.skipped} duplicate or invalid row(s)` : ""}.`,
      );
      setUrl("");
      setFile(null);
      formElement.reset();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={embedded ? "max-w-none" : "max-w-3xl"}>
      {!embedded && (
        <>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
            User administration
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Import Passers</h1>
        </>
      )}
      <p className={embedded ? "text-sm leading-6 text-slate-600" : "mt-2 leading-6 text-slate-600"}>
        Upload students directly from Excel or CSV, or paste a publicly viewable
        Google Sheet link. This form imports <strong>passers/students</strong>.
        Admin access is separate: add an email with <code>role=admin</code> to the
        master sheet&apos;s <code>admins</code> tab.
      </p>

      <div className="mt-6 flex w-fit rounded-xl bg-slate-100 p-1" aria-label="Import method">
        <button
          type="button"
          onClick={() => { setMode("file"); setError(""); }}
          className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === "file" ? "bg-white text-teal-800 shadow-sm" : "text-slate-600"}`}
        >
          Excel / CSV file
        </button>
        <button
          type="button"
          onClick={() => { setMode("sheet"); setError(""); }}
          className={`rounded-lg px-4 py-2 text-sm font-medium ${mode === "sheet" ? "bg-white text-teal-800 shadow-sm" : "text-slate-600"}`}
        >
          Google Sheet link
        </button>
      </div>

      <div className="mt-4 rounded-xl border bg-slate-50 p-4 text-sm leading-6 text-slate-600">
        Required columns: <code>full name</code>, <code>email</code>,
        <code> program</code>, and <code>batch</code>. Program can be a code such
        as <strong>NCB</strong>; batch can be <strong>2026-Batch-1</strong>.
        {mode === "file" ? " The first worksheet is imported; maximum 5 MB and 5,000 rows." : " For a specific tab, add sheet=TabName to the link."}
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4">
        <Honeypot />
        {mode === "file" ? (
          <label htmlFor="passer-file" className="block text-sm font-medium text-slate-700">
            Excel or CSV file
            <input
              id="passer-file"
              name="file"
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
              className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-medium file:text-slate-700"
              required
            />
            <span className="mt-2 block text-xs font-normal text-slate-400">
              .xlsx or .csv · maximum 5 MB · first worksheet/CSV only
            </span>
          </label>
        ) : (
          <label htmlFor="sheet-url" className="block text-sm font-medium text-slate-700">
            Google Sheet link
            <input
              id="sheet-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:ring-2 focus:ring-teal-500"
              required
            />
          </label>
        )}
        <button
          disabled={busy || (mode === "file" && !file)}
          className="btn-primary rounded-xl px-5 py-2.5 font-medium disabled:opacity-50"
        >
          {busy ? "Importing..." : mode === "file" ? "Upload and import passers" : "Import Passers"}
        </button>
      </form>
      {message && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {errors.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          {errors.map((item) => <li key={item}>{item}</li>)}
        </ul>
      )}
    </div>
  );
}
