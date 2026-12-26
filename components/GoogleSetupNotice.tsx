import Link from "next/link";

export default function GoogleSetupNotice({
  title = "Google Sheets is not connected yet",
}: {
  title?: string;
}) {
  return (
    <main className="min-h-screen grid place-items-center px-6 py-12">
      <div className="w-full max-w-lg rounded-2xl border bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-5 grid h-12 w-12 place-items-center rounded-xl bg-amber-100 text-xl font-bold text-amber-800">
          !
        </div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Add the Google Sheets, Drive, and OAuth environment variables described
          in <code className="rounded bg-slate-100 px-1">SETUP.md</code>, then
          reload this page. No data has been changed by this notice.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-lg bg-sky-700 px-5 py-2 text-sm font-medium text-white hover:bg-sky-800"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
