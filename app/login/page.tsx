import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import SignInButton from "@/components/SignInButton";

export const dynamic = "force-dynamic";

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
    <main className="min-h-screen flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border p-8 text-center">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-xl bg-sky-100 text-xl font-bold text-sky-800">
          A
        </div>
        <h1 className="text-2xl font-bold">Passer Sign In</h1>
        <p className="mt-2 text-slate-600 text-sm leading-6">
          Only registered passers can access the membership portal. Sign in with
          the Google account that matches your passer email.
        </p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-6">
          <SignInButton />
        </div>
        <p className="mt-4 text-xs text-slate-400">
          Not a passer yet? Ask your admin to import your details.
        </p>
      </div>
    </main>
  );
}
