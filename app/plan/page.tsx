import Link from "next/link";

const stackCards = [
  {
    title: "Next.js on Vercel",
    color: "text-cyan-700",
    border: "border-t-cyan-600",
    lines: ["Own site is primary", "Auto-deploy on git push"],
  },
  {
    title: "Google Sheets",
    color: "text-green-700",
    border: "border-t-green-600",
    lines: ["Passers, memberships, renewals", "Pages and audit logs"],
  },
  {
    title: "Drive + Google Sign-in",
    color: "text-amber-700",
    border: "border-t-amber-500",
    lines: ["Proof-of-payment files", "Registered email login only"],
  },
];

const featureCards = [
  {
    title: "Admin",
    color: "text-violet-700",
    border: "border-t-violet-600",
    lines: [
      "Import passers",
      "Programs and payment review",
      "Renewal board",
      "Student page manager",
    ],
  },
  {
    title: "Member",
    color: "text-blue-700",
    border: "border-t-blue-600",
    lines: [
      "Apply + testimonial",
      "Upload proof of payment",
      "See membership validity dates",
    ],
  },
  {
    title: "Public",
    color: "text-slate-700",
    border: "border-t-slate-600",
    lines: [
      "Passers directory",
      "Student profile + QR",
      "Stable /p/[qr_token] URLs",
    ],
  },
];

function Card({
  title,
  lines,
  color,
  border,
}: {
  title: string;
  lines: string[];
  color: string;
  border: string;
}) {
  return (
    <div className={`rounded-2xl border border-slate-200 border-t-4 bg-white p-6 shadow-sm ${border}`}>
      <h3 className={`text-xl font-bold ${color}`}>{title}</h3>
      <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-600">
        {lines.map((line) => (
          <li key={line}>• {line}</li>
        ))}
      </ul>
    </div>
  );
}

function Section({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
        <span className="text-sm font-bold text-cyan-700">{number}</span>
        <h2 className="text-2xl font-bold text-slate-900">{title}</h2>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

export default function PlanPage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-sm font-medium text-cyan-700 hover:underline">
            ← Back to app
          </Link>
          <a
            href="/PLAN.pdf"
            download="PLAN.pdf"
            className="rounded-lg bg-cyan-700 px-5 py-2 text-sm font-medium text-white hover:bg-cyan-800"
          >
            Download PDF
          </a>
        </div>

        <header className="mt-10">
          <span className="inline-block rounded-full bg-cyan-100 px-3 py-1 text-xs font-semibold text-cyan-800">
            ARCHITECTURE PLAN
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
            APP — Membership + Passers Directory
          </h1>
          <p className="mt-3 text-slate-500">
            Own Next.js/Vercel site • Google Sheets + Drive • 26 December 2026
          </p>
        </header>

        <Section number="1" title="Stack & access">
          <div className="grid gap-5 md:grid-cols-3">
            {stackCards.map((card) => (
              <Card key={card.title} {...card} />
            ))}
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Service-account credentials stay server-side. No Supabase replacement.
          </p>
        </Section>

        <Section number="2" title="Features">
          <div className="grid gap-5 md:grid-cols-3">
            {featureCards.map((card) => (
              <Card key={card.title} {...card} />
            ))}
          </div>
        </Section>

        <Section number="3" title="Confirmed workflows">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 border-t-4 border-t-emerald-600 bg-white p-6 shadow-sm">
              <h3 className="text-xl font-bold text-emerald-700">Renewals — 24 months</h3>
              <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-600">
                <li>• Active member: extend the old expiry</li>
                <li>• Expired member: restart from today</li>
                <li>• Asia/Manila dates + renewal audit log</li>
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 border-t-4 border-t-red-600 bg-white p-6 shadow-sm">
              <h3 className="text-xl font-bold text-red-700">Student pages</h3>
              <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-600">
                <li>• Create, edit, preview, and publish</li>
                <li>• Failed: admin confirms Delete</li>
                <li>• Delete page only + audit log</li>
                <li>• Optional membership password + secure unlock</li>
              </ul>
            </div>
          </div>
        </Section>

        <footer className="mt-12 rounded-2xl bg-cyan-50 p-6">
          <h2 className="text-lg font-bold text-cyan-800">Blogger = UI reference only</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            No Blogger API, synchronization, migration, or mirroring.
          </p>
          <p className="mt-2 text-sm text-slate-500">
            Student page manager and Membership Information password protection
            are implemented. Optional direct photo upload remains later work.
          </p>
        </footer>
      </div>
    </main>
  );
}
