/* End-to-end Sheets helper tests with an in-memory Google Sheets API fake. */
const assert = require("assert");
const fs = require("fs");
const Module = require("module");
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

const oldApplicationHeaders = [
  "application_id", "passer_id", "email", "program_code", "status",
  "applied_at", "testimonial", "batch",
];
const oldPaymentHeaders = [
  "payment_id", "application_id", "email", "drive_file_id", "file_url",
  "status", "reviewed_by", "reviewed_at", "batch",
];
const oldRenewalHeaders = [
  "log_id", "membership_id", "passer_id", "email", "admin_email",
  "old_valid_from", "old_valid_until", "new_valid_from", "new_valid_until",
  "period_months", "reason", "created_at",
];
const tabs = {
  passers: {
    headers: ["passer_id", "program_code", "full_name", "email", "status", "qr_token", "imported_at", "batch"],
    rows: [["P1", "NCB", "Juan Dela Cruz", "member@example.com", "imported", "qr-1", "2026-12-26T00:00:00.000Z", "Batch 154"]],
  },
  applications: {
    headers: oldApplicationHeaders,
    rows: [["A1", "P1", "member@example.com", "NCB", "pending", "2026-12-26T00:00:00.000Z", "", "Batch 154"]],
  },
  payments: {
    headers: oldPaymentHeaders,
    rows: [["PAY1", "A1", "member@example.com", "drive-1", "https://drive.example/1", "pending", "", "", "Batch 154"]],
  },
  renewal_logs: { headers: oldRenewalHeaders, rows: [] },
};
for (const name of ["programs", "admins", "memberships", "activity_logs", "pages", "page_logs", "page_secrets", "notifications"]) {
  tabs[name] = { headers: [], rows: [] };
}

function columnNumber(letters) {
  let result = 0;
  for (const letter of letters) result = result * 26 + letter.charCodeAt(0) - 64;
  return result - 1;
}

function parseRange(range) {
  const separator = range.indexOf("!");
  const tab = separator >= 0 ? range.slice(0, separator) : range;
  const cellRange = separator >= 0 ? range.slice(separator + 1) : "";
  if (!cellRange || /^[A-Z]+:[A-Z]+$/.test(cellRange)) {
    return { tab, startColumn: 0, endColumn: 25, row: null };
  }
  const match = cellRange.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  if (!match) throw new Error(`Unsupported fake range: ${range}`);
  return {
    tab,
    startColumn: columnNumber(match[1]),
    endColumn: columnNumber(match[3] || match[1]),
    row: Number(match[2]),
    endRow: Number(match[4] || match[2]),
  };
}

const fakeValues = {
  get: async ({ range }) => {
    const { tab, row } = parseRange(range);
    const sheet = tabs[tab];
    if (!sheet) return { data: { values: [] } };
    if (row === 1) return { data: { values: sheet.headers.length ? [sheet.headers] : [] } };
    return { data: { values: [sheet.headers, ...sheet.rows].filter((item) => item.length) } };
  },
  update: async ({ range, requestBody }) => {
    const { tab, startColumn, row } = parseRange(range);
    const sheet = tabs[tab];
    if (!sheet) throw new Error(`Unknown tab ${tab}`);
    const values = requestBody.values[0] || [];
    if (row === 1) {
      sheet.headers = [...sheet.headers];
      values.forEach((value, index) => { sheet.headers[startColumn + index] = value; });
      return { data: {} };
    }
    if (!row) throw new Error(`A row is required in ${range}`);
    const rowIndex = row - 2;
    while (sheet.rows.length <= rowIndex) sheet.rows.push([]);
    const target = sheet.rows[rowIndex];
    values.forEach((value, index) => { target[startColumn + index] = value; });
    return { data: {} };
  },
  batchUpdate: async ({ requestBody }) => {
    for (const valueRange of requestBody.data || []) {
      await fakeValues.update({
        range: valueRange.range,
        requestBody: { values: valueRange.values },
      });
    }
    return { data: {} };
  },
  append: async ({ range, requestBody }) => {
    const { tab } = parseRange(range);
    const sheet = tabs[tab];
    if (!sheet) throw new Error(`Unknown tab ${tab}`);
    sheet.rows.push(...(requestBody.values || []).map((row) => [...row]));
    return { data: {} };
  },
};

