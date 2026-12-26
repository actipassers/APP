"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  PublicMembership,
  PublicPasser,
  PublicProgram,
  PublicStudentPage,
} from "@/lib/public-profile";
import {
  formatMembershipDate,
  getMembershipInfo,
} from "@/lib/membership";
import { apiFetch } from "@/lib/client-api";
import Honeypot from "./Honeypot";

type Props = {
  passer: PublicPasser;
  program?: PublicProgram;
  membership: PublicMembership | null;
  page: PublicStudentPage | null;
  qr: string;
  profileUrl: string;
  preview?: boolean;
  membershipProtected?: boolean;
  membershipUnlocked?: boolean;
};

export default function StudentProfileView({
  passer,
  program,
  membership,
  page,
  qr,
  profileUrl,
  preview = false,
  membershipProtected = false,
  membershipUnlocked = false,
}: Props) {
  const [tab, setTab] = useState<"profile" | "membership">("profile");
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const router = useRouter();
  const color = program?.theme_color || "#0E7490";
  const membershipInfo = getMembershipInfo(membership);
  const membershipLocked = membershipProtected && !membershipUnlocked;
  const customPage = page && (preview || page.status === "published") ? page : null;

  async function unlock(event: React.FormEvent<HTMLFormElement>) {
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
            className="mt-1 w-full rounded-lg border px-4 py-2 outline-none focus:ring-2 focus:ring-sky-500"
          />
        </label>
        {passwordError && (
          <p role="alert" className="text-sm text-red-700">{passwordError}</p>
        )}
        <button
          type="submit"
          disabled={passwordBusy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {passwordBusy ? "Checking..." : "Unlock membership information"}
        </button>
      </form>
    </div>
  );

  return (
    <main className="min-h-screen bg-slate-50 p-6">
      {preview && (
        <div className="mx-auto mb-4 max-w-2xl rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {page?.status === "draft"
            ? "Preview only — this draft is not public."
            : "Preview — this page is currently published."}
        </div>
      )}
      <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border bg-white shadow">
        <div className="px-6 py-5 text-white" style={{ background: color }}>
          <div className="text-xs uppercase tracking-wide opacity-80">
            {customPage ? "Student Portal" : "Certified Passer"}
          </div>
          <div className="mt-1 text-lg font-semibold">
            {program?.heading_label || program?.display_name || passer.program_code}
          </div>
          {program && (
            <div className="mt-1 text-sm opacity-90">
              {program.display_name} · {program.code}
            </div>
          )}
        </div>

        <div className="p-6">
          {customPage?.photo_url && (
            <div className="mb-4 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={customPage.photo_url}
                alt={`Photo of ${passer.full_name}`}
                className="mx-auto h-32 w-32 rounded-full border-4 border-slate-100 object-cover"
              />
            </div>
          )}

          <div className="text-center">
            <h1 className="text-2xl font-bold">{passer.full_name}</h1>
            <p className="mt-1 text-sm text-slate-500">{passer.email}</p>
            {customPage?.title && customPage.title !== `${passer.full_name} · ${passer.program_code}` && (
              <p className="mt-1 text-sm font-medium text-slate-600">{customPage.title}</p>
            )}
            <div
              className="mt-3 inline-block rounded-full px-3 py-1 text-sm font-medium capitalize"
              style={{ background: `${color}1a`, color }}
            >
              {membershipLocked
                ? "Membership information protected"
                : membershipInfo.isActive
                  ? "Verified member"
                  : passer.status === "member"
                    ? "Membership expired"
                    : passer.status || "No membership date"}
            </div>
            {customPage?.lms_url && (
              <div className="mt-4">
                <a
                  href={customPage.lms_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
                >
                  Open LMS ↗
                </a>
              </div>
            )}
          </div>

          {customPage ? (
            <div className="mt-6">
              <div className="flex border-b">
                <button
                  type="button"
                  onClick={() => setTab("profile")}
                  className={`flex-1 px-4 py-3 text-sm font-medium ${tab === "profile" ? "border-b-2 border-slate-900 text-slate-900" : "text-slate-400"}`}
                >
                  Member Profile
                </button>
                <button
                  type="button"
                  onClick={() => setTab("membership")}
                  className={`flex-1 px-4 py-3 text-sm font-medium ${tab === "membership" ? "border-b-2 border-slate-900 text-slate-900" : "text-slate-400"}`}
                >
                  Membership Information
                </button>
              </div>

              {tab === "profile" ? (
                <div className="pt-5">
                  <div className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                    {customPage.profile_content || "No additional profile details."}
                  </div>
                  {qr && (
                    <div className="mt-6 text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qr}
                        alt={`QR code for ${passer.full_name}`}
                        className="mx-auto h-36 w-36"
                      />
                      <p className="mt-2 text-xs text-slate-400">Scan to verify this profile</p>
                      <a
                        href={qr}
                        download={`passer-${passer.passer_id}-qr.png`}
                        className="mt-4 inline-block rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
                      >
                        Download QR code
                      </a>
                    </div>
                  )}
                </div>
              ) : membershipLocked ? (
                <div className="pt-5">{passwordGate}</div>
              ) : (
                <div className="pt-5">
                  {customPage.membership_content && (
                    <div className="mb-5 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                      {customPage.membership_content}
                    </div>
                  )}
                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">MEMBERSHIP STATUS</dt>
                      <dd className="text-right font-medium text-slate-800">{membershipInfo.label}</dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">SINCE</dt>
                      <dd className="text-right text-slate-800">
                        {membership ? formatMembershipDate(membership.valid_from) : "Not set"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">VALID UNTIL</dt>
                      <dd className="text-right text-slate-800">
                        {membership ? formatMembershipDate(membership.valid_until) : "Not set"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 py-3">
                      <dt className="font-semibold text-slate-500">EXAM RESULT</dt>
                      <dd className="text-right capitalize text-slate-800">
                        {customPage.exam_status.replace("_", " ")}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-6 text-center">
              {membershipLocked ? (
                <div className="mb-5 text-left">{passwordGate}</div>
              ) : membership ? (
                <div className="mb-5 text-sm text-slate-600">
                  <div className="font-medium">{membershipInfo.label}</div>
                  <div className="mt-1">
                    Valid until {formatMembershipDate(membership.valid_until)}
                  </div>
                </div>
              ) : null}
              {qr && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={qr}
                    alt={`QR code for ${passer.full_name}`}
                    className="mx-auto h-40 w-40"
                  />
                  <p className="mt-2 text-xs text-slate-400">Scan to verify this profile</p>
                  <a
                    href={qr}
                    download={`passer-${passer.passer_id}-qr.png`}
                    className="mt-5 inline-block rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
                  >
                    Download QR code
                  </a>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-slate-400">{profileUrl}</p>
    </main>
  );
}
