import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import TrackingWorkspace from "@/components/TrackingWorkspace";
import {
  listApplications,
  listNotificationLogs,
  listPayments,
  listPassers,
} from "@/lib/google/sheets";
import { buildMonitorRows } from "@/lib/monitoring";

export const dynamic = "force-dynamic";

export default async function AdminTrackingPage() {
  const session = await getSession();
  if (!session?.user?.email) redirect("/login");
  if (session.user.role !== "admin") redirect("/dashboard");

  const [applications, payments, passers, notifications] = await Promise.all([
    listApplications(),
    listPayments(),
    listPassers(),
    listNotificationLogs(100).catch(() => []),
  ]);
  const rows = buildMonitorRows(applications, payments, passers);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">
            Membership operations
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">Tracking &amp; Email</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            Upload courier details, update an application manually, and review student email delivery.
          </p>
        </div>
        <Link
          href="/admin/monitoring"
          className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          ← Membership
        </Link>
      </div>
      <TrackingWorkspace rows={rows} notifications={notifications} />
    </div>
  );
}
