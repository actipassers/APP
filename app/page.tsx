import Link from "next/link";

export default function Home() {
  return (
    <main className="max-w-5xl mx-auto px-6 py-16">
      <header className="flex items-center justify-between">
        <div className="font-bold text-xl tracking-tight">
          APP<span className="text-sky-700">.</span>
        </div>
        <Link
          href="/login"
          className="text-sm font-medium text-sky-700 hover:underline"
        >
          Member Login
        </Link>
      </header>

      <section className="mt-20 text-center">
        <span className="inline-block rounded-full bg-sky-100 text-sky-700 text-xs font-semibold px-3 py-1">
          Membership Portal
        </span>
        <h1 className="mt-4 text-4xl md:text-5xl font-bold tracking-tight">
          For Our Program Passers
        </h1>
        <p className="mt-4 text-lg text-slate-600 max-w-2xl mx-auto">
          Apply for membership, upload your proof of payment, and access your
          digital ID. Only registered passers may sign in.
        </p>
        <div className="mt-8 flex gap-4 justify-center flex-wrap">
          <Link
            href="/login"
            className="rounded-lg bg-sky-700 text-white px-6 py-3 font-medium hover:bg-sky-800 transition"
          >
            Sign in as Passer
          </Link>
          <Link
            href="/directory"
            className="rounded-lg border border-slate-300 px-6 py-3 font-medium hover:bg-white transition"
          >
            View Passers Directory
          </Link>
          <Link
            href="/plan"
            className="rounded-lg border border-slate-300 px-6 py-3 font-medium hover:bg-white transition"
          >
            View Plan HTML
          </Link>
          <a
            href="/PLAN.pdf"
            download="PLAN.pdf"
            className="rounded-lg border border-slate-300 px-6 py-3 font-medium hover:bg-white transition"
          >
            Download Plan PDF
          </a>
        </div>
      </section>
    </main>
  );
}
