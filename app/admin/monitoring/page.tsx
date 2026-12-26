import {
  listApplications,
  listPayments,
  listPassers,
} from "@/lib/google/sheets";
import MonitorRow from "@/components/MonitorRow";

export const dynamic = "force-dynamic";

export default async function Monitoring() {
  const [applications, payments, passers] = await Promise.all([
    listApplications(),
    listPayments(),
    listPassers(),
  ]);

  const rows = [...applications]
    .sort((a, b) => b.applied_at.localeCompare(a.applied_at))
    .map((application) => {
      const payment = [...payments]
        .reverse()
        .find((item) => item.application_id === application.application_id);
      const passer = passers.find(
        (item) => item.passer_id === application.passer_id,
      );
      return {
        ...application,
        pay: payment,
        full_name: passer?.full_name || application.email,
        qr_token: passer?.qr_token || "",
      };
    });

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-bold">Monitoring</h1>
      <p className="text-slate-600 mt-1">
        Review applications and proof-of-payment uploads. Approving a payment
        marks the membership as approved.
      </p>
      <div className="mt-6 bg-white border rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-3 font-medium">Passer</th>
              <th className="p-3 font-medium">Program</th>
              <th className="p-3 font-medium">Application</th>
              <th className="p-3 font-medium">Payment</th>
              <th className="p-3 font-medium">Proof / QR</th>
              <th className="p-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-slate-400">
                  No applications yet.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <MonitorRow key={row.application_id} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
