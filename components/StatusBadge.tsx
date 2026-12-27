export default function StatusBadge({
  status,
  className = "",
}: {
  status: string;
  className?: string;
}) {
  const value = (status || "not submitted").trim().toLowerCase();
  const style = value.includes("approved") || value.includes("member") || value.includes("active")
    ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
    : value.includes("reject") || value.includes("expired") || value.includes("needs")
      ? "bg-red-50 text-red-700 ring-red-200"
      : value.includes("pending") || value.includes("submitted") || value.includes("review")
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : "bg-slate-100 text-slate-600 ring-slate-200";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ring-inset ${style} ${className}`}
    >
      {status || "Not submitted"}
    </span>
  );
}
