import { getVercelOidcToken } from "@vercel/oidc";
import { ExternalAccountClient, GoogleAuth } from "google-auth-library";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive",
] as const;

const SUBJECT_TOKEN_TYPE = "urn:ietf:params:oauth:token-type:jwt";
const STS_TOKEN_URL = "https://sts.googleapis.com/v1/token";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required Google WIF environment variable: ${name}`);
  }
  return value;
}

function resourceId(name: string, value: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value)) {
    throw new Error(`${name} contains invalid characters.`);
  }
  return value;
}

function validateAudience(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("GCP_AUDIENCE must be a valid HTTPS URL.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "GCP_AUDIENCE must be a clean HTTPS URL without credentials, query, or fragment.",
    );
  }
  return value;
}

/**
 * Creates the same GoogleAuth interface used by the existing Sheets and Drive
 * helpers, but obtains its identity from Vercel OIDC + Google WIF.
 *
 * No OIDC token is requested here. The subject-token supplier runs only when
 * google-auth-library needs to refresh an access token during a server request.
 */
export function createWorkloadIdentityAuth(): GoogleAuth {
  const projectNumber = requiredEnv("GCP_PROJECT_NUMBER");
  if (!/^\d+$/.test(projectNumber)) {
    throw new Error("GCP_PROJECT_NUMBER must contain digits only.");
  }
  const poolId = resourceId(
    "GCP_WORKLOAD_IDENTITY_POOL_ID",
    requiredEnv("GCP_WORKLOAD_IDENTITY_POOL_ID"),
  );
  const providerId = resourceId(
    "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID",
    requiredEnv("GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID"),
  );
  const serviceAccountEmail = requiredEnv("GCP_SERVICE_ACCOUNT_EMAIL");
  if (!/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(serviceAccountEmail)) {
    throw new Error(
      "GCP_SERVICE_ACCOUNT_EMAIL must be a valid service-account email.",
    );
  }

  // Google STS uses //iam.googleapis.com/... while Vercel's custom-audience
  // exchange uses the equivalent https://iam.googleapis.com/... URL.
  const stsAudience = `//iam.googleapis.com/projects/${projectNumber}/locations/global/workloadIdentityPools/${poolId}/providers/${providerId}`;
  const defaultOidcAudience = `https:${stsAudience}`;
  const oidcAudience = validateAudience(
    process.env.GCP_AUDIENCE?.trim() || defaultOidcAudience,
  );

  const authClient = ExternalAccountClient.fromJSON({
    type: "external_account",
    audience: stsAudience,
    subject_token_type: SUBJECT_TOKEN_TYPE,
    token_url: STS_TOKEN_URL,
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(serviceAccountEmail)}:generateAccessToken`,
    subject_token_supplier: {
      getSubjectToken: () => getVercelOidcToken({ audience: oidcAudience }),
    },
    scopes: [...GOOGLE_SCOPES],
  });
  if (!authClient) {
    throw new Error("Could not create the Google workload identity client.");
  }

  return new GoogleAuth({
    authClient,
    projectId: process.env.GCP_PROJECT_ID?.trim() || undefined,
    scopes: [...GOOGLE_SCOPES],
  });
}
