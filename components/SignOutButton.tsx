"use client";

import { signOut } from "next-auth/react";

export default function SignOutButton({
  className = "text-sm text-slate-500 hover:underline",
}: {
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/" })}
      className={className}
    >
      Sign out
    </button>
  );
}
