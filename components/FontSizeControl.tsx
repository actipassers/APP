"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import { FONT_SIZES, type FontSize } from "@/lib/app-settings";
import { FONT_SIZE_EVENT } from "./FontSizeController";

export default function FontSizeControl() {
  const [fontSize, setFontSize] = useState<FontSize>("medium");
  const [configured, setConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.fontSize) setFontSize(data.fontSize);
        setConfigured(Boolean(data.configured));
      })
      .catch(() => setError("Could not load font-size settings."));
  }, []);

  function apply(size: FontSize) {
    document.documentElement.dataset.fontSize = size;
    window.dispatchEvent(
      new CustomEvent<{ fontSize: FontSize }>(FONT_SIZE_EVENT, {
        detail: { fontSize: size },
      }),
    );
  }

  async function save() {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const response = await apiFetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fontSize }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        fontSize?: FontSize;
      };
      if (!response.ok) throw new Error(data.error || "Could not save font size.");
      const saved = data.fontSize || fontSize;
      setFontSize(saved);
      apply(saved);
      setMessage("Font size saved. It now applies across the portal.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save font size.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="font-size-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="font-size-heading" className="text-lg font-bold text-slate-900">Portal font size</h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">Choose the default reading size for student and admin pages.</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{fontSize}</span>
      </div>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1">
          <span className="mb-1 block text-xs font-semibold text-slate-600">Font size</span>
          <select
            value={fontSize}
            disabled={!configured || busy}
            onChange={(event) => setFontSize(event.target.value as FontSize)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-400"
          >
            {FONT_SIZES.map((size) => <option key={size} value={size}>{size[0].toUpperCase() + size.slice(1)}</option>)}
          </select>
        </label>
        <button type="button" onClick={save} disabled={!configured || busy} className="btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold disabled:cursor-wait disabled:opacity-50">
          {busy ? "Saving..." : "Save font size"}
        </button>
      </div>
      {!configured && <p className="mt-3 text-xs leading-5 text-amber-700">Dedicated app-data Sheet is not configured. The default font size is being used; no master Sheet was changed.</p>}
      {message && <p role="status" className="mt-3 text-sm text-emerald-700">{message}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </section>
  );
}
