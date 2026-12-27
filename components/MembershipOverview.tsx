import Link from "next/link";
import type { MembershipOverviewData } from "@/lib/membership-overview";

export default function MembershipOverview({
  data,
}: {
  data: MembershipOverviewData;
}) {
  const cards = [
    {
      key: "pending",
      label: "Pending applications",
      value: data.pendingApplications,
      note: "Awaiting proof or admin review",
    },
    {
      key: "passers",
      label: "Total passers",
      value: data.totalPassers,
      note: "All student records",
    },
    {
      key: "active",
      label: "Active members",
      value: data.activeMembers,
      note: "Includes expiring soon",
    },
    {
      key: "expiring",
      label: "Expiring soon",
      value: data.expiringMembers,
      note: "Within 30 days",
    },
    {
      key: "expired",
      label: "Expired members",
      value: data.expiredMembers,
      note: "Renewal needed",
    },
  ];

  return (
    <section className="space-y-4" aria-labelledby="membership-overview-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
            Membership overview
          </p>
          <h2 id="membership-overview-heading" className="mt-1 text-lg font-bold text-slate-900">
            Membership at a glance
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Application workload and membership validity, using Asia/Manila dates.
          </p>
        </div>
        <Link
          href="/admin/renewals"
          className="rounded-xl px-3 py-2 text-sm font-medium text-teal-700 transition hover:bg-teal-50 hover:text-teal-800"
        >
          Manage renewals ↗
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {cards.map((card) => (
          <div
            key={card.key}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{card.value}</p>
            <p className="mt-1 text-[11px] leading-4 text-slate-400">{card.note}</p>
          </div>
        ))}
      </div>

      <section
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
        aria-labelledby="active-members-breakdown-heading"
      >
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="active-members-breakdown-heading" className="text-lg font-bold text-slate-900">
              Active members by program &amp; batch
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Active includes expiring soon. Use the batch rows to check each program group.
            </p>
          </div>
          <span className="text-xs text-slate-400">Per program and per batch</span>
        </div>

        {data.groups.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
            <p className="text-sm font-semibold text-slate-700">No passer records yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Import passers to see active members grouped by program and batch.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {data.groups.map((group) => (
              <section
                key={group.code}
                className="border-t border-slate-100 pt-5 first:border-t-0 first:pt-0"
                aria-label={`${group.name} members by batch`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-800">{group.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {group.code} · {group.total} total {group.total === 1 ? "passer" : "passers"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      group.active > 0
                        ? "bg-teal-50 text-teal-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {group.active} active
                  </span>
                </div>
                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[560px] text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th scope="col" className="px-3 py-2.5 font-medium">Batch</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Active</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Expiring soon</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Expired</th>
                        <th scope="col" className="px-3 py-2.5 font-medium">Total passers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {group.batches.map((batch) => (
                        <tr key={batch.batch}>
                          <th scope="row" className="px-3 py-3 font-medium text-slate-700">
                            {batch.batch}
                          </th>
                          <td className="px-3 py-3 text-slate-700">{batch.active}</td>
                          <td className="px-3 py-3 text-slate-600">{batch.expiring}</td>
                          <td className="px-3 py-3 text-slate-600">{batch.expired}</td>
                          <td className="px-3 py-3 text-slate-700">{batch.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
