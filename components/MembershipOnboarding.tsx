"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Application, Passer, Payment, PictureConsent, Program } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";
import { normalizePictureConsent } from "@/lib/application-fields";
import {
  canResumeLegacyOnboarding,
  isDraftApplication,
  latestPaymentForApplication,
} from "@/lib/workflow";
import ApplyForm from "./ApplyForm";
import Brand from "./Brand";
import PaymentInstructions from "./PaymentInstructions";
import ProofUpload from "./ProofUpload";
import SignOutButton from "./SignOutButton";
import StatusBadge from "./StatusBadge";

type OnboardingStep = "start" | "checklist" | "testimonial" | "proof" | "application";

export default function MembershipOnboarding({
  passer,
  program,
  application,
  payments,
  surveyUrl = "",
}: {
  passer: Passer;
  program?: Program;
  application: Application | null;
  payments: Payment[];
  surveyUrl?: string;
}) {
  const router = useRouter();
  const [currentApplication, setCurrentApplication] = useState(application);
  useEffect(() => setCurrentApplication(application), [application]);
  const draft = currentApplication && (
    isDraftApplication(currentApplication) ||
    canResumeLegacyOnboarding(currentApplication, payments)
  ) ? currentApplication : null;
  const [step, setStep] = useState<OnboardingStep>("start");
  const [testimonial, setTestimonial] = useState(application?.testimonial || "");
  const [pictureConsent, setPictureConsent] = useState<PictureConsent | "">(
    normalizePictureConsent(application?.picture_consent),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [proofCompleted, setProofCompleted] = useState(false);
  const previousProof = useRef("");

  const latestPayment = draft
    ? latestPaymentForApplication(payments, draft.application_id)
    : undefined;
  const latestStatus = latestPayment?.status.trim().toLowerCase() || "";
  const hasUsableProof = Boolean(
    (latestPayment && latestStatus !== "rejected") || proofCompleted,
  );
  const proofVersion = latestPayment ? `${latestPayment.payment_id}:${latestStatus}` : "";
  useEffect(() => {
    if (proofVersion && proofVersion !== previousProof.current) {
      if (latestStatus === "rejected") setProofCompleted(false);
      previousProof.current = proofVersion;
    }
  }, [latestStatus, proofVersion]);
  function continueToApplication() {
    setProofCompleted(true);
    setStep("application");
  }
  // If a proof is returned while the student is on the final step, bring them
  // back to replacement instead of letting them bypass the review requirement.
  const visibleStep: OnboardingStep = step === "application" && !hasUsableProof
    ? "proof"
    : step;
  const currentStep = visibleStep === "start" || visibleStep === "checklist" || visibleStep === "testimonial"
    ? 0
    : visibleStep === "proof" ? 1 : 2;
  const ownPayments = draft
    ? payments.filter((payment) => payment.application_id === draft.application_id)
    : [];

  async function saveTestimonial(event: React.FormEvent) {
    event.preventDefault();
    if (!testimonial.trim() || !pictureConsent) {
      setError("Write your testimonial and answer YES or NO before continuing.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/api/applications/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          website: "",
          testimonial: testimonial.trim(),
          picture_consent: pictureConsent,
        }),
      });
      const data = await response.json().catch(() => ({})) as {
        error?: string;
        application?: Application;
      };
      if (!response.ok) throw new Error(data.error || "Could not save your testimonial.");
      if (data.application) setCurrentApplication(data.application);
      setStep("proof");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your testimonial.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="student-portal min-h-screen text-slate-800">
      <div className="brand-primary h-1.5" />
      <header className="sticky top-0 z-20 border-b border-white/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Brand />
          <nav aria-label="Student navigation" className="flex flex-wrap items-center gap-2 text-sm">
            <SignOutButton className="rounded-lg px-3 py-2 font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900" />
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        {visibleStep !== "start" && (
          <>
        <section className="brand-hero relative overflow-hidden rounded-[2rem] border border-white/25 p-6 text-white shadow-sm sm:p-8">
          <div aria-hidden="true" className="student-hero-gloss pointer-events-none absolute inset-0" />
          <div className="relative z-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">Membership onboarding</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Welcome, {passer.full_name}</h1>
            <p className="mt-2 text-sm leading-6 text-teal-50">
              {program?.heading_label || program?.display_name || passer.program_code}
              {passer.batch ? ` · ${passer.batch}` : ""}
            </p>
          </div>
        </section>

        <ol className="mt-5 grid gap-3 sm:grid-cols-3" aria-label="Membership onboarding steps">
          {["Testimonial", "Proof of payment", "Membership application"].map((label, index) => {
            const complete = index < currentStep;
            const current = index === currentStep;
            return (
              <li key={label} className={`rounded-xl border p-4 ${complete ? "border-emerald-200 bg-emerald-50/60" : current ? "border-teal-300 bg-teal-50" : "border-slate-200 bg-white"}`}>
                <div className="flex items-center gap-3">
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${complete ? "bg-emerald-600 text-white" : current ? "bg-teal-700 text-white" : "bg-slate-200 text-slate-600"}`}>
                    {complete ? "✓" : index + 1}
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-800">{label}</h2>
                    <p className="mt-0.5 text-xs text-slate-500">{complete ? "Completed" : current ? "Current step" : "Next step"}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
          </>
        )}

        {visibleStep === "start" && (
          <div className="mt-5 grid min-h-[22rem] place-items-center" aria-label="Membership application start">
            <h1 className="sr-only">Membership application</h1>
            <button type="button" onClick={() => { setStep("checklist"); setError(""); }} className="btn-primary rounded-xl px-10 py-4 text-base font-bold tracking-wide">
              START HERE
            </button>
          </div>
        )}

        {visibleStep === "checklist" && (
          <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7" aria-labelledby="checklist-heading">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Before you begin</p>
            <h2 id="checklist-heading" className="mt-2 text-xl font-bold text-slate-900">Requirements checklist</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Review this short checklist. After your testimonial and picture consent, upload your proof of payment, then complete your membership application.
            </p>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              {[
                "I have a testimonial ready to share.",
                "I will answer YES or NO for picture posting.",
                "I have proof of payment ready for the final application.",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
                  <span aria-hidden="true" className="mt-0.5 text-teal-700">✓</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50 p-4" role="note">
              <h3 className="text-sm font-semibold text-teal-900">Enrollment signature reminder</h3>
              <p className="mt-1 text-sm leading-6 text-teal-800">The signature submitted during enrollment will be used on your membership ID.</p>
            </div>
            <button type="button" onClick={() => { setStep("testimonial"); setError(""); }} className="btn-primary mt-6 w-full rounded-xl px-5 py-3 text-sm font-semibold sm:w-auto">
              Next: Testimonial
            </button>
          </section>
        )}

        {visibleStep === "testimonial" && (
          <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7" aria-labelledby="testimonial-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Step 1</p>
                <h2 id="testimonial-heading" className="mt-2 text-xl font-bold text-slate-900">Your testimonial</h2>
              </div>
              {draft && isDraftApplication(draft) ? <StatusBadge status="draft" /> : null}
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-600">Share your experience with us. A testimonial and your picture consent answer are required before continuing.</p>
            <form onSubmit={saveTestimonial} className="mt-5 space-y-5">
              <label className="block text-sm font-medium text-slate-700">
                Testimonial <span className="text-red-500" aria-hidden="true">*</span>
                <textarea value={testimonial} onChange={(event) => setTestimonial(event.target.value)} required rows={5} maxLength={2000} placeholder="Share your experience as a passer..." className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm leading-6 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100" />
                <span className="mt-1 block text-right text-[11px] font-normal text-slate-400">{testimonial.length}/2000</span>
              </label>
              <fieldset className="rounded-xl border border-teal-200 bg-teal-50 p-4">
                <legend className="px-1 text-sm font-semibold leading-6 text-teal-900">Can we use your picture for posting of testimonials in our Facebook/Website?</legend>
                <div className="mt-3 flex flex-wrap gap-3">
                  {(["yes", "no"] as const).map((value) => (
                    <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-teal-200 bg-white px-4 py-2 text-sm font-semibold text-teal-900">
                      <input type="radio" name="picture_consent" value={value} checked={pictureConsent === value} onChange={() => setPictureConsent(value)} required className="h-4 w-4 accent-teal-700" />
                      {value === "yes" ? "YES" : "NO"}
                    </label>
                  ))}
                </div>
                <p className="mt-3 text-xs leading-5 text-teal-800">Please answer YES or NO only. Choosing NO means we will not use your picture for posting.</p>
              </fieldset>
              {surveyUrl && <a href={surveyUrl} target="_blank" rel="noreferrer" className="inline-block text-sm font-medium text-teal-700 underline">Or open our Google Form testimonial survey ↗</a>}
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <div className="flex flex-wrap gap-3">
                <button disabled={busy || !testimonial.trim() || !pictureConsent} className="btn-primary rounded-xl px-5 py-3 text-sm font-semibold disabled:opacity-50">
                  {busy ? "Saving..." : "Next: Upload proof of payment"}
                </button>
              </div>
            </form>
          </section>
        )}

        {visibleStep === "proof" && draft && (
          <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7" aria-labelledby="onboarding-proof-heading">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Step 2</p>
                <h2 id="onboarding-proof-heading" className="mt-2 text-xl font-bold text-slate-900">Upload proof of payment</h2>
              </div>
              {latestPayment && <StatusBadge status={latestPayment.status} />}
            </div>
            <div className="mt-5"><PaymentInstructions program={program} payment={latestPayment} /></div>
            <div className="mt-5">
              {latestPayment && latestStatus !== "rejected" ? (
                <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
                  <p className="font-semibold">Proof of payment is saved.</p>
                  <p className="mt-1 leading-6">You can continue to the editable membership application now.</p>
                  <button type="button" onClick={continueToApplication} className="btn-primary mt-4 rounded-xl px-5 py-3 text-sm font-semibold">Next: Membership application</button>
                </div>
              ) : (
                <ProofUpload resubmission={latestStatus === "rejected"} onContinue={continueToApplication} continueLabel="Next: Membership application" />
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-4">
              <button type="button" onClick={() => setStep("testimonial")} className="text-sm font-medium text-teal-700 underline">Edit testimonial / picture consent</button>
            </div>
          </section>
        )}

        {visibleStep === "application" && draft && hasUsableProof && (
          <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-7" aria-labelledby="onboarding-application-heading">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Step 3</p>
            <h2 id="onboarding-application-heading" className="mt-2 text-xl font-bold text-slate-900">Apply membership</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Proof of payment is already uploaded. Complete and edit your membership application below, then submit it for admin review.</p>
            {latestStatus === "pending" && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Your proof is waiting for admin review. You can still finish your application now.</p>}
            <div className="mt-5">
              <ApplyForm application={draft} initialEmail={passer.email} program={program} surveyUrl={surveyUrl} editing finalizeDraft requireOnboardingConsent pdfLike />
            </div>
            <div className="mt-4 flex flex-wrap gap-4">
              <button type="button" onClick={() => setStep("proof")} className="text-sm font-medium text-teal-700 underline">Back to proof of payment</button>
              <button type="button" onClick={() => setStep("testimonial")} className="text-sm font-medium text-teal-700 underline">Edit testimonial / picture consent</button>
            </div>
          </section>
        )}

        {draft && ownPayments.length > 0 && (visibleStep === "proof" || visibleStep === "application") && (
          <section className="mt-5 rounded-2xl border bg-white p-5 shadow-sm" aria-labelledby="onboarding-documents-heading">
            <h2 id="onboarding-documents-heading" className="text-sm font-bold text-slate-800">Proof document history</h2>
            <div className="mt-3 space-y-2">
              {[...ownPayments].reverse().map((payment) => (
                <div key={payment.payment_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <span className="text-slate-600">{payment.payment_date || "Payment date not provided"} · {payment.payment_reference || "No reference"}</span>
                  <a href={`/api/documents/${encodeURIComponent(payment.payment_id)}`} target="_blank" rel="noreferrer" className="font-semibold text-teal-700 underline">View proof securely ↗</a>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
