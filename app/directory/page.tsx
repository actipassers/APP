import Link from "next/link";
import Brand from "@/components/Brand";
import GoogleSetupNotice from "@/components/GoogleSetupNotice";
import { getPrograms, listPassers, listMemberships } from "@/lib/google/sheets";
import {
  findMembershipForPasser,
  formatMembershipDate,
  getMembershipInfo,
} from "@/lib/membership";
import { toPublicMembership } from "@/lib/public-profile";
import type { Membership, Passer, Program } from "@/lib/types";

export const dynamic = "force-dynamic";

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

export default async function Directory() {
  let passers: Passer[] = [];
  let programs: Program[] = [];
  let memberships: Membership[] = [];
  try {
    [passers, programs, memberships] = await Promise.all([
      listPassers(),
      getPrograms(),
      listMemberships(),
    ]);
  } catch {
    return <GoogleSetupNotice title="The passers directory is not connected yet" />;
  }

  const programsWithPassers = programs.filter((program) =>
    passers.some((member) => member.program_code === program.code),
  ).length;

  return (
    <main className="min-h-screen bg-[#f6faf9] text-slate-800">
      <div className="mx-auto max-w-7xl px-6 py-6 sm:px-8 lg:px-10">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-5">
          <Brand />
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-white hover:text-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <span aria-hidden="true">←</span>
            Back to home
          </Link>
        </header>

        <section className="relative mt-8 overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-[#eaf7f3] via-white to-white p-6 shadow-sm sm:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full border border-teal-200/60"
          />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal-700">
                ACTI Membership Portal
              </p>
              <h1 className="mt-3 text-4xl font-bold tracking-[-0.05em] text-slate-900 sm:text-5xl">
                Passers Directory
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-7 text-slate-600 sm:text-base">
                Explore program passers and select a name to view their public
                profile and membership details.
              </p>
            </div>
            <dl className="grid grid-cols-3 gap-3 sm:min-w-[22rem]">
              <div className="rounded-xl border border-white/80 bg-white/80 px-3 py-4 text-center shadow-sm">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Programs
                </dt>
                <dd className="mt-1 text-2xl font-bold text-slate-900">{programs.length}</dd>
              </div>
              <div className="rounded-xl border border-white/80 bg-white/80 px-3 py-4 text-center shadow-sm">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Passers
                </dt>
                <dd className="mt-1 text-2xl font-bold text-slate-900">{passers.length}</dd>
              </div>
              <div className="rounded-xl border border-white/80 bg-white/80 px-3 py-4 text-center shadow-sm">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  With passers
                </dt>
                <dd className="mt-1 text-2xl font-bold text-teal-700">{programsWithPassers}</dd>
              </div>
            </dl>
          </div>
        </section>

        <div className="mt-8 space-y-6">
          {programs.map((program) => {
            const members = passers.filter(
              (member) => member.program_code === program.code,
            );
            const programTitle = program.heading_label || program.display_name;
            return (
              <section
                key={program.code}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="border-b border-slate-100 bg-slate-50/60 px-5 py-5 sm:px-6">
                  <div className="flex flex-wrap items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-3 w-3 shrink-0 rounded-full ring-4 ring-white"
                      style={{ backgroundColor: program.theme_color || "#0d5961" }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold tracking-[-0.025em] text-slate-900">
                          {programTitle}
                        </h2>
                        <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                          {program.code}
                        </span>
                        <span className="text-xs font-medium text-slate-400">
                          {members.length} {members.length === 1 ? "passer" : "passers"}
                        </span>
                      </div>
                      {program.display_name !== programTitle && (
                        <p className="mt-1.5 text-sm text-slate-500">
                          {program.display_name}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-5 sm:p-6">
                  {members.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-5 py-8 text-center">
                      <span className="mx-auto grid h-9 w-9 place-items-center rounded-full bg-white text-slate-400 shadow-sm">
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" strokeLinecap="round" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M19 8v6M16 11h6" strokeLinecap="round" />
                        </svg>
                      </span>
                      <p className="mt-3 text-sm font-medium text-slate-600">No passers yet</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Passers added to {program.code} will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {members.map((member) => {
                        // Keep the lookup server-side and ID-first. The public
                        // card receives only the name, QR route, and date/status
                        // summary—never the passer email or membership record.
                        const membership = toPublicMembership(
                          findMembershipForPasser(memberships, member),
                        );
                        const membershipInfo = getMembershipInfo(membership);
                        const statusLabel = membershipInfo.state === "active"
                          ? "In Good Standing"
                          : membershipInfo.label;
                        return (
                          <Link
                            key={member.passer_id}
                            href={`/p/${member.qr_token}`}
                            aria-label={`View public profile for ${member.full_name}`}
                            className="group flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                          >
                            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-50 text-xs font-bold text-teal-700">
                              {getInitials(member.full_name)}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-slate-900">
                                {member.full_name}
                              </span>
                              <span className="mt-2 inline-block rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                                {statusLabel}
                              </span>
                              <span className="mt-2 block text-xs text-slate-500">
                                Valid from {membership ? formatMembershipDate(membership.valid_from) : "Not set"}
                              </span>
                              <span className="mt-1 block text-xs text-slate-500">
                                Valid until {membership ? formatMembershipDate(membership.valid_until) : "Not set"}
                              </span>
                            </span>
                            <span aria-hidden="true" className="mt-0.5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-teal-600">
                              ↗
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })}

          {programs.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
              <h2 className="text-lg font-semibold text-slate-800">No programs available yet</h2>
              <p className="mt-2 text-sm text-slate-500">Please check back after programs are added.</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
