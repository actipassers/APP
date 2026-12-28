"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Application, PictureConsent, Program } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";
import {
  APPLICATION_PRIVACY_TEXT,
  APPLICATION_DETAIL_FIELDS,
  emptyApplicationDetails,
  applicationDetailValue,
  normalizePictureConsent,
  type ApplicationDetailKey,
  type ApplicationDetails,
} from "@/lib/application-fields";
import Honeypot from "./Honeypot";
import { isDraftApplication } from "@/lib/workflow";

const SECTIONS = ["Personal information", "Educational information", "Employment information"] as const;
const REQUIRED_FIELDS = new Set<ApplicationDetailKey>([
  "first_name",
  "last_name",
  "personal_email",
  "date_accomplished",
]);

function initialDetails(application: Application | null | undefined, initialEmail: string): ApplicationDetails {
  const details = emptyApplicationDetails();
  for (const field of APPLICATION_DETAIL_FIELDS) {
    details[field.key] = applicationDetailValue(application, field.key);
  }
  if (!details.personal_email) details.personal_email = initialEmail;
  return details;
}

export default function ApplyForm({
  surveyUrl = "",
  initialTestimonial = "",
  editing = false,
  application = null,
  initialEmail = "",
  program,
  submitButtonInJourney = false,
  finalizeDraft = false,
  requireOnboardingConsent = false,
  consentEditable = false,
  pdfLike = false,
}: {
  surveyUrl?: string;
  initialTestimonial?: string;
  editing?: boolean;
  application?: Application | null;
  initialEmail?: string;
  program?: Program;
  /** The journey's step 3 button submits this form through its HTML form id. */
  submitButtonInJourney?: boolean;
  /** Finalize a guided draft through PATCH instead of creating a new application. */
  finalizeDraft?: boolean;
  /** The guided flow requires the testimonial and student-controlled consent. */
  requireOnboardingConsent?: boolean;
  /** Let a student update an already recorded consent without making legacy forms required. */
  consentEditable?: boolean;
  /** Present the guided final step as a paper-like membership application. */
  pdfLike?: boolean;
}) {
  const [details, setDetails] = useState<ApplicationDetails>(() => initialDetails(application, initialEmail));
  const [testimonial, setTestimonial] = useState(application?.testimonial ?? initialTestimonial);
  const [signatureFile, setSignatureFile] = useState<File | null>(null);
  const [signatureConfirmed, setSignatureConfirmed] = useState(Boolean(application?.signature_confirmed));
  const [pictureConsent, setPictureConsent] = useState<PictureConsent | "">(
    normalizePictureConsent(application?.picture_consent),
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<string>("");
  const [error, setError] = useState("");
  const router = useRouter();
  const patch = editing || finalizeDraft;
  const editingExisting = editing && !finalizeDraft;

  useEffect(() => {
    if (!done) {
      setDetails(initialDetails(application, initialEmail));
      setTestimonial(application?.testimonial ?? initialTestimonial);
      setSignatureConfirmed(Boolean(application?.signature_confirmed));
      setPictureConsent(normalizePictureConsent(application?.picture_consent));
    }
  }, [application, done, initialEmail, initialTestimonial]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const formData = new FormData(event.currentTarget as HTMLFormElement);
      formData.set("form_version", "full");
      formData.set("signature_confirmed", String(signatureConfirmed));
      // The guided flow collects the testimonial before this paper form. Send
      // the saved value without rendering a duplicate editable control here.
      if (pdfLike) formData.set("testimonial", testimonial);
      if (requireOnboardingConsent || consentEditable) {
        formData.set("picture_consent", pictureConsent);
      } else {
        formData.delete("picture_consent");
      }
      if (signatureFile) formData.set("signature", signatureFile);
      else formData.delete("signature");
      const response = await apiFetch("/api/applications", {
        method: patch ? "PATCH" : "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        notificationStatus?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || (patch ? "Could not save changes." : "Failed to apply."));
      }
      setNotificationStatus(data.notificationStatus || "");
      setDone(true);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : patch ? "Could not save changes." : "Failed to apply.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800" role="status">
        <p className="font-semibold">
          {finalizeDraft || !editing ? "Membership application submitted." : "Application details saved."}
        </p>
        <p className="mt-1 leading-6">
          {finalizeDraft
            ? "Your application is now under admin review."
            : editingExisting
              ? "Your updated application details are now visible to the review team."
              : "Next, upload your proof of payment below."}
        </p>
        {!editingExisting && notificationStatus && (
          <p className="mt-2 text-xs">
            {notificationStatus === "sent"
              ? "A confirmation email was sent."
              : notificationStatus === "failed"
                ? "The confirmation email could not be sent; your application is still saved."
                : "Email notifications are not configured; your application is saved on this dashboard."}
          </p>
        )}
      </div>
    );
  }

  return (
    <form id="membership-application-form" onSubmit={submit} className={pdfLike ? "pdf-like-form space-y-5" : "space-y-5"}>
      <Honeypot />
      <input type="hidden" name="form_version" value="full" />
      {pdfLike ? (
        <div className="pdf-paper-header">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-2xl font-bold tracking-tight text-teal-800">ACTI.</p>
              <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-slate-500">Control Center</p>
            </div>
            <p className="text-right text-[9px] font-semibold uppercase tracking-[0.16em] text-teal-700">Membership portal</p>
          </div>
          <div className="mt-7 border-t border-teal-200 pt-5">
            <p className="text-xl font-bold tracking-tight text-slate-900">Membership Application</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {program?.display_name || "Complete the fields from your membership application form."}
            </p>
          </div>
          <div className="mt-5 grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <p className="pdf-field-label">Applicant name</p>
              <p className="mt-1 font-medium text-slate-800">
                {[details.first_name, details.last_name].filter(Boolean).join(" ") || "Fill in your name below"}
              </p>
            </div>
            <div>
              <p className="pdf-field-label">Application ID</p>
              <p className="mt-1 break-all font-medium text-slate-800">{application?.application_id || "New application"}</p>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <h3 className="text-sm font-semibold text-slate-800">Membership application</h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {program?.display_name || "Complete the fields from your membership application form."}
          </p>
        </div>
      )}

      {SECTIONS.map((section) => (
        <fieldset key={section} className={pdfLike ? "pdf-form-section" : "rounded-xl border border-slate-200 p-4"}>
          <legend className={pdfLike ? "pdf-section-label" : "px-1 text-xs font-bold uppercase tracking-[0.1em] text-slate-500"}>{section}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {APPLICATION_DETAIL_FIELDS.filter((field) => field.section === section).map((field) => (
              <FormField
                key={field.key}
                fieldKey={field.key}
                value={details[field.key] || ""}
                required={REQUIRED_FIELDS.has(field.key)}
                onChange={(value) => setDetails((current) => ({ ...current, [field.key]: value }))}
              />
            ))}
          </div>
        </fieldset>
      ))}

      {pdfLike && (
        <section className="pdf-saved-details" aria-label="Saved testimonial and picture consent">
          <h3 className="pdf-section-label">Testimonial &amp; picture consent</h3>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
            {testimonial || "No testimonial provided."}
          </p>
          <p className="mt-3 text-xs leading-5 text-slate-600">
            Can we use your picture for posting of testimonials in our Facebook/Website?{" "}
            <strong className="text-teal-800">{pictureConsent ? pictureConsent.toUpperCase() : "Not recorded"}</strong>
          </p>
        </section>
      )}

      <fieldset className={pdfLike ? "pdf-form-section" : "rounded-xl border border-slate-200 p-4"}>
        <legend className={pdfLike ? "pdf-section-label" : "px-1 text-xs font-bold uppercase tracking-[0.1em] text-slate-500"}>Signature and certification</legend>
        <div className="space-y-4">
          {pdfLike && (
            <div className="max-w-sm">
              <FormField
                fieldKey="date_accomplished"
                value={details.date_accomplished || ""}
                required
                onChange={(value) => setDetails((current) => ({ ...current, date_accomplished: value }))}
              />
            </div>
          )}
          {application?.signature_drive_file_id && !isDraftApplication(application) && (
            <a
              href={`/api/applications/${encodeURIComponent(application.application_id)}/signature`}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-medium text-teal-700 underline"
            >
              View current enrollment signature ↗
            </a>
          )}
          {application?.signature_drive_file_id && isDraftApplication(application) && (
            <p className="text-xs leading-5 text-slate-500">Your saved signature will be used after you submit the application.</p>
          )}
          <div>
            <label htmlFor="enrollment-signature" className="block text-sm font-medium text-slate-700">
              {application?.signature_drive_file_id ? "Replace enrollment signature" : "Enrollment signature"} <span className="text-red-500" aria-hidden="true">*</span>
            </label>
            <p className="mt-1 text-xs leading-5 text-teal-800">
              Required. Your membership ID will use this enrollment signature during enrollment.
            </p>
            <input
              id="enrollment-signature"
              name="signature"
              type="file"
              accept="image/jpeg,image/png"
              required={!application?.signature_drive_file_id}
              onChange={(event) => setSignatureFile(event.target.files?.[0] || null)}
              className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-slate-100 file:px-4 file:py-2 file:font-medium file:text-slate-700"
            />
            <p className="mt-2 text-xs leading-5 text-slate-400">JPG or PNG · maximum 5 MB · stored privately in Google Drive</p>
            {signatureFile && <p className="mt-2 break-all text-xs text-teal-700">Selected: {signatureFile.name}</p>}
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-teal-50 p-3 text-sm leading-6 text-teal-900">
            <input
              type="checkbox"
              checked={signatureConfirmed}
              onChange={(event) => setSignatureConfirmed(event.target.checked)}
              required
              className="mt-1 h-4 w-4 shrink-0 rounded border-teal-300"
            />
            <span>
              <strong>I confirm that this enrollment signature will be used for my membership ID during enrollment.</strong>
              <span className="mt-1 block text-xs leading-5 text-teal-800">
                By signing, I agree to the data privacy declaration below.
              </span>
            </span>
          </label>
          <details className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
            <summary className="cursor-pointer font-semibold text-slate-700">Data privacy declaration</summary>
            <p className="mt-2 whitespace-pre-wrap">{APPLICATION_PRIVACY_TEXT}</p>
          </details>
        </div>
      </fieldset>

      {!pdfLike && (
      <div id="application-testimonial">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={editing ? "edit-testimonial" : "testimonial"} className="block text-sm font-medium text-slate-700">
            Testimonial {requireOnboardingConsent ? <span className="text-red-500" aria-hidden="true">*</span> : <span className="font-normal text-slate-400">(optional)</span>}
          </label>
          <span className="text-[11px] text-slate-400">{testimonial.length}/2000</span>
        </div>
        <textarea
          id={editing ? "edit-testimonial" : "testimonial"}
          name="testimonial"
          value={testimonial}
          onChange={(event) => setTestimonial(event.target.value)}
          rows={4}
          maxLength={2000}
          required={requireOnboardingConsent}
          placeholder="Share your experience as a passer..."
          className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm leading-6 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />
      </div>
      )}
      {!pdfLike && (requireOnboardingConsent || consentEditable) && (
        <fieldset className="rounded-xl border border-teal-200 bg-teal-50 p-4">
          <legend className="px-1 text-sm font-semibold leading-6 text-teal-900">
            Can we use your picture for posting of testimonials in our Facebook/Website?
          </legend>
          <div className="mt-3 flex flex-wrap gap-3">
            {(["yes", "no"] as const).map((value) => (
              <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-teal-900">
                <input
                  type="radio"
                  name="picture_consent"
                  value={value}
                  checked={pictureConsent === value}
                  onChange={() => setPictureConsent(value)}
                  required
                  className="h-4 w-4 accent-teal-700"
                />
                {value === "yes" ? "YES" : "NO"}
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-teal-800">Please answer YES or NO only. Your answer is saved with your testimonial; choosing NO means we will not use your picture for posting.</p>
        </fieldset>
      )}
      {!pdfLike && surveyUrl && (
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
      {!submitButtonInJourney && (
        <button
          disabled={busy}
          className="btn-primary w-full rounded-xl px-5 py-3 text-sm font-medium disabled:opacity-50 sm:w-auto"
        >
          {busy ? "Saving..." : finalizeDraft ? "Submit Membership Application" : editingExisting ? "Save Membership Application" : "Submit Membership Application"}
        </button>
      )}
    </form>
  );
}

function FormField({
  fieldKey,
  value,
  required,
  onChange,
}: {
  fieldKey: ApplicationDetailKey;
  value: string;
  required: boolean;
  onChange: (value: string) => void;
}) {
  const field = APPLICATION_DETAIL_FIELDS.find((item) => item.key === fieldKey)!;
  const inputType = "inputType" in field ? field.inputType : "text";
  const inputMode = "inputMode" in field ? field.inputMode : undefined;
  const multiline = "multiline" in field ? field.multiline : false;
  const id = `application-${fieldKey}`;
  return (
    <div className={multiline ? "sm:col-span-2" : ""}>
      <label htmlFor={id} className="block text-xs font-medium text-slate-600">
        {field.label}{required && <span className="ml-1 text-red-500" aria-hidden="true">*</span>}
      </label>
      {multiline ? (
        <textarea
          id={id}
          name={fieldKey}
          value={value}
          required={required}
          maxLength={field.maxLength}
          rows={3}
          onChange={(event) => onChange(event.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-6 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />
      ) : (
        <input
          id={id}
          name={fieldKey}
          type={inputType}
          inputMode={inputMode}
          value={value}
          required={required}
          maxLength={field.maxLength}
          onChange={(event) => onChange(event.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
        />
      )}
    </div>
  );
}
