"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Membership, Passer } from "@/lib/types";
import {
  DEFAULT_RENEWAL_MONTHS,
  formatMembershipDate,
  type MembershipState,
} from "@/lib/membership";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export type RenewalBoardRow = {
  passer: Passer;
  membership: Membership | null;
  status: MembershipState;
  daysRemaining: number | null;
  previewValidUntil: string;
};

const statusLabels: Record<MembershipState, string> = {
  none: "No date",
  upcoming: "Upcoming",
  active: "Active",
  expiring: "Expiring soon",
  expired: "Expired",
};

const statusStyles: Record<MembershipState, string> = {
  none: "bg-slate-100 text-slate-600",
  upcoming: "bg-blue-100 text-blue-800",
  active: "bg-green-100 text-green-800",
  expiring: "bg-amber-100 text-amber-800",
  expired: "bg-red-100 text-red-800",
};

export default function RenewalsBoard({ rows }: { rows: RenewalBoardRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesQuery =
        !normalizedQuery ||
        [row.passer.full_name, row.passer.email, row.passer.program_code].some(
          (value) => value.toLowerCase().includes(normalizedQuery),
        );
      const matchesFilter = filter === "all" || row.status === filter;
      return matchesQuery && matchesFilter;
    });
  }, [filter, query, rows]);

  const counts = useMemo(
    () => ({
      needsRenewal: rows.filter((row) =>
        ["none", "expiring", "expired"].includes(row.status),
      ).length,
      active: rows.filter((row) =>
        ["active", "expiring"].includes(row.status),
      ).length,
      expired: rows.filter((row) => row.status === "expired").length,
      total: rows.length,
    }),
    [rows],
  );

  async function renew(
    event: React.FormEvent<HTMLFormElement>,
    row: RenewalBoardRow,
  ) {
    event.preventDefault();
    setMessage("");
    setError("");
    const formData = new FormData(event.currentTarget);
    const website = String(formData.get("website") || "");
    if (website.trim()) {
      setError("Invalid request.");
      return;
    }

    const oldDate = row.membership?.valid_until
      ? formatMembershipDate(row.membership.valid_until)
      : "not set";
    const newDate = formatMembershipDate(row.previewValidUntil);
    if (
      !window.confirm(
        `Renew ${row.passer.full_name}?\n\nCurrent expiry: ${oldDate}\nNew expiry: ${newDate}`,
      )
    ) {
      return;
    }

    setBusyId(row.passer.passer_id);
    try {
      const response = await apiFetch(
        `/api/admin/renewals/${encodeURIComponent(row.passer.passer_id)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            website,
            periodMonths:
              row.membership?.renewal_period_months || DEFAULT_RENEWAL_MONTHS,
          }),
        },
      );
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        membership?: Membership;
      };
      if (!response.ok) {
        throw new Error(data.error || "Renewal failed.");
      }
      if (!data.membership) throw new Error("Renewal failed.");
      setMessage(
        `${row.passer.full_name} renewed until ${formatMembershipDate(data.membership.valid_until)}.`,
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Renewal failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryCard label="Needs renewal" value={counts.needsRenewal} tone="amber" />
        <SummaryCard label="Active" value={counts.active} tone="green" />
        <SummaryCard label="Expired" value={counts.expired} tone="red" />
        <SummaryCard label="Total passers" value={counts.total} tone="slate" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, email, or program"
          className="w-full rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        />
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        >
          <option value="all">All statuses</option>
          <option value="expiring">Expiring soon</option>
          <option value="expired">Expired</option>
          <option value="active">Active</option>
          <option value="upcoming">Upcoming</option>
          <option value="none">No date</option>
        </select>
      </div>

      {message && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full min-w-[850px] text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-3 font-medium">Passer</th>
              <th className="p-3 font-medium">Program</th>
              <th className="p-3 font-medium">Valid until</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">After renewal</th>
              <th className="p-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">
                  No passers match this view.
                </td>
              </tr>
            )}
            {filteredRows.map((row) => (
              <tr key={row.passer.passer_id} className="border-t align-top">
                <td className="p-3">
                  <div className="font-medium">{row.passer.full_name}</div>
                  <div className="text-xs text-slate-500">{row.passer.email}</div>
                </td>
                <td className="p-3">{row.passer.program_code}</td>
                <td className="p-3">
                  {row.membership?.valid_until
                    ? formatMembershipDate(row.membership.valid_until)
                    : "Not set"}
                  {row.daysRemaining !== null && (
                    <div className="mt-1 text-xs text-slate-400">
                      {row.daysRemaining < 0
                        ? `${Math.abs(row.daysRemaining)} days overdue`
                        : `${row.daysRemaining} days left`}
                    </div>
                  )}
                </td>
                <td className="p-3">
                  <span
                    className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${statusStyles[row.status]}`}
                  >
                    {statusLabels[row.status]}
                  </span>
                </td>
                <td className="p-3">{formatMembershipDate(row.previewValidUntil)}</td>
                <td className="p-3">
                  <form onSubmit={(event) => renew(event, row)}>
                    <Honeypot />
                    <button
                      type="submit"
                      disabled={busyId === row.passer.passer_id}
                      className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {busyId === row.passer.passer_id
                        ? "Saving..."
                        : row.membership
                          ? "Renew"
                          : "Set validity"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "amber" | "green" | "red" | "slate";
}) {
  const styles = {
    amber: "bg-amber-50 text-amber-800",
    green: "bg-green-50 text-green-800",
    red: "bg-red-50 text-red-800",
    slate: "bg-slate-100 text-slate-700",
  };
  return (
    <div className={`rounded-xl p-4 ${styles[tone]}`}>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs font-medium">{label}</div>
    </div>
  );
}
