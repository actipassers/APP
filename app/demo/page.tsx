import type { Metadata } from "next";
import Link from "next/link";
import Brand from "@/components/Brand";
import DemoOverview from "@/components/DemoOverview";

export const metadata: Metadata = {
  title: "Sample membership overview — ACTI Control Center",
  description: "Read-only fictional previews of the student and admin membership dashboards.",
};

export default function DemoPage({
  searchParams,
}: {
  searchParams: { view?: string };
}) {
  const view = searchParams.view === "admin" ? "admin" : "student";

  return (
    <main className="min-h-screen bg-[#f3f7f7] text-slate-800">
      <header className="border-b border-slate-200 bg-white/90">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Brand />
          <nav aria-label="Demo navigation" className="flex items-center gap-2 text-sm">
            <Link href="/" className="rounded-lg px-3 py-2 font-medium text-slate-500 transition hover:bg-slate-100 hover:text-teal-700">
              Back to site
            </Link>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
              SAMPLE DATA ONLY
            </span>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <section className="rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-teal-50 p-6 shadow-sm sm:p-8" aria-labelledby="demo-title">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-3xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-700">
                Synthetic preview · no sign-in required
              </p>
              <h1 id="demo-title" className="mt-3 text-3xl font-bold tracking-[-0.04em] text-slate-900 sm:text-4xl">
                Membership dashboard overview
              </h1>
              <p className="mt-4 text-sm leading-7 text-slate-600 sm:text-base">
                Explore both dashboard layouts using fictional students, applications, payments, and membership dates. This page does not read or write the real member Sheet, upload to Drive, or send notifications.
              </p>
            </div>
            <div className="shrink-0 rounded-2xl border border-amber-200 bg-white/80 px-4 py-3 text-xs leading-5 text-amber-800 shadow-sm">
              <p className="font-semibold">Read-only demo</p>
              <p className="mt-1">Normal dashboards are unchanged.</p>
            </div>
          </div>
        </section>

        <nav aria-label="Sample dashboard views" className="mt-6 flex flex-wrap gap-2">
          <Link
            href="/demo?view=student"
            aria-current={view === "student" ? "page" : undefined}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 ${
              view === "student"
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:border-teal-200 hover:text-teal-700"
            }`}
          >
            Student view
          </Link>
          <Link
            href="/demo?view=admin"
            aria-current={view === "admin" ? "page" : undefined}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 ${
              view === "admin"
                ? "bg-teal-700 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:border-teal-200 hover:text-teal-700"
            }`}
          >
            Admin overview
          </Link>
        </nav>

        <div className="mt-6">
          <DemoOverview view={view} />
        </div>

        <footer className="mt-10 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-400">
          Synthetic data only. The sample PDF linked here contains placeholder information and is not a membership ID.
        </footer>
      </div>
    </main>
  );
}
