import { timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

export const CSRF_COOKIE_NAME = "app_csrf_token";

/** Double-submit CSRF check for the app's own mutation endpoints. */
export function verifyCsrfRequest(request: NextRequest): boolean {
  const cookieToken = request.cookies.get(CSRF_COOKIE_NAME)?.value;
  const headerToken = request.headers.get("x-csrf-token");
  if (!cookieToken || !headerToken) return false;
  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  return (
    cookieBuffer.length === headerBuffer.length &&
    timingSafeEqual(cookieBuffer, headerBuffer)
  );
}

/** A honeypot is only an additional bot signal, never an auth mechanism. */
export function isHoneypotTriggered(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}