const fakeSheets = {
  spreadsheets: {
    values: fakeValues,
    get: async () => ({
      data: {
        sheets: Object.keys(tabs).map((title) => ({ properties: { title } })),
      },
    }),
    batchUpdate: async ({ requestBody }) => {
      for (const request of requestBody.requests || []) {
        const title = request.addSheet?.properties?.title;
        if (title && !tabs[title]) tabs[title] = { headers: [], rows: [] };
      }
      return { data: {} };
    },
  },
};

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "googleapis") return { google: { sheets: () => fakeSheets } };
  if (request === "./workload-identity" && parent?.filename?.endsWith("lib/google/sheets.ts")) {
    return { createWorkloadIdentityAuth: () => ({}) };
  }
  return originalLoad.call(this, request, parent, isMain);
};
process.env.GOOGLE_SHEET_ID = "fake-sheet";
const sheets = require("../lib/google/sheets.ts");
Module._load = originalLoad;

function rowObject(tab, idColumn, id) {
  const sheet = tabs[tab];
  const index = sheet.rows.findIndex((row) => row[sheet.headers.indexOf(idColumn)] === id);
  assert.notStrictEqual(index, -1, `${id} should exist in ${tab}`);
  return Object.fromEntries(
    sheet.headers.map((header, column) => [header, sheet.rows[index][column] || ""]),
  );
}

