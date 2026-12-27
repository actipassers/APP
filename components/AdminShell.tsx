"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import Brand from "./Brand";
import SignOutButton from "./SignOutButton";

const links = [
  { href: "/admin/monitoring", label: "Membership", icon: "monitoring" },
  { href: "/admin/tracking", label: "Tracking & Email", icon: "tracking" },
  { href: "/admin/renewals", label: "Renewals", icon: "renewals" },
  { href: "/admin/pages", label: "Student Pages", icon: "pages" },
  { href: "/admin/programs", label: "Programs & Banks", icon: "programs" },
  { href: "/admin/settings", label: "Settings", icon: "settings" },
] as const;

type IconName = (typeof links)[number]["icon"];

const iconPaths: Record<IconName, string[]> = {
  programs: ["M4 10h16", "M6 10v8", "M10 10v8", "M14 10v8", "M18 10v8", "M3 21h18", "m12 3 9 5H3l9-5Z"],
  settings: ["M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z", "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"],
  monitoring: ["M4 19V5", "M4 19h16", "m7 15 4-5 3 3 5-7"],
  tracking: ["M4 7h16", "M7 3v8", "M17 3v8", "M5 11h14v10H5z", "M9 15h6"],
  renewals: ["M20 11a8 8 0 1 0-2.3 5.7", "M20 4v7h-7"],
  pages: ["M6 3h9l4 4v14H6z", "M14 3v5h5", "M9 13h7", "M9 17h7"],
};

function NavIcon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      {iconPaths[name].map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}

function MenuIcon({ open = false }: { open?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      className="h-5 w-5"
    >
      {open ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}

export default function AdminShell({
  children,
  email,
}: {
  children: React.ReactNode;
  email: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const currentPage =
    pathname === "/admin/import" || pathname.startsWith("/admin/import/")
      ? "Membership"
      : links.find(
          (link) =>
            pathname === link.href || pathname.startsWith(`${link.href}/`),
        )?.label || "Administration";
  const isMembershipArea =
    pathname === "/admin/monitoring" ||
    pathname.startsWith("/admin/monitoring/") ||
    pathname === "/admin/import" ||
    pathname.startsWith("/admin/import/");

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0e90a2] via-[#0d8c9d] to-[#0c8899] text-white">
      <div className="border-b border-white/10 px-6 py-6">
        <Brand inverse />
        <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/60">
          Administration
        </p>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 space-y-1 px-3 py-6">
        {links.map((link) => {
          const active =
            pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-normal leading-5 transition ${
                active
                  ? "bg-white/15 text-white shadow-sm"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              <NavIcon name={link.icon} />
              {link.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4">
        <Link
          href="/"
          className="block rounded-lg px-3 py-2 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          ← Back to site
        </Link>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/10 px-3 py-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-200 text-xs font-bold text-teal-950">
            AA
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold">ACTI Admin</p>
            <p className="truncate text-[10px] text-white/60" title={email}>
              {email}
            </p>
          </div>
        </div>
        <div className="mt-2 px-3">
          <SignOutButton className="text-xs text-white/70 transition hover:text-white hover:underline" />
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen md:flex ${isMembershipArea ? "bg-[#f3f7f7]" : "bg-[#f1f5f9]"}`}>
      {open && (
        <button
          type="button"
          aria-label="Close admin menu"
          className="fixed inset-0 z-30 bg-slate-950/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="admin-sidebar"
        className={`fixed inset-y-0 left-0 z-40 w-72 transform transition-transform duration-200 md:sticky md:top-0 md:z-auto md:h-screen md:w-64 md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebar}
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={open ? "Close admin menu" : "Open admin menu"}
              aria-expanded={open}
              aria-controls="admin-sidebar"
              onClick={() => setOpen((value) => !value)}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 md:hidden"
            >
              <MenuIcon open={open} />
            </button>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0e90a2]">
                ACTI Control Center
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-800">
                {currentPage}
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">
              AA
            </span>
            <span className="text-xs font-semibold text-slate-700">ACTI Admin</span>
          </div>
        </header>
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
