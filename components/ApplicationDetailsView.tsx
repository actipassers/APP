import type { Application } from "@/lib/types";
import {
  APPLICATION_PRIVACY_TEXT,
  APPLICATION_DETAIL_FIELDS,
  applicationDetailValue,
} from "@/lib/application-fields";
import { formatMembershipDate } from "@/lib/membership";

const SECTION_ORDER = [
  "Personal information",
  "Educational information",
  "Employment information",
  "Signature and certification",
] as const;

export default function ApplicationDetailsView({
  application,
  compact = false,
}: {
  application: Application;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {SECTION_ORDER.map((section) => {
        const fields = APPLICATION_DETAIL_FIELDS.filter((field) => field.section === section);
        return (
          <section key={section}>
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{section}</h3>
            <dl className="mt-2 grid gap-x-4 gap-y-3 sm:grid-cols-2">
              {fields.map((field) => {
                const raw = applicationDetailValue(application, field.key);
                const inputType = "inputType" in field ? field.inputType : undefined;
                const multiline = "multiline" in field ? field.multiline : false;
                const value = inputType === "date" && raw
                  ? formatMembershipDate(raw)
                  : raw || "Not provided";
                return (
                  <div key={field.key} className={multiline ? "sm:col-span-2" : ""}>
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{field.label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{value}</dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}

      <section>
        <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Enrollment signature</h3>
        <p className="mt-1 text-xs leading-5 text-teal-800">
          Your membership ID will use the enrollment signature during enrollment.
        </p>
        {application.signature_drive_file_id ? (
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3">
            <a
              href={`/api/applications/${encodeURIComponent(application.application_id)}/signature`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium text-teal-700 underline"
            >
              View signature securely ↗
            </a>
            <span className="text-xs text-slate-500">
              {application.signature_confirmed
                ? "Confirmed for membership ID use"
                : "Signature confirmation not recorded"}
            </span>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No enrollment signature uploaded.</p>
        )}
      </section>

      <details className="rounded-xl bg-slate-50 p-3 text-sm">
        <summary className="cursor-pointer font-medium text-slate-700">Data privacy declaration</summary>
        <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">{APPLICATION_PRIVACY_TEXT}</p>
      </details>

      <section id="application-testimonial-details">
        <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Testimonial</h3>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
          {application.testimonial || "No testimonial provided."}
        </p>
      </section>

      <section>
        <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">Picture posting consent</h3>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Can we use your picture for posting of testimonials in our Facebook/Website? {" "}
          <strong>{application.picture_consent === "yes" ? "YES" : application.picture_consent === "no" ? "NO" : "Not recorded"}</strong>
        </p>
      </section>
    </div>
  );
}
