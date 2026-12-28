import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  getPasserByEmail,
  getPrograms,
  listApplications,
  listPayments,
  getMembershipByPasserId,
  listActivityLogs,
  listRenewalLogs,
} from "@/lib/google/sheets";
import StudentDashboard from "@/components/StudentDashboard";
import SignOutButton from "@/components/SignOutButton";
import {
  isDraftApplication,
  ownsApplication,
  ownsAuditRecord,
} from "@/lib/workflow";
import { getApplicationDocument } from "@/lib/google/app-data";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const session = await getSession();
  if (!session?.user?.email) redirect("/login");
  if (session.user.role === "admin") redirect("/admin/monitoring");

  const passer = await getPasserByEmail(session.user.email);
  if (!passer) {
    return (
      <main className="student-portal grid min-h-screen place-items-center px-4 py-8">
        <div className="w-full max-w-lg rounded-2xl border bg-white p-6 text-center shadow-sm sm:p-8">
          <h1 className="text-2xl font-bold text-slate-900">Account not registered</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            This Google account is not in the passers list. Please contact your administrator.
          </p>
          <div className="mt-5">
            <SignOutButton className="rounded-xl border px-4 py-2 text-sm font-medium text-slate-600" />
          </div>
        </div>
      </main>
    );
  }

  const [programs, allApplications, allPayments, membership] = await Promise.all([
    getPrograms(),
    listApplications(),
    listPayments(),
    getMembershipByPasserId(passer.passer_id, passer.email),
  ]);
  // The core dashboard remains usable if an optional audit tab is unavailable.
  const [activityLogs, renewalLogs] = await Promise.all([
    listActivityLogs(200).catch(() => []),
    listRenewalLogs(100).catch(() => []),
  ]);

  const applications = allApplications
    .filter((application) => ownsApplication(application, passer))
    .sort((a, b) => b.applied_at.localeCompare(a.applied_at));
  const draft = applications.find(isDraftApplication) || null;
  const application = applications.find((item) => !isDraftApplication(item)) || null;
  const activeApplication = draft || application;
  const applicationIds = new Set(applications.map((item) => item.application_id));
  const payments = allPayments.filter((payment) =>
    applicationIds.has(payment.application_id),
  );
  const ownLogs = activityLogs.filter((log) => ownsAuditRecord(log, passer));
  const ownRenewalLogs = renewalLogs.filter((log) => ownsAuditRecord(log, passer));
  const program = programs.find((item) => item.code === passer.program_code);
  const applicationDocument = application
    ? await getApplicationDocument(application.application_id).catch(() => null)
    : null;

  return (
    <StudentDashboard
      passer={passer}
      program={program}
      application={activeApplication}
      payments={payments}
      membership={membership}
      logs={ownLogs}
      renewalLogs={ownRenewalLogs}
      surveyUrl={process.env.GOOGLE_FORM_URL || ""}
      applicationPdfUrl={applicationDocument?.file_url || ""}
      driveConfigured={Boolean(process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID)}
    />
  );
}
