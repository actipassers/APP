import type { NotificationLog } from "@/lib/types";
import { formatTimestamp } from "@/lib/format";

const statusStyles: Record<NotificationLog["status"], string> = {
  sent: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  skipped: "bg-slate-100 text-slate-600 ring-slate-200",
  failed: "bg-red-50 text-red-700 ring-red-200",
};

export default function NotificationHistory({
  notifications,
}: {
  notifications: NotificationLog[];
}) {
  return (
    <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" aria-label="Notification delivery history">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Email &amp; tracking notifications</h2>
          <p className="mt-1 text-sm text-slate-500">
            Private delivery attempts for students. Skipped can mean the relay is not configured or the recipient could not be resolved.
          </p>
        </div>
        <span className="text-xs text-slate-400">Latest first</span>
      </div>
      {notifications.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
          No notification attempts recorded yet.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs text-slate-500">
              <tr className="border-b">
                <th className="py-2 pr-3 font-medium">Student</th>
                <th className="py-2 pr-3 font-medium">Event</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 pr-3 font-medium">Provider</th>
                <th className="py-2 font-medium">Time</th>
              </tr>
            </thead>
            <tbody>
              {notifications.map((notification) => (
                <tr key={notification.notification_id} className="border-b last:border-0">
                  <td className="py-3 pr-3">
                    <div className="font-medium text-slate-800">{notification.email}</div>
                    <div className="text-xs text-slate-400">{notification.entity_id}</div>
                  </td>
                  <td className="py-3 pr-3 text-slate-600">{notification.event}</td>
                  <td className="py-3 pr-3">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[notification.status]}`}>
                      {notification.status}
                    </span>
                    {notification.error && <p className="mt-1 max-w-xs text-xs text-slate-500">{notification.error}</p>}
                  </td>
                  <td className="py-3 pr-3 text-xs text-slate-500">{notification.provider}</td>
                  <td className="py-3 text-xs text-slate-500">{formatTimestamp(notification.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
