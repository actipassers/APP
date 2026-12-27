import {
  listActivityLogs,
  listApplications,
  listPayments,
  listPassers,
  getPrograms,
  listNotificationLogs,
} from "@/lib/google/sheets";
import MonitoringBoard from "@/components/MonitoringBoard";
import PasserNameCorrection from "@/components/PasserNameCorrection";
import NotificationHistory from "@/components/NotificationHistory";
import {
  buildMonitorRows,
  type MonitorRowData,
} from "@/lib/monitoring";

export const dynamic = "force-dynamic";

export default async function Monitoring() {
  const [applications, payments, passers, programs] = await Promise.all([
    listApplications(),
    listPayments(),
    listPassers(),
    getPrograms(),
  ]);
  const [logs, notifications] = await Promise.all([
    listActivityLogs(200).catch(() => []),
    listNotificationLogs(30).catch(() => []),
  ]);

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
        <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
          Application review
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Review applications and proof of payment, leave clear feedback, and
          keep an audited history of membership changes.
        </p>
      </div>
      <MonitoringBoard
        rows={rows}
        logs={logs}
        passers={passers}
        programs={programs}
      />
      <NotificationHistory notifications={notifications} />
      <PasserNameCorrection passers={passers} />
    </div>
  );
}
