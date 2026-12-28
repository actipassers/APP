import { randomUUID } from "crypto";
import { detectProofMimeType } from "./proof-upload";

export const MEMBERSHIP_IMAGE_MAX_SIZE = 5 * 1024 * 1024;

export function normalizeMembershipImageMime(value: string): string {
  const mime = value.split(";", 1)[0].trim().toLowerCase();
  return mime === "image/jpg" ? "image/jpeg" : mime;
}

/** Signatures and partner logos are embedded in PDFs, so only JPEG/PNG are allowed. */
export function validateMembershipImage(
  buffer: Buffer,
  declaredMime: string,
): { mime?: string; error?: string } {
  const mime = normalizeMembershipImageMime(declaredMime);
  if (!["image/jpeg", "image/png"].includes(mime)) {
    return { error: "Upload a JPG or PNG image." };
  }
  if (buffer.length === 0 || buffer.length > MEMBERSHIP_IMAGE_MAX_SIZE) {
    return { error: "Image must be between 1 byte and 5 MB." };
  }
  const detected = detectProofMimeType(buffer);
  if (!detected || detected !== mime) {
    return { error: "The image content does not match its JPG or PNG format." };
  }
  return { mime };
}

export function membershipImageExtension(mime: string): string {
  return normalizeMembershipImageMime(mime) === "image/png" ? "png" : "jpg";
}

function fileStem(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase()
    .slice(0, 80) || "APPLICANT";
}

export function enrollmentSignatureFileName(
  programCode: string,
  passerId: string,
  mime: string,
): string {
  const nonce = randomUUID().replaceAll("-", "").slice(0, 10);
  return `${fileStem(programCode)}-MEMB-SIGNATURE-${fileStem(passerId)}-${nonce}.${membershipImageExtension(mime)}`;
}

export function partnerLogoFileName(programCode: string, mime: string): string {
  const nonce = randomUUID().replaceAll("-", "").slice(0, 10);
  return `${fileStem(programCode)}_PARTNER_LOGO_${nonce}.${membershipImageExtension(mime)}`;
}
