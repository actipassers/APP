import Link from "next/link";
import Brand from "@/components/Brand";

const features = [
  {
    number: "01",
    title: "Apply for membership",
    description: "Submit your application and keep track of your status in one place.",
  },
  {
    number: "02",
    title: "Upload proof securely",
    description: "Send your payment proof to the right program and batch.",
  },
  {
    number: "03",
    title: "Access your digital ID",
    description: "View your membership details and public profile when approved.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-white text-slate-800">
      <section className="relative overflow-hidden bg-[#0d5961] text-white">
        <div aria-hidden="true" className="absolute inset-0 bg-grid opacity-40" />
        <div
          aria-hidden="true"
          className="absolute -right-32 -top-40 h-[32rem] w-[32rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-56 -left-40 h-[30rem] w-[30rem] rounded-full bg-teal-400/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
          <header className="flex items-center justify-between gap-4 py-6">
            <Brand inverse />
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
            >
              Member Login
              <span aria-hidden="true">→</span>
            </Link>
          </header>

          <div className="mx-auto max-w-4xl py-20 text-center sm:py-24 lg:py-28">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-200" />
              Membership Portal
            </span>
            <h1 className="mt-7 text-5xl font-bold leading-[1.05] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              For Our Program Passers
              <span className="text-teal-200">.</span>
            </h1>
            <p className="mx-auto mt-7 max-w-2xl text-base leading-8 text-teal-50/75 sm:text-lg">
              Apply for membership, upload your proof of payment, and access
              your digital ID. Only registered passers may sign in.
            </p>
            <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-semibold text-teal-900 shadow-lg shadow-teal-950/10 transition hover:-translate-y-0.5 hover:bg-teal-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 focus-visible:ring-offset-2 focus-visible:ring-offset-teal-900"
              >
                Sign in as Passer
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/directory"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
              >
                View Passers Directory
              </Link>
            </div>
            <p className="mt-8 text-xs font-medium uppercase tracking-[0.16em] text-teal-100/50">
              Secure access for registered members
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 py-16 sm:px-8 lg:px-10 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700">
            One workspace
          </p>
          <h2 className="mt-4 text-3xl font-bold tracking-[-0.045em] text-slate-900 sm:text-4xl">
            Everything you need, in one place.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-500">
            From your first application to your digital ID, the member portal
            keeps the important steps simple.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {features.map((feature) => (
            <article
              key={feature.number}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-teal-200 hover:shadow-lg hover:shadow-teal-900/5 sm:p-7"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-sm font-bold text-teal-700">
                  {feature.number}
                </span>
                <span aria-hidden="true" className="text-teal-300">
                  ↗
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold tracking-[-0.02em] text-slate-900">
                {feature.title}
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
              Learn more
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-slate-900">
              Explore the control center
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/plan"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-teal-300 hover:text-teal-800"
            >
              View Plan HTML
            </Link>
            <a
              href="/PLAN.pdf"
              download="PLAN.pdf"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-teal-300 hover:text-teal-800"
            >
              Download Plan PDF
            </a>
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-8 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
        <span>ACTI Control Center · Membership &amp; Passers Directory</span>
        <span>Built for program passers</span>
      </footer>
    </main>
  );
}
