import type { Payment, Role } from "./types";

export function canAccessPaymentDocument(
  payment: Pick<Payment, "email">,
  email: string,
  role: Role,
): boolean {
  if (!email || !role) return false;
  if (role === "admin") return true;
  return (
    role === "passer" &&
    payment.email.trim().toLowerCase() === email.trim().toLowerCase()
  );
}

export function isAllowedDocumentMimeType(value: string): boolean {
  return new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
  ]).has(value.split(";", 1)[0].trim().toLowerCase());
}
