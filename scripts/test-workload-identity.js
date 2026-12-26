/* Mocked Vercel OIDC -> Google STS -> service-account token exchange tests. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const querystring = require("querystring");
const ts = require("typescript");
const { DefaultTransporter } = require("google-auth-library");

function loadTs(relativePath, stubs = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = { exports: {} };
  const localRequire = (id) => stubs[id] || require(id);
  new Function("exports", "require", "module", compiled)(
    mod.exports,
    localRequire,
    mod,
  );
  return mod.exports;
}

const ENV_KEYS = [
  "GCP_PROJECT_ID",
  "GCP_PROJECT_NUMBER",
  "GCP_SERVICE_ACCOUNT_EMAIL",
  "GCP_WORKLOAD_IDENTITY_POOL_ID",
  "GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID",
  "GCP_AUDIENCE",
  "GOOGLE_SERVICE_ACCOUNT_JSON",
];

const PROJECT_NUMBER = "123456789012";
const POOL_ID = "vercel";
const PROVIDER_ID = "vercel";
const SERVICE_ACCOUNT = "vercel@example.iam.gserviceaccount.com";
const STS_AUDIENCE = `//iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}`;
const OIDC_AUDIENCE = `https:${STS_AUDIENCE}`;

async function main() {
  const originalRequest = DefaultTransporter.prototype.request;
  const savedEnv = Object.fromEntries(
    ENV_KEYS.map((key) => [key, process.env[key]]),
  );
  const requests = [];
  const oidcCalls = [];

  try {
    for (const key of ENV_KEYS) delete process.env[key];
    Object.assign(process.env, {
      GCP_PROJECT_ID: "example-project",
      GCP_PROJECT_NUMBER: PROJECT_NUMBER,
      GCP_SERVICE_ACCOUNT_EMAIL: SERVICE_ACCOUNT,
      GCP_WORKLOAD_IDENTITY_POOL_ID: POOL_ID,
      GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: PROVIDER_ID,
      // The keyless path must not attempt to parse a legacy JSON value.
      GOOGLE_SERVICE_ACCOUNT_JSON: "not-json-and-must-not-be-read",
    });

    const { createWorkloadIdentityAuth } = loadTs(
      "lib/google/workload-identity.ts",
      {
        "@vercel/oidc": {
          getVercelOidcToken: async (options) => {
            oidcCalls.push(options);
            return "mock-vercel-subject-token";
          },
        },
      },
    );

    DefaultTransporter.prototype.request = async function (options) {
      requests.push(options);
      if (options.url === "https://sts.googleapis.com/v1/token") {
        return {
          data: {
            access_token: "mock-federated-token",
            expires_in: 3600,
            token_type: "Bearer",
          },
        };
      }
      if (options.url.includes("iamcredentials.googleapis.com")) {
        return {
          data: {
            accessToken: "mock-service-account-token",
            expireTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          },
        };
      }
      throw new Error(`Unexpected mocked request: ${options.url}`);
    };

    const auth = createWorkloadIdentityAuth();
    assert.strictEqual(requests.length, 0, "token exchange must be lazy");
    assert.strictEqual(oidcCalls.length, 0, "OIDC must be read at token time");
    const client = await auth.getClient();
    assert.strictEqual(client.getServiceAccountEmail(), SERVICE_ACCOUNT);

    const first = await auth.getAccessToken();
    const second = await auth.getAccessToken();
    assert.strictEqual(first, "mock-service-account-token");
    assert.strictEqual(second, "mock-service-account-token");
    assert.strictEqual(requests.length, 2, "access token should be cached");
    assert.deepStrictEqual(oidcCalls, [{ audience: OIDC_AUDIENCE }]);

    const stsRequest = requests[0];
    assert.strictEqual(stsRequest.url, "https://sts.googleapis.com/v1/token");
    const stsBody = querystring.parse(stsRequest.data);
    assert.strictEqual(stsBody.audience, STS_AUDIENCE);
    assert.strictEqual(stsBody.subject_token, "mock-vercel-subject-token");
    assert.strictEqual(
      stsBody.subject_token_type,
      "urn:ietf:params:oauth:token-type:jwt",
    );
    assert.strictEqual(
      stsBody.requested_token_type,
      "urn:ietf:params:oauth:token-type:access_token",
    );
    assert.strictEqual(
      stsBody.scope,
      "https://www.googleapis.com/auth/cloud-platform",
    );

    const impersonationRequest = requests[1];
    assert.strictEqual(
      impersonationRequest.url,
      `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${SERVICE_ACCOUNT}:generateAccessToken`,
    );
    assert.strictEqual(
      impersonationRequest.headers.Authorization,
      "Bearer mock-federated-token",
    );
    assert.deepStrictEqual(impersonationRequest.data.scope, [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/drive",
    ]);
    assert.strictEqual(impersonationRequest.data.lifetime, "3600s");

    delete process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;
    assert.throws(
      () => createWorkloadIdentityAuth(),
      /GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID/,
    );
  } finally {
    DefaultTransporter.prototype.request = originalRequest;
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  }
}

main()
  .then(() => console.log("WIF token-exchange tests: all passed"))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
