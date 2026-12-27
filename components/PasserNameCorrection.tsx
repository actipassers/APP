"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Passer } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function PasserNameCorrection({ passers }: { passers: Passer[] }) {
  const [selectedId, setSelectedId] = useState(passers[0]?.passer_id || "");
  const selected = passers.find((passer) => passer.passer_id === selectedId);
  const [fullName, setFullName] = useState(selected?.full_name || "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();

  useEffect(() => {
    setFullName(selected?.full_name || "");
    setError("");
  }, [selected?.full_name, selectedId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await apiFetch(`/api/admin/passers/${encodeURIComponent(selected.passer_id)}`, {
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
      setMessage(`${selected.full_name} was corrected and added to the audit log.`);
      setReason("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not correct name.");
    } finally {
      setBusy(false);
    }
  }

  if (passers.length === 0) return null;

  return (
    <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="name-correction-heading">
      <div>
        <h2 id="name-correction-heading" className="text-lg font-bold text-slate-900">Passer name corrections</h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Correct a spelling after verifying the record. The previous and new names are saved in the private audit log.
        </p>
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Honeypot />
        <label className="block text-xs font-semibold text-slate-600">
          Passer
          <select
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
            required
            className="mt-1 w-full rounded-xl border bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          >
            {passers.map((passer) => (
              <option key={passer.passer_id} value={passer.passer_id}>
                {passer.full_name} · {passer.email}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          Corrected full name
          <input
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            required
            minLength={2}
            maxLength={200}
            className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </label>
        <label className="block text-xs font-semibold text-slate-600">
          Reason
          <input
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={1000}
            placeholder="Verification note"
            className="mt-1 w-full rounded-xl border px-3 py-2.5 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </label>
        <div className="lg:col-span-3">
          <button type="submit" disabled={busy || !selected} className="btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-50 sm:w-auto">
            {busy ? "Saving correction..." : "Save audited correction"}
          </button>
        </div>
      </form>
      {message && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
