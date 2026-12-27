import Link from "next/link";
import { redirect } from "next/navigation";
import Brand from "@/components/Brand";
import SignInButton from "@/components/SignInButton";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const features = [
  {
    title: "Apply for membership",
    description: "Start your application in one guided flow.",
  },
  {
    title: "Upload proof securely",
    description: "Keep payment proof organized and easy to review.",
  },
  {
    title: "Track your certificate and membership ID",
    description: "View your certificate and membership ID details when approved.",
  },
];

export default async function Login({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const session = await getSession();
  if (session?.user?.email) {
    redirect(session.user.role === "admin" ? "/admin/import" : "/dashboard");
  }

  const error =
    searchParams.error === "AccessDenied" ||
    searchParams.error === "NotRegistered"
      ? "This Google account is not registered as a passer or admin. Ask your administrator to add your email first."
      : searchParams.error
        ? "We could not complete sign-in. Please try again."
        : "";

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f3f7f7] text-slate-800">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-teal-200/30 blur-3xl"
      />
      <div className="relative mx-auto flex min-h-screen max-w-7xl flex-col px-5 py-6 sm:px-8 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <Brand />
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-white hover:text-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Back to home
            <span aria-hidden="true">↗</span>
          </Link>
        </header>

        <div className="grid flex-1 items-center gap-6 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:py-12">
          <section className="relative order-2 overflow-hidden rounded-[2rem] bg-[#0d5961] px-7 py-10 text-white shadow-2xl shadow-teal-950/10 sm:px-10 lg:order-1 lg:px-12 lg:py-14">
            <div aria-hidden="true" className="absolute inset-0 bg-grid opacity-40" />
            <div
              aria-hidden="true"
              className="absolute -bottom-24 -right-20 h-72 w-72 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="absolute -bottom-10 -right-6 h-44 w-44 rounded-full border border-white/10"
            />
            <div className="relative z-10 max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-teal-100/80">
                ACTI Control Center
              </p>
              <h1 className="mt-6 text-4xl font-bold leading-[1.08] tracking-[-0.045em] sm:text-5xl lg:text-6xl">
                Your membership,
                <span className="mt-2 block text-teal-200">in one secure place.</span>
              </h1>
              <p className="mt-6 max-w-lg text-base leading-7 text-teal-50/75">
                Apply for membership, manage your proof of payment, and track
                your certificate and membership ID—all from one place.
              </p>

              <div className="mt-10 space-y-5">
                {features.map((feature, index) => (
                  <div key={feature.title} className="flex items-start gap-4">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-xs font-semibold text-teal-100">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">{feature.title}</p>
                      <p className="mt-1 text-sm leading-6 text-teal-50/60">
                        {feature.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="order-1 w-full max-w-md justify-self-center rounded-[2rem] border border-white/80 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-9 lg:order-2 lg:justify-self-end">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-800">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-600" />
              Secure member access
            </div>
            <h2 className="mt-6 text-3xl font-bold tracking-[-0.04em] text-slate-900">
              Welcome back
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Sign in with the Google account registered to your membership.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
              >
                {error}
              </div>
            )}

            <div className="mt-8">
              <SignInButton />
            </div>

            <div className="mt-6 flex items-start gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="mt-0.5 h-4 w-4 shrink-0 text-teal-700"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <rect x="5" y="10" width="14" height="10" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" strokeLinecap="round" />
              </svg>
              <p className="text-xs leading-5 text-slate-500">
                Your Google account is used only to verify your membership and
                role.
              </p>
            </div>

            <div className="mt-8 border-t border-slate-100 pt-6">
              <p className="text-sm font-semibold text-slate-700">
                Don&apos;t have access yet?
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Ask your program administrator to register your email first.
              </p>
            </div>
          </section>
        </div>

        <footer className="flex flex-col gap-2 border-t border-slate-200/70 pt-5 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <span>ACTI Control Center · Membership Portal</span>
          <span>Registered passers and administrators only</span>
        </footer>
      </div>
    </main>
  );
}
