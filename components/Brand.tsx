import Image from "next/image";
import Link from "next/link";

type BrandProps = {
  inverse?: boolean;
  className?: string;
  logoOnly?: boolean;
};

export default function Brand({ inverse = false, className = "", logoOnly = false }: BrandProps) {
  return (
    <Link
      href="/"
      aria-label="ACTI Control Center home"
      className={`inline-flex items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 ${className}`}
    >
      <span
        className={`grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full border shadow-sm ${
          inverse ? "border-white/30 bg-white" : "border-teal-100 bg-white"
        }`}
      >
        <Image
          src="/acti-logo.jpg"
          alt="ACTI official logo"
          width={48}
          height={48}
          sizes="48px"
          className="h-full w-full object-cover"
        />
      </span>
      {!logoOnly && (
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
      )}
    </Link>
  );
}
