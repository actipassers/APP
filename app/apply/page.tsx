import Link from "next/link";
import Brand from "@/components/Brand";

const steps = [
  {
    number: "01",
    title: "Sign in with your registered Google account",
    description: "Use the email assigned to your passer record. Admin access is not part of the student login.",
  },
  {
    number: "02",
    title: "Start here and review requirements",
    description: "Select START HERE, then review the requirements checklist and the enrollment-signature reminder for your membership ID.",
  },
  {
    number: "03",
    title: "Share your testimonial and picture consent",
    description: "Provide your required testimonial, answer YES or NO for picture posting, and use Next to continue.",
  },
  {
    number: "04",
    title: "Upload proof of payment",
    description: "Use Next to upload your payment proof securely for the correct program and batch.",
  },
  {
    number: "05",
    title: "Complete and submit your application",
    description: "Complete the PDF-like membership application, confirm your enrollment signature, and submit it for admin review. The signature submitted during enrollment will be used on your membership ID.",
  },
];

export default function ApplyPage() {
  return (
    <main className="min-h-screen bg-[var(--acti-surface)] text-slate-800">
      <header className="border-b border-teal-100 bg-white/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Brand />
          <nav aria-label="Application navigation" className="flex items-center gap-2">
            <Link href="/" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-teal-700">
              Home
            </Link>
            <Link href="/login" className="btn-primary rounded-xl px-4 py-2 text-sm font-semibold">
              Student login
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <section className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">Membership application</p>
          <h1 className="mt-4 text-4xl font-bold tracking-[-0.05em] text-slate-900 sm:text-5xl">
            A clear path to your membership.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-8 text-slate-500">
            Preview the application layout, then sign in to submit your own application. The sample below uses placeholder data only.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/login" className="btn-primary rounded-xl px-5 py-3 text-sm font-semibold shadow-sm">
              Sign in to apply
            </Link>
            <a href="/api/public/membership-application-sample" target="_blank" rel="noreferrer" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
              Open sample PDF ↗
            </a>
          </div>
        </section>

        <div className="mt-10 grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <section className="rounded-3xl border border-white bg-white/90 p-6 shadow-sm sm:p-8" aria-labelledby="steps-heading">
            <h2 id="steps-heading" className="text-xl font-bold text-slate-900">How it works</h2>
            <ol className="mt-6 space-y-6">
              {steps.map((step) => (
                <li key={step.number} className="flex gap-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-bold text-teal-700 ring-1 ring-teal-100">
                    {step.number}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold leading-6 text-slate-800">{step.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-500">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-8 rounded-2xl bg-teal-50 p-4 text-xs leading-6 text-teal-800">
              Your registered email and passer ID determine ownership. Student PDF previews are private to you and authorized admins.
            </div>
          </section>

          <section className="overflow-hidden rounded-3xl border border-white bg-white/90 shadow-sm" aria-labelledby="sample-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 id="sample-heading" className="font-bold text-slate-900">Sample application PDF</h2>
                <p className="mt-1 text-xs text-slate-500">Synthetic preview · not a membership ID</p>
              </div>
              <a href="/api/public/membership-application-sample" target="_blank" rel="noreferrer" className="text-xs font-semibold text-teal-700 underline">
                Open in new tab
              </a>
            </div>
            <iframe
              src="/api/public/membership-application-sample"
              title="Sample ACTI membership application PDF"
              className="h-[42rem] w-full bg-slate-100"
            />
          </section>
        </div>
      </div>
    </main>
  );
}
