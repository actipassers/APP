"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";

function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.38a4.6 4.6 0 0 1-2 3.02v2.48h3.24c1.9-1.74 2.98-4.31 2.98-7.31Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.63-2.42l-3.24-2.48c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.05v2.56A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.39 13.93A6 6 0 0 1 6.07 12c0-.67.12-1.32.32-1.93V7.51H3.05A10 10 0 0 0 2 12c0 1.61.39 3.14 1.05 4.49l3.34-2.56Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.94c1.47 0 2.79.51 3.83 1.5l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.95 5.51l3.34 2.56C7.18 7.7 9.39 5.94 12 5.94Z"
      />
    </svg>
  );
}

type SignInButtonProps = {
  showAlternative?: boolean;
};

export default function SignInButton({ showAlternative = false }: SignInButtonProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn(selectAccount = false) {
    setPending(true);
    setError(null);
    try {
      await signIn(
        "google",
        { callbackUrl: "/dashboard" },
        selectAccount ? { prompt: "select_account" } : undefined,
      );
    } catch {
      setError("We could not start Google sign-in. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => handleSignIn()}
        disabled={pending}
        aria-busy={pending}
        className="btn-primary login-signin-button flex w-full items-center justify-center gap-3 rounded-full px-6 py-4 text-[19px] font-bold leading-5 transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-wait disabled:opacity-60"
      >
        <span className="login-google-icon">
          <GoogleIcon />
        </span>
        <span>{pending ? "Connecting to Google…" : "Sign in with Google"}</span>
      </button>
      {showAlternative && (
        <>
          <p className="login-protected mt-5 text-center text-xs">
            Protected by secure verification
          </p>
          <button
            type="button"
            onClick={() => handleSignIn(true)}
            disabled={pending}
            className="login-alternative mx-auto mt-4 block text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent disabled:cursor-wait disabled:opacity-60"
          >
            Use another Google account
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="login-error mt-3 rounded-xl px-3 py-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
