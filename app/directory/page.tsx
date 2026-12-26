import Link from "next/link";
import { getPrograms, listPassers } from "@/lib/google/sheets";
import GoogleSetupNotice from "@/components/GoogleSetupNotice";
import type { Passer, Program } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Directory() {
  let passers: Passer[] = [];
  let programs: Program[] = [];
  try {
    [passers, programs] = await Promise.all([listPassers(), getPrograms()]);
  } catch {
    return <GoogleSetupNotice title="The passers directory is not connected yet" />;
  }

  return (
    <main className="max-w-6xl mx-auto px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Passers Directory</h1>
          <p className="text-slate-600 mt-1">
            Program passers. Select a name to view the public profile.
          </p>
        </div>
        <Link href="/" className="text-sm text-sky-700 underline">Back to home</Link>
      </div>

      <div className="mt-10 space-y-10">
        {programs.map((program) => {
          const members = passers.filter(
            (member) => member.program_code === program.code,
          );
          return (
            <section key={program.code}>
              <div className="flex items-center gap-3">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: program.theme_color }}
                />
                <h2
                  className="text-xl font-semibold"
                  style={{ color: program.theme_color }}
                >
                  {program.heading_label || program.display_name}
                </h2>
                <span className="text-sm text-slate-400">({members.length})</span>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {program.display_name} · {program.code}
              </p>
              <div className="mt-4 grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                {members.length === 0 && (
                  <p className="text-sm text-slate-400">No passers yet.</p>
                )}
                {members.map((member) => (
                  <Link
                    key={member.passer_id}
                    href={`/p/${member.qr_token}`}
                    className="block bg-white border rounded-xl p-4 hover:shadow transition"
                  >
                    <div className="font-medium">{member.full_name}</div>
                    <div className="text-xs text-slate-500 mt-1">{member.email}</div>
                    <div className="text-xs mt-2 inline-block px-2 py-0.5 rounded-full bg-slate-100 capitalize">
                      {member.status}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
