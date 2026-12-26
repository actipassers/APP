"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ExamStatus, Passer, StudentPage, StudentPageStatus } from "@/lib/types";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

export default function StudentPageForm({
  passers,
  page,
  defaultPasserId = "",
  hasPassword = false,
}: {
  passers: Passer[];
  page?: StudentPage;
  defaultPasserId?: string;
  hasPassword?: boolean;
}) {
  const [passerId, setPasserId] = useState(page?.passer_id || defaultPasserId);
  const [title, setTitle] = useState(page?.title || "");
  const [photoUrl, setPhotoUrl] = useState(page?.photo_url || "");
  const [lmsUrl, setLmsUrl] = useState(page?.lms_url || "");
  const [profileContent, setProfileContent] = useState(page?.profile_content || "");
  const [membershipContent, setMembershipContent] = useState(page?.membership_content || "");
  const [examStatus, setExamStatus] = useState<ExamStatus>(page?.exam_status || "not_set");
  const [status, setStatus] = useState<StudentPageStatus>(
    page?.status === "published" ? "published" : "draft",
  );
  const [password, setPassword] = useState("");
  const [removePassword, setRemovePassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const website = String(new FormData(event.currentTarget).get("website") || "");
    try {
      const response = await apiFetch(
        page ? `/api/admin/pages/${page.page_id}` : "/api/admin/pages",
        {
          method: page ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            passer_id: passerId,
            title,
            photo_url: photoUrl,
            lms_url: lmsUrl,
            profile_content: profileContent,
            membership_content: membershipContent,
            exam_status: examStatus,
            status: page ? status : "draft",
            membership_password: password || undefined,
            remove_password: removePassword,
            website,
          }),
        },
      );
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save page.");
      router.push("/admin/pages");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save page.");
    } finally {
      setBusy(false);
    }
  }

  const selectedPasser = passers.find((passer) => passer.passer_id === passerId);

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-5">
      <Honeypot />
      <div>
        <label className="block text-sm font-medium text-slate-700">Passer</label>
        {page ? (
          <p className="mt-1 rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700">
            {selectedPasser?.full_name || page.passer_id} · {selectedPasser?.email || ""}
          </p>
        ) : (
          <select
            value={passerId}
            onChange={(event) => setPasserId(event.target.value)}
            required
            className="mt-1 w-full rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="">Select a passer</option>
            {passers.map((passer) => (
              <option key={passer.passer_id} value={passer.passer_id}>
                {passer.full_name} · {passer.email} · {passer.program_code}
              </option>
            ))}
          </select>
        )}
      </div>

      <label className="block text-sm font-medium text-slate-700">
        Page title
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Defaults to passer name and program"
          className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        />
      </label>

      <label className="block text-sm font-medium text-slate-700">
        Photo URL
        <input
          value={photoUrl}
          onChange={(event) => setPhotoUrl(event.target.value)}
          placeholder="https://drive.google.com/... or https://..."
          className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        />
        <span className="mt-1 block text-xs font-normal text-slate-400">
          Use a publicly readable Drive image URL. Leave blank for no photo.
        </span>
      </label>

      <label className="block text-sm font-medium text-slate-700">
        LMS URL
        <input
          value={lmsUrl}
          onChange={(event) => setLmsUrl(event.target.value)}
          placeholder="https://lms.example.com/..."
          className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        />
      </label>

      <label className="block text-sm font-medium text-slate-700">
        Member Profile content
        <textarea
          value={profileContent}
          onChange={(event) => setProfileContent(event.target.value)}
          rows={5}
          maxLength={10000}
          className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        />
      </label>

      <label className="block text-sm font-medium text-slate-700">
        Membership Information content
        <textarea
          value={membershipContent}
          onChange={(event) => setMembershipContent(event.target.value)}
          rows={5}
          maxLength={10000}
          className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        />
      </label>

      <div className="rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-semibold text-slate-800">
          Membership Information password <span className="font-normal text-slate-500">(optional)</span>
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          {!page
            ? "Set a password now to protect this page’s Membership Information."
            : hasPassword
              ? "Password protection is currently enabled."
              : "No password protection is currently enabled."}
        </p>
        {page && hasPassword && (
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={removePassword}
              onChange={(event) => setRemovePassword(event.target.checked)}
            />
            Remove password protection
          </label>
        )}
        {!removePassword && (
          <label className="mt-3 block text-sm font-medium text-slate-700">
            {page && hasPassword ? "Set or change password" : "Set a password"}
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={page && hasPassword ? "Leave blank to keep current password" : "8–200 characters"}
              autoComplete="new-password"
              minLength={8}
              maxLength={200}
              className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
            />
          </label>
        )}
        <p className="mt-2 text-xs text-slate-400">
          The password is hashed server-side and is never stored as plain text.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          Exam result
          <select
            value={examStatus}
            onChange={(event) => setExamStatus(event.target.value as ExamStatus)}
            className="mt-1 w-full rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="not_set">Not set</option>
            <option value="passed">Passed</option>
            <option value="failed">Failed</option>
          </select>
        </label>
        {page && (
          <label className="block text-sm font-medium text-slate-700">
            Page status
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as StudentPageStatus)}
              className="mt-1 w-full rounded-lg border bg-white px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>
        )}
      </div>

      {!page && (
        <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-600">
          New pages start as drafts. Save, preview, then publish when ready.
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || (!page && !passerId)} className="rounded-lg bg-sky-700 px-5 py-2 font-medium text-white disabled:opacity-50">
          {busy ? "Saving..." : page ? "Save changes" : "Create draft"}
        </button>
        <Link href="/admin/pages" className="rounded-lg border px-5 py-2 text-sm font-medium">Cancel</Link>
        {page && (
          <Link href={`/admin/pages/${page.page_id}/preview`} className="text-sm font-medium text-sky-700 underline">
            Preview page
          </Link>
        )}
      </div>
    </form>
  );
}
