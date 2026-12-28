import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Brand from "@/components/Brand";
import SignInButton from "@/components/SignInButton";
import { getSession } from "@/lib/session";
import { getGoogleCallbackUrl } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";

function LockIllustration() {
  return (
    <div className="login-orb relative mx-auto grid h-52 w-52 place-items-center" aria-hidden="true">
      <div className="absolute inset-0 rounded-full border border-white/15" />
      <div className="absolute inset-8 rounded-full border border-white/10" />
      <div className="absolute inset-16 rounded-full border border-white/10" />
      <div className="login-lock relative grid h-32 w-32 place-items-center rounded-[2rem] border border-white/20">
        <svg
          viewBox="0 0 64 64"
          fill="none"
          className="h-24 w-24"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 29v-8a12 12 0 0 1 24 0v8" stroke="#ffffff" strokeWidth="5" />
          <rect x="12" y="28" width="40" height="30" rx="8" fill="#159fb0" stroke="#ffffff" />
          <path d="M32 38v8" stroke="#062f3a" strokeWidth="3" />
          <circle cx="32" cy="37" r="3" fill="#062f3a" stroke="none" />
          <circle cx="45" cy="33" r="2.5" fill="#5eead4" stroke="none" />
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
    <main className="login-page relative min-h-screen overflow-hidden px-4 py-4 text-slate-800 sm:px-6 sm:py-6">
      <div aria-hidden="true" className="login-grid absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-teal-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-32 h-[30rem] w-[30rem] rounded-full bg-teal-300/10 blur-3xl"
      />

      <div className="relative mx-auto flex min-h-[calc(100vh-2rem)] max-w-5xl items-center justify-center sm:min-h-[calc(100vh-3rem)]">
        <section className="login-card relative grid w-full overflow-hidden rounded-[1.75rem] border border-white/10 md:min-h-[430px] md:grid-cols-[0.82fr_1.18fr]">
          <div className="login-brand-panel relative hidden flex-col justify-between overflow-hidden p-8 md:flex">
            <div aria-hidden="true" className="login-brand-gloss absolute inset-0" />
            <div className="relative z-10 flex flex-1 items-center justify-center py-4">
              <LockIllustration />
            </div>
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-5 text-[11px] text-white/60">
              <span className="font-semibold uppercase tracking-[0.2em]">Secure access</span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-teal-300" />
                System protected
              </span>
            </div>
          </div>

          <div className="login-form-panel relative p-6 text-white sm:p-8 lg:p-10">
            <div aria-hidden="true" className="login-form-gloss absolute inset-0" />
            <div className="relative z-10 mx-auto flex min-h-full max-w-md flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <Brand inverse />
                <Link
                  href="/"
                  className="rounded-lg px-2 py-1 text-xs font-medium text-white/65 transition hover:bg-white/10 hover:text-white"
                >
                  Back to home
                </Link>
              </div>

              <div className="my-auto py-4 sm:py-5">
                <h1 className="max-w-sm text-2xl font-bold leading-[1.12] tracking-[-0.04em] text-white sm:text-3xl">
                  Accounting Certification &amp; Training Institute
                </h1>
                <p className="mt-3 text-sm leading-6 text-white/70">
                  Sign in with the Google account registered to your membership.
                </p>

                {error && (
                  <div
                    role="alert"
                    className="mt-5 rounded-xl border border-red-200/30 bg-red-950/30 px-4 py-3 text-sm leading-6 text-red-100"
                  >
                    {error}
                  </div>
                )}

                {isOAuthError && googleCallbackUrl && (
                  <div className="mt-4 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs leading-5 text-white/75">
                    <p className="font-semibold text-white">Authorized redirect URI for this deployment</p>
                    <code className="mt-2 block break-all rounded-lg border border-white/10 bg-black/10 px-3 py-2 font-medium text-white/80">
                      {googleCallbackUrl}
                    </code>
                    <p className="mt-2 text-white/60">
                      Add this exact URL under Google Cloud Console → APIs &amp; Services → Credentials → OAuth client → Authorized redirect URIs.
                    </p>
                  </div>
                )}

                <div className="mt-5">
                  <SignInButton />
                </div>
                <p className="mt-4 text-center text-xs text-white/60">
                  Protected by secure verification
                </p>
                <p className="mt-3 text-center text-[11px] leading-4 text-white/50">
                  Google verifies your membership and role.
                </p>
              </div>

              <div className="border-t border-white/15 pt-3">
                <p className="text-[11px] leading-4 text-white/60">
                  <span className="font-semibold text-white">Don&apos;t have access yet?</span> Ask your administrator to register your email.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
