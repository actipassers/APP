import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const PAGE_ACCESS_TTL_SECONDS = 60 * 60 * 8;

const MAX_PAGE_ACCESS_TOKEN_LENGTH = 4096;

type PageAccessClaims = {
  pageId: string;
  iat: number;
  exp: number;
  nonce: string;
  passwordFingerprint: string;
};

function secret(): string {
  return process.env.NEXTAUTH_SECRET || "";
}

function hmac(key: string, value: string): string {
  return createHmac("sha256", key).update(value).digest("base64url");
}

function passwordFingerprint(passwordHash: string, key: string): string {
  // Do not put the password hash itself in the browser cookie. The fingerprint
  // changes when an admin sets, changes, or removes the page password.
  return hmac(key, `page-access-password:${passwordHash}`);
}

function equalStrings(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

function decodeClaims(encodedPayload: string): PageAccessClaims | null {
  try {
    const value: unknown = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const claims = value as Record<string, unknown>;
    if (
      typeof claims.pageId !== "string" ||
      !claims.pageId ||
      typeof claims.iat !== "number" ||
      !Number.isSafeInteger(claims.iat) ||
      typeof claims.exp !== "number" ||
      !Number.isSafeInteger(claims.exp) ||
      typeof claims.nonce !== "string" ||
      claims.nonce.length < 16 ||
      typeof claims.passwordFingerprint !== "string" ||
      !claims.passwordFingerprint
    ) {
      return null;
    }
    return claims as unknown as PageAccessClaims;
  } catch {
    return null;
  }
}

/**
 * Create a signed, short-lived page-access token. `now` is milliseconds and is
 * injectable only to make expiry tests deterministic.
 */
export function signPageAccess(
  pageId: string,
  passwordHash: string,
  now = Date.now(),
): string {
  const key = secret();
  if (!key) throw new Error("NEXTAUTH_SECRET is not configured.");
  if (!pageId || !passwordHash || !Number.isFinite(now)) {
    throw new Error("Valid page and password credentials are required.");
  }

  const issuedAt = Math.floor(now / 1000);
  const claims: PageAccessClaims = {
    pageId,
    iat: issuedAt,
    exp: issuedAt + PAGE_ACCESS_TTL_SECONDS,
    nonce: randomBytes(16).toString("base64url"),
    passwordFingerprint: passwordFingerprint(passwordHash, key),
  };
  const encodedPayload = Buffer.from(JSON.stringify(claims)).toString(
    "base64url",
  );
  return `${encodedPayload}.${hmac(key, encodedPayload)}`;
}

/**
 * Verify the signature, page, current password, and server-side expiry.
 * `now` is milliseconds and is injectable only for deterministic tests.
 */
export function verifyPageAccess(
  pageId: string,
  token: string | undefined,
  passwordHash: string,
  now = Date.now(),
): boolean {
  const key = secret();
  if (
    !key ||
    !pageId ||
    !passwordHash ||
    !token ||
    token.length > MAX_PAGE_ACCESS_TOKEN_LENGTH ||
    !Number.isFinite(now)
  ) {
    return false;
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
  const [encodedPayload, signature] = parts;
  if (!equalStrings(signature, hmac(key, encodedPayload))) return false;

  const claims = decodeClaims(encodedPayload);
  if (!claims || claims.pageId !== pageId) return false;
  if (claims.exp !== claims.iat + PAGE_ACCESS_TTL_SECONDS) return false;
  if (
    !equalStrings(
      claims.passwordFingerprint,
      passwordFingerprint(passwordHash, key),
    )
  ) {
    return false;
  }

  const currentTime = Math.floor(now / 1000);
  // A token is not valid before issuance or at/after its expiry. This rejects
  // copied tokens after the eight-hour lifetime instead of relying only on the
  // browser's cookie maxAge.
  return currentTime >= claims.iat && currentTime < claims.exp;
}

/** Server-components only: check whether this browser unlocked the page. */
export function getPageAccess(pageId: string, passwordHash: string): boolean {
  const token = cookies().get(pageAccessCookieName(pageId))?.value;
  return verifyPageAccess(pageId, token, passwordHash);
}

export function pageAccessCookieName(pageId: string): string {
  return `page_access_${pageId}`;
}
