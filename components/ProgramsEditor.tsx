"use client";

import { useState } from "react";
import type { Program } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";

export default function ProgramsEditor({ initial }: { initial: Program[] }) {
  const [rows, setRows] = useState<Program[]>(initial);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");

  function update(index: number, key: keyof Program, value: string | number) {
    const next = [...rows];
    next[index] = { ...next[index], [key]: value };
    setRows(next);
  }

  async function save(program: Program) {
    setSaving(program.code);
    setMessage("");
    setError("");
    try {
      const response = await apiFetch("/api/programs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: program.code,
          patch: {
            display_name: program.display_name,
            heading_label: program.heading_label,
            theme_color: program.theme_color,
            bank_name: program.bank_name,
            account_name: program.account_name,
            account_number: program.account_number,
            fee: Number(program.fee),
          },
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save program.");
      setMessage(`${program.code} saved.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save program.");
    } finally {
      setSaving("");
    }
  }

  return (
    <div className="space-y-4">
      {message && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {rows.map((program, index) => (
        <div
          key={program.code}
          className="bg-white border rounded-xl p-4 grid gap-3 md:grid-cols-2"
        >
          <Field label="Program code">
            <input value={program.code} readOnly className="w-full border rounded px-3 py-2 bg-slate-50 text-slate-500" />
          </Field>
          <Field label="Program name">
            <input
              value={program.display_name}
              onChange={(event) => update(index, "display_name", event.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </Field>
          <Field label="Public heading">
            <input
              value={program.heading_label}
              onChange={(event) => update(index, "heading_label", event.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </Field>
          <Field label="Heading color">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={program.theme_color}
                onChange={(event) => update(index, "theme_color", event.target.value)}
                className="h-10 w-12 rounded border bg-white p-1"
              />
              <input
                value={program.theme_color}
                onChange={(event) => update(index, "theme_color", event.target.value)}
                className="w-full border rounded px-3 py-2"
              />
            </div>
          </Field>
          <Field label="Bank name">
            <input
              value={program.bank_name}
              onChange={(event) => update(index, "bank_name", event.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </Field>
          <Field label="Account name">
            <input
              value={program.account_name}
              onChange={(event) => update(index, "account_name", event.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </Field>
          <Field label="Account number">
            <input
              value={program.account_number}
              onChange={(event) => update(index, "account_number", event.target.value)}
              className="w-full border rounded px-3 py-2"
            />
          </Field>
          <Field label="Membership fee (PHP)">
            <input
              type="number"
              min="0"
              value={program.fee}
              onChange={(event) => update(index, "fee", Number(event.target.value))}
              className="w-full border rounded px-3 py-2"
            />
          </Field>
          <div className="md:col-span-2 text-right">
            <button
              onClick={() => save(program)}
              disabled={saving === program.code}
              className="rounded-lg bg-sky-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              {saving === program.code ? "Saving..." : `Save ${program.code}`}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-xs font-medium text-slate-500">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
