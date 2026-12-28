"use client";

import { useState } from "react";
import type { Passer, Program } from "@/lib/types";
import type { MonitorRowData } from "@/lib/monitoring";
import {
  APPLICATION_DETAIL_FIELDS,
  applicationDetailValue,
  emptyApplicationDetails,
  splitFullName,
  type ApplicationDetailKey,
  type ApplicationDetails,
} from "@/lib/application-fields";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

const SECTIONS = ["Personal information", "Educational information", "Employment information"] as const;

function detailsFromRow(row: MonitorRowData): ApplicationDetails {
  const details = emptyApplicationDetails();
  for (const field of APPLICATION_DETAIL_FIELDS) {
    details[field.key] = applicationDetailValue(row, field.key);
  }
  return details;
}

export default function AdminStudentOverride({
  row,
  passer,
  programs,
  onSaved,
}: {
  row: MonitorRowData;
  passer?: Passer;
  programs: Program[];
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState(passer?.full_name || row.full_name);
  const [email, setEmail] = useState(passer?.email || row.email);
  const [programCode, setProgramCode] = useState(passer?.program_code || row.program_code);
  const [batch, setBatch] = useState(passer?.batch || row.batch || "");
  const [testimonial, setTestimonial] = useState(row.testimonial || "");
  const [details, setDetails] = useState<ApplicationDetails>(() => detailsFromRow(row));
  const [nameDetailsEdited, setNameDetailsEdited] = useState(false);
  const [paymentDate, setPaymentDate] = useState(row.pay?.payment_date || "");
  const [paymentReference, setPaymentReference] = useState(row.pay?.payment_reference || "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");

  function reset() {
    setFullName(passer?.full_name || row.full_name);
    setEmail(passer?.email || row.email);
    setProgramCode(passer?.program_code || row.program_code);
    setBatch(passer?.batch || row.batch || "");
    setTestimonial(row.testimonial || "");
    setDetails(detailsFromRow(row));
    setNameDetailsEdited(false);
    setPaymentDate(row.pay?.payment_date || "");
    setPaymentReference(row.pay?.payment_reference || "");
    setReason("");
    setError("");
    setMessage("");
    setWarning("");
  }

  function begin() {
    reset();
    setOpen(true);
  }

  function changeFullName(value: string) {
    setFullName(value);
    setNameDetailsEdited(false);
    const names = splitFullName(value);
    setDetails((current) => ({
      ...current,
      first_name: names.firstName,
      middle_name: names.middleName,
      last_name: names.lastName,
    }));
  }

  function changeDetail(fieldKey: ApplicationDetailKey, value: string) {
    if (["first_name", "middle_name", "last_name"].includes(fieldKey)) {
      setNameDetailsEdited(true);
    }
    setDetails((current) => ({ ...current, [fieldKey]: value }));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) {
      setError("Enter a reason for this correction.");
      return;
    }
    const formData = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setMessage("");
    setWarning("");
    try {
      const payload: Record<string, unknown> = {
        application_id: row.application_id,
        full_name: fullName,
        email,
        program_code: programCode,
        batch,
        testimonial,
        ...details,
        reason,
        website: String(formData.get("website") || ""),
      };
      // If a split name field was edited last, let the server derive the full
      // name from those fields instead of overwriting them with the old input.
      if (nameDetailsEdited) delete payload.full_name;
      if (row.pay) {
        payload.payment_id = row.pay.payment_id;
        payload.payment_date = paymentDate;
        payload.payment_reference = paymentReference;
      }
      const response = await apiFetch(`/api/admin/passers/${encodeURIComponent(passer?.passer_id || row.passer_id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({})) as {
        error?: string;
        message?: string;
        pdfError?: string;
      };
      if (!response.ok) throw new Error(data.error || "Could not save this student's corrections.");
      setOpen(false);
      setReason("");
      setMessage(data.message || "Student details saved and added to the audit log.");
      setWarning(data.pdfError || "");
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this student's corrections.");
    } finally {
      setBusy(false);
    }
  }

  const programCodes = Array.from(new Set([
    ...programs.map((program) => program.code),
    programCode,
  ].filter(Boolean))).sort();
  const consent = row.picture_consent === "yes" ? "YES" : row.picture_consent === "no" ? "NO" : "Not recorded";

  return (
    <div className="mt-5 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Student record corrections</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Override details for this student only. A reason and audit entry are required.
          </p>
        </div>
        {!open && (
          <button type="button" onClick={begin} className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-100">
            Override all details
          </button>
        )}
      </div>

      {message && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {warning && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{warning}</p>}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {open && (
        <form onSubmit={save} className="mt-4 space-y-5 rounded-xl bg-slate-50 p-4">
          <Honeypot />
          <fieldset>
            <legend className="text-sm font-bold text-slate-800">Identity, program & batch</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <OverrideInput label="Full name" value={fullName} onChange={changeFullName} required maxLength={200} />
              <OverrideInput label="Email" value={email} onChange={setEmail} required type="email" maxLength={254} />
              <label className="block text-xs font-semibold text-slate-600">
                Program
                <select value={programCode} onChange={(event) => setProgramCode(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100">
                  {programCodes.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
              </label>
              <OverrideInput label="Batch number" value={batch} onChange={setBatch} maxLength={100} />
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">Changing the full name also updates the matching name fields on this application.</p>
          </fieldset>

          <fieldset className="rounded-xl border border-slate-200 bg-white p-4">
            <legend className="px-1 text-sm font-bold text-slate-800">Testimonial & picture consent</legend>
            <label className="mt-2 block text-xs font-semibold text-slate-600">
              Testimonial
              <textarea value={testimonial} onChange={(event) => setTestimonial(event.target.value)} rows={4} maxLength={2000} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal leading-6 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
            </label>
            <div className="mt-3 rounded-lg bg-teal-50 p-3 text-xs leading-5 text-teal-900">
              <p className="font-semibold">Can we use your picture for posting of testimonials in our Facebook/Website?</p>
              <p className="mt-1">Student answer: <strong>{consent}</strong> · YES or NO only. This answer is read-only for admins.</p>
            </div>
          </fieldset>

          <details className="rounded-xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer text-sm font-bold text-slate-800">Application details ({APPLICATION_DETAIL_FIELDS.length} fields)</summary>
            <div className="mt-4 space-y-5">
              {SECTIONS.map((section) => (
                <fieldset key={section}>
                  <legend className="text-xs font-bold uppercase tracking-wide text-slate-500">{section}</legend>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {APPLICATION_DETAIL_FIELDS.filter((field) => field.section === section).map((field) => (
                      <OverrideDetailField
                        key={field.key}
                        fieldKey={field.key}
                        value={details[field.key] || ""}
                        onChange={(value) => changeDetail(field.key, value)}
                      />
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </details>

          <fieldset className="rounded-xl border border-slate-200 bg-white p-4">
            <legend className="px-1 text-sm font-bold text-slate-800">Payment corrections</legend>
            {row.pay ? (
              <>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <OverrideInput label="Payment date" value={paymentDate} onChange={setPaymentDate} type="date" />
                  <OverrideInput label="Payment reference" value={paymentReference} onChange={setPaymentReference} maxLength={200} />
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-500">Proof status: {row.pay.status}. Use the review controls above for approval or rejection; this editor changes payment metadata only.</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No proof has been uploaded for this application.</p>
            )}
          </fieldset>

          <label className="block text-xs font-semibold text-slate-600">
            Reason for override <span className="text-red-500" aria-hidden="true">*</span>
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} required minLength={1} maxLength={1000} rows={3} placeholder="Explain the verified correction and why it is needed" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal leading-6 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn-primary rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
              {busy ? "Saving & regenerating PDF..." : "Save student correction"}
            </button>
            <button type="button" onClick={() => { setOpen(false); setError(""); }} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600">
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function OverrideInput({
  label,
  value,
  onChange,
  required = false,
  type = "text",
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  maxLength?: number;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-600">
      {label}{required && <span className="text-red-500" aria-hidden="true"> *</span>}
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} maxLength={maxLength} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
    </label>
  );
}

function OverrideDetailField({
  fieldKey,
  value,
  onChange,
}: {
  fieldKey: ApplicationDetailKey;
  value: string;
  onChange: (value: string) => void;
}) {
  const field = APPLICATION_DETAIL_FIELDS.find((item) => item.key === fieldKey)!;
  const inputType = "inputType" in field ? field.inputType : "text";
  const inputMode = "inputMode" in field ? field.inputMode : undefined;
  const multiline = "multiline" in field;
  return (
    <label className={`block text-xs font-semibold text-slate-600 ${multiline ? "sm:col-span-2" : ""}`}>
      {field.label}
      {multiline ? (
        <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={3} maxLength={field.maxLength} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal leading-6 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
      ) : (
        <input type={inputType} inputMode={inputMode} value={value} onChange={(event) => onChange(event.target.value)} maxLength={field.maxLength} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
      )}
    </label>
  );
}
