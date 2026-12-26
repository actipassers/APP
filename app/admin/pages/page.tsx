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
          are hidden publicly; passer and membership records remain intact.
        </p>
      </div>
      <StudentPagesBoard rows={rows} />

      <section>
        <h2 className="text-lg font-bold">Recent page audit log</h2>
        <div className="mt-3 overflow-x-auto rounded-xl border bg-white">
          <table className="w-full min-w-[750px] text-sm">
            <thead className="bg-slate-100 text-left">
              <tr>
                <th className="p-3 font-medium">Action</th>
                <th className="p-3 font-medium">Page / passer</th>
                <th className="p-3 font-medium">Admin</th>
                <th className="p-3 font-medium">Reason</th>
                <th className="p-3 font-medium">When</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 && (
                <tr><td colSpan={5} className="p-5 text-center text-slate-400">No page activity yet.</td></tr>
              )}
              {logs.map((log) => (
                <tr key={log.log_id} className="border-t align-top">
                  <td className="p-3 capitalize">{log.action}</td>
                  <td className="p-3">
                    <div className="font-mono text-xs">{log.page_id}</div>
                    <div className="text-xs text-slate-500">{log.passer_id}</div>
                  </td>
                  <td className="p-3 text-xs">{log.admin_email}</td>
                  <td className="p-3 text-xs">{log.reason}</td>
                  <td className="p-3 text-xs text-slate-500">{log.created_at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
