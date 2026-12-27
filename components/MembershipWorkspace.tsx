"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActivityLog, Passer, Program } from "@/lib/types";
import type { MonitorRowData } from "@/lib/monitoring";
import MonitoringBoard from "./MonitoringBoard";
import PassersPanel from "./PassersPanel";

type MembershipTab = "applications" | "passers" | "activity";

const tabs: { id: MembershipTab; label: string }[] = [
  { id: "applications", label: "Applications" },
  { id: "passers", label: "Passers" },
  { id: "activity", label: "Activity log" },
];

export default function MembershipWorkspace({
  rows,
  logs,
  passers,
  programs,
}: {
  rows: MonitorRowData[];
  logs: ActivityLog[];
  passers: Passer[];
  programs: Program[];
}) {
  const [activeTab, setActiveTab] = useState<MembershipTab>("applications");
  const router = useRouter();

  return (
    <div className="space-y-5">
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
          onClick={() => setActiveTab("passers")}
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
                  ? "bg-[#0e90a2] text-white shadow-sm"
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
