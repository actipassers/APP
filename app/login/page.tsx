import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Brand from "@/components/Brand";
import SignInButton from "@/components/SignInButton";
import { getSession } from "@/lib/session";
import { getGoogleCallbackUrl } from "@/lib/auth-utils";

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

function LockIllustration() {
  return (
    <div className="login-orb relative mx-auto grid h-52 w-52 place-items-center" aria-hidden="true">
      <div className="absolute inset-0 rounded-full border border-teal-200/60" />
      <div className="absolute inset-6 rounded-full border border-teal-200/50" />
      <div className="absolute inset-12 rounded-full border border-teal-200/40" />
      <div className="login-lock relative grid h-28 w-28 place-items-center rounded-[2rem] border border-white">
        <svg
          viewBox="0 0 64 64"
          fill="none"
          className="h-16 w-16 text-teal-700"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="14" y="28" width="36" height="27" rx="7" fill="currentColor" fillOpacity="0.1" />
          <path d="M22 28v-7a10 10 0 0 1 20 0v7" />
          <path d="M32 38v7" />
          <circle cx="32" cy="37" r="2" fill="currentColor" stroke="none" />
        </svg>
      </div>
    </div>
  );
}

export default async function Login({
  searchParams,
}: {
  searchParams: { error?: string };
}) {
  const session = await getSession();
  if (session?.user?.email) {
    redirect(session.user.role === "admin" ? "/admin/monitoring" : "/dashboard");
  }

  const requestHeaders = headers();
  const host =
    requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") || "http";
  const baseUrl =
    process.env.NEXTAUTH_URL || (host ? `${protocol}://${host}` : "");
  const googleCallbackUrl = getGoogleCallbackUrl(baseUrl);
  const isOAuthError =
    searchParams.error === "OAuthCallback" ||
    searchParams.error === "OAuthSignin";

  const error =
    searchParams.error === "AccessDenied" ||
    searchParams.error === "NotRegistered"
      ? "This Google account is not registered as a passer or admin. Ask your administrator to add your email first."
      : isOAuthError
        ? "We could not complete Google sign-in. If this is a preview or a new domain, its callback URL may need to be authorized in Google Cloud Console. Please try again or contact your administrator."
        : searchParams.error
          ? "We could not complete sign-in. Please try again."
          : "";

  return (
    <main className="login-page relative min-h-screen overflow-hidden px-4 py-6 text-slate-800 sm:px-6 lg:px-8">
      <div aria-hidden="true" className="login-grid absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-teal-200/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-32 h-[30rem] w-[30rem] rounded-full bg-sky-200/25 blur-3xl"
      />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl items-center">
        <section className="login-card relative grid w-full overflow-hidden rounded-[2rem] border border-white/90 lg:grid-cols-[0.92fr_1.08fr]">
          <div className="login-brand-panel relative hidden flex-col overflow-hidden border-r border-white/80 p-10 lg:flex">
            <div aria-hidden="true" className="login-brand-gloss absolute inset-0" />
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-teal-700/70">
                ACTI Control Center
              </p>
            </div>
            <div className="relative z-10 my-auto py-10">
              <LockIllustration />
              <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.24em] text-teal-700/70">
                Secure access
              </p>
              <h1 className="mt-4 max-w-sm text-4xl font-bold leading-[1.08] tracking-[-0.045em] text-slate-900">
                Your membership,
                <span className="mt-2 block text-teal-700">in one secure place.</span>
              </h1>
              <p className="mt-5 max-w-sm text-sm leading-6 text-slate-500">
                Apply for membership, upload your proof securely, and keep your
                certificate and membership ID in one place.
              </p>
              <ul className="mt-6 space-y-3">
                {features.map((feature, index) => (
                  <li key={feature.title} className="flex items-start gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-teal-200 bg-white/70 text-[10px] font-semibold text-teal-700 shadow-sm">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-800">{feature.title}</p>
                      <p className="mt-0.5 text-[11px] leading-5 text-slate-500">
                        {feature.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative z-10 flex items-center justify-between border-t border-teal-900/10 pt-5 text-[11px] text-slate-500">
              <span>ACTI Membership Portal</span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                System protected
              </span>
            </div>
          </div>

          <div className="login-form-panel relative bg-white/95 p-6 sm:p-10 lg:p-12">
            <div aria-hidden="true" className="login-form-gloss absolute inset-0" />
            <div className="relative z-10 mx-auto flex min-h-full max-w-md flex-col">
              <div className="flex items-center justify-between gap-4">
                <Brand />
                <Link
                  href="/"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-teal-700"
                >
                  Back to home
                </Link>
              </div>

              <div className="my-auto py-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
                  Secure member access
                </div>
                <h2 className="mt-6 text-3xl font-bold tracking-[-0.04em] text-slate-900 sm:text-4xl">
                  Welcome back
                </h2>
                <p className="mt-3 text-sm leading-6 text-slate-500">
                  Sign in with the Google account registered to your membership.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700"
                  >
                    {error}
                  </div>
                )}

                {isOAuthError && googleCallbackUrl && (
                  <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs leading-5 text-slate-600">
                    <p className="font-semibold text-teal-800">Authorized redirect URI for this deployment</p>
                    <code className="mt-2 block break-all rounded-lg border border-teal-100 bg-white/80 px-3 py-2 font-medium text-teal-800">
                      {googleCallbackUrl}
                    </code>
                    <p className="mt-2 text-slate-500">
                      Add this exact URL under Google Cloud Console → APIs &amp; Services → Credentials → OAuth client → Authorized redirect URIs.
                    </p>
                  </div>
                )}

                <div className="mt-8">
                  <SignInButton />
                </div>

                <div className="mt-6 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-600"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <rect x="5" y="10" width="14" height="10" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  <p className="text-xs leading-5 text-slate-500">
                    Your Google account is used only to verify your membership and role.
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-5">
                <Link href="/apply" className="mb-3 inline-block text-xs font-medium text-teal-700 underline">
                  Preview the sample membership application PDF
                </Link>
                <p className="text-sm font-semibold text-slate-800">Don&apos;t have access yet?</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Ask your program administrator to register your email first.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="relative mx-auto mt-5 flex max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>ACTI Control Center · Membership Portal</span>
        <span>Registered passers and administrators only</span>
      </div>
    </main>
  );
}
