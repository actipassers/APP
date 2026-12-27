/* Security regression tests. Run with `npm run test:security`. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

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

const password = loadTs("lib/password.ts");
const hash = password.hashPassword("correct horse battery staple");
assert.notStrictEqual(hash, "correct horse battery staple");
assert.strictEqual(password.verifyPassword("correct horse battery staple", hash), true);
assert.strictEqual(password.verifyPassword("wrong password", hash), false);
assert.strictEqual(password.verifyPassword("anything", "not-a-valid-hash"), false);
assert.throws(() => password.hashPassword("short"), /8 and 200/);
assert.throws(() => password.hashPassword("x".repeat(201)), /8 and 200/);

process.env.NEXTAUTH_SECRET = "test-secret-for-page-access";
const access = loadTs("lib/page-access.ts", {
  "next/headers": { cookies: () => ({ get: () => undefined }) },
});
const pagePasswordHash = "test-scrypt-password-hash";
const now = 1_700_000_000_000;
const token = access.signPageAccess("PG_test", pagePasswordHash, now);
assert.strictEqual(
  access.verifyPageAccess("PG_test", token, pagePasswordHash, now),
  true,
);
assert.strictEqual(
  access.verifyPageAccess("PG_other", token, pagePasswordHash, now),
  false,
);
assert.strictEqual(
  access.verifyPageAccess("PG_test", token, "different-password-hash", now),
  false,
);
assert.strictEqual(
  access.verifyPageAccess("PG_test", token, "", now),
  false,
);
assert.strictEqual(
  access.verifyPageAccess("PG_test", "tampered", pagePasswordHash, now),
  false,
);
assert.strictEqual(
  access.verifyPageAccess("PG_test", undefined, pagePasswordHash, now),
  false,
);
// The token is valid immediately before expiry, but not at/after expiry.
assert.strictEqual(
  access.verifyPageAccess(
    "PG_test",
    token,
    pagePasswordHash,
    now + access.PAGE_ACCESS_TTL_SECONDS * 1000 - 1000,
  ),
  true,
);
assert.strictEqual(
  access.verifyPageAccess(
    "PG_test",
    token,
    pagePasswordHash,
    now + access.PAGE_ACCESS_TTL_SECONDS * 1000,
  ),
  false,
);
// A token cannot be used before its issued-at time.
assert.strictEqual(
  access.verifyPageAccess("PG_test", token, pagePasswordHash, now - 1000),
  false,
);
// Changing the signed payload without the signature is rejected.
const [encodedPayload, signature] = token.split(".");
const claims = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
claims.exp += 1;
const tamperedPayload = Buffer.from(JSON.stringify(claims)).toString("base64url");
assert.strictEqual(
  access.verifyPageAccess(
    "PG_test",
    `${tamperedPayload}.${signature}`,
    pagePasswordHash,
    now,
  ),
  false,
);

const publicProfile = loadTs("lib/public-profile.ts");
const safeProgram = publicProfile.toPublicProgram({
  code: "NCB",
  display_name: "NCB Program",
  heading_label: "NCB",
  theme_color: "#0E7490",
  bank_name: "private bank",
  account_name: "private account",
  account_number: "private-account-number",
  fee: 350,
});
assert.strictEqual(JSON.stringify(safeProgram).includes("private"), false);
assert.strictEqual(Object.hasOwn(safeProgram, "account_number"), false);

const privateMembership = {
  membership_id: "M_private",
  passer_id: "P_test",
  email: "private@example.com",
  program_code: "NCB",
  valid_from: "2026-01-01",
  valid_until: "2028-01-01",
  renewal_period_months: 24,
  renewal_count: 1,
  last_renewed_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  notes: "private membership notes",
};
const safeMembership = publicProfile.toPublicMembership(privateMembership);
assert.deepStrictEqual(safeMembership, {
  valid_from: "2026-01-01",
  valid_until: "2028-01-01",
});
assert.strictEqual(JSON.stringify(safeMembership).includes("private"), false);

const privatePage = {
  page_id: "PG_private",
  passer_id: "P_test",
  title: "Public title",
  photo_url: "https://example.com/photo.jpg",
  lms_url: "https://example.com/lms",
  profile_content: "Public profile",
  membership_content: "private membership content",
  status: "published",
  exam_status: "passed",
  published_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  deleted_at: "",
};
const lockedPage = publicProfile.toPublicStudentPage(privatePage, false);
assert.strictEqual(lockedPage.membership_content, "");
assert.strictEqual(lockedPage.exam_status, "not_set");
assert.strictEqual(JSON.stringify(lockedPage).includes("private membership content"), false);
assert.strictEqual(JSON.stringify(lockedPage).includes("PG_private"), false);
const unlockedPage = publicProfile.toPublicStudentPage(privatePage, true);
assert.strictEqual(unlockedPage.membership_content, "private membership content");
assert.strictEqual(unlockedPage.exam_status, "passed");

const lockedPasser = publicProfile.toPublicPasser(
  {
    passer_id: "P_test",
    program_code: "NCB",
    full_name: "Public Name",
    email: "public@example.com",
    status: "member",
    qr_token: "qr-test",
    imported_at: "2026-01-01T00:00:00.000Z",
  },
  false,
);
assert.strictEqual(Object.hasOwn(lockedPasser, "status"), false);
assert.strictEqual(JSON.stringify(lockedPasser).includes("member"), false);

const qrPasser = publicProfile.toQrProfilePasser({
  passer_id: "P_private",
  program_code: "NCB",
  full_name: "Juan Dela Cruz",
  email: "private-qr@example.com",
  status: "member",
  qr_token: "qr-test",
  imported_at: "2026-01-01T00:00:00.000Z",
});
assert.deepStrictEqual(qrPasser, {
  full_name: "Juan Dela Cruz",
  program_code: "NCB",
  qr_token: "qr-test",
});
assert.strictEqual(JSON.stringify(qrPasser).includes("private-qr@example.com"), false);
assert.strictEqual(JSON.stringify(qrPasser).includes("P_private"), false);

const lockedQrPage = publicProfile.toQrProfilePage(privatePage, false);
assert.deepStrictEqual(lockedQrPage, {
  photo_url: "https://example.com/photo.jpg",
  profile_content: "Public profile",
  membership_content: "",
  exam_status: "not_set",
});
assert.strictEqual(Object.hasOwn(lockedQrPage, "title"), false);
assert.strictEqual(Object.hasOwn(lockedQrPage, "lms_url"), false);
assert.strictEqual(Object.hasOwn(lockedQrPage, "page_id"), false);
assert.strictEqual(JSON.stringify(lockedQrPage).includes("private membership content"), false);
const unlockedQrPage = publicProfile.toQrProfilePage(privatePage, true);
assert.strictEqual(unlockedQrPage.membership_content, "private membership content");
assert.strictEqual(unlockedQrPage.exam_status, "passed");

const qrSummary = publicProfile.toQrMembershipSummary(privateMembership);
assert.deepStrictEqual(qrSummary, { valid_from: "2026-01-01" });
assert.strictEqual(Object.hasOwn(qrSummary, "valid_until"), false);
assert.strictEqual(publicProfile.toQrMembershipSummary(null), null);

const authUtils = loadTs("lib/auth-utils.ts");
assert.strictEqual(
  authUtils.getGoogleCallbackUrl("https://example.com/"),
  "https://example.com/api/auth/callback/google",
);
assert.strictEqual(
  authUtils.getGoogleCallbackUrl("http://localhost:3000/some/path"),
  "http://localhost:3000/api/auth/callback/google",
);
assert.strictEqual(authUtils.getGoogleCallbackUrl(""), "");
assert.strictEqual(authUtils.getGoogleCallbackUrl("javascript:alert(1)"), "");

const authErrorDetails = authUtils.getAuthErrorDetails({
  error: new Error("test-secret-that-must-not-be-logged"),
  providerId: "google",
  clientSecret: "test-client-secret-that-must-not-be-logged",
  cookies: ["test-cookie-that-must-not-be-logged"],
});
assert.strictEqual(authErrorDetails.errorName, "Error");
assert.strictEqual(authErrorDetails.providerId, "google");
assert.strictEqual(
  JSON.stringify(authErrorDetails).includes("must-not-be-logged"),
  false,
);
assert.deepStrictEqual(
  authUtils.getAuthErrorDetails(new Error("another-private-message")),
  { errorName: "Error" },
);

console.log("security tests: all passed");
