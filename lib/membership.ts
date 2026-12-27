import type { Membership, Passer } from "./types";

export const DEFAULT_RENEWAL_MONTHS = 24;
export const DEFAULT_REMINDER_DAYS = 30;
export const MEMBERSHIP_TIME_ZONE = "Asia/Manila";

export type MembershipState =
  | "none"
  | "upcoming"
  | "active"
  | "expiring"
  | "expired";

export interface MembershipInfo {
  state: MembershipState;
  label: string;
  isActive: boolean;
  needsRenewal: boolean;
  daysRemaining: number | null;
}

/**
 * Select a member's membership without allowing a stale email to override a
 * different non-empty passer ID. Only a single legacy blank-ID row may use the
 * email fallback; ambiguous legacy rows are not assigned to anybody.
 */
export function findMembershipForPasser(
  memberships: Membership[],
  owner: Pick<Passer, "passer_id" | "email">,
): Membership | null {
  if (owner.passer_id) {
    const exact = memberships.find((row) => row.passer_id === owner.passer_id);
    if (exact) return exact;
  }

  const normalizedEmail = owner.email.trim().toLowerCase();
  if (!normalizedEmail) return null;
  const emailMatches = memberships.filter(
    (row) => row.email.trim().toLowerCase() === normalizedEmail,
  );
  // If another stable ID owns a matching email, the legacy row is ambiguous
  // too; never use it to route a different passer to that membership.
  if (emailMatches.some((row) => row.passer_id && row.passer_id !== owner.passer_id)) {
    return null;
  }
  const legacy = emailMatches.filter((row) => !row.passer_id);
  return legacy.length === 1 ? legacy[0] : null;
}

/** Return the calendar date in the Philippines, not the server's UTC date. */
export function todayInManila(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MEMBERSHIP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function dateToUtc(dateString: string): Date {
  if (!isValidDateOnly(dateString)) {
    throw new Error(`Invalid membership date: ${dateString}`);
  }
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Add calendar months while clamping dates such as January 31 safely. */
export function addMonths(dateString: string, months: number): string {
  const date = dateToUtc(dateString);
  const monthIndex = date.getUTCMonth() + months;
  const targetYear = date.getUTCFullYear() + Math.floor(monthIndex / 12);
  const targetMonth = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(date.getUTCDate(), lastDay);
  return new Date(Date.UTC(targetYear, targetMonth, targetDay))
    .toISOString()
    .slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round(
    (dateToUtc(to).getTime() - dateToUtc(from).getTime()) / 86_400_000,
  );
}

export function formatMembershipDate(value: string): string {
  if (!isValidDateOnly(value)) return value || "Not set";
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dateToUtc(value));
}

/**
 * Extend an active membership from its old expiry. If it already expired,
 * start a fresh period from today instead of remaining expired.
 */
export function calculateRenewal(
  membership: Membership | null,
  periodMonths = DEFAULT_RENEWAL_MONTHS,
  now = new Date(),
): { validFrom: string; validUntil: string; periodMonths: number } {
  const today = todayInManila(now);
  const hasCurrentExpiry =
    Boolean(membership) &&
    isValidDateOnly(membership?.valid_until || "") &&
    (membership?.valid_until || "") >= today;
  const baseDate = hasCurrentExpiry ? membership?.valid_until || today : today;
  const validFrom =
    hasCurrentExpiry &&
    membership?.valid_from &&
    isValidDateOnly(membership.valid_from)
      ? membership.valid_from
      : today;
  return {
    validFrom,
    validUntil: addMonths(baseDate, periodMonths),
    periodMonths,
  };
}

export function getMembershipInfo(
  membership: Pick<Membership, "valid_from" | "valid_until"> | null,
  now = new Date(),
  reminderDays = DEFAULT_REMINDER_DAYS,
): MembershipInfo {
  if (!membership || !isValidDateOnly(membership.valid_until)) {
    return {
      state: "none",
      label: "No membership date",
      isActive: false,
      needsRenewal: true,
      daysRemaining: null,
    };
  }

  const today = todayInManila(now);
  const daysRemaining = daysBetween(today, membership.valid_until);
  let state: MembershipState;
  if (membership.valid_from && isValidDateOnly(membership.valid_from) && membership.valid_from > today) {
    state = "upcoming";
  } else if (daysRemaining < 0) {
    state = "expired";
  } else if (daysRemaining <= reminderDays) {
    state = "expiring";
  } else {
    state = "active";
  }

  const labels: Record<MembershipState, string> = {
    none: "No membership date",
    upcoming: "Upcoming",
    active: "Active",
    expiring: "Expiring soon",
    expired: "Expired",
  };
  return {
    state,
    label: labels[state],
    isActive: state === "active" || state === "expiring",
    needsRenewal: state === "expired" || state === "expiring",
    daysRemaining,
  };
}
