"use client";

import { signIn } from "next-auth/react";

export default function SignInButton() {
  return (
    <button
      onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
      className="w-full rounded-lg bg-sky-700 text-white px-6 py-3 font-medium hover:bg-sky-800 transition"
    >
      Continue with Google
    </button>
  );
}
