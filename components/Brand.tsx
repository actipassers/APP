import Link from "next/link";

type BrandProps = {
  inverse?: boolean;
  className?: string;
};

export default function Brand({ inverse = false, className = "" }: BrandProps) {
  return (
    <Link
      href="/"
      aria-label="ACTI Control Center home"
      className={`inline-flex items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 ${className}`}
    >
      <span
        className={`grid h-10 w-10 place-items-center rounded-xl border shadow-sm ${
          inverse
            ? "border-white/20 bg-white/10 text-white"
            : "border-teal-100 bg-teal-50 text-teal-800"
        }`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 40 40"
          className="h-6 w-6"
          fill="none"
        >
          <path
            d="M8 29 20 9l12 20"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13 23h14M20 9v20"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.65"
          />
        </svg>
      </span>
      <span className="leading-none">
        <span
          className={`block text-[19px] font-bold tracking-[-0.05em] ${
            inverse ? "text-white" : "text-slate-900"
          }`}
        >
          ACTI
          <span className={inverse ? "text-teal-200" : "text-teal-700"}>.</span>
        </span>
        <span
          className={`mt-1.5 block text-[9px] font-semibold uppercase tracking-[0.22em] ${
            inverse ? "text-teal-100/70" : "text-slate-500"
          }`}
        >
          Control Center
        </span>
      </span>
    </Link>
  );
}
