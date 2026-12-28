/* Focused app-feature tests: PDF generation, storage, and session selection. */
const assert = require("assert");
const fs = require("fs");
const ts = require("typescript");
const { PDFDocument } = require("pdf-lib");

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

// These tests must never fall back to a real spreadsheet or Drive folder.
delete process.env.GOOGLE_APP_DATA_SHEET_ID;
delete process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID;

const appData = require("../lib/google/app-data.ts");
const pdf = require("../lib/application-pdf.ts");
const drive = require("../lib/application-pdf-drive.ts");
const demo = require("../lib/demo-data.ts");
const { buildMonitorRows } = require("../lib/monitoring.ts");
const { getApplicationWorkflowState } = require("../lib/workflow.ts");
const membershipId = require("../lib/membership-id-pdf.ts");

function loadTs(relativePath, stubs = {}) {
  const source = fs.readFileSync(require("path").join(__dirname, "..", relativePath), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: relativePath,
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

const sessionRows = [
  { email: "Member@Example.com", session_id: "old-session", issued_at: "1" },
  { email: "other@example.com", session_id: "other-session", issued_at: "2" },
  { email: "member@example.com", session_id: "new-session", issued_at: "3" },
];
assert.strictEqual(
  appData.latestRowForEmail(sessionRows, " MEMBER@example.com ")?.session_id,
  "new-session",
);
assert.strictEqual(
  appData.latestRowForEmail(
    [...sessionRows, { email: "member@example.com", session_id: "", issued_at: "4" }],
    "member@example.com",
  )?.session_id,
  "",
  "a revocation row invalidates the previous session",
);
assert.strictEqual(appData.isAppDataConfigured(), false);
assert.strictEqual(
  appData.safeDriveFileUrl("https://drive.google.com/file/d/file-1/view", "file-1"),
  "https://drive.google.com/file/d/file-1/view",
);
assert.strictEqual(
  appData.safeDriveFileUrl("javascript:alert(1)", "file-1"),
  "https://drive.google.com/file/d/file-1/view",
);
assert.strictEqual(appData.safeDriveFileUrl("", "file with spaces"),
  "https://drive.google.com/file/d/file%20with%20spaces/view");

function testDemoDataIsSynthetic() {
  assert.ok(demo.DEMO_PASSERS.length >= 4);
  for (const passer of demo.DEMO_PASSERS) {
    assert.match(passer.passer_id, /^DEMO_/);
    assert.match(passer.email, /@example\.invalid$/);
    assert.doesNotMatch(passer.full_name, /Chamaine/i);
  }
  for (const payment of demo.DEMO_PAYMENTS) {
    assert.strictEqual(payment.drive_file_id, "");
    assert.strictEqual(payment.file_url, "");
  }
  const rows = buildMonitorRows(
    demo.DEMO_APPLICATIONS,
    demo.DEMO_PAYMENTS,
    demo.DEMO_PASSERS,
  );
  const states = Object.fromEntries(
    rows.map((row) => [
      row.application_id,
      getApplicationWorkflowState(row, row.payments),
    ]),
  );
  assert.deepStrictEqual(states, {
    DEMO_A001: "awaiting_proof",
    DEMO_A002: "awaiting_review",
    DEMO_A003: "needs_resubmission",
    DEMO_A004: "approved",
  });
}

function testMembershipUi() {
  const root = require("path").join(__dirname, "..");
  const read = (relativePath) => fs.readFileSync(require("path").join(root, relativePath), "utf8");

  assert.doesNotMatch(read("app/layout.tsx"), /FontSizeController|data-font-size/);
  assert.doesNotMatch(read("app/admin/settings/page.tsx"), /FontSizeControl|font size/i);
  assert.doesNotMatch(read("app/globals.css"), /data-font-size/);
  assert.match(read("app/admin/monitoring/page.tsx"), /<MembershipWorkspace/);
  assert.match(read("components/MembershipWorkspace.tsx"), /<ImportPage embedded \/>/);
  assert.doesNotMatch(read("components/PassersPanel.tsx"), /<ImportPage/);
  assert.match(read("components/AdminShell.tsx"), /label: "Membership"/);
  assert.match(read("components/AdminShell.tsx"), /label: "Tracking & Email"/);
  assert.doesNotMatch(read("components/AdminShell.tsx"), /label: "Import Passers"/);
  assert.doesNotMatch(read("app/admin/monitoring/page.tsx"), /NotificationHistory/);
  assert.doesNotMatch(read("components/MonitoringBoard.tsx"), /updateTracking/);
}

async function testMasterSheetGuard() {
  const previousAppData = process.env.GOOGLE_APP_DATA_SHEET_ID;
  const previousMaster = process.env.GOOGLE_SHEET_ID;
  process.env.GOOGLE_APP_DATA_SHEET_ID = "same-sheet";
  process.env.GOOGLE_SHEET_ID = "same-sheet";
  try {
    await assert.rejects(
      () => appData.getActiveSessionId("member@example.com"),
      /must be different from the master member Sheet/,
    );
  } finally {
    if (previousAppData === undefined) delete process.env.GOOGLE_APP_DATA_SHEET_ID;
    else process.env.GOOGLE_APP_DATA_SHEET_ID = previousAppData;
    if (previousMaster === undefined) delete process.env.GOOGLE_SHEET_ID;
    else process.env.GOOGLE_SHEET_ID = previousMaster;
  }
}

async function testStorageDefaults() {
  assert.strictEqual(await appData.getActiveSessionId("member@example.com"), null);
}

async function testPdf() {
  const sampleBuffer = await pdf.buildMembershipApplicationPdf(
    pdf.sampleMembershipApplicationPdfInput(),
  );
  assert.strictEqual(sampleBuffer.subarray(0, 5).toString(), "%PDF-");
  const sampleDocument = await PDFDocument.load(sampleBuffer);
  assert.strictEqual(sampleDocument.getPageCount(), 1);
  assert.match(sampleDocument.getTitle() || "", /Sample/);
  assert.strictEqual(
    pdf.membershipPdfFileName("A_unsafe/id"),
    "ACTI_Membership_Application_A_unsafeid.pdf",
  );
  assert.strictEqual(pdf.pdfSafeText("A\u0000B"), "AB");

  const ownBuffer = await pdf.buildMembershipApplicationPdf({
    applicationId: "A_test",
    fullName: "Juan Dela Cruz",
    email: "member@example.com",
    programCode: "NCB",
    programName: "National Certified Bookkeepers",
    batch: "Batch 154",
    status: "pending",
    appliedAt: "2026-12-26T00:00:00.000Z",
    testimonial: "A synthetic testimonial for PDF regression testing.",
  });
  const ownDocument = await PDFDocument.load(ownBuffer);
  assert.strictEqual(ownDocument.getPageCount(), 1);
  assert.doesNotMatch(ownDocument.getTitle() || "", /Sample/);

  const longBuffer = await pdf.buildMembershipApplicationPdf({
    ...pdf.sampleMembershipApplicationPdfInput(),
    testimonial: "A long synthetic testimonial for pagination testing. ".repeat(180),
  });
  const longDocument = await PDFDocument.load(longBuffer);
  assert.ok(longDocument.getPageCount() > 1, "long testimonials paginate safely");
}

async function testMembershipIdPdf() {
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  const input = {
    applicationId: "A_test",
    membershipId: "M_TEST001",
    fullName: "Juan Dela Cruz",
    firstName: "Juan",
    middleName: "",
    lastName: "Dela Cruz",
    programCode: "CFRS",
    programName: "Certified Financial Reporting Specialist",
    headingLabel: "Institute of Accounting Technologists, Inc. (IAT)",
    validFrom: "2026-12-26",
    validUntil: "2028-12-26",
    signature: { buffer: image, mime: "image/png" },
    logo: { buffer: image, mime: "image/png" },
  };
  const buffer = await membershipId.buildMembershipIdPdf(input);
  const document = await PDFDocument.load(buffer);
  assert.strictEqual(document.getPageCount(), 1);
  assert.strictEqual(
    membershipId.membershipIdFileName("CFRS", "Dela Cruz"),
    "CFRS-MEMB-ID-Dela Cruz.pdf",
  );
  assert.deepStrictEqual(
    membershipId.resolveApplicantNames({ fullName: "Juan Dela Cruz" }),
    { firstName: "Juan", middleName: "", lastName: "Dela Cruz" },
  );
  assert.deepStrictEqual(
    membershipId.resolveApplicantNames({ fullName: "Juan Dela Cruz Jr" }),
    { firstName: "Juan", middleName: "", lastName: "Dela Cruz Jr" },
    "name suffixes must remain in the membership ID",
  );

  // The longer IBPTP heading must also fit without dropping words.
  const longHeading = await membershipId.buildMembershipIdPdf({
    ...input,
    programCode: "CBLP",
    headingLabel: "Institute of Business Paralegals and Tax Professionals, Inc. (IBPTP)",
  });
  assert.strictEqual((await PDFDocument.load(longHeading)).getPageCount(), 1);
}

async function testDriveIsDisabledWithoutExplicitConfiguration() {
  const result = await drive.saveApplicationPdfToDrive({
    application: {
      application_id: "A_test",
      passer_id: "P_test",
      email: "member@example.com",
      program_code: "NCB",
      batch: "Batch 154",
      status: "pending",
      applied_at: "2026-12-26T00:00:00.000Z",
      testimonial: "",
    },
    passer: {
      passer_id: "P_test",
      program_code: "NCB",
      batch: "Batch 154",
      full_name: "Test Student",
      email: "member@example.com",
      status: "imported",
      qr_token: "qr-test",
      imported_at: "2026-12-26T00:00:00.000Z",
    },
  });
  assert.strictEqual(result.status, "not_configured");
  assert.strictEqual(result.previewUrl, "/api/applications/A_test/pdf");
  assert.strictEqual(result.driveUrl, undefined);
}

async function testDriveSaveBehavior() {
  const previousPdfFolder = process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID;
  const previousProofFolder = process.env.GOOGLE_DRIVE_FOLDER_ID;
  process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID = "pdf-folder";
  process.env.GOOGLE_DRIVE_FOLDER_ID = "proof-folder";
  const existing = true;
  let uploads = 0;
  let metadataWrites = 0;
  const input = {
    application: {
      application_id: "A_test",
      passer_id: "P_test",
      email: "member@example.com",
      program_code: "NCB",
      batch: "Batch 154",
      status: "pending",
      applied_at: "2026-12-26T00:00:00.000Z",
      testimonial: "Synthetic",
    },
    passer: {
      passer_id: "P_test",
      program_code: "NCB",
      batch: "Batch 154",
      full_name: "Test Student",
      email: "member@example.com",
      status: "imported",
      qr_token: "qr-test",
      imported_at: "2026-12-26T00:00:00.000Z",
    },
  };
  const driveModule = loadTs("lib/application-pdf-drive.ts", {
    "./application-pdf": {
      buildMembershipApplicationPdf: async () => Buffer.from("%PDF-test"),
      membershipPdfFileName: () => "ACTI_Membership_Application_A_test.pdf",
    },
    "./google/app-data": {
      getApplicationDocument: async () => existing ? {
        application_id: "A_test",
        passer_id: "P_test",
        email: "member@example.com",
        drive_file_id: "old-file",
        file_url: "https://drive.google.com/file/d/old-file/view",
        file_name: "old.pdf",
        created_at: "2026-12-26T00:00:00.000Z",
      } : null,
      isAppDataConfigured: () => true,
      recordApplicationDocument: async () => {
        metadataWrites += 1;
        return true;
      },
    },
    "./google/sheets": { listAdminEmails: async () => ["admin@example.com"] },
    "./google/drive": {
      uploadToDrive: async (_buffer, _name, _mime, options) => {
        uploads += 1;
        assert.strictEqual(options.rootFolderId, "pdf-folder");
        return {
          id: "new-file",
          url: "https://drive.google.com/file/d/new-file/view",
        };
      },
    },
  });
  try {
    const duplicate = await driveModule.saveApplicationPdfToDrive(input);
    assert.strictEqual(duplicate.duplicate, true);
    assert.strictEqual(uploads, 0);

    const updated = await driveModule.saveApplicationPdfToDrive(input, { force: true });
    assert.strictEqual(updated.driveFileId, "new-file");
    assert.strictEqual(uploads, 1);
    assert.strictEqual(metadataWrites, 1);
  } finally {
    if (previousPdfFolder === undefined) delete process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID;
    else process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID = previousPdfFolder;
    if (previousProofFolder === undefined) delete process.env.GOOGLE_DRIVE_FOLDER_ID;
    else process.env.GOOGLE_DRIVE_FOLDER_ID = previousProofFolder;
  }
}

async function testDriveRegenerationBehavior() {
  let replacements = 0;
  let uploads = 0;
  let generatedInput;
  const application = {
    application_id: "A_test",
    passer_id: "P_test",
    email: "member@example.com",
    program_code: "NCB",
    batch: "Batch 154",
    status: "pending",
    applied_at: "2026-12-26T00:00:00.000Z",
    testimonial: "Corrected testimonial",
    course: "Corrected course",
    picture_consent: "no",
  };
  const passer = {
    passer_id: "P_test",
    program_code: "NCB",
    batch: "Batch 154",
    full_name: "Corrected Student",
    email: "member@example.com",
    status: "imported",
    qr_token: "qr-test",
    imported_at: "2026-12-26T00:00:00.000Z",
  };
  const existing = {
    application_id: "A_test",
    passer_id: "P_test",
    email: "member@example.com",
    drive_file_id: "old-file",
    file_url: "https://drive.google.com/file/d/old-file/view",
    file_name: "old.pdf",
    created_at: "2026-12-26T00:00:00.000Z",
  };
  const moduleWithDocument = loadTs("lib/application-pdf-drive.ts", {
    "./application-pdf": {
      buildMembershipApplicationPdf: async (input) => {
        generatedInput = input;
        return Buffer.from("%PDF-corrected");
      },
      membershipPdfFileName: () => "ACTI_Membership_Application_A_test.pdf",
    },
    "./google/app-data": {
      getApplicationDocument: async () => existing,
      isAppDataConfigured: () => true,
      recordApplicationDocument: async () => true,
    },
    "./google/sheets": { listAdminEmails: async () => [] },
    "./google/drive": {
      replaceDriveFile: async (fileId, buffer, name, mime) => {
        replacements += 1;
        assert.strictEqual(fileId, "old-file");
        assert.strictEqual(buffer.toString(), "%PDF-corrected");
        assert.strictEqual(name, "old.pdf");
        assert.strictEqual(mime, "application/pdf");
        return { id: "old-file", url: existing.file_url };
      },
      uploadToDrive: async () => {
        uploads += 1;
        return { id: "unexpected-new-file", url: "https://drive.example/unexpected" };
      },
    },
  });
  const replaced = await moduleWithDocument.regenerateApplicationPdfInDrive({
    application,
    passer,
    payment: { payment_reference: "REF-CORRECTED", status: "pending" },
  });
  assert.strictEqual(replaced.status, "replaced");
  assert.strictEqual(replaced.driveFileId, "old-file");
  assert.strictEqual(replacements, 1);
  assert.strictEqual(uploads, 0, "replacement must not create another Drive file");
  assert.strictEqual(generatedInput.details.course, "Corrected course");
  assert.strictEqual(generatedInput.payment.payment_reference, "REF-CORRECTED");
  assert.strictEqual(generatedInput.pictureConsent, "no");

  let noDocumentWrites = 0;
  const moduleWithoutDocument = loadTs("lib/application-pdf-drive.ts", {
    "./application-pdf": {
      buildMembershipApplicationPdf: async () => {
        noDocumentWrites += 1;
        return Buffer.from("%PDF-should-not-generate");
      },
      membershipPdfFileName: () => "unused.pdf",
    },
    "./google/app-data": {
      getApplicationDocument: async () => null,
      isAppDataConfigured: () => true,
      recordApplicationDocument: async () => true,
    },
    "./google/sheets": { listAdminEmails: async () => [] },
    "./google/drive": {
      replaceDriveFile: async () => {
        noDocumentWrites += 1;
        return { id: "unexpected", url: "https://drive.example/unexpected" };
      },
      uploadToDrive: async () => {
        noDocumentWrites += 1;
        return { id: "unexpected", url: "https://drive.example/unexpected" };
      },
    },
  });
  const notSaved = await moduleWithoutDocument.regenerateApplicationPdfInDrive({ application, passer });
  assert.strictEqual(notSaved.status, "not_saved");
  assert.strictEqual(noDocumentWrites, 0, "an unsolicited Drive upload must not occur");
}

async function testInternalSessionIdIsNotSerialized() {
  const authModule = loadTs("lib/google/auth.ts", {
    "next-auth/providers/google": () => ({ id: "google" }),
    "../auth-utils": { getAuthErrorDetails: () => ({}) },
    "./sheets": {
      getPasserByEmail: async () => null,
      isAdminEmail: async () => false,
    },
    "./app-data": {
      isAppDataConfigured: () => false,
      registerSession: async () => true,
      revokeSession: async () => true,
    },
  });
  const session = await authModule.authOptions.callbacks.session({
    session: {
      user: { email: "member@example.com", role: "passer" },
      expires: "2026-12-27T00:00:00.000Z",
    },
    token: {
      email: "member@example.com",
      role: "passer",
      sessionId: "internal-secret-session-id",
    },
  });
  assert.strictEqual(session.sessionId, "internal-secret-session-id");
  assert.strictEqual(Object.keys(session).includes("sessionId"), false);
  assert.strictEqual(
    JSON.stringify(session).includes("internal-secret-session-id"),
    false,
    "the internal session ID must not appear in the public NextAuth session JSON",
  );
}

async function testSessionRevocation() {
  const names = [
    "NEXTAUTH_SECRET",
    "NEXTAUTH_URL",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  names.forEach((name) => {
    process.env[name] = name === "NEXTAUTH_URL" ? "https://example.com" : "test-value";
  });
  let configured = true;
  let activeSessionId = "new-session";
  let tokenSessionId = "old-session";
  const sessionModule = loadTs("lib/session.ts", {
    "next-auth": {
      getServerSession: async () => ({
        user: { email: "member@example.com", role: "passer" },
        sessionId: tokenSessionId,
      }),
    },
    "./google/auth": { authOptions: {} },
    "./google/app-data": {
      isAppDataConfigured: () => configured,
      getActiveSessionId: async () => activeSessionId,
    },
  });
  try {
    assert.strictEqual(
      await sessionModule.getSession(),
      null,
      "an older session is revoked by a newer login",
    );
    tokenSessionId = "new-session";
    assert.strictEqual((await sessionModule.getSession())?.sessionId, "new-session");
    tokenSessionId = undefined;
    assert.strictEqual(
      await sessionModule.getSession(),
      null,
      "configured single-session mode rejects legacy tokens",
    );
    configured = false;
    assert.strictEqual(
      (await sessionModule.getSession())?.user?.email,
      "member@example.com",
      "legacy mode remains usable only while no dedicated store is configured",
    );
  } finally {
    names.forEach((name) => {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    });
  }
}

async function main() {
  testDemoDataIsSynthetic();
  testMembershipUi();
  await testMasterSheetGuard();
  await testStorageDefaults();
  await testInternalSessionIdIsNotSerialized();
  await testSessionRevocation();
  await testPdf();
  await testMembershipIdPdf();
  await testDriveIsDisabledWithoutExplicitConfiguration();
  await testDriveSaveBehavior();
  await testDriveRegenerationBehavior();
  console.log("app feature tests: all passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
