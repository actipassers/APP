import {
  listActivityLogs,
  listApplications,
  listPayments,
  listPassers,
  getPrograms,
} from "@/lib/google/sheets";
import MonitoringBoard, {
  type MonitorRowData,
} from "@/components/MonitoringBoard";
import PasserNameCorrection from "@/components/PasserNameCorrection";

export const dynamic = "force-dynamic";

export default async function Monitoring() {
  const [applications, payments, passers, programs] = await Promise.all([
    listApplications(),
    listPayments(),
    listPassers(),
    getPrograms(),
  ]);
  const logs = await listActivityLogs(200).catch(() => []);

  const rows: MonitorRowData[] = [...applications]
    .sort((a, b) => b.applied_at.localeCompare(a.applied_at))
    .map((application) => {
      const ownPayments = payments.filter(
        (payment) => payment.application_id === application.application_id,
      );
      const payment = ownPayments[ownPayments.length - 1];
      const passer = passers.find(
        (item) => item.passer_id === application.passer_id,
      );
      return {
        ...application,
        pay: payment,
        payments: ownPayments,
        full_name: passer?.full_name || application.email,
        qr_token: passer?.qr_token || "",
      };
    });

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
      <PasserNameCorrection passers={passers} />
    </div>
  );
}
