import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { listPassers } from "@/lib/google/sheets";
import StudentPageForm from "@/components/StudentPageForm";

export const dynamic = "force-dynamic";

export default async function NewStudentPage({
  searchParams,
}: {
  searchParams: { passerId?: string };
}) {
  const session = await getSession();
  if (session?.user?.role !== "admin") redirect("/login");
  const passers = await listPassers();
  return (
    <div>
      <h1 className="text-2xl font-bold">Create Student Page</h1>
      <p className="mb-6 mt-1 text-slate-600">
        New pages start as drafts. Preview before publishing.
      </p>
      <StudentPageForm passers={passers} defaultPasserId={searchParams.passerId || ""} />
    </div>
  );
}
