"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Passer, StudentPage } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export type PageBoardRow = {
  passer: Passer;
  page: StudentPage | null;
};

type DeleteTarget = {
  row: PageBoardRow;
  markFailed: boolean;
};

export default function StudentPagesBoard({ rows }: { rows: PageBoardRow[] }) {
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [confirmationText, setConfirmationText] = useState("");
  const [reason, setReason] = useState("");
  const router = useRouter();

  const filteredRows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return rows;
    return rows.filter(({ passer, page }) =>
      [passer.full_name, passer.email, passer.program_code, page?.title || ""].some(
        (value) => value.toLowerCase().includes(normalized),
      ),
    );
  }, [query, rows]);

  const counts = useMemo(
    () => ({
      pages: rows.filter((row) => row.page).length,
      published: rows.filter((row) => row.page?.status === "published").length,
      drafts: rows.filter((row) => row.page?.status === "draft").length,
    }),
    [rows],
  );

  async function togglePublish(event: React.FormEvent<HTMLFormElement>, row: PageBoardRow) {
    event.preventDefault();
    if (!row.page) return;
    setBusyId(row.page.page_id);
    setMessage("");
    setError("");
    const website = String(new FormData(event.currentTarget).get("website") || "");
    try {
      const response = await apiFetch(`/api/admin/pages/${row.page.page_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: row.page.status === "published" ? "draft" : "published",
          website,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not update publish status.");
      setMessage(
        row.page.status === "published"
          ? `${row.passer.full_name}'s page was unpublished.`
          : `${row.passer.full_name}'s page is now published.`,
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update publish status.");
    } finally {
      setBusyId(null);
    }
  }

  function openDelete(row: PageBoardRow, markFailed: boolean) {
    if (!row.page) return;
    setDeleteTarget({ row, markFailed });
    setConfirmationText("");
    setReason(markFailed ? "Failed examinee" : "");
    setError("");
  }

  async function confirmDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = deleteTarget;
    if (!target?.row.page) return;
    if (confirmationText !== "DELETE") {
      setError('Type DELETE exactly to confirm.');
      return;
    }
    const page = target.row.page;
    setBusyId(page.page_id);
    setError("");
    const website = String(new FormData(event.currentTarget).get("website") || "");
    try {
      const response = await apiFetch(`/api/admin/pages/${page.page_id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmDelete: true,
          confirmationText,
          markFailed: target.markFailed,
          reason,
          website,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not delete page.");
      setMessage(
        target.markFailed
          ? `${target.row.passer.full_name} was marked failed and the page was deleted.`
          : `${target.row.passer.full_name}'s page was deleted.`,
      );
      setDeleteTarget(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete page.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-3">
        <Summary label="Pages" value={counts.pages} />
        <Summary label="Published" value={counts.published} />
        <Summary label="Drafts" value={counts.drafts} />
      </div>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search passer, email, program, or page title"
        className="w-full rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
      />

      {message && <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
      {error && !deleteTarget && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}

      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full min-w-[1050px] text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="p-3 font-medium">Passer</th>
              <th className="p-3 font-medium">Page</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Exam</th>
              <th className="p-3 font-medium">Public URL</th>
              <th className="p-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-slate-400">No passers found.</td></tr>
            )}
            {filteredRows.map((row) => {
              const { passer, page } = row;
              return (
                <tr key={passer.passer_id} className="border-t align-top">
                  <td className="p-3">
                    <div className="font-medium">{passer.full_name}</div>
                    <div className="text-xs text-slate-500">{passer.email} · {passer.program_code}</div>
                  </td>
                  <td className="p-3">{page?.title || "No page yet"}</td>
                  <td className="p-3">
                    <span className={`inline-block rounded-full px-2 py-1 text-xs font-medium ${page?.status === "published" ? "bg-green-100 text-green-800" : page?.status === "draft" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>
                      {page?.status || "none"}
                    </span>
                  </td>
                  <td className="p-3 capitalize text-slate-600">{page?.exam_status.replace("_", " ") || "—"}</td>
                  <td className="p-3">
                    {page?.status === "published" ? (
                      <Link href={`/p/${passer.qr_token}`} target="_blank" className="text-sky-700 underline">
                        Open profile
                      </Link>
                    ) : (
                      <span className="text-slate-400">Not public</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {page ? (
                        <>
                          <Link href={`/admin/pages/${page.page_id}/edit`} className="text-sky-700 underline">Edit</Link>
                          <Link href={`/admin/pages/${page.page_id}/preview`} className="text-sky-700 underline">Preview</Link>
                          <form onSubmit={(event) => togglePublish(event, row)}>
                            <Honeypot />
                            <button type="submit" disabled={busyId === page.page_id} className="text-xs font-medium text-slate-700 underline disabled:opacity-50">
                              {page.status === "published" ? "Unpublish" : "Publish"}
                            </button>
                          </form>
                          <button type="button" onClick={() => openDelete(row, false)} className="text-xs font-medium text-red-700 underline">Delete</button>
                          <button type="button" onClick={() => openDelete(row, true)} className="text-xs font-medium text-red-700 underline">Fail & delete</button>
                        </>
                      ) : (
                        <Link href={`/admin/pages/new?passerId=${encodeURIComponent(passer.passer_id)}`} className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-medium text-white">
                          Create page
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {deleteTarget?.row.page && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-xl font-bold text-slate-900">
              {deleteTarget.markFailed ? "Mark failed & delete page" : "Delete student page"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {deleteTarget.row.passer.full_name} · {deleteTarget.row.page.title}
            </p>
            <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              This hides the page publicly. The passer and membership records are not deleted.
            </p>
            <form onSubmit={confirmDelete} className="mt-4 space-y-4">
              <Honeypot />
              <label className="block text-sm font-medium text-slate-700">
                Type DELETE to confirm
                <input
                  value={confirmationText}
                  onChange={(event) => setConfirmationText(event.target.value)}
                  className="mt-1 w-full rounded-lg border px-3 py-2 font-mono outline-none focus:ring-2 focus:ring-red-500"
                  autoComplete="off"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Reason (optional)
                <textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  className="mt-1 w-full rounded-lg border px-3 py-2 outline-none focus:ring-2 focus:ring-red-500"
                />
              </label>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
                <button type="submit" disabled={busyId === deleteTarget.row.page.page_id} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
                  {busyId === deleteTarget.row.page.page_id ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs font-medium text-slate-500">{label}</div>
    </div>
  );
}
