/* Operations regression tests: review states, filters, imports, XLSX, and email. */
const assert = require("assert");
const fs = require("fs");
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

const ExcelJS = require("exceljs");
const workflow = require("../lib/workflow.ts");
const monitoring = require("../lib/monitoring.ts");
const imports = require("../lib/passers-import.ts");
const trackingImports = require("../lib/tracking-import.ts");
const excel = require("../lib/excel.ts");
const email = require("../lib/email.ts");
const { buildMembershipOverview } = require("../lib/membership-overview.ts");

const application = (status = "pending", id = "A1") => ({
  application_id: id,
  passer_id: "P1",
  email: "member@example.com",
  program_code: "NCB",
  batch: "Batch 154",
  status,
  applied_at: "2026-12-26T00:00:00.000Z",
  testimonial: "",
});
const payment = (status, id = "PAY1", applicationId = "A1") => ({
  payment_id: id,
  application_id: applicationId,
  email: "member@example.com",
  batch: "Batch 154",
  drive_file_id: `drive-${id}`,
  file_url: `https://drive.example/${id}`,
  status,
  reviewed_by: "",
  reviewed_at: "",
});

// Proof-only feedback leaves the application active and editable.
const proofCorrection = application("pending");
const rejectedProof = [payment("rejected")];
assert.strictEqual(workflow.getApplicationWorkflowState(proofCorrection, rejectedProof), "needs_resubmission");
assert.strictEqual(workflow.canEditApplication(proofCorrection, rejectedProof), true);
assert.strictEqual(workflow.canUploadProof(proofCorrection, rejectedProof), true);

// Application-only feedback may edit the testimonial without replacing a
// proof that is still pending.
const applicationCorrection = application("rejected");
const pendingProof = [payment("pending")];
assert.strictEqual(workflow.getApplicationWorkflowState(applicationCorrection, pendingProof), "needs_resubmission");
assert.strictEqual(workflow.canEditApplication(applicationCorrection, pendingProof), true);
assert.strictEqual(workflow.canUploadProof(applicationCorrection, pendingProof), false);
assert.strictEqual(workflow.getApplicationWorkflowState(applicationCorrection, []), "needs_resubmission");
assert.strictEqual(workflow.canUploadProof(applicationCorrection, []), false);
assert.strictEqual(
  workflow.canUploadProof(application("pending"), []),
  true,
  "resubmitting the application unlocks proof upload",
);
assert.strictEqual(
  workflow.canUploadProof(application("rejected"), rejectedProof),
  false,
  "a combined rejection must not allow proof upload before application resubmission",
);
assert.strictEqual(
  workflow.canUploadProof(application("pending"), rejectedProof),
  true,
);
assert.strictEqual(workflow.normalizeCorrectionScope("invalid"), "proof");
assert.strictEqual(workflow.normalizeCorrectionScope("both"), "both");
assert.deepStrictEqual(
  workflow.getReviewTransition({ applicationStatus: "pending", paymentStatus: "pending", decision: "approved", scope: "combined" }),
  { applicationStatus: "approved", paymentStatus: "approved", changesPayment: true },
);
assert.deepStrictEqual(
  workflow.getReviewTransition({ applicationStatus: "pending", paymentStatus: "pending", decision: "rejected", scope: "proof" }),
  { applicationStatus: "pending", paymentStatus: "rejected", changesPayment: true },
);
assert.deepStrictEqual(
  workflow.getReviewTransition({ applicationStatus: "pending", paymentStatus: "pending", decision: "rejected", scope: "application" }),
  { applicationStatus: "rejected", paymentStatus: "pending", changesPayment: false },
);
assert.deepStrictEqual(
  workflow.getReviewTransition({ applicationStatus: "pending", paymentStatus: "pending", decision: "rejected", scope: "both" }),
  { applicationStatus: "rejected", paymentStatus: "rejected", changesPayment: true },
);
assert.deepStrictEqual(
  workflow.getReviewTransition({ applicationStatus: "rejected", paymentStatus: "pending", decision: "rejected", scope: "proof" }),
  { applicationStatus: "rejected", paymentStatus: "rejected", changesPayment: true },
);

