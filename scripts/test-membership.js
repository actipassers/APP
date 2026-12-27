/* Regression tests for membership date rules. Run with `npm run test:membership`. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: filename,
  }).outputText;
  module._compile(compiled, filename);
};

const { buildMembershipOverview } = require("../lib/membership-overview.ts");
const demo = require("../lib/demo-data.ts");

const source = fs.readFileSync(
  path.join(__dirname, "../lib/membership.ts"),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const mod = { exports: {} };
new Function("exports", "require", "module", compiled)(
  mod.exports,
  require,
  mod,
);
const m = mod.exports;

const now = new Date("2026-12-26T10:00:00Z"); // 18:00 in Asia/Manila

// Membership lookup is passer-ID-first, with only a unique legacy email fallback.
const membershipRows = [
  { passer_id: "P1", email: "stale@example.com" },
  { passer_id: "P2", email: "shared@example.com" },
  { passer_id: "", email: "legacy@example.com" },
];
assert.strictEqual(
  m.findMembershipForPasser(membershipRows, {
    passer_id: "P1",
    email: "shared@example.com",
  }).passer_id,
  "P1",
  "a matching email must not override a different stable passer ID",
);
assert.strictEqual(
  m.findMembershipForPasser(membershipRows, {
    passer_id: "P_missing",
    email: "shared@example.com",
  }),
  null,
  "an ID-owned row must never be selected through an email fallback",
);
assert.strictEqual(
  m.findMembershipForPasser(membershipRows, {
    passer_id: "P_legacy",
    email: "legacy@example.com",
  }).passer_id,
  "",
);
assert.strictEqual(
  m.findMembershipForPasser(
    [...membershipRows, { passer_id: "", email: "legacy@example.com" }],
    { passer_id: "P_legacy", email: "legacy@example.com" },
  ),
  null,
  "ambiguous legacy rows must not be assigned arbitrarily",
);
assert.strictEqual(
  m.findMembershipForPasser(
    [...membershipRows, { passer_id: "", email: "shared@example.com" }],
    { passer_id: "P_missing", email: "shared@example.com" },
  ),
  null,
  "an ID-owned email match makes a simultaneous legacy fallback ambiguous",
);

// Timezone uses the Philippines calendar date, not the server's UTC date.
assert.strictEqual(
  m.todayInManila(new Date("2026-12-26T16:30:00Z")),
  "2026-12-27",
);
assert.strictEqual(m.todayInManila(now), "2026-12-26");

// Month arithmetic clamps month-end dates, including leap years.
assert.strictEqual(m.addMonths("2027-01-31", 1), "2027-02-28");
assert.strictEqual(m.addMonths("2028-01-31", 1), "2028-02-29");
assert.strictEqual(m.isValidDateOnly("2026-02-30"), false);
assert.strictEqual(m.isValidDateOnly("2028-02-29"), true);

// Active memberships extend their existing expiry and keep valid_from.
let renewal = m.calculateRenewal(
  { valid_from: "2026-01-15", valid_until: "2027-01-20" },
  12,
  now,
);
assert.deepStrictEqual(
  [renewal.validFrom, renewal.validUntil],
  ["2026-01-15", "2028-01-20"],
);

// Expired memberships restart from today instead of staying expired.
renewal = m.calculateRenewal(
  { valid_from: "2025-01-01", valid_until: "2026-01-01" },
  12,
  now,
);
assert.deepStrictEqual(
  [renewal.validFrom, renewal.validUntil],
  ["2026-12-26", "2027-12-26"],
);

// New memberships start today.
renewal = m.calculateRenewal(null, 12, now);
assert.deepStrictEqual(
  [renewal.validFrom, renewal.validUntil],
  ["2026-12-26", "2027-12-26"],
);

// Default is now the confirmed two-year membership period.
assert.strictEqual(m.DEFAULT_RENEWAL_MONTHS, 24);
renewal = m.calculateRenewal(null, m.DEFAULT_RENEWAL_MONTHS, new Date("2026-12-31T10:00:00Z"));
assert.deepStrictEqual(
  [renewal.validFrom, renewal.validUntil],
  ["2026-12-31", "2028-12-31"],
);
const twoYearMembership = {
  valid_from: "2026-12-31",
  valid_until: "2028-12-31",
};
assert.strictEqual(
  m.getMembershipInfo(
    twoYearMembership,
    new Date("2028-12-31T10:00:00Z"),
  ).state,
  "expiring",
);
assert.strictEqual(
  m.getMembershipInfo(
    twoYearMembership,
    new Date("2029-01-01T10:00:00Z"),
  ).state,
  "expired",
);
// Renewing before expiry extends the existing expiry by another 24 months.
renewal = m.calculateRenewal(
  twoYearMembership,
  24,
  new Date("2028-12-31T10:00:00Z"),
);
assert.deepStrictEqual(
  [renewal.validFrom, renewal.validUntil],
  ["2026-12-31", "2030-12-31"],
);
// Renewing after expiry starts a new period on the renewal date.
renewal = m.calculateRenewal(
  twoYearMembership,
  24,
  new Date("2029-01-01T10:00:00Z"),
);
assert.deepStrictEqual(
  [renewal.validFrom, renewal.validUntil],
  ["2029-01-01", "2031-01-01"],
);

// Status calculation drives the renewal board.
assert.strictEqual(
  m.getMembershipInfo(
    { valid_from: "2026-01-01", valid_until: "2027-01-20" },
    now,
  ).state,
  "expiring",
);
assert.strictEqual(
  m.getMembershipInfo(
    { valid_from: "2026-01-01", valid_until: "2027-06-01" },
    now,
  ).state,
  "active",
);
assert.strictEqual(
  m.getMembershipInfo(
    { valid_from: "2025-01-01", valid_until: "2026-01-01" },
    now,
  ).state,
  "expired",
);
assert.strictEqual(
  m.getMembershipInfo(
    { valid_from: "2027-01-01", valid_until: "2027-12-31" },
    now,
  ).state,
  "upcoming",
);
assert.strictEqual(m.getMembershipInfo(null, now).state, "none");

// Membership overview uses the same validity rules and groups active members
// by program and batch without changing any source records.
const expiringMembership = {
  ...demo.DEMO_MEMBERSHIPS[0],
  membership_id: "TEST_EXPIRING",
  passer_id: "DEMO_P001",
  email: "student-one@example.invalid",
  valid_from: "2026-01-01",
  valid_until: "2027-01-15",
};
const overview = buildMembershipOverview({
  applications: demo.DEMO_APPLICATIONS,
  payments: demo.DEMO_PAYMENTS,
  passers: demo.DEMO_PASSERS,
  memberships: [...demo.DEMO_MEMBERSHIPS, expiringMembership],
  programs: demo.DEMO_PROGRAMS,
  now: demo.DEMO_REFERENCE_DATE,
});
assert.strictEqual(overview.pendingApplications, 2);
assert.strictEqual(overview.totalPassers, 4);
assert.strictEqual(overview.activeMembers, 2);
assert.strictEqual(overview.expiringMembers, 1);
assert.strictEqual(overview.expiredMembers, 1);
assert.deepStrictEqual(
  overview.groups.map((group) => [group.code, group.active, group.total]),
  [["DEMO", 2, 2], ["DEMO2", 0, 2]],
);
assert.deepStrictEqual(
  overview.groups[0].batches.map((batch) => [
    batch.batch,
    batch.active,
    batch.expiring,
    batch.expired,
    batch.total,
  ]),
  [
    ["Sample Batch 01", 1, 1, 0, 1],
    ["Sample Batch 02", 1, 0, 0, 1],
  ],
);

console.log("membership date and overview tests: all passed");
