import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  listPageLogs,
  listPassers,
  listStudentPages,
} from "@/lib/google/sheets";
import StudentPagesBoard, {
  type PageBoardRow,
} from "@/components/StudentPagesBoard";
import { formatActivityAction, formatTimestamp } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminPagesPage() {
  const session = await getSession();
  if (session?.user?.role !== "admin") redirect("/login");
  const [passers, pages, logs] = await Promise.all([
    listPassers(),
    listStudentPages(),
    listPageLogs(10),
  ]);
  const rows: PageBoardRow[] = passers.map((passer) => ({
    passer,
    page:
      pages.find((page) => page.passer_id === passer.passer_id) || null,
  }));

  return (
    <div className="max-w-7xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Student Pages</h1>
        <p className="mt-1 text-slate-600">
          Create, edit, preview, and publish student profile pages. Deleted pages
          are hidden publicly; failed-student deletion also revokes the QR/public
          profile link. Passer and membership records remain intact.
        </p>
      </div>
      <StudentPagesBoard rows={rows} />

      <section>
        <h2 className="text-lg font-bold">Recent page audit log</h2>
        {logs.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed bg-white p-5 text-center text-sm text-slate-400">No page activity yet.</p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {logs.map((log) => (
              <article key={log.log_id} className="rounded-xl border bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800">{formatActivityAction(log.action)}</h3>
                  <time className="text-[11px] text-slate-400">{formatTimestamp(log.created_at)}</time>
                </div>
                <p className="mt-2 text-xs text-slate-500">{log.page_id} · {log.passer_id}</p>
                {log.reason && <p className="mt-2 text-sm leading-6 text-slate-600">{log.reason}</p>}
                <p className="mt-2 text-[11px] text-slate-400">By {log.admin_email}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
