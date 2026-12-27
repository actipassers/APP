import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  listActivityLogs,
  listApplications,
  listPayments,
  listPassers,
  getPrograms,
} from "@/lib/google/sheets";
import MembershipWorkspace from "@/components/MembershipWorkspace";
import {
  buildMonitorRows,
  type MonitorRowData,
} from "@/lib/monitoring";

export const dynamic = "force-dynamic";

export default async function Monitoring() {
  const session = await getSession();
  if (!session?.user?.email) redirect("/login");
  if (session.user.role !== "admin") redirect("/dashboard");

  const [applications, payments, passers, programs] = await Promise.all([
    listApplications(),
    listPayments(),
    listPassers(),
    getPrograms(),
  ]);
  const logs = await listActivityLogs(200).catch(() => []);

  const rows: MonitorRowData[] = buildMonitorRows(
    applications,
    payments,
    passers,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
          Membership operations
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Membership</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Review applications and proof of payment, manage passer records, and keep an audited history of membership changes.
        </p>
      </div>
      <MembershipWorkspace
        rows={rows}
        logs={logs}
        passers={passers}
        programs={programs}
      />
    </div>
  );
}