const programs = [{
  code: "NCB",
  display_name: "NCB Program",
  heading_label: "NCB",
  theme_color: "#0E7490",
  bank_name: "Bank",
  account_name: "Account",
  account_number: "123",
  fee: 350,
}];
const passer = {
  passer_id: "P1",
  program_code: "NCB",
  batch: "Batch 154",
  full_name: "Juan Dela Cruz",
  email: "member@example.com",
  status: "imported",
  qr_token: "qr-1",
  imported_at: "2026-12-26T00:00:00.000Z",
};
const rows = monitoring.buildMonitorRows(
  [application(), { ...application("approved", "A2"), passer_id: "P2", email: "maria@example.com", program_code: "CJB", batch: "Batch 155" }],
  [payment("pending"), payment("approved", "PAY2", "A2")],
  [passer, { ...passer, passer_id: "P2", full_name: "Maria Santos", email: "maria@example.com", program_code: "CJB", batch: "Batch 155" }],
);
assert.strictEqual(rows.length, 2);
assert.strictEqual(monitoring.filterMonitorRows(rows, {
  query: "", status: "all", program: "NCB", batch: "Batch 154",
}).length, 1);
assert.strictEqual(monitoring.filterMonitorRows(rows, {
  query: "maria", status: "approved", program: "all", batch: "all",
}).length, 1);
assert.deepStrictEqual(monitoring.monitoringBatchOptions(rows), ["Batch 154", "Batch 155"]);
assert.strictEqual(monitoring.monitoringExportRow(rows[0])["Proof status"], "pending");
assert.deepStrictEqual(
  monitoring.filterMonitoringQueue(rows, "approved").map((row) => row.application_id),
  ["A2"],
);
assert.deepStrictEqual(
  monitoring.filterMonitoringQueue(rows, "queue").map((row) => row.application_id),
  ["A1"],
);
assert.strictEqual(monitoring.filterMonitoringQueue(rows, "all").length, rows.length);
// A resumed row is hidden while it is a draft, including after proof upload,
// then becomes visible to admins only when the same row is finalized.
const resumedDraft = {
  ...application("draft", "A_resumed"),
  testimonial: "Resumed experience",
  picture_consent: "no",
};
const resumedProof = payment("pending", "PAY_resumed", "A_resumed");
assert.strictEqual(
  monitoring.buildMonitorRows([resumedDraft], [resumedProof], [passer]).length,
  0,
);
assert.strictEqual(
  buildMembershipOverview({
    applications: [resumedDraft],
    payments: [resumedProof],
    passers: [passer],
    memberships: [],
    programs,
  }).pendingApplications,
  0,
);
const finalizedResumed = { ...resumedDraft, status: "pending" };
assert.deepStrictEqual(
  monitoring.buildMonitorRows([finalizedResumed], [resumedProof], [passer]).map((row) => row.application_id),
  ["A_resumed"],
);
assert.strictEqual(
  buildMembershipOverview({
    applications: [finalizedResumed],
    payments: [resumedProof],
    passers: [passer],
    memberships: [],
    programs,
  }).pendingApplications,
  1,
);

const rejectedRow = {
  ...application("rejected", "A3"),
  pay: payment("pending", "PAY3", "A3"),
  payments: [payment("pending", "PAY3", "A3")],
};
assert.strictEqual(monitoring.monitoringQueueTabForRow(rejectedRow), "reject");
const detailedExport = monitoring.monitoringExportRow({
  ...rows[0],
  first_name: "Juan",
  last_name: "Dela Cruz",
  pay: {
    ...rows[0].pay,
    payment_date: "2026-12-20",
    payment_reference: "REF-123",
  },
});
assert.strictEqual(detailedExport["First name"], "Juan");
assert.strictEqual(detailedExport["Payment date"], "2026-12-20");
assert.strictEqual(detailedExport["Payment reference"], "REF-123");

const mapped = imports.mapPasserRecords([
  { "Full Name": "Juan Dela Cruz", Email: "JUAN@example.com", Program: "NCB Program", Batch: "Batch 154" },
  { "Full Name": "Missing Program", Email: "bad@example.com", Program: "UNKNOWN", Batch: "Batch 154" },
], programs);
assert.strictEqual(mapped.items.length, 1);
assert.strictEqual(mapped.items[0].email, "juan@example.com");
assert.strictEqual(mapped.skipped, 1);
assert.match(mapped.errors[0], /Row 3/);

const tracked = trackingImports.mapTrackingRecords([
  ["application_id", "email", "tracking_number", "tracking_url", "tracking_status"],
  ["A1", "member@example.com", "TRACK123", "https://courier.example/TRACK123", "Out for delivery"],
  ["A1", "member@example.com", "DUPLICATE", "", "Pending"],
  ["A404", "", "TRACK404", "", "Pending"],
  ["A2", "other@example.com", "TRACK2", "http://insecure.example/TRACK2", "Pending"],
], [
  application(),
  { ...application("pending", "A2"), passer_id: "P2", email: "other@example.com" },
]);
assert.strictEqual(tracked.items.length, 1);
assert.strictEqual(tracked.items[0].applicationId, "A1");
assert.strictEqual(tracked.items[0].trackingNumber, "TRACK123");
assert.strictEqual(tracked.skipped, 3);
assert.strictEqual(tracked.errors.length, 3);
const ambiguous = trackingImports.mapTrackingRecords([
  ["email", "tracking_number"],
  ["member@example.com", "TRACK_AMBIGUOUS"],
], [application(), { ...application("pending", "A2"), email: "member@example.com" }]);
assert.strictEqual(ambiguous.items.length, 0);
assert.strictEqual(ambiguous.skipped, 1);
assert.match(ambiguous.errors[0], /Multiple applications/);

