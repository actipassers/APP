"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActivityLog, Passer, Program } from "@/lib/types";
import type { MonitorRowData } from "@/lib/monitoring";
import type { MembershipOverviewData } from "@/lib/membership-overview";
import MonitoringBoard from "./MonitoringBoard";
import PassersPanel from "./PassersPanel";
import ImportPage from "./ImportPage";
import MembershipOverview from "./MembershipOverview";

type MembershipTab = "applications" | "passers" | "import" | "activity";

const tabs: { id: MembershipTab; label: string }[] = [
  { id: "applications", label: "Applications" },
  { id: "passers", label: "Passers" },
  { id: "import", label: "Import Passers" },
  { id: "activity", label: "Activity log" },
];

export default function MembershipWorkspace({
  rows,
  logs,
  passers,
  programs,
  overview,
}: {
  rows: MonitorRowData[];
  logs: ActivityLog[];
  passers: Passer[];
  programs: Program[];
  overview: MembershipOverviewData;
}) {
  const [activeTab, setActiveTab] = useState<MembershipTab>("applications");
  const router = useRouter();

  return (
    <div className="space-y-5">
      <MembershipOverview data={overview} />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => router.refresh()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <span aria-hidden="true">↻</span>
          Refresh
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("import")}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <span aria-hidden="true">↑</span>
          Import Passers
        </button>
        <Link
          href="/admin/tracking"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0e90a2] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-[#0b7f90]"
        >
          <span aria-hidden="true">↗</span>
          Tracking &amp; Email
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="Membership views"
        className="flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`membership-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`membership-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                active
                  ? "bg-teal-50 text-teal-800 shadow-sm ring-1 ring-inset ring-teal-200"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        id={`membership-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`membership-tab-${activeTab}`}
      >
        {activeTab === "applications" && (
          <MonitoringBoard rows={rows} logs={logs} passers={passers} programs={programs} />
        )}
        {activeTab === "passers" && <PassersPanel passers={passers} />}
        {activeTab === "import" && (
          <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-labelledby="import-passers-heading">
            <div>
              <h2 id="import-passers-heading" className="text-lg font-bold text-slate-900">Import Passers</h2>
              <p className="mt-1 text-sm text-slate-500">
                Add new student records here. The Passer directory is a separate view.
              </p>
            </div>
            <div className="mt-4 max-w-3xl border-t border-slate-200 pt-4">
              <ImportPage embedded />
            </div>
          </section>
        )}
        {activeTab === "activity" && (
          <MonitoringBoard
            rows={rows}
            logs={logs}
            passers={passers}
            programs={programs}
            view="activity"
          />
        )}
      </div>
    </div>
  );
}
