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

export default function SignInButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    setPending(true);
    setError(null);
    try {
      await signIn("google", { callbackUrl: "/dashboard" });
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
        onClick={handleSignIn}
        disabled={pending}
        aria-busy={pending}
        className="group flex w-full items-center justify-center gap-3 rounded-xl border border-[#0e7490] bg-[#0e7490] px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:border-[#0b5f75] hover:bg-[#0b5f75] focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d5961] disabled:cursor-wait disabled:opacity-60"
      >
        <GoogleIcon />
        <span>{pending ? "Connecting to Google…" : "Continue with Google"}</span>
        {!pending && (
          <span aria-hidden="true" className="ml-auto text-teal-100 transition group-hover:translate-x-0.5">
            →
          </span>
        )}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-200">
          {error}
        </p>
      )}
    </div>
  );
}
