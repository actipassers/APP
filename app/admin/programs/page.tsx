import { getPrograms } from "@/lib/google/sheets";
import ProgramsEditor from "@/components/ProgramsEditor";

export const dynamic = "force-dynamic";

export default async function ProgramsPage() {
  const programs = await getPrograms();
  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold">Programs & Payment Accounts</h1>
      <p className="text-slate-600 mt-1">
        Edit the bank details and membership fee per program. Changes apply
        immediately to member dashboards.
      </p>
      <div className="mt-6">
        <ProgramsEditor initial={programs} />
      </div>
    </div>
  );
}
