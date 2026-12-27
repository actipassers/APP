/** Build the exact callback URL that NextAuth uses for Google sign-in. */
export function getGoogleCallbackUrl(baseUrl: string): string {
  const value = baseUrl.trim().replace(/\/+$/, "");
  if (!value) return "";
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    return `${url.origin}/api/auth/callback/google`;
  } catch {
    return "";
  }
}

/**
 * Keep only non-sensitive fields for NextAuth error logs.
 * In particular, do not serialize the metadata object or an Error message.
 */
export function getAuthErrorDetails(metadata: unknown): {
  errorName: string;
  providerId?: string;
} {
  const record =
    metadata !== null && typeof metadata === "object"
      ? (metadata as Record<string, unknown>)
      : {};
  const error = record.error ?? metadata;
  const providerId =
    typeof record.providerId === "string" &&
    /^[a-zA-Z0-9_-]{1,80}$/.test(record.providerId)
      ? record.providerId
      : undefined;

  return {
    errorName: error instanceof Error ? error.name : "UnknownError",
    ...(providerId ? { providerId } : {}),
  };
}
