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
    title: "Track your certificate and membership ID",
    description: "View your certificate and membership ID details when approved.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f8fbfa] text-slate-800">
      <div className="relative overflow-hidden border-b border-teal-100/80 bg-gradient-to-b from-[#edf8f4] via-[#f8fbfA] to-white">
        <div aria-hidden="true" className="absolute inset-0 bg-grid-light" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 -top-48 h-[34rem] w-[34rem] rounded-full border border-teal-200/50"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-32 h-[25rem] w-[25rem] rounded-full border border-teal-200/40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-56 -left-40 h-[30rem] w-[30rem] rounded-full bg-teal-100/50 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/70 py-5">
            <Brand />
            <nav aria-label="Main navigation" className="flex items-center gap-2 sm:gap-4">
              <Link
                href="/directory"
                className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-white hover:text-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:inline-flex"
              >
                Passers Directory
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0d5961] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#0a4b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Member Login
                <span aria-hidden="true">→</span>
              </Link>
            </nav>
          </header>

          <section className="mx-auto max-w-4xl py-16 text-center sm:py-20 lg:py-24">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-white/80 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-700 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
              ACTI Membership Portal
            </span>
            <h1 className="mt-7 text-4xl font-bold leading-[1.08] tracking-[-0.055em] text-slate-900 sm:text-5xl lg:text-6xl">
              For Our Program Passers
              <span className="text-teal-600">.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-slate-600 sm:text-lg">
              Apply for membership, upload your proof securely, and keep your
              certificate and membership ID in one place.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0d5961] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-teal-900/10 transition hover:-translate-y-0.5 hover:bg-[#0a4b52] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                Sign in as Passer
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/directory"
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-300 hover:text-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
              >
                View Passers Directory
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Secure Google sign-in
              </span>
              <span>Registered passers only</span>
            </div>
          </section>
        </div>
      </div>

      <section className="mx-auto max-w-7xl px-6 py-16 sm:px-8 lg:px-10 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700">
            Simple steps
          </p>
          <h2 className="mt-4 text-3xl font-bold tracking-[-0.045em] text-slate-900 sm:text-4xl">
            Everything you need for your membership.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-500">
            From your first application to your public profile, the member
            portal keeps the important steps simple.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {features.map((feature) => (
            <article
              key={feature.number}
              className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-teal-200 hover:shadow-lg hover:shadow-teal-900/5 sm:p-7"
            >
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-sm font-bold text-teal-700">
                  {feature.number}
                </span>
                <span aria-hidden="true" className="text-teal-300">
                  ↗
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold leading-7 tracking-[-0.02em] text-slate-900">
                {feature.title}
              </h3>
              <p className="mt-3 text-sm leading-6 text-slate-500">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
