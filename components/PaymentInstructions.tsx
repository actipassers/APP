import type { Payment, Program } from "@/lib/types";
import { formatMembershipDate, isValidDateOnly } from "@/lib/membership";

export function formatPhpFee(fee: number): string {
  return `₱${new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 }).format(fee)}`;
}

export default function PaymentInstructions({
  program,
  payment,
}: {
  program?: Program;
  payment?: Payment | null;
}) {
  const fee = program?.fee ?? 350;
  const paymentDate = payment?.payment_date || "";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4" aria-label="Payment destination">
      <div className="flex items-start gap-3">
        {program?.logo_drive_file_id ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/programs/${encodeURIComponent(program.code)}/logo?v=${encodeURIComponent(program.logo_updated_at || "")}`}
            alt={`${program.display_name} partner logo`}
            className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
          />
        ) : (
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-slate-500">
            {program?.code || "PHP"}
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Proof of payment</p>
          <h3 className="mt-1 text-sm font-bold text-slate-800">
            {program?.display_name || "Membership payment"}
          </h3>
          <p className="mt-1 text-lg font-bold text-slate-900">{formatPhpFee(fee)} <span className="text-xs font-normal text-slate-500">membership fee</span></p>
        </div>
      </div>

      {program ? (
        <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Bank</dt>
            <dd className="mt-1 break-words text-xs leading-5 text-slate-700">{program.bank_name || "Not configured"}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Account name</dt>
            <dd className="mt-1 break-words text-xs leading-5 text-slate-700">{program.account_name || "Not configured"}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Account number</dt>
            <dd className="mt-1 break-words text-xs font-semibold leading-5 text-slate-800">{program.account_number || "Not configured"}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-3 text-xs text-slate-500">Your administrator will provide the program payment destination.</p>
      )}

      {payment && (
        <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Payment date</dt>
            <dd className="mt-1 text-xs font-medium text-slate-700">
              {paymentDate ? (isValidDateOnly(paymentDate) ? formatMembershipDate(paymentDate) : paymentDate) : "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Reference</dt>
            <dd className="mt-1 break-words text-xs font-medium text-slate-700">{payment.payment_reference || "Not provided"}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
