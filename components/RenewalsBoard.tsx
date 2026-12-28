"use client";

import { useMemo, useRef, useState } from "react";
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

function createRenewalKey(passerId: string): string {
  const random = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `manual-renewal:${passerId}:${random}`;
}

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
  const [batchFilter, setBatchFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  const renewalKeys = useRef(new Map<string, string>());

  const batchOptions = useMemo(
    () => Array.from(new Set(rows.map((row) => row.passer.batch).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [rows],
  );
  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesQuery =
        !normalizedQuery ||
        [row.passer.full_name, row.passer.email, row.passer.program_code, row.passer.batch].some(
          (value) => value.toLowerCase().includes(normalizedQuery),
        );
      const matchesFilter = filter === "all" || row.status === filter;
      const matchesBatch = batchFilter === "all" || row.passer.batch === batchFilter;
      return matchesQuery && matchesFilter && matchesBatch;
    });
  }, [batchFilter, filter, query, rows]);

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

    let renewalKey = renewalKeys.current.get(row.passer.passer_id);
    if (!renewalKey) {
      renewalKey = createRenewalKey(row.passer.passer_id);
      renewalKeys.current.set(row.passer.passer_id, renewalKey);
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
            idempotencyKey: renewalKey,
          }),
        },
      );
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        membership?: Membership;
        duplicate?: boolean;
      };
      if (!response.ok) {
        throw new Error(data.error || "Renewal failed.");
      }
      if (!data.membership) throw new Error("Renewal failed.");
      renewalKeys.current.delete(row.passer.passer_id);
      setMessage(
        data.duplicate
          ? `${row.passer.full_name}'s renewal was already recorded; no duplicate extension was made.`
          : `${row.passer.full_name} renewed until ${formatMembershipDate(data.membership.valid_until)}.`,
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
          placeholder="Search name, email, program, or batch"
          className="w-full rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-teal-500"
        />
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="all">All statuses</option>
          <option value="expiring">Expiring soon</option>
          <option value="expired">Expired</option>
          <option value="active">Active</option>
          <option value="upcoming">Upcoming</option>
          <option value="none">No date</option>
        </select>
        <select
          aria-label="Filter by batch"
          value={batchFilter}
          onChange={(event) => setBatchFilter(event.target.value)}
          className="rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="all">All batches</option>
          {batchOptions.map((batch) => <option key={batch} value={batch}>{batch}</option>)}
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

      {filteredRows.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white p-8 text-center text-sm text-slate-400">
          No passers match this view.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredRows.map((row) => (
            <article key={row.passer.passer_id} className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words font-semibold text-slate-900">{row.passer.full_name}</h2>
                  <p className="mt-1 break-all text-xs text-slate-500">{row.passer.email}</p>
                </div>
                <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[row.status]}`}>
                  {statusLabels[row.status]}
                </span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-[10px] font-semibold uppercase text-slate-400">Program</dt>
                  <dd className="mt-1 font-medium text-slate-700">{row.passer.program_code}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-semibold uppercase text-slate-400">Valid until</dt>
                  <dd className="mt-1 font-medium text-slate-700">
                    {row.membership?.valid_until ? formatMembershipDate(row.membership.valid_until) : "Not set"}
                  </dd>
                  {row.daysRemaining !== null && (
                    <dd className="mt-1 text-xs text-slate-400">
                      {row.daysRemaining < 0 ? `${Math.abs(row.daysRemaining)} days overdue` : `${row.daysRemaining} days left`}
                    </dd>
                  )}
                </div>
                <div className="col-span-2">
                  <dt className="text-[10px] font-semibold uppercase text-slate-400">After renewal</dt>
                  <dd className="mt-1 font-medium text-slate-700">{formatMembershipDate(row.previewValidUntil)}</dd>
                </div>
              </dl>
              <form onSubmit={(event) => renew(event, row)} className="mt-4">
                <Honeypot />
                <button
                  type="submit"
                  disabled={busyId === row.passer.passer_id}
                  className="btn-primary w-full rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-50 sm:w-auto"
                >
                  {busyId === row.passer.passer_id
                    ? "Saving..."
                    : row.membership
                      ? "Renew membership"
                      : "Set validity"}
                </button>
              </form>
            </article>
          ))}
        </div>
      )}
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
      <div className="text-xl font-semibold">{value}</div>
      <div className="text-xs font-medium">{label}</div>
    </div>
  );
}
