"use client";

/** Fetch a short-lived double-submit CSRF token for same-origin mutations. */
export async function getCsrfToken(): Promise<string> {
  const response = await fetch("/api/csrf", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not initialize secure request.");
  const data = (await response.json()) as { token?: string };
  if (!data.token) throw new Error("Could not initialize secure request.");
  return data.token;
}

export async function apiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const token = await getCsrfToken();
  const headers = new Headers(init.headers);
  headers.set("x-csrf-token", token);
  return fetch(input, { ...init, headers });
}
