import FontSizeControl from "@/components/FontSizeControl";

export const dynamic = "force-dynamic";

export default function AdminSettingsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700">Administration</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">Portal settings</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">Control presentation and session behavior without changing member records.</p>
      </div>
      <FontSizeControl />
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="session-policy-heading">
        <h2 id="session-policy-heading" className="text-lg font-bold text-slate-900">Single-session policy</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          When a user signs in on a new device, the newest session becomes active and earlier sessions for that account are invalidated.
        </p>
        <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
          Session history is stored only in the dedicated app-data Sheet when configured. The master member Sheet is never used as a fallback.
        </p>
      </section>
    </div>
  );
}
