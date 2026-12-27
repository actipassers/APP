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
    <div className="relative mx-auto grid h-56 w-56 place-items-center" aria-hidden="true">
      <div className="absolute inset-0 rounded-full border border-white/10" />
      <div className="absolute inset-6 rounded-full border border-white/10" />
      <div className="absolute inset-12 rounded-full border border-white/10" />
      <div className="relative grid h-28 w-28 place-items-center rounded-[2rem] border border-white/15 bg-white/10 shadow-2xl shadow-teal-950/20">
        <svg
          viewBox="0 0 64 64"
          fill="none"
          className="h-16 w-16 text-teal-100"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="14" y="28" width="36" height="27" rx="7" fill="currentColor" fillOpacity="0.16" />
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
    redirect(session.user.role === "admin" ? "/admin/import" : "/dashboard");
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
    <main className="relative min-h-screen overflow-hidden bg-[#073f46] px-4 py-6 text-white sm:px-6 lg:px-8">
      <div aria-hidden="true" className="absolute inset-0 bg-grid opacity-30" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full border border-white/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-52 -right-32 h-[30rem] w-[30rem] rounded-full border border-white/10"
      />

      <div className="relative mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl items-center">
        <section className="grid w-full overflow-hidden rounded-[2rem] border border-white/20 bg-[#0d5961] shadow-2xl shadow-teal-950/30 lg:grid-cols-[0.92fr_1.08fr]">
          <div className="relative hidden flex-col overflow-hidden border-r border-white/10 bg-[#083f47] p-10 lg:flex">
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-teal-100/70">
                ACTI Control Center
              </p>
            </div>
            <div className="relative z-10 my-auto py-10">
              <LockIllustration />
              <p className="mt-8 text-[11px] font-semibold uppercase tracking-[0.24em] text-teal-200/80">
                Secure access
              </p>
              <h1 className="mt-4 max-w-sm text-4xl font-bold leading-[1.08] tracking-[-0.045em] text-white">
                Your membership,
                <span className="mt-2 block text-teal-200">in one secure place.</span>
              </h1>
              <p className="mt-5 max-w-sm text-sm leading-6 text-teal-50/70">
                Apply for membership, upload your proof securely, and keep your
                certificate and membership ID in one place.
              </p>
              <ul className="mt-6 space-y-3">
                {features.map((feature, index) => (
                  <li key={feature.title} className="flex items-start gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-[10px] font-semibold text-teal-100">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-white">{feature.title}</p>
                      <p className="mt-0.5 text-[11px] leading-5 text-teal-50/60">
                        {feature.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 text-[11px] text-teal-100/60">
              <span>ACTI Membership Portal</span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                System protected
              </span>
            </div>
          </div>

          <div className="p-6 sm:p-10 lg:p-12">
            <div className="mx-auto flex min-h-full max-w-md flex-col">
              <div className="flex items-center justify-between gap-4">
                <Brand inverse />
                <Link
                  href="/"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-teal-100/70 transition hover:bg-white/10 hover:text-white"
                >
                  Back to home
                </Link>
              </div>

              <div className="my-auto py-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/20 bg-white/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-200" />
                  Secure member access
                </div>
                <h2 className="mt-6 text-3xl font-bold tracking-[-0.04em] text-white sm:text-4xl">
                  Welcome back
                </h2>
                <p className="mt-3 text-sm leading-6 text-teal-50/70">
                  Sign in with the Google account registered to your membership.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-6 rounded-xl border border-red-200/30 bg-red-950/20 px-4 py-3 text-sm leading-6 text-red-100"
                  >
                    {error}
                  </div>
                )}

                {isOAuthError && googleCallbackUrl && (
                  <div className="mt-3 rounded-xl border border-teal-200/20 bg-white/5 px-4 py-3 text-xs leading-5 text-teal-50/75">
                    <p className="font-semibold text-teal-100">Authorized redirect URI for this deployment</p>
                    <code className="mt-1 block break-all text-teal-200">{googleCallbackUrl}</code>
                    <p className="mt-1 text-teal-50/60">
                      Add this exact URL under Google Cloud Console → APIs &amp; Services → Credentials → OAuth client → Authorized redirect URIs.
                    </p>
                  </div>
                )}

                <div className="mt-8">
                  <SignInButton />
                </div>

                <div className="mt-6 flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-200"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <rect x="5" y="10" width="14" height="10" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                  </svg>
                  <p className="text-xs leading-5 text-teal-100/60">
                    Your Google account is used only to verify your membership and role.
                  </p>
                </div>
              </div>

              <div className="border-t border-white/10 pt-5">
                <p className="text-sm font-semibold text-white">Don&apos;t have access yet?</p>
                <p className="mt-1 text-xs leading-5 text-teal-100/60">
                  Ask your program administrator to register your email first.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="relative mx-auto mt-5 flex max-w-6xl flex-wrap items-center justify-between gap-2 text-[11px] text-teal-100/50">
        <span>ACTI Control Center · Membership Portal</span>
        <span>Registered passers and administrators only</span>
      </div>
    </main>
  );
}
