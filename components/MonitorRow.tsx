"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Application, Payment } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";

type MonitorRowData = Application & {
  pay?: Payment;
  full_name: string;
  qr_token: string;
};

export default function MonitorRow({ row }: { row: MonitorRowData }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const router = useRouter();

  async function act(id: string, status: "approved" | "rejected") {
    if (status === "rejected" && !note.trim()) {
      setError("Add a short reason so the student knows what to fix.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(`/api/applications/${encodeURIComponent(row.application_id)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: status,
          scope: status === "approved" ? "combined" : "proof",
          note,
          paymentId: id,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Could not update status.");
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  const payment = row.pay;
  const batch = row.batch || payment?.batch || "";

  return (
    <tr className="border-t align-top">
      <td className="p-3">
        <div className="font-medium">{row.full_name}</div>
        <div className="text-xs text-slate-500">{row.email}</div>
      </td>
      <td className="p-3">
        {row.program_code}
        {batch ? <span className="text-xs text-slate-500"> · {batch}</span> : null}
      </td>
      <td className="p-3">
        <Status status={row.status} />
      </td>
      <td className="p-3">
        {payment ? <Status status={payment.status} /> : <span className="text-xs text-slate-400">none</span>}
      </td>
      <td className="p-3">
        <div className="flex flex-col gap-2">
          {payment?.drive_file_id ? (
            <a
              href={`/api/documents/${encodeURIComponent(payment.payment_id)}`}
              target="_blank"
              rel="noreferrer"
              className="text-teal-700 underline text-xs"
            >
              View proof ↗
            </a>
          ) : (
            <span className="text-xs text-slate-400">No proof</span>
          )}
          {row.qr_token && (
            <Link href={`/p/${row.qr_token}`} className="text-teal-700 underline text-xs">
              View QR profile
            </Link>
          )}
        </div>
      </td>
      <td className="p-3">
        {payment && payment.status === "pending" ? (
          <div className="flex flex-col gap-2 items-start">
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="Review note (required for rejection)"
              className="w-full min-w-52 rounded-lg border px-3 py-2 text-xs font-normal outline-none focus:ring-2 focus:ring-teal-500"
            />
            <div className="flex gap-3">
              <button
                disabled={busy}
                onClick={() => act(payment.payment_id, "approved")}
                className="btn-primary rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                Approve
              </button>
              <button
                disabled={busy}
                onClick={() => act(payment.payment_id, "rejected")}
                className="text-red-700 text-xs font-medium disabled:opacity-50"
              >
                Reject
              </button>
            </div>
            {error && <span className="text-xs text-red-700">{error}</span>}
          </div>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        )}
      </td>
    </tr>
  );
}

function Status({ status }: { status: string }) {
  const value = status.toLowerCase();
  const style = value.includes("approved") || value.includes("member")
    ? "bg-green-100 text-green-800"
    : value.includes("reject")
      ? "bg-red-100 text-red-800"
      : "bg-amber-100 text-amber-800";
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs capitalize ${style}`}>
      {status}
    </span>
  );
}