async function main() {
  // Public/read-only program lookups use seed defaults without writing rows.
  const programRowsBeforeRead = tabs.programs.rows.length;
  const programs = await sheets.getPrograms();
  assert.ok(programs.length > 0);
  assert.strictEqual(tabs.programs.rows.length, programRowsBeforeRead);

  // Existing rows survive the append-only schema migration.
  const applications = await sheets.listApplications();
  assert.strictEqual(applications.length, 1);
  assert.strictEqual(applications[0].batch, "Batch 154");
  assert.ok(tabs.applications.headers.includes("review_scope"));
  assert.ok(tabs.applications.headers.includes("tracking_number"));

  const correction = await sheets.reviewApplicationAndProof({
    applicationId: "A1",
    paymentId: "PAY1",
    decision: "rejected",
    scope: "proof",
    reviewer: "admin@example.com",
    note: "Please upload a clearer receipt.",
  });
  assert.strictEqual(correction.application.status, "pending");
  assert.strictEqual(correction.payment.status, "rejected");
  assert.strictEqual(correction.application.review_scope, "proof");
  assert.strictEqual(rowObject("applications", "application_id", "A1").status, "pending");
  assert.strictEqual(rowObject("payments", "payment_id", "PAY1").status, "rejected");
  assert.ok(tabs.payments.headers.includes("review_note"));
  await assert.rejects(
    sheets.reviewApplicationAndProof({
      applicationId: "A1",
      paymentId: "PAY1",
      decision: "approved",
      scope: "combined",
      reviewer: "admin@example.com",
    }),
    /replacement proof/,
  );

  const replacement = await sheets.addPayment({
    application_id: "A1",
    passer_id: "P1",
    email: "member@example.com",
    batch: "Batch 154",
    drive_file_id: "drive-2",
    file_url: "https://drive.example/2",
    resubmission: true,
  });
  assert.strictEqual(replacement.status, "pending");
  assert.strictEqual(rowObject("applications", "application_id", "A1").status, "submitted");

  const approval = await sheets.reviewApplicationAndProof({
    applicationId: "A1",
    paymentId: replacement.payment_id,
    decision: "approved",
    scope: "combined",
    reviewer: "admin@example.com",
    note: "Approved together.",
  });
  assert.strictEqual(approval.application.status, "approved");
  assert.strictEqual(approval.payment.status, "approved");
  assert.strictEqual(approval.membership.renewal_count, 1);
  assert.strictEqual(tabs.renewal_logs.rows.length, 1);
  assert.ok(tabs.renewal_logs.headers.includes("idempotency_key"));

  const duplicate = await sheets.reviewApplicationAndProof({
    applicationId: "A1",
    paymentId: replacement.payment_id,
    decision: "approved",
    scope: "combined",
    reviewer: "admin@example.com",
    note: "Approved together.",
  });
  assert.strictEqual(duplicate.changed, false);
  assert.strictEqual(tabs.renewal_logs.rows.length, 1);
  assert.strictEqual(rowObject("memberships", "passer_id", "P1").renewal_count, "1");

  const trackingResult = await sheets.updateApplicationTracking("A1", {
    trackingNumber: "JT123",
    trackingStatus: "Out for delivery",
    trackingUrl: "https://courier.example/JT123",
  }, "admin@example.com");
  const tracked = trackingResult.application;
  assert.strictEqual(trackingResult.changed, true);
  assert.strictEqual(tracked.tracking_number, "JT123");
  assert.strictEqual(rowObject("applications", "application_id", "A1").tracking_status, "Out for delivery");
  const activityCount = tabs.activity_logs.rows.length;
  const duplicateTracking = await sheets.updateApplicationTracking("A1", {
    trackingNumber: "JT123",
    trackingStatus: "Out for delivery",
    trackingUrl: "https://courier.example/JT123",
  }, "admin@example.com");
  assert.strictEqual(duplicateTracking.changed, false);
  assert.strictEqual(tabs.activity_logs.rows.length, activityCount);
  await assert.rejects(
    sheets.updateApplicationTracking("A1", {
      trackingUrl: "http://courier.example/insecure",
    }, "admin@example.com"),
    /HTTPS/,
  );
  await assert.rejects(
    sheets.updateApplicationTracking("A1", {
      trackingUrl: "https://user:password@courier.example/JT123",
    }, "admin@example.com"),
    /credentials/,
  );
  await assert.rejects(
    sheets.updateApplicationTracking("A1", {
      trackingNumber: "\n",
      trackingStatus: "Pending",
    }, "admin@example.com"),
    /invalid characters/,
  );

  const passer = await sheets.getPasserById("P1");
  assert.ok(passer);
  await assert.rejects(
    sheets.renewMembershipForPasser(passer, {
      adminEmail: "admin@example.com",
      idempotencyKey: "\n",
    }),
    /Invalid idempotency key/,
  );
  const renewalCount = tabs.renewal_logs.rows.length;
  const firstRenewal = await sheets.renewMembershipForPasser(passer, {
    adminEmail: "admin@example.com",
    periodMonths: 12,
    reason: "Manual test renewal",
    idempotencyKey: "manual-renewal-test",
  });
  const replayedRenewal = await sheets.renewMembershipForPasser(passer, {
    adminEmail: "admin@example.com",
    periodMonths: 12,
    reason: "Manual test renewal",
    idempotencyKey: "manual-renewal-test",
  });
  assert.strictEqual(firstRenewal.replayed, false);
  assert.strictEqual(replayedRenewal.replayed, true);
  assert.strictEqual(tabs.renewal_logs.rows.length, renewalCount + 1);
  assert.strictEqual(
    replayedRenewal.membership.renewal_count,
    firstRenewal.membership.renewal_count,
  );

  // Full second-member flow: optional testimonial, application-only feedback,
  // testimonial resubmission while the proof stays pending, then approval.
  tabs.passers.rows.push([
    "P2",
    "NCB",
    "Second Member",
    "second@example.com",
    "imported",
    "qr-2",
    "2026-12-26T00:00:00.000Z",
    "Batch 155",
  ]);
  const secondPasser = await sheets.getPasserById("P2");
  assert.ok(secondPasser);
  const secondApplication = await sheets.addApplication({
    passer_id: secondPasser.passer_id,
    email: secondPasser.email,
    program_code: secondPasser.program_code,
    batch: secondPasser.batch,
    testimonial: "",
  });
  const testimonialUpdate = await sheets.updateApplicationTestimonial(
    secondApplication.application_id,
    "Optional experience",
    secondPasser.email,
  );
  assert.strictEqual(testimonialUpdate.testimonial, "Optional experience");
  assert.strictEqual(testimonialUpdate.status, "pending");

  const secondProof = await sheets.addPayment({
    application_id: secondApplication.application_id,
    passer_id: secondPasser.passer_id,
    email: secondPasser.email,
    batch: secondPasser.batch,
    drive_file_id: "drive-second-1",
    file_url: "https://drive.example/second-1",
  });
  const applicationCorrection = await sheets.reviewApplicationAndProof({
    applicationId: secondApplication.application_id,
    paymentId: secondProof.payment_id,
    decision: "rejected",
    scope: "application",
    reviewer: "admin@example.com",
    note: "Please correct the testimonial.",
  });
  assert.strictEqual(applicationCorrection.application.status, "rejected");
  assert.strictEqual(applicationCorrection.payment.status, "pending");

  const resubmitted = await sheets.updateApplicationTestimonial(
    secondApplication.application_id,
    "Corrected testimonial",
    secondPasser.email,
  );
  assert.strictEqual(resubmitted.status, "pending");
  assert.strictEqual(resubmitted.testimonial, "Corrected testimonial");
  assert.strictEqual(
    rowObject("payments", "payment_id", secondProof.payment_id).status,
    "pending",
  );

  const secondApproval = await sheets.reviewApplicationAndProof({
    applicationId: secondApplication.application_id,
    paymentId: secondProof.payment_id,
    decision: "approved",
    scope: "combined",
    reviewer: "admin@example.com",
    note: "Approved after corrections.",
  });
  assert.strictEqual(secondApproval.application.status, "approved");
  assert.strictEqual(secondApproval.payment.status, "approved");
  assert.strictEqual(secondApproval.membership.renewal_count, 1);

  // A duplicate email must never override a different stable passer ID during
  // review, membership renewal, or passer status updates.
  tabs.passers.rows[0][4] = "imported";
  const firstMembershipCount = rowObject("memberships", "passer_id", "P1").renewal_count;
  tabs.passers.rows.push([
    "P3",
    "NCB",
    "Duplicate Email Member",
    "member@example.com",
    "imported",
    "qr-3",
    "2026-12-26T00:00:00.000Z",
    "Batch 155",
  ]);
  const thirdApplication = await sheets.addApplication({
    passer_id: "P3",
    email: "member@example.com",
    program_code: "NCB",
    batch: "Batch 155",
  });
  const thirdPayment = await sheets.addPayment({
    application_id: thirdApplication.application_id,
    passer_id: "P3",
    email: "member@example.com",
    batch: "Batch 155",
    drive_file_id: "drive-third",
    file_url: "https://drive.example/third",
  });
  const thirdApproval = await sheets.reviewApplicationAndProof({
    applicationId: thirdApplication.application_id,
    paymentId: thirdPayment.payment_id,
    decision: "approved",
    scope: "combined",
    reviewer: "admin@example.com",
    note: "Approved the ID-owned record.",
  });
  assert.strictEqual(thirdApproval.passer.passer_id, "P3");
  assert.strictEqual(thirdApproval.membership.passer_id, "P3");
  assert.strictEqual(thirdApproval.membership.renewal_count, 1);
  assert.strictEqual(
    rowObject("memberships", "passer_id", "P1").renewal_count,
    firstMembershipCount,
  );
  assert.strictEqual(rowObject("passers", "passer_id", "P1").status, "imported");
  assert.strictEqual(rowObject("passers", "passer_id", "P3").status, "member");

  // Legacy blank-ID membership rows retain a narrowly scoped email fallback.
  const legacyValues = {
    membership_id: "M_legacy",
    passer_id: "",
    email: "legacy@example.com",
    program_code: "NCB",
    valid_from: "2026-01-01",
    valid_until: "2028-01-01",
    renewal_period_months: "24",
    renewal_count: "2",
  };
  tabs.memberships.rows.push(
    tabs.memberships.headers.map((header) => legacyValues[header] || ""),
  );
  const legacyMembership = await sheets.getMembershipByPasserId(
    "P_legacy",
    "legacy@example.com",
  );
  assert.strictEqual(legacyMembership.membership_id, "M_legacy");
  assert.strictEqual(
    await sheets.getMembershipByPasserId("P_missing", "member@example.com"),
    null,
    "email must not select an ID-owned membership belonging to someone else",
  );
  tabs.memberships.rows.push(
    tabs.memberships.headers.map((header) => legacyValues[header] || ""),
  );
  assert.strictEqual(
    await sheets.getMembershipByPasserId("P_legacy", "legacy@example.com"),
    null,
    "ambiguous legacy email matches must not update an arbitrary row",
  );

  // Admin edits can still persist a missing seed program exactly once.
  const programRowsBeforeEdit = tabs.programs.rows.length;
  await sheets.upsertProgram("ncb", { fee: 425 });
  assert.strictEqual(tabs.programs.rows.length, programRowsBeforeEdit + 1);
  await sheets.upsertProgram("NCB", { fee: 450 });
  assert.strictEqual(tabs.programs.rows.length, programRowsBeforeEdit + 1);
  assert.strictEqual(rowObject("programs", "code", "NCB").fee, "450");

  // Failed-student deletion removes the page and revokes only QR/profile access.
  const failedPage = await sheets.createStudentPage({
    passer_id: "P2",
    title: "Second Member failed page",
  }, "admin@example.com");
  const failedMembershipBefore = await sheets.getMembershipByPasserId(
    "P2",
    "second@example.com",
  );
  assert.ok(failedMembershipBefore);
  const deletedFailedPage = await sheets.deleteStudentPage(
    failedPage.page_id,
    "admin@example.com",
    { markFailed: true, reason: "Failed examinee test" },
  );
  assert.strictEqual(deletedFailedPage.status, "deleted");
  assert.strictEqual(deletedFailedPage.exam_status, "failed");
  assert.strictEqual(rowObject("pages", "page_id", failedPage.page_id).status, "deleted");
  assert.strictEqual((await sheets.getPasserById("P2"))?.qr_token, "");
  assert.strictEqual(await sheets.getPasserByToken("qr-2"), null);
  assert.strictEqual(
    (await sheets.getMembershipByPasserId("P2", "second@example.com"))?.membership_id,
    failedMembershipBefore.membership_id,
    "failed-student deletion must preserve membership records",
  );
  assert.ok(
    tabs.page_logs.rows.some(
      (row) => row[tabs.page_logs.headers.indexOf("action")] === "deleted",
    ),
    "page deletion must retain an audit log",
  );
  assert.ok(
    tabs.activity_logs.rows.some(
      (row) => row[tabs.activity_logs.headers.indexOf("action")] === "passer.qr_revoked",
    ),
    "QR revocation must retain an audit log",
  );

  // Ordinary page deletion keeps the existing page-only scope and QR token.
  const ordinaryPage = await sheets.createStudentPage({
    passer_id: "P3",
    title: "Third Member ordinary page",
  }, "admin@example.com");
  await sheets.deleteStudentPage(ordinaryPage.page_id, "admin@example.com");
  assert.strictEqual((await sheets.getPasserById("P3"))?.qr_token, "qr-3");

  // Guided drafts accept their first proof without becoming submitted records.
  const guidedPasserRow = tabs.passers.headers.map((header) => ({
    passer_id: "P_guided",
    program_code: "NCB",
    full_name: "Guided Student",
    email: "guided@example.com",
    status: "imported",
    qr_token: "qr-guided",
    imported_at: "2026-12-26T00:00:00.000Z",
    batch: "Batch 156",
  }[header] || ""));
  tabs.passers.rows.push(guidedPasserRow);
  const guidedDraft = await sheets.addApplication({
    passer_id: "P_guided",
    email: "guided@example.com",
    program_code: "NCB",
    batch: "Batch 156",
    testimonial: "Guided experience",
    pictureConsent: "no",
    draft: true,
  });
  const guidedProof = await sheets.addPayment({
    application_id: guidedDraft.application_id,
    passer_id: "P_guided",
    email: "guided@example.com",
    batch: "Batch 156",
    drive_file_id: "drive-guided",
    file_url: "https://drive.example/guided",
  });
  assert.strictEqual(guidedProof.status, "pending");
  assert.strictEqual(
    rowObject("applications", "application_id", guidedDraft.application_id).status,
    "draft",
    "proof collection must preserve the guided draft",
  );
  const incompleteDraft = await sheets.addApplication({
    passer_id: "P_guided",
    email: "guided@example.com",
    program_code: "NCB",
    batch: "Batch 156",
    testimonial: "Missing consent",
    draft: true,
  });
  await assert.rejects(
    sheets.addPayment({
      application_id: incompleteDraft.application_id,
      passer_id: "P_guided",
      email: "guided@example.com",
      drive_file_id: "drive-incomplete",
      file_url: "https://drive.example/incomplete",
    }),
    /picture consent/,
  );

  // An eligible legacy row is resumed in place, then collects proof and
  // finalizes without creating a replacement application or losing details.
  const legacyDraft = await sheets.addApplication({
    passer_id: "P_legacy_resume",
    email: "legacy-resume@example.com",
    program_code: "NCB",
    batch: "Batch 156",
    testimonial: "",
    details: { first_name: "Legacy", course: "Legacy course" },
  });
  const resumed = await sheets.updateApplicationDraft(
    legacyDraft.application_id,
    { testimonial: "Legacy resumed experience", pictureConsent: "no" },
    "legacy-resume@example.com",
  );
  assert.strictEqual(resumed.application_id, legacyDraft.application_id);
  assert.strictEqual(resumed.status, "draft");
  assert.strictEqual(resumed.first_name, "Legacy");
  assert.strictEqual(resumed.course, "Legacy course");
  assert.strictEqual(rowObject("applications", "application_id", legacyDraft.application_id).status, "draft");
  const resumeAudit = tabs.activity_logs.rows[tabs.activity_logs.rows.length - 1];
  assert.strictEqual(resumeAudit[tabs.activity_logs.headers.indexOf("action")], "application.draft_resumed");
  const resumedProof = await sheets.addPayment({
    application_id: legacyDraft.application_id,
    passer_id: "P_legacy_resume",
    email: "legacy-resume@example.com",
    batch: "Batch 156",
    drive_file_id: "drive-legacy-resumed",
    file_url: "https://drive.example/legacy-resumed",
  });
  assert.strictEqual(resumedProof.application_id, legacyDraft.application_id);
  assert.strictEqual(rowObject("applications", "application_id", legacyDraft.application_id).status, "draft");
  const finalizedResumed = await sheets.updateApplicationDetails(
    legacyDraft.application_id,
    { details: { course: "Finalized legacy course" }, signatureConfirmed: true },
    "legacy-resume@example.com",
  );
  assert.strictEqual(finalizedResumed.application_id, legacyDraft.application_id);
  assert.strictEqual(finalizedResumed.status, "pending");
  assert.strictEqual(finalizedResumed.course, "Finalized legacy course");
  assert.strictEqual(rowObject("payments", "payment_id", resumedProof.payment_id).application_id, legacyDraft.application_id);

  // Rejected historical proof is not deleted or converted into a fresh draft.
  const lockedLegacy = await sheets.addApplication({
    passer_id: "P_legacy_locked",
    email: "legacy-locked@example.com",
    program_code: "NCB",
    batch: "Batch 156",
    testimonial: "",
  });
  const lockedProof = await sheets.addPayment({
    application_id: lockedLegacy.application_id,
    passer_id: "P_legacy_locked",
    email: "legacy-locked@example.com",
    drive_file_id: "drive-legacy-locked",
    file_url: "https://drive.example/legacy-locked",
  });
  await sheets.reviewApplicationAndProof({
    applicationId: lockedLegacy.application_id,
    paymentId: lockedProof.payment_id,
    decision: "rejected",
    scope: "proof",
    reviewer: "admin@example.com",
    note: "Keep this historical proof locked.",
  });
  const lockedBefore = rowObject("applications", "application_id", lockedLegacy.application_id);
  await assert.rejects(
    sheets.updateApplicationDraft(
      lockedLegacy.application_id,
      { testimonial: "Should not resume", pictureConsent: "yes" },
      "legacy-locked@example.com",
    ),
    /not ready to resume/,
  );
  assert.strictEqual(
    rowObject("applications", "application_id", lockedLegacy.application_id).status,
    lockedBefore.status,
  );
  assert.strictEqual(
    rowObject("applications", "application_id", lockedLegacy.application_id).testimonial,
    lockedBefore.testimonial,
  );
  assert.strictEqual(rowObject("payments", "payment_id", lockedProof.payment_id).status, "rejected");

  // Finalize that same draft, then correct all related records in one operation.
  await sheets.updateApplicationDetails(guidedDraft.application_id, {
    details: { course: "Before override" },
    signatureConfirmed: true,
  }, "guided@example.com");
  tabs.memberships.rows.push(tabs.memberships.headers.map((header) => ({
    membership_id: "M_guided",
    passer_id: "P_guided",
    email: "guided@example.com",
    program_code: "NCB",
    valid_from: "2026-01-01",
    valid_until: "2028-01-01",
    renewal_period_months: "24",
    renewal_count: "0",
    last_renewed_at: "",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    notes: "",
  }[header] || "")));
  const auditBeforeOverride = tabs.activity_logs.rows.length;
  const overridden = await sheets.overrideStudentRecord({
    passerId: "P_guided",
    applicationId: guidedDraft.application_id,
    paymentId: guidedProof.payment_id,
    adminEmail: "admin@example.com",
    reason: "Verified corrected student record",
    fullName: "Corrected Student",
    email: "corrected-guided@example.com",
    programCode: "CFRS",
    batch: "Batch 157",
    testimonial: "Corrected testimonial",
    details: { course: "Corrected course" },
    paymentDate: "2026-12-25",
    paymentReference: "REF-CORRECTED",
  });
  assert.strictEqual(overridden.changed, true);
  assert.strictEqual(overridden.application.application_id, guidedDraft.application_id);
  assert.strictEqual(overridden.application.status, "pending");
  assert.strictEqual(overridden.application.picture_consent, "no");
  assert.strictEqual(overridden.application.testimonial, "Corrected testimonial");
  assert.strictEqual(overridden.application.course, "Corrected course");
  assert.strictEqual(overridden.application.first_name, "Corrected");
  assert.strictEqual(overridden.application.last_name, "Student");
  assert.strictEqual(overridden.payment.payment_id, guidedProof.payment_id);
  assert.strictEqual(overridden.payment.payment_date, "2026-12-25");
  assert.strictEqual(overridden.payment.payment_reference, "REF-CORRECTED");
  assert.strictEqual(overridden.payment.status, "pending");
  assert.strictEqual(overridden.membership.membership_id, "M_guided");
  assert.strictEqual(overridden.membership.program_code, "CFRS");
  assert.strictEqual(overridden.membership.valid_until, "2028-01-01");
  assert.strictEqual(rowObject("passers", "passer_id", "P_guided").full_name, "Corrected Student");
  assert.strictEqual(rowObject("applications", "application_id", guidedDraft.application_id).course, "Corrected course");
  assert.strictEqual(rowObject("payments", "payment_id", guidedProof.payment_id).payment_reference, "REF-CORRECTED");
  assert.strictEqual(tabs.activity_logs.rows.length, auditBeforeOverride + 1);
  const overrideAudit = tabs.activity_logs.rows[tabs.activity_logs.rows.length - 1];
  assert.strictEqual(overrideAudit[tabs.activity_logs.headers.indexOf("action")], "application.admin_overridden");
  assert.match(overrideAudit[tabs.activity_logs.headers.indexOf("note")], /Verified corrected student record/);
  const splitNameOverride = await sheets.overrideStudentRecord({
    passerId: "P_guided",
    applicationId: guidedDraft.application_id,
    adminEmail: "admin@example.com",
    reason: "Corrected split name fields",
    details: { first_name: "Split", middle_name: "", last_name: "Name" },
  });
  assert.strictEqual(splitNameOverride.passer.full_name, "Split Name");
  assert.strictEqual(splitNameOverride.application.first_name, "Split");
  assert.strictEqual(splitNameOverride.application.last_name, "Name");
  await assert.rejects(
    sheets.overrideStudentRecord({
      passerId: "P_guided",
      applicationId: guidedDraft.application_id,
      adminEmail: "admin@example.com",
      reason: "",
      fullName: "Should Not Save",
    }),
    /reason/,
  );
  await assert.rejects(
    sheets.overrideStudentRecord({
      passerId: "P_guided",
      applicationId: guidedDraft.application_id,
      adminEmail: "admin@example.com",
      reason: "Crafted consent change",
      details: { picture_consent: "yes" },
    }),
    /controlled by the student/,
  );

  console.log("Sheets workflow tests: all passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
