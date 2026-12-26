import {
  listMemberships,
  listPassers,
} from "@/lib/google/sheets";
import {
  calculateRenewal,
  DEFAULT_RENEWAL_MONTHS,
  getMembershipInfo,
} from "@/lib/membership";
import RenewalsBoard, {
  type RenewalBoardRow,
} from "@/components/RenewalsBoard";

export const dynamic = "force-dynamic";

export default async function RenewalsPage() {
  const [passers, memberships] = await Promise.all([
    listPassers(),
    listMemberships(),
  ]);

  const rows: RenewalBoardRow[] = passers.map((passer) => {
    const membership =
      memberships.find((item) => item.passer_id === passer.passer_id) ||
      memberships.find(
        (item) => item.email.toLowerCase() === passer.email.toLowerCase(),
      ) ||
      null;
    const info = getMembershipInfo(membership);
    const preview = calculateRenewal(
      membership,
      membership?.renewal_period_months || DEFAULT_RENEWAL_MONTHS,
    );
    return {
      passer,
      membership,
      status: info.state,
      daysRemaining: info.daysRemaining,
      previewValidUntil: preview.validUntil,
    };
  });

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-bold">Membership Renewals</h1>
      <p className="mt-1 text-slate-600">
        Members automatically appear here when they are expiring or expired.
        Renewing extends an active membership; an expired membership starts a
        new period from today. Dates use Asia/Manila.
      </p>
      <div className="mt-6">
        <RenewalsBoard rows={rows} />
      </div>
    </div>
  );
}
