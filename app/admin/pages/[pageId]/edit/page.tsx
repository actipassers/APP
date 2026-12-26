import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  getPasserById,
  getStudentPageById,
  getPagePasswordHash,
} from "@/lib/google/sheets";
import StudentPageForm from "@/components/StudentPageForm";

export const dynamic = "force-dynamic";

export default async function EditStudentPage({
  params,
}: {
  params: { pageId: string };
}) {
  const session = await getSession();
  if (session?.user?.role !== "admin") redirect("/login");
  const page = await getStudentPageById(params.pageId);
  if (!page) notFound();
  const passer = await getPasserById(page.passer_id);
  if (!passer) notFound();
  const hasPassword = Boolean(await getPagePasswordHash(page.page_id));

  return (
    <div>
      <h1 className="text-2xl font-bold">Edit Student Page</h1>
      <p className="mb-6 mt-1 text-slate-600">
        Updates save to Sheets and refresh the public profile after publishing.
      </p>
      <StudentPageForm passers={[passer]} page={page} hasPassword={hasPassword} />
    </div>
  );
}
