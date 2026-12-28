import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import {
  listApplications,
  listPayments,
  listPassers,
} from "@/lib/google/sheets";
import {
  buildMonitorRows,
  filterMonitorRows,
  filterMonitoringQueue,
  type MonitoringFilters,
  type MonitoringQueueSelection,
} from "@/lib/monitoring";
import { createMonitoringExcel } from "@/lib/excel";
import type { ApplicationWorkflowState } from "@/lib/workflow";

export const dynamic = "force-dynamic";

const WORKFLOW_STATES: ApplicationWorkflowState[] = [
  "not_started",
  "awaiting_proof",
  "awaiting_review",
  "needs_resubmission",
  "approved",
];

function queryValue(request: NextRequest, name: string, maxLength: number): string {
  return (request.nextUrl.searchParams.get(name) || "").trim().slice(0, maxLength);
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (session?.user?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const status = queryValue(request, "status", 40) || "all";
  if (status !== "all" && !WORKFLOW_STATES.includes(status as ApplicationWorkflowState)) {
    return NextResponse.json({ error: "Invalid status filter" }, { status: 400 });
  }
  const queue = queryValue(request, "queue", 20);
  if (queue && !["all", "queue", "approved", "reject"].includes(queue)) {
    return NextResponse.json({ error: "Invalid monitoring queue" }, { status: 400 });
  }
  const filters: MonitoringFilters = {
    query: queryValue(request, "query", 200),
    status,
    program: queryValue(request, "program", 100) || "all",
    batch: queryValue(request, "batch", 100) || "all",
  };

  try {
    const [applications, payments, passers] = await Promise.all([
      listApplications(),
      listPayments(),
      listPassers(),
    ]);
    const monitoredRows = buildMonitorRows(applications, payments, passers);
    const rows = filterMonitorRows(
      queue && queue !== "all"
        ? filterMonitoringQueue(monitoredRows, queue as MonitoringQueueSelection)
        : monitoredRows,
      filters,
    );
    const buffer = await createMonitoringExcel(rows);
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="acti-applications-${date}.xlsx"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Export failed" },
      { status: 400 },
    );
  }
}
