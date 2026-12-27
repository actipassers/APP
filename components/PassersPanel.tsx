import type { Passer } from "@/lib/types";
import { formatTimestamp } from "@/lib/format";
import ImportPage from "./ImportPage";
import PasserNameCorrection from "./PasserNameCorrection";

export default function PassersPanel({ passers }: { passers: Passer[] }) {
  return (
    <div className="space-y-6">
      <details id="passer-import" open className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-800">
          Import Passers
          <span className="ml-2 font-normal text-slate-500">Excel, CSV, or a public Sheet</span>
        </summary>
        <p className="mt-1 text-sm text-slate-500">
          Add students to the membership list without leaving Membership.
        </p>
        <div className="mt-4 border-t border-slate-200 pt-4">
          <ImportPage embedded />
        </div>
      </details>

      <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="passer-directory-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="passer-directory-heading" className="text-lg font-bold text-slate-900">
              Passer directory
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Student records used by membership applications and profiles.
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {passers.length} {passers.length === 1 ? "passer" : "passers"}
          </span>
        </div>
        {passers.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">No passers yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Open Import Passers above to add the first student record.
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr className="border-b">
                  <th className="py-2 pr-3 font-medium">Student</th>
                  <th className="py-2 pr-3 font-medium">Program</th>
                  <th className="py-2 pr-3 font-medium">Batch</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Imported</th>
                </tr>
              </thead>
              <tbody>
                {passers.map((passer) => (
                  <tr key={passer.passer_id} className="border-b last:border-0">
                    <td className="py-3 pr-3">
                      <div className="font-medium text-slate-800">{passer.full_name}</div>
                      <div className="break-all text-xs text-slate-400">{passer.email}</div>
                    </td>
                    <td className="py-3 pr-3 text-slate-600">{passer.program_code}</td>
                    <td className="py-3 pr-3 text-slate-600">{passer.batch || "Not assigned"}</td>
                    <td className="py-3 pr-3 text-slate-600">{passer.status || "imported"}</td>
                    <td className="py-3 text-xs text-slate-500">{formatTimestamp(passer.imported_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PasserNameCorrection passers={passers} />
    </div>
  );
}
