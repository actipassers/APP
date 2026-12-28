"use client";

import { useRef, useState } from "react";
import type { Program } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";

export default function ProgramsEditor({ initial }: { initial: Program[] }) {
  const [rows, setRows] = useState<Program[]>(initial);
  const [activeCode, setActiveCode] = useState(initial[0]?.code ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedIndex = rows.findIndex((program) => program.code === activeCode);
  const activeIndex = selectedIndex >= 0 ? selectedIndex : 0;
  const activeProgram = rows[activeIndex];

  function update(key: keyof Program, value: string | number) {
    if (!activeProgram) return;
    const next = [...rows];
    next[activeIndex] = { ...activeProgram, [key]: value };
    setRows(next);
  }

  function selectProgram(code: string) {
    setActiveCode(code);
    setMessage("");
    setError("");
    setLogoFile(null);
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % rows.length;
    if (event.key === "ArrowLeft") nextIndex = (index - 1 + rows.length) % rows.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = rows.length - 1;
    if (nextIndex === undefined) return;

    event.preventDefault();
    selectProgram(rows[nextIndex].code);
    tabRefs.current[nextIndex]?.focus();
  }

  async function uploadLogo() {
    if (!activeProgram || !logoFile) {
      setError("Choose a JPG or PNG partner logo first.");
      return;
    }
    setLogoBusy(true);
    setMessage("");
    setError("");
    try {
      const form = new FormData();
      form.set("code", activeProgram.code);
      form.set("file", logoFile);
      const response = await apiFetch("/api/programs/logo", {
        method: "POST",
        body: form,
      });
      const data = await response.json().catch(() => ({})) as {
        error?: string;
        logo?: { driveFileId: string; fileUrl: string; updatedAt: string };
      };
      if (!response.ok || !data.logo) {
        throw new Error(data.error || "Could not upload logo.");
      }
      setRows((current) => current.map((program) =>
        program.code === activeProgram.code
          ? {
              ...program,
              logo_drive_file_id: data.logo!.driveFileId,
              logo_file_url: data.logo!.fileUrl,
              logo_updated_at: data.logo!.updatedAt,
            }
          : program,
      ));
      setLogoFile(null);
      setMessage(`${activeProgram.code} partner logo uploaded and selected.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload logo.");
    } finally {
      setLogoBusy(false);
    }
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
    <div className="space-y-5">
      {message && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No programs are available.
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                Choose a program
              </p>
              <span className="text-xs text-slate-400">{rows.length} programs</span>
            </div>
            <div
              role="tablist"
              aria-label="Program settings"
              className="flex gap-2 overflow-x-auto pb-1"
            >
              {rows.map((program, index) => {
                const selected = index === activeIndex;
                return (
                  <button
                    key={program.code}
                    ref={(element) => {
                      tabRefs.current[index] = element;
                    }}
                    id={`program-tab-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={`program-panel-${index}`}
                    aria-label={`${program.display_name} (${program.code})`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => selectProgram(program.code)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={`min-w-[5.5rem] shrink-0 rounded-xl border px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 ${
                      selected
                        ? "border-teal-500 bg-teal-50 text-teal-800 shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-500 hover:border-teal-200 hover:bg-teal-50/50 hover:text-teal-700"
                    }`}
                  >
                    {program.code}
                  </button>
                );
              })}
            </div>
          </div>

          {activeProgram && (
            <section
              id={`program-panel-${activeIndex}`}
              role="tabpanel"
              aria-labelledby={`program-tab-${activeIndex}`}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="border-b border-slate-200 bg-gradient-to-r from-teal-50/80 to-white px-5 py-4 sm:px-6">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal-700">
                  Editing program
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{activeProgram.display_name}</h2>
                  <span className="rounded-full border border-teal-200 bg-white px-3 py-1 text-xs font-semibold text-teal-700">
                    {activeProgram.code}
                  </span>
                </div>
              </div>

              <div className="border-b border-slate-200 bg-white p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  {activeProgram.logo_drive_file_id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={activeProgram.logo_updated_at || activeProgram.logo_drive_file_id}
                      src={`/api/programs/${encodeURIComponent(activeProgram.code)}/logo?v=${encodeURIComponent(activeProgram.logo_updated_at || "")}`}
                      alt={`${activeProgram.display_name} partner logo`}
                      className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-2"
                    />
                  ) : (
                    <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs font-bold text-slate-400">
                      {activeProgram.code}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-slate-800">Partner logo</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Upload a JPG or PNG to store it in Google Drive and select it for this program. Bank, fee, and theme settings are unchanged.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="file"
                        accept="image/jpeg,image/png"
                        onChange={(event) => setLogoFile(event.target.files?.[0] || null)}
                        className="max-w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-medium file:text-slate-700"
                      />
                      <button
                        type="button"
                        onClick={uploadLogo}
                        disabled={logoBusy || !logoFile}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {logoBusy ? "Uploading..." : "Upload & select logo"}
                      </button>
                    </div>
                    {logoFile && <p className="mt-2 break-all text-xs text-slate-500">Selected: {logoFile.name}</p>}
                  </div>
                </div>
              </div>

              <div className="grid gap-5 p-5 sm:p-6 md:grid-cols-2">
                <Field label="Program code">
                  <input
                    value={activeProgram.code}
                    readOnly
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500"
                  />
                </Field>
                <Field label="Program name">
                  <input
                    value={activeProgram.display_name}
                    onChange={(event) => update("display_name", event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </Field>
                <Field label="Public heading">
                  <input
                    value={activeProgram.heading_label}
                    onChange={(event) => update("heading_label", event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </Field>
                <Field label="Heading color">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={activeProgram.theme_color}
                      onChange={(event) => update("theme_color", event.target.value)}
                      className="h-10 w-12 rounded-lg border border-slate-200 bg-white p-1"
                    />
                    <input
                      value={activeProgram.theme_color}
                      onChange={(event) => update("theme_color", event.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    />
                  </div>
                </Field>
                <Field label="Bank name">
                  <input
                    value={activeProgram.bank_name}
                    onChange={(event) => update("bank_name", event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </Field>
                <Field label="Account name">
                  <input
                    value={activeProgram.account_name}
                    onChange={(event) => update("account_name", event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </Field>
                <Field label="Account number">
                  <input
                    value={activeProgram.account_number}
                    onChange={(event) => update("account_number", event.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </Field>
                <Field label="Membership fee (PHP)">
                  <input
                    type="number"
                    min="0"
                    value={activeProgram.fee}
                    onChange={(event) => update("fee", Number(event.target.value))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </Field>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p className="text-xs leading-5 text-slate-500">
                  Changes apply immediately to member dashboards.
                </p>
                <button
                  type="button"
                  onClick={() => save(activeProgram)}
                  disabled={saving === activeProgram.code}
                  className="btn-primary rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-50"
                >
                  {saving === activeProgram.code ? "Saving..." : `Save ${activeProgram.code}`}
                </button>
              </div>
            </section>
          )}
        </>
      )}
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
