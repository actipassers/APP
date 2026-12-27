"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type {
  PublicMembership,
  QrMembershipSummary,
  QrProfilePage,
  QrProfilePasser,
} from "@/lib/public-profile";
import {
  formatMembershipDate,
  getMembershipInfo,
} from "@/lib/membership";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

type Props = {
  passer: QrProfilePasser;
  programColor?: string;
  membership: PublicMembership | null;
  /** Public validity dates only; email and internal membership fields are omitted. */
  membershipSummary: QrMembershipSummary | null;
  page: QrProfilePage | null;
  membershipProtected?: boolean;
  membershipUnlocked?: boolean;
};

function getInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return initials || "A";
}

/**
 * The public QR destination intentionally shows a small, predictable set of
 * fields. Full membership details remain behind the existing server-side
 * password gate when a published Student Page has one configured.
 */
export default function QrProfileView({
  passer,
  programColor,
  membership,
  membershipSummary,
  page,
  membershipProtected = false,
  membershipUnlocked = false,
}: Props) {
  const [tab, setTab] = useState<"profile" | "membership">("profile");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const router = useRouter();
  const color = programColor || "#0E7490";
  // The summary keeps validity/status visible on the QR destination even when
  // additional page membership content is password protected.
  const publicMembership = membership || membershipSummary;
  const membershipInfo = getMembershipInfo(publicMembership);
  const statusLabel = membershipInfo.state === "active"
    ? "In Good Standing"
    : membershipInfo.label;
  const membershipLocked = membershipProtected && !membershipUnlocked;
  const since = publicMembership?.valid_from || "";
  const validUntil = publicMembership?.valid_until || "";

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordBusy(true);
    setPasswordError("");
    const website = String(new FormData(event.currentTarget).get("website") || "");
    try {
      const response = await apiFetch(
        `/api/public/pages/${encodeURIComponent(passer.qr_token)}/unlock`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password, website }),
        },
      );
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Incorrect password.");
      setPassword("");
      router.refresh();
    } catch (cause) {
      setPasswordError(cause instanceof Error ? cause.message : "Incorrect password.");
    } finally {
      setPasswordBusy(false);
    }
  }

  const passwordGate = (
    <div>
      <p className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">
        Membership Information is password protected.
      </p>
      <form onSubmit={unlock} className="mt-4 space-y-3">
        <Honeypot />
        <label className="block text-sm font-medium text-slate-700">
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            autoComplete="current-password"
            className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-teal-600"
          />
        </label>
        {passwordError && (
          <p role="alert" className="text-sm text-red-700">{passwordError}</p>
        )}
        <button
          type="submit"
          disabled={passwordBusy}
          className="btn-primary rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {passwordBusy ? "Checking..." : "Unlock membership information"}
        </button>
      </form>
    </div>
  );

  return (
    <main className="student-portal min-h-screen px-4 py-6 sm:p-6">
      <div className="mx-auto w-full max-w-xl overflow-hidden rounded-2xl border bg-white shadow">
        <header className="brand-dark px-6 py-8 text-center text-white" style={{ borderTop: `4px solid ${color}` }}>
          {page?.photo_url ? (
            <div className="mx-auto mb-5 h-32 w-32">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.photo_url}
                alt={`Photo of ${passer.full_name}`}
                className="h-32 w-32 rounded-full border-4 border-white/70 object-cover"
              />
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="mx-auto mb-5 grid h-32 w-32 place-items-center rounded-full border-4 border-white/70 bg-white/15 text-3xl font-bold"
            >
              {getInitials(passer.full_name)}
            </div>
          )}
          <h1 className="text-2xl font-bold tracking-[-0.02em] sm:text-3xl">
            {passer.full_name}
          </h1>
          <p className="mt-2 text-sm font-semibold uppercase tracking-[0.18em] text-white/85">
            {passer.program_code}
          </p>
        </header>

        <div className="p-6">
          <dl className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 text-left sm:grid-cols-3">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Membership status
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-800">
                {statusLabel}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Since
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-800">
                {since ? formatMembershipDate(since) : "Not set"}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Valid until
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-800">
                {validUntil ? formatMembershipDate(validUntil) : "Not set"}
              </dd>
            </div>
          </dl>

          <div
            role="tablist"
            aria-label="Passer profile sections"
            className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
          >
            <button
              id="qr-profile-tab"
              type="button"
              role="tab"
              aria-selected={tab === "profile"}
              aria-controls="qr-profile-panel"
              onClick={() => setTab("profile")}
              className={`rounded-lg px-3 py-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                tab === "profile"
                  ? "bg-white text-teal-800 shadow-sm"
                  : "text-slate-500 hover:text-teal-800"
              }`}
            >
              Member Profile
            </button>
            <button
              id="qr-membership-tab"
              type="button"
              role="tab"
              aria-selected={tab === "membership"}
              aria-controls="qr-membership-panel"
              onClick={() => setTab("membership")}
              className={`rounded-lg px-3 py-3 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                tab === "membership"
                  ? "bg-white text-teal-800 shadow-sm"
                  : "text-slate-500 hover:text-teal-800"
              }`}
            >
              Membership Information
            </button>
          </div>

          {tab === "profile" ? (
            <div
              id="qr-profile-panel"
              role="tabpanel"
              aria-labelledby="qr-profile-tab"
              className="pt-5"
            >
              <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {page?.profile_content || "No additional profile details."}
              </p>
            </div>
          ) : (
            <div
              id="qr-membership-panel"
              role="tabpanel"
              aria-labelledby="qr-membership-tab"
              className="pt-5"
            >
              {membershipLocked ? (
                passwordGate
              ) : !publicMembership && !page ? (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                  No membership information available.
                </p>
              ) : (
                <div>
                  {page?.membership_content && (
                    <div className="mb-5 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                      {page.membership_content}
                    </div>
                  )}
                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">MEMBERSHIP STATUS</dt>
                      <dd className="text-right font-medium text-slate-800">
                        {statusLabel}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">SINCE</dt>
                      <dd className="text-right text-slate-800">
                        {since ? formatMembershipDate(since) : "Not set"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">VALID UNTIL</dt>
                      <dd className="text-right text-slate-800">
                        {validUntil ? formatMembershipDate(validUntil) : "Not set"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">EXAM RESULT</dt>
                      <dd className="text-right capitalize text-slate-800">
                        {(page?.exam_status || "not_set").replace("_", " ")}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
