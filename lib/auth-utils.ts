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
