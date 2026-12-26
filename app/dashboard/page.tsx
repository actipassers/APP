import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  getPrograms,
  listApplications,
  listPayments,
  getMembershipByPasserId,
} from "@/lib/google/sheets";
import {
  formatMembershipDate,
  getMembershipInfo,
} from "@/lib/membership";
import ApplyForm from "@/components/ApplyForm";
import ProofUpload from "@/components/ProofUpload";
import SignOutButton from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const session = await getSession();
  if (!session?.user?.email) redirect("/login");
  if (session.user.role === "admin") redirect("/admin/import");

  const passer = await getPasserByEmail(session.user.email);
  if (!passer) {
    return (
      <main className="min-h-screen grid place-items-center px-6">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center">
          <h1 className="text-xl font-bold">Account not registered</h1>
          <p className="mt-2 text-sm text-slate-600">
            This Google account is not in the passers list. Please contact your
            administrator.
          </p>
          <div className="mt-5"><SignOutButton /></div>
        </div>
      </main>
    );
  }

  const [programs, allApplications, allPayments, membership] =
    await Promise.all([
      getPrograms(),
      listApplications(),
      listPayments(),
      getMembershipByPasserId(passer.passer_id),
    ]);
  const membershipInfo = getMembershipInfo(membership);
  const program = programs.find((item) => item.code === passer.program_code);
  const color = program?.theme_color || "#0E7490";
  const applications = allApplications
    .filter((application) => application.email === passer.email)
    .sort((a, b) => b.applied_at.localeCompare(a.applied_at));
  const application = applications[0];
  const batch =
    [passer.batch, application?.batch]
      .map((value) => String(value || "").trim())
      .find(Boolean) || "";
  const payment = application
    ? [...allPayments]
        .reverse()
        .find((item) => item.application_id === application.application_id)
    : undefined;
  const approved =
    application?.status === "approved" || payment?.status === "approved";
  const canUpload = Boolean(
    application &&
      batch &&
      !approved &&
      (!payment || payment.status === "rejected"),
  );
  const surveyUrl = process.env.GOOGLE_FORM_URL || "";

  return (
    <main className="min-h-screen">
      <div className="h-2" style={{ background: color }} />
      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div
              className="text-xs uppercase tracking-wide font-semibold"
              style={{ color }}
            >
              {program?.heading_label || passer.program_code}
            </div>
            <h1 className="mt-1 text-2xl font-bold">Welcome, {passer.full_name}</h1>
            <p className="mt-1 text-sm font-medium text-slate-600">
              {program?.display_name || passer.program_code} · {passer.program_code}
              {batch ? ` · ${batch}` : ""}
            </p>
            <p className="mt-1 text-sm text-slate-500">{passer.email}</p>
          </div>
          <SignOutButton />
        </div>

        <div className="mt-8 bg-white border rounded-2xl p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-lg">
                Membership · ₱{(program?.fee ?? 350).toLocaleString("en-PH")}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Deposit to: <strong>{program?.bank_name || "Bank details pending"}</strong>
              </p>
              <p className="text-sm text-slate-500">
                {program?.account_name} {program?.account_number && `(${program.account_number})`}
              </p>
            </div>
            {approved && (
              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">
                Membership approved
              </span>
            )}
          </div>

          <ol className="mt-8 space-y-6">
            <li className="flex gap-3">
              <Step n={1} done={Boolean(application)} />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold">Apply for membership</h3>
                {application ? (
                  <div className="mt-2">
                    <StatusBadge status={application.status} />
                    {application.testimonial && (
                      <p className="mt-2 text-sm text-slate-500">
                        Testimonial: “{application.testimonial}”
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-3">
                    <ApplyForm surveyUrl={surveyUrl} />
                  </div>
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <Step n={2} done={approved} />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-semibold">Upload proof of payment</h3>
                {application && !batch ? (
                  <p className="mt-2 text-sm text-amber-700">
                    Your batch is not assigned yet. Please contact your administrator
                    before uploading proof of payment.
                  </p>
                ) : canUpload ? (
                  <div className="mt-3">
                    {payment?.status === "rejected" && (
                      <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                        Your previous proof was rejected. Please upload a new one.
                      </p>
                    )}
                    <ProofUpload />
                  </div>
                ) : payment ? (
                  <div className="mt-2"><StatusBadge status={payment.status} /></div>
                ) : application ? (
                  <p className="mt-2 text-sm text-slate-400">Complete step 1 first.</p>
                ) : (
                  <p className="mt-2 text-sm text-slate-400">Apply first (step 1).</p>
                )}
              </div>
            </li>
            <li className="flex gap-3">
              <Step n={3} done={approved} />
              <div>
                <h3 className="text-sm font-semibold">Admin review & ID issuance</h3>
                <p className="mt-1 text-sm text-slate-400">
                  {approved
                    ? "Your membership is approved. Your public profile is ready."
                    : "We will review your payment and update your status here."}
                </p>
              </div>
            </li>
          </ol>

          {passer.qr_token && (
            <div className="mt-8 pt-6 border-t">
              <Link
                href={`/p/${passer.qr_token}`}
                className="text-sky-700 underline text-sm"
              >
                View my public profile and download my QR code
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Step({ n, done }: { n: number; done: boolean }) {
  return (
    <div
      className={`shrink-0 w-7 h-7 rounded-full grid place-items-center text-sm font-semibold ${
        done ? "bg-green-600 text-white" : "bg-slate-200 text-slate-600"
      }`}
    >
      {done ? "✓" : n}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const style = normalized.includes("approved") || normalized.includes("member")
    ? "bg-green-100 text-green-800"
    : normalized.includes("reject")
      ? "bg-red-100 text-red-800"
      : "bg-amber-100 text-amber-800";
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold capitalize ${style}`}>
      {status}
    </span>
  );
}
