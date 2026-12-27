import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import SignOutButton from "@/components/SignOutButton";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session?.user?.email) redirect("/login");
  if (session.user.role !== "admin") redirect("/dashboard");

  const links = [
    { href: "/admin/import", label: "Import Passers" },
    { href: "/admin/programs", label: "Programs & Banks" },
    { href: "/admin/monitoring", label: "Monitoring" },
    { href: "/admin/renewals", label: "Renewals" },
    { href: "/admin/pages", label: "Student Pages" },
    { href: "/directory", label: "Directory" },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="md:w-60 bg-slate-900 text-white p-6 space-y-6 shrink-0">
        <div className="font-bold text-lg">ACTI Admin</div>
        <nav className="space-y-1 text-sm flex flex-wrap md:block gap-2">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="block px-3 py-2 rounded hover:bg-slate-800 transition"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="space-y-3">
          <Link href="/" className="block px-3 py-2 text-xs text-slate-400 hover:text-white">
            ← Back to site
          </Link>
          <div className="px-3 [&_button]:text-slate-400">
            <SignOutButton />
          </div>
        </div>
      </aside>
      <main className="flex-1 p-6 md:p-8 bg-slate-50 min-w-0">{children}</main>
    </div>
  );
}