async function testExcelAndFiles() {
  const buffer = await excel.createMonitoringExcel(rows);
  assert.strictEqual(buffer.subarray(0, 2).toString(), "PK");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  assert.strictEqual(sheet.name, "Applications");
  assert.strictEqual(sheet.rowCount, 3);
  assert.strictEqual(sheet.getRow(1).getCell(1).value, "Full name");
  assert.strictEqual(sheet.getRow(2).getCell(4).value, "Batch 154");

  const csv = Buffer.from("full name,email,program,batch\nJuan Dela Cruz,juan@example.com,NCB,Batch 154\n");
  const csvRows = await excel.readPasserFile({ buffer: csv, fileName: "passers.csv", mimeType: "text/csv" });
  assert.strictEqual(csvRows.length, 2);
  assert.strictEqual(imports.tableToRecords(csvRows)[0].email, "juan@example.com");

  const importBook = new ExcelJS.Workbook();
  const importSheet = importBook.addWorksheet("Passers");
  importSheet.addRow(["full name", "email", "program", "batch"]);
  importSheet.addRow(["Maria Santos", "maria@example.com", "NCB", "Batch 155"]);
  const xlsx = Buffer.from(await importBook.xlsx.writeBuffer());
  const xlsxRows = await excel.readPasserFile({ buffer: xlsx, fileName: "passers.xlsx" });
  assert.strictEqual(xlsxRows.length, 2);
  assert.strictEqual(xlsxRows[1][1], "maria@example.com");
  await assert.rejects(
    excel.readPasserFile({ buffer: Buffer.from("old"), fileName: "passers.xls" }),
    /xlsx.*csv/,
  );
}

async function testEmailTemplates() {
  const correction = email.buildMembershipEmail({
    event: "application.corrections_requested",
    to: "member@example.com",
    fullName: "Juan Dela Cruz",
    applicationId: "A1",
    note: "Please upload a clearer receipt.",
    dashboardUrl: "https://example.com/dashboard",
  });
  assert.match(correction.text, /still active/);
  assert.match(correction.text, /clearer receipt/);
  assert.strictEqual(correction.text.match(/Hello Juan Dela Cruz/g)?.length, 1);
  assert.strictEqual(correction.html.match(/Hello Juan Dela Cruz/g)?.length, 1);
  const tracking = email.buildMembershipEmail({
    event: "tracking.updated",
    to: "member@example.com",
    fullName: "Juan Dela Cruz",
    applicationId: "A1",
    trackingNumber: "JT123",
    trackingUrl: "https://courier.example/JT123",
  });
  assert.match(tracking.subject, /JT123/);
  assert.match(tracking.text, /https:\/\/courier.example\/JT123/);
  assert.strictEqual(tracking.text.match(/https:\/\/courier.example\/JT123/g)?.length, 1);
  assert.strictEqual(tracking.text.match(/Hello Juan Dela Cruz/g)?.length, 1);

  const oldUrl = process.env.EMAIL_API_URL;
  const oldFrom = process.env.EMAIL_FROM;
  const oldKey = process.env.EMAIL_API_KEY;
  const oldFetch = global.fetch;
  try {
    delete process.env.EMAIL_API_URL;
    delete process.env.EMAIL_FROM;
    delete process.env.EMAIL_API_KEY;
    const skipped = await email.sendMembershipEmail({
      event: "application.submitted",
      to: "member@example.com",
      fullName: "Juan Dela Cruz",
      applicationId: "A1",
    });
    assert.strictEqual(skipped.status, "skipped");

    process.env.EMAIL_API_URL = "https://email.example/relay";
    process.env.EMAIL_FROM = "membership@example.com";
    process.env.EMAIL_API_KEY = "test-key";
    let requestBody;
    global.fetch = async (url, init) => {
      assert.strictEqual(url.toString(), "https://email.example/relay");
      assert.strictEqual(init.headers.Authorization, "Bearer test-key");
      requestBody = JSON.parse(init.body);
      return { ok: true, status: 200 };
    };
    const sent = await email.sendMembershipEmail({
      event: "tracking.updated",
      to: "member@example.com",
      fullName: "Juan Dela Cruz",
      applicationId: "A1",
      trackingNumber: "JT123",
    });
    assert.strictEqual(sent.status, "sent");
    assert.strictEqual(requestBody.to, "member@example.com");
    assert.strictEqual(requestBody.trackingNumber, "JT123");
  } finally {
    global.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.EMAIL_API_URL;
    else process.env.EMAIL_API_URL = oldUrl;
    if (oldFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = oldFrom;
    if (oldKey === undefined) delete process.env.EMAIL_API_KEY;
    else process.env.EMAIL_API_KEY = oldKey;
  }
}

async function main() {
  await testExcelAndFiles();
  await testEmailTemplates();
  console.log("operations tests: all passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
