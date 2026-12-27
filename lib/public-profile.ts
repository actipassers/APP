import type {
  Membership,
  Passer,
  Program,
  StudentPage,
} from "./types";

/**
 * Browser-safe profile data. These types deliberately contain only fields the
 * profile UI needs; do not pass the database entities to a client component.
 */
export type PublicMembership = Pick<Membership, "valid_from" | "valid_until">;
export type QrMembershipSummary = Pick<Membership, "valid_from" | "valid_until">;

export type QrProfilePasser = Pick<
  Passer,
  "full_name" | "program_code" | "qr_token"
>;

export type QrProfilePage = Pick<
  StudentPage,
  "photo_url" | "profile_content" | "membership_content" | "exam_status"
>;

export type PublicPasser = Pick<
  Passer,
  "passer_id" | "program_code" | "full_name" | "email" | "qr_token"
> & {
  /** Omitted while membership information is locked. */
  status?: string;
};

export type PublicProgram = Pick<
  Program,
  "code" | "display_name" | "heading_label" | "theme_color"
>;

export type PublicStudentPage = Pick<
  StudentPage,
  | "title"
  | "photo_url"
  | "lms_url"
  | "profile_content"
  | "membership_content"
  | "status"
  | "exam_status"
>;

export function toPublicPasser(
  passer: Passer,
  includeMembershipStatus = true,
): PublicPasser {
  return {
    passer_id: passer.passer_id,
    program_code: passer.program_code,
    full_name: passer.full_name,
    email: passer.email,
    qr_token: passer.qr_token,
    ...(includeMembershipStatus ? { status: passer.status } : {}),
  };
}

export function toPublicProgram(program: Program): PublicProgram {
  return {
    code: program.code,
    display_name: program.display_name,
    heading_label: program.heading_label,
    theme_color: program.theme_color,
  };
}

export function toPublicMembership(
  membership: Membership | null,
): PublicMembership | null {
  if (!membership) return null;
  return {
    valid_from: membership.valid_from,
    valid_until: membership.valid_until,
  };
}

/**
 * The QR header exposes only the public validity summary. Email, membership
 * IDs, renewal history, notes, and protected page content are never included.
 */
export function toQrMembershipSummary(
  membership: Membership | null,
): QrMembershipSummary | null {
  if (!membership) return null;
  return {
    valid_from: membership.valid_from || "",
    valid_until: membership.valid_until || "",
  };
}

/** Only the fields needed by the QR public profile are serialized. */
export function toQrProfilePasser(passer: Passer): QrProfilePasser {
  return {
    full_name: passer.full_name,
    program_code: passer.program_code,
    qr_token: passer.qr_token,
  };
}

/** Do not send page titles, LMS links, or internal page IDs to the QR client. */
export function toQrProfilePage(
  page: StudentPage,
  includeMembership: boolean,
): QrProfilePage {
  return {
    photo_url: page.photo_url,
    profile_content: page.profile_content,
    membership_content: includeMembership ? page.membership_content : "",
    exam_status: includeMembership ? page.exam_status : "not_set",
  };
}

/**
 * Keep public page content while replacing protected membership fields with
 * non-sensitive placeholders when the visitor has not unlocked the page.
 */
export function toPublicStudentPage(
  page: StudentPage,
  includeMembership = true,
): PublicStudentPage {
  return {
    title: page.title,
    photo_url: page.photo_url,
    lms_url: page.lms_url,
    profile_content: page.profile_content,
    membership_content: includeMembership ? page.membership_content : "",
    status: page.status,
    exam_status: includeMembership ? page.exam_status : "not_set",
  };
}
