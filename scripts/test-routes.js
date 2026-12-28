/* API route regression tests with mocked sessions and external services. */
const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const path = require("path");
const { File } = require("node:buffer");
const ts = require("typescript");
const { NextRequest } = require("next/server");
const ExcelJS = require("exceljs");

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

const workflow = require("../lib/workflow.ts");
const monitoring = require("../lib/monitoring.ts");
const trackingImports = require("../lib/tracking-import.ts");
const excel = require("../lib/excel.ts");
const proof = require("../lib/proof-upload.ts");
const httpSecurity = require("../lib/http-security.ts");
const membership = require("../lib/membership.ts");
const documents = require("../lib/documents.ts");
const applicationPdf = require("../lib/application-pdf.ts");
const applicationFields = require("../lib/application-fields.ts");
const membershipFiles = require("../lib/membership-files.ts");

const actualStubs = {
  "@/lib/workflow": workflow,
  "@/lib/monitoring": monitoring,
  "@/lib/tracking-import": trackingImports,
  "@/lib/excel": excel,
  "@/lib/proof-upload": proof,
  "@/lib/http-security": httpSecurity,
  "@/lib/membership": membership,
  "@/lib/documents": documents,
  "@/lib/application-pdf": applicationPdf,
  "@/lib/application-fields": applicationFields,
  "@/lib/membership-files": membershipFiles,
  "@/lib/application-pdf-drive": {
    applicationPdfPreviewUrl: (id) => `/api/applications/${encodeURIComponent(id)}/pdf`,
    saveApplicationPdfToDrive: async ({ application }) => ({
      status: "not_configured",
      previewUrl: `/api/applications/${encodeURIComponent(application.application_id)}/pdf`,
    }),
  },
  "@/lib/google/sheets": {},
  "@/lib/google/drive": {},
  "@/lib/notification-service": {
    membershipDashboardUrl: () => "https://example.com/dashboard",
    notifyStudent: async () => ({ status: "skipped", provider: "test" }),
  },
  "next/cache": { revalidatePath: () => undefined },
};

function loadRoute(relativePath, stubs = {}) {
  const filename = require.resolve(path.join(__dirname, "..", relativePath));
  delete require.cache[filename];
  const allStubs = { ...actualStubs, ...stubs };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(allStubs, request)) {
      return allStubs[request];
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(filename);
  } finally {
    Module._load = originalLoad;
  }
}

const csrfHeaders = {
  cookie: "app_csrf_token=test-token",
  "x-csrf-token": "test-token",
};

function jsonRequest(url, body, headers = {}) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      ...csrfHeaders,
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function formRequest(url, file) {
  const form = new FormData();
  form.set("website", "");
  form.set("file", file);
  return new NextRequest(url, {
    method: "POST",
    headers: csrfHeaders,
    body: form,
  });
}

async function bodyOf(response) {
  return response.json().catch(() => ({}));
}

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
const application = {
  application_id: "A1",
  passer_id: "P1",
  email: "member@example.com",
  program_code: "NCB",
  batch: "Batch 154",
  status: "pending",
  applied_at: "2026-12-26T00:00:00.000Z",
  testimonial: "",
};
const payment = {
  payment_id: "PAY1",
  application_id: "A1",
  email: "member@example.com",
  batch: "Batch 154",
  drive_file_id: "drive-1",
  file_url: "https://drive.example/1",
  status: "pending",
  reviewed_by: "",
  reviewed_at: "",
};
const adminSession = { user: { email: "admin@example.com", role: "admin" } };
const studentSession = { user: { email: "member@example.com", role: "passer" } };

async function testReviewRoute() {
  let reviewInput;
  let notifications = 0;
  const result = {
    application: { ...application, status: "approved", review_scope: "combined" },
    payment: { ...payment, status: "approved", review_scope: "combined" },
    membership: null,
    passer,
    previousApplication: application,
    previousPayment: payment,
    decision: "approved",
    scope: "combined",
    changed: true,
  };
  const route = loadRoute("app/api/applications/[id]/review/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      reviewApplicationAndProof: async (input) => {
        reviewInput = input;
        return result;
      },
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => {
        notifications += 1;
        return { status: "sent", provider: "test" };
      },
    },
  });
  const response = await route.POST(
    jsonRequest("https://example.com/api/applications/A1/review", {
      decision: "approved",
      scope: "combined",
      paymentId: "PAY1",
      note: "Approved",
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(response.status, 200);
  assert.strictEqual(reviewInput.reviewer, "admin@example.com");
  assert.strictEqual(reviewInput.scope, "combined");
  assert.strictEqual(notifications, 1);
  assert.strictEqual((await bodyOf(response)).duplicate, false);

  const invalid = await route.POST(
    jsonRequest("https://example.com/api/applications/A1/review", {
      decision: "rejected",
      scope: "invalid",
      note: "Bad scope",
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(invalid.status, 400);

  const noCsrf = await route.POST(
    new NextRequest("https://example.com/api/applications/A1/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision: "approved" }),
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(noCsrf.status, 403);

  const forbiddenRoute = loadRoute("app/api/applications/[id]/review/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      reviewApplicationAndProof: async () => {
        throw new Error("student must not reach review service");
      },
    },
  });
  const forbidden = await forbiddenRoute.POST(
    jsonRequest("https://example.com/api/applications/A1/review", { decision: "approved" }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(forbidden.status, 403);

  let duplicateNotifications = 0;
  const duplicateRoute = loadRoute("app/api/applications/[id]/review/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      reviewApplicationAndProof: async () => ({ ...result, changed: false }),
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => {
        duplicateNotifications += 1;
        return { status: "sent", provider: "test" };
      },
    },
  });
  const duplicate = await duplicateRoute.POST(
    jsonRequest("https://example.com/api/applications/A1/review", {
      decision: "approved",
      scope: "combined",
      paymentId: "PAY1",
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(duplicate.status, 200);
  assert.strictEqual((await bodyOf(duplicate)).duplicate, true);
  assert.strictEqual(duplicateNotifications, 0);
}

async function testTrackingRoute() {
  let notifications = 0;
  const route = loadRoute("app/api/applications/[id]/tracking/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      getPasserById: async (passerId) => passerId === passer.passer_id ? passer : null,
      updateApplicationTracking: async () => ({
        application: { ...application, tracking_number: "JT123" },
        changed: false,
      }),
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => {
        notifications += 1;
        return { status: "sent", provider: "test" };
      },
    },
  });
  const duplicate = await route.POST(
    jsonRequest("https://example.com/api/applications/A1/tracking", {
      trackingNumber: "JT123",
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(duplicate.status, 200);
  assert.strictEqual((await bodyOf(duplicate)).duplicate, true);
  assert.strictEqual(notifications, 0);

  const invalid = await route.POST(
    jsonRequest("https://example.com/api/applications/A1/tracking", {
      trackingNumber: 123,
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(invalid.status, 400);

  const edgeControl = await route.POST(
    jsonRequest("https://example.com/api/applications/A1/tracking", {
      trackingNumber: "\n",
      trackingStatus: "Pending",
    }),
    { params: { id: "A1" } },
  );
  assert.strictEqual(edgeControl.status, 400);
}

async function testTrackingImportRoute() {
  let updates = 0;
  let notifications = 0;
  let lastInput;
  const route = loadRoute("app/api/admin/tracking/import/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      listApplications: async () => [application],
      getPasserById: async () => passer,
      getPasserByEmail: async () => passer,
      updateApplicationTracking: async (id, input, adminEmail) => {
        updates += 1;
        lastInput = { id, input, adminEmail };
        return {
          application: {
            ...application,
            tracking_number: input.trackingNumber || "",
            tracking_url: input.trackingUrl || "",
            tracking_status: input.trackingStatus || "",
          },
          changed: true,
        };
      },
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => {
        notifications += 1;
        return { status: "sent", provider: "test" };
      },
    },
  });
  const csv = "application_id,tracking_number,tracking_status\nA1,TRACK123,Out for delivery\n";
  const response = await route.POST(
    formRequest(
      "https://example.com/api/admin/tracking/import",
      new File([csv], "tracking.csv", { type: "text/csv" }),
    ),
  );
  assert.strictEqual(response.status, 200);
  const result = await bodyOf(response);
  assert.strictEqual(result.updated, 1);
  assert.strictEqual(result.emailed, 1);
  assert.strictEqual(result.failed, 0);
  assert.strictEqual(updates, 1);
  assert.strictEqual(notifications, 1);
  assert.strictEqual(lastInput.id, "A1");
  assert.strictEqual(lastInput.adminEmail, "admin@example.com");

  const invalid = await route.POST(
    formRequest(
      "https://example.com/api/admin/tracking/import",
      new File(["application_id,tracking_url\nA1,http://insecure.example\n"], "tracking.csv", { type: "text/csv" }),
    ),
  );
  assert.strictEqual(invalid.status, 400);
  assert.strictEqual(updates, 1);

  const noCsrfForm = new FormData();
  noCsrfForm.set("website", "");
  noCsrfForm.set("file", new File([csv], "tracking.csv", { type: "text/csv" }));
  const noCsrf = await route.POST(
    new NextRequest("https://example.com/api/admin/tracking/import", {
      method: "POST",
      body: noCsrfForm,
    }),
  );
  assert.strictEqual(noCsrf.status, 403);
  assert.strictEqual(updates, 1);

  const forbiddenRoute = loadRoute("app/api/admin/tracking/import/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      listApplications: async () => {
        throw new Error("student must not reach tracking import");
      },
    },
  });
  const forbidden = await forbiddenRoute.POST(
    formRequest(
      "https://example.com/api/admin/tracking/import",
      new File([csv], "tracking.csv", { type: "text/csv" }),
    ),
  );
  assert.strictEqual(forbidden.status, 403);

  let duplicateNotifications = 0;
  const duplicateRoute = loadRoute("app/api/admin/tracking/import/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      listApplications: async () => [application],
      getPasserById: async () => passer,
      getPasserByEmail: async () => passer,
      updateApplicationTracking: async () => ({
        application: { ...application, tracking_number: "TRACK123" },
        changed: false,
      }),
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => {
        duplicateNotifications += 1;
        return { status: "sent", provider: "test" };
      },
    },
  });
  const duplicate = await duplicateRoute.POST(
    formRequest(
      "https://example.com/api/admin/tracking/import",
      new File([csv], "tracking.csv", { type: "text/csv" }),
    ),
  );
  assert.strictEqual(duplicate.status, 200);
  assert.strictEqual((await bodyOf(duplicate)).skipped, 1);
  assert.strictEqual(duplicateNotifications, 0);
}

async function testDeletePageRoute() {
  const page = {
    page_id: "PG1",
    passer_id: "P1",
    title: "Juan profile",
    photo_url: "",
    lms_url: "",
    profile_content: "",
    membership_content: "",
    status: "published",
    exam_status: "passed",
    published_at: "2026-12-26T00:00:00.000Z",
    created_at: "2026-12-26T00:00:00.000Z",
    updated_at: "2026-12-26T00:00:00.000Z",
    deleted_at: "",
  };
  const deletedPage = {
    ...page,
    status: "deleted",
    exam_status: "failed",
    published_at: "",
    deleted_at: "2026-12-26T01:00:00.000Z",
  };
  const revalidated = [];
  let deleteCalls = 0;
  let deleteOptions;
  const route = loadRoute("app/api/admin/pages/[pageId]/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      getStudentPageById: async () => page,
      getPasserById: async () => passer,
      deleteStudentPage: async (id, email, options) => {
        deleteCalls += 1;
        deleteOptions = { id, email, options };
        return deletedPage;
      },
    },
    "next/cache": { revalidatePath: (path) => revalidated.push(path) },
  });
  const request = (confirmationText) => new NextRequest(
    "https://example.com/api/admin/pages/PG1",
    {
      method: "DELETE",
      headers: { ...csrfHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        confirmDelete: true,
        confirmationText,
        markFailed: true,
        reason: "Failed examinee",
      }),
    },
  );
  const response = await route.DELETE(request("DELETE"), { params: { pageId: "PG1" } });
  assert.strictEqual(response.status, 200);
  assert.strictEqual(deleteCalls, 1);
  assert.strictEqual(deleteOptions.options.markFailed, true);
  assert.ok(revalidated.includes("/p/qr-1"), "the old QR URL must be revalidated");
  assert.ok(!revalidated.includes("/p/"), "an empty QR token must not revalidate /p/");
  assert.ok(revalidated.includes("/dashboard"));
  assert.ok(revalidated.includes("/admin/monitoring"));

  const invalid = await route.DELETE(request("NO"), { params: { pageId: "PG1" } });
  assert.strictEqual(invalid.status, 400);
  assert.strictEqual(deleteCalls, 1, "invalid confirmation must not delete the page");
}

async function testProgramLogoRoutes() {
  const program = {
    code: "NCB",
    display_name: "National Certified Bookkeepers",
    heading_label: "National Certified Bookkeepers Institute, Inc. (NCBI)",
    theme_color: "#0E7490",
    bank_name: "Bank",
    account_name: "Account",
    account_number: "123",
    fee: 350,
    logo_drive_file_id: "logo-1",
  };
  let uploaded;
  let updated;
  const uploadRoute = loadRoute("app/api/programs/logo/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      getPrograms: async () => [program],
      listAdminEmails: async () => ["admin@example.com"],
      upsertProgram: async (code, values) => {
        updated = { code, values };
      },
    },
    "@/lib/google/drive": {
      uploadToDrive: async (buffer, name, mime, options) => {
        uploaded = { buffer, name, mime, options };
        return { id: "logo-2", url: "https://drive.example/logo-2" };
      },
    },
  });
  const form = new FormData();
  form.set("code", "ncb");
  form.set("file", new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "logo.png", { type: "image/png" }));
  const response = await uploadRoute.POST(
    new NextRequest("https://example.com/api/programs/logo", {
      method: "POST",
      headers: csrfHeaders,
      body: form,
    }),
  );
  assert.strictEqual(response.status, 200);
  assert.strictEqual(uploaded.options.public, true);
  assert.strictEqual(updated.code, "NCB");
  assert.strictEqual(updated.values.logo_drive_file_id, "logo-2");
  assert.strictEqual(updated.values.logo_updated_by, "admin@example.com");

  const forbiddenRoute = loadRoute("app/api/programs/logo/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/drive": {
      uploadToDrive: async () => {
        throw new Error("student logo upload must not reach Drive");
      },
    },
  });
  const forbidden = await forbiddenRoute.POST(
    new NextRequest("https://example.com/api/programs/logo", {
      method: "POST",
      headers: csrfHeaders,
      body: form,
    }),
  );
  assert.strictEqual(forbidden.status, 403);

  const proxyRoute = loadRoute("app/api/programs/[code]/logo/route.ts", {
    "@/lib/google/sheets": { getPrograms: async () => [program] },
    "@/lib/google/drive": {
      downloadDriveFile: async () => ({
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        mimeType: "image/png",
        name: "partner-logo.png",
      }),
    },
  });
  const proxy = await proxyRoute.GET(
    new NextRequest("https://example.com/api/programs/NCB/logo"),
    { params: { code: "NCB" } },
  );
  assert.strictEqual(proxy.status, 200);
  assert.strictEqual(proxy.headers.get("content-type"), "image/png");
  assert.match(proxy.headers.get("cache-control") || "", /public/);
  assert.strictEqual(proxy.headers.get("x-content-type-options"), "nosniff");
}

async function testMembershipIdRoute() {
  let currentApplication = {
    ...application,
    status: "approved",
    signature_drive_file_id: "signature-1",
  };
  let currentPayments = [{ ...payment, status: "approved" }];
  let generatedInput;
  let downloads = 0;
  let accessError = null;
  const context = {
    application: currentApplication,
    passer,
    program: {
      code: "NCB",
      display_name: "National Certified Bookkeepers",
      heading_label: "National Certified Bookkeepers Institute, Inc. (NCBI)",
      logo_drive_file_id: "logo-1",
    },
  };
  const route = loadRoute("app/api/applications/[id]/membership-id/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/application-access": {
      loadApplicationAccess: async () => accessError
        ? { error: accessError }
        : { context: { ...context, application: currentApplication } },
    },
    "@/lib/google/sheets": {
      listPayments: async () => currentPayments,
      getMembershipByPasserId: async () => ({
        membership_id: "M_TEST001",
        valid_from: "2026-12-26",
        valid_until: "2028-12-26",
      }),
    },
    "@/lib/google/drive": {
      downloadDriveFile: async (id) => {
        downloads += 1;
        return { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]), mimeType: "image/png", name: `${id}.png` };
      },
    },
    "@/lib/membership-files": {
      validateMembershipImage: () => ({ mime: "image/png" }),
    },
    "@/lib/membership-id-pdf": {
      buildMembershipIdPdf: async (input) => {
        generatedInput = input;
        return Buffer.from("%PDF-test");
      },
      membershipIdFileName: () => "NCB-MEMB-ID-Dela Cruz.pdf",
      resolveApplicantNames: () => ({ firstName: "Juan", middleName: "", lastName: "Dela Cruz" }),
    },
  });
  const response = await route.GET(
    new NextRequest("https://example.com/api/applications/A1/membership-id"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(response.status, 200);
  assert.strictEqual(response.headers.get("content-type"), "application/pdf");
  assert.match(response.headers.get("cache-control") || "", /private, no-store/);
  assert.strictEqual(generatedInput.membershipId, "M_TEST001");
  assert.strictEqual(generatedInput.logo.buffer.length > 0, true);
  assert.strictEqual(generatedInput.signature.buffer.length > 0, true);
  assert.strictEqual(downloads, 2);

  currentApplication = { ...currentApplication, status: "pending" };
  currentPayments = [{ ...payment, status: "pending" }];
  const notApproved = await route.GET(
    new NextRequest("https://example.com/api/applications/A1/membership-id"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(notApproved.status, 409);
  assert.strictEqual(downloads, 2, "unapproved IDs must not download protected images");

  accessError = { status: 403, message: "Forbidden" };
  const forbidden = await route.GET(
    new NextRequest("https://example.com/api/applications/A1/membership-id"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(forbidden.status, 403);
}

async function testSignatureRoute() {
  const route = loadRoute("app/api/applications/[id]/signature/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/application-access": {
      loadApplicationAccess: async () => ({
        context: {
          application: { ...application, signature_drive_file_id: "signature-1" },
          passer,
        },
      }),
    },
    "@/lib/google/drive": {
      downloadDriveFile: async () => ({
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
        mimeType: "image/png",
        name: "signature.png",
      }),
    },
  });
  const response = await route.GET(
    new NextRequest("https://example.com/api/applications/A1/signature"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(response.status, 200);
  assert.strictEqual(response.headers.get("content-type"), "image/png");
  assert.match(response.headers.get("cache-control") || "", /private, no-store/);

  const forbiddenRoute = loadRoute("app/api/applications/[id]/signature/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/application-access": {
      loadApplicationAccess: async () => ({ error: { status: 403, message: "Forbidden" } }),
    },
    "@/lib/google/drive": {
      downloadDriveFile: async () => {
        throw new Error("forbidden signature must not be downloaded");
      },
    },
  });
  const forbidden = await forbiddenRoute.GET(
    new NextRequest("https://example.com/api/applications/A1/signature"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(forbidden.status, 403);

  const draftRoute = loadRoute("app/api/applications/[id]/signature/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/application-access": {
      loadApplicationAccess: async () => ({
        context: {
          application: { ...application, status: "draft", signature_drive_file_id: "signature-draft" },
          passer,
        },
      }),
    },
    "@/lib/google/drive": {
      downloadDriveFile: async () => {
        throw new Error("draft signature must not be downloaded");
      },
    },
  });
  const draftResponse = await draftRoute.GET(
    new NextRequest("https://example.com/api/applications/A1/signature"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(draftResponse.status, 409);
}

async function testDocumentRoute() {
  const crossUserRoute = loadRoute("app/api/documents/[paymentId]/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPaymentById: async () => payment,
      getApplicationById: async () => ({ ...application, passer_id: "P2" }),
      getPasserById: async () => ({
        ...passer,
        passer_id: "P2",
        email: "other@example.com",
      }),
    },
    "@/lib/google/drive": {
      downloadDriveFile: async () => {
        throw new Error("cross-user document must not be downloaded");
      },
    },
  });
  const forbidden = await crossUserRoute.GET(
    new NextRequest("https://example.com/api/documents/PAY1"),
    { params: { paymentId: "PAY1" } },
  );
  assert.strictEqual(forbidden.status, 403);

  const ownerRoute = loadRoute("app/api/documents/[paymentId]/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPaymentById: async () => payment,
      getApplicationById: async () => application,
      getPasserById: async () => passer,
    },
    "@/lib/google/drive": {
      downloadDriveFile: async () => ({
        mimeType: "image/png",
        name: "proof.png",
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      }),
    },
  });
  const allowed = await ownerRoute.GET(
    new NextRequest("https://example.com/api/documents/PAY1"),
    { params: { paymentId: "PAY1" } },
  );
  assert.strictEqual(allowed.status, 200);
  assert.strictEqual(allowed.headers.get("content-type"), "image/png");
}

async function testExportRoute() {
  const otherApplication = {
    ...application,
    application_id: "A2",
    passer_id: "P2",
    email: "other@example.com",
    program_code: "CJB",
    batch: "Batch 155",
  };
  const route = loadRoute("app/api/admin/monitoring/export/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      listApplications: async () => [application, otherApplication],
      listPayments: async () => [payment],
      listPassers: async () => [passer],
    },
  });
  const response = await route.GET(
    new NextRequest("https://example.com/api/admin/monitoring/export?program=NCB&batch=Batch+154"),
  );
  assert.strictEqual(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /spreadsheetml/);
  const buffer = Buffer.from(await response.arrayBuffer());
  assert.strictEqual(buffer.subarray(0, 2).toString(), "PK");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  assert.strictEqual(workbook.worksheets[0].rowCount, 2);

  const allRowsResponse = await route.GET(
    new NextRequest("https://example.com/api/admin/monitoring/export?queue=all"),
  );
  assert.strictEqual(allRowsResponse.status, 200);
  const allRowsWorkbook = new ExcelJS.Workbook();
  await allRowsWorkbook.xlsx.load(Buffer.from(await allRowsResponse.arrayBuffer()));
  assert.strictEqual(allRowsWorkbook.worksheets[0].rowCount, 3);
  const invalidQueue = await route.GET(
    new NextRequest("https://example.com/api/admin/monitoring/export?queue=unknown"),
  );
  assert.strictEqual(invalidQueue.status, 400);

  const forbiddenRoute = loadRoute("app/api/admin/monitoring/export/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
  });
  const forbidden = await forbiddenRoute.GET(
    new NextRequest("https://example.com/api/admin/monitoring/export"),
  );
  assert.strictEqual(forbidden.status, 403);
}

async function testDraftRoute() {
  let rows = [];
  let payments = [];
  let updates = [];
  let additions = [];
  const route = loadRoute("app/api/applications/draft/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => rows,
      listPayments: async () => payments,
      updateApplicationDraft: async (applicationId, input, actorEmail) => {
        updates.push({ applicationId, input, actorEmail });
        const current = rows.find((item) => item.application_id === applicationId);
        return {
          ...current,
          status: "draft",
          testimonial: input.testimonial,
          picture_consent: input.pictureConsent,
        };
      },
      addApplication: async (input) => {
        additions.push(input);
        return { ...application, application_id: "A_new", status: "draft", ...input };
      },
    },
  });
  const save = () => route.POST(jsonRequest("https://example.com/api/applications/draft", {
    testimonial: "Resumed experience",
    picture_consent: "no",
  }));
  const legacy = {
    ...application,
    application_id: "A_legacy",
    status: "pending",
    testimonial: "",
    picture_consent: "",
  };
  const otherApplication = {
    ...application,
    application_id: "A_other",
    passer_id: "P2",
    email: "other@example.com",
    status: "approved",
    testimonial: "Other member",
    picture_consent: "yes",
  };

  // Resume the owned legacy row, not another user's locked row.
  rows = [legacy, otherApplication];
  payments = [];
  updates = [];
  additions = [];
  let response = await save();
  assert.strictEqual(response.status, 200);
  assert.strictEqual(updates.length, 1);
  assert.strictEqual(updates[0].applicationId, "A_legacy");
  assert.strictEqual(updates[0].actorEmail, passer.email);
  assert.strictEqual(additions.length, 0);
  assert.strictEqual((await bodyOf(response)).application.status, "draft");

  // An existing guided draft wins over an eligible legacy row.
  rows = [
    legacy,
    { ...application, application_id: "A_draft", status: "draft", testimonial: "Ready", picture_consent: "no", applied_at: "2026-12-27T00:00:00.000Z" },
  ];
  updates = [];
  response = await save();
  assert.strictEqual(response.status, 200);
  assert.strictEqual(updates[0].applicationId, "A_draft");

  // A row owned only by somebody else is never updated through this endpoint.
  rows = [{ ...legacy, passer_id: "P2", email: "other@example.com" }];
  updates = [];
  additions = [];
  response = await save();
  assert.strictEqual(response.status, 201);
  assert.strictEqual(updates.length, 0);
  assert.strictEqual(additions.length, 1);
  assert.strictEqual(additions[0].passer_id, passer.passer_id);

  // Approved, rejected, and complete legacy rows remain locked.
  for (const locked of [
    { ...legacy, status: "approved" },
    { ...legacy, status: "rejected" },
    { ...legacy, testimonial: "Ready", picture_consent: "no" },
    { ...legacy, review_note: "Correction requested" },
  ]) {
    rows = [locked];
    payments = [];
    updates = [];
    additions = [];
    response = await save();
    assert.strictEqual(response.status, 400);
    assert.strictEqual(updates.length, 0);
    assert.strictEqual(additions.length, 0);
  }

  // Both pending and rejected historical proof keep the row out of resume.
  for (const status of ["pending", "rejected"]) {
    rows = [legacy];
    payments = [{ ...payment, application_id: legacy.application_id, status }];
    updates = [];
    additions = [];
    response = await save();
    assert.strictEqual(response.status, 400);
    assert.strictEqual(updates.length, 0);
    assert.strictEqual(additions.length, 0);
  }
}

async function testResumedFinalizationRoute() {
  let rows = [];
  let payments = [];
  let updates = [];
  const route = loadRoute("app/api/applications/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => rows,
      listPayments: async () => payments,
      updateApplicationDetails: async (applicationId, input, actorEmail) => {
        updates.push({ applicationId, input, actorEmail });
        return { ...rows.find((item) => item.application_id === applicationId), status: "pending" };
      },
      updateApplicationTestimonial: async () => {
        throw new Error("full-form finalization must use updateApplicationDetails");
      },
    },
  });
  const resumedDraft = {
    ...application,
    application_id: "A_resumed",
    status: "draft",
    testimonial: "Resumed experience",
    picture_consent: "no",
    signature_drive_file_id: "signature-existing",
  };
  const otherDraft = {
    ...application,
    application_id: "A_other_draft",
    passer_id: "P2",
    email: "other@example.com",
    status: "draft",
    testimonial: "Other draft",
    picture_consent: "yes",
    applied_at: "2026-12-27T00:00:00.000Z",
  };
  const finalize = () => route.PATCH(jsonRequest("https://example.com/api/applications", {
    form_version: "full",
    signature_confirmed: true,
    testimonial: "Resumed experience",
    picture_consent: "no",
    first_name: "Juan",
  }));

  // The resumed row cannot be finalized before its guided draft/proof steps.
  rows = [{ ...resumedDraft, status: "pending", testimonial: "", picture_consent: "" }];
  payments = [];
  updates = [];
  let response = await finalize();
  assert.strictEqual(response.status, 400);
  assert.strictEqual(updates.length, 0);

  // Proof on another application does not satisfy finalization for this draft.
  rows = [resumedDraft, otherDraft];
  payments = [{ ...payment, application_id: "A_some_other_application", status: "pending" }];
  updates = [];
  response = await finalize();
  assert.strictEqual(response.status, 400);
  assert.strictEqual(updates.length, 0);

  // With proof on the selected owned row, PATCH finalizes that same row and
  // ignores a newer draft belonging to another passer.
  payments = [{ ...payment, application_id: resumedDraft.application_id, status: "pending" }];
  response = await finalize();
  assert.strictEqual(response.status, 200);
  assert.strictEqual(updates.length, 1);
  assert.strictEqual(updates[0].applicationId, resumedDraft.application_id);
  assert.strictEqual(updates[0].actorEmail, passer.email);
  assert.strictEqual((await bodyOf(response)).application.status, "pending");

  // A rejected proof on an incomplete legacy row is not a route-level bypass
  // for guided onboarding, even though replacement proof is normally allowed.
  rows = [{
    ...resumedDraft,
    status: "pending",
    testimonial: "",
    picture_consent: "",
  }];
  payments = [{ ...payment, application_id: resumedDraft.application_id, status: "rejected" }];
  updates = [];
  response = await finalize();
  assert.strictEqual(response.status, 400);
  assert.strictEqual(updates.length, 0);
}

async function testApplicationRoute() {
  let added;
  let notifications = 0;
  let automaticDriveWrites = 0;
  const route = loadRoute("app/api/applications/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [],
      addApplication: async (input) => {
        added = input;
        return { ...application, application_id: "A_new" };
      },
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => {
        notifications += 1;
        return { status: "skipped", provider: "test" };
      },
    },
    "@/lib/application-pdf-drive": {
      applicationPdfPreviewUrl: (id) => `/api/applications/${id}/pdf`,
      saveApplicationPdfToDrive: async () => {
        automaticDriveWrites += 1;
        throw new Error("Application submission must not auto-upload");
      },
    },
  });
  process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID = "configured-test-folder";
  const response = await route.POST(
    jsonRequest("https://example.com/api/applications", {
      testimonial: "A useful experience",
    }),
  );
  delete process.env.GOOGLE_APPLICATION_PDF_FOLDER_ID;
  assert.strictEqual(response.status, 201);
  assert.strictEqual(added.email, passer.email);
  assert.strictEqual(notifications, 1);
  assert.strictEqual(automaticDriveWrites, 0);
  const responseBody = await bodyOf(response);
  assert.strictEqual(responseBody.notificationStatus, "skipped");
  assert.strictEqual(responseBody.applicationPdf.driveUrl, undefined);

  const unauthorizedRoute = loadRoute("app/api/applications/route.ts", {
    "@/lib/session": { getSession: async () => null },
  });
  const unauthorized = await unauthorizedRoute.POST(
    jsonRequest("https://example.com/api/applications", { testimonial: "" }),
  );
  assert.strictEqual(unauthorized.status, 401);

  const invalidPost = await route.POST(
    jsonRequest("https://example.com/api/applications", {
      testimonial: { unexpected: true },
    }),
  );
  assert.strictEqual(invalidPost.status, 400);

  const invalidPatch = await route.PATCH(
    jsonRequest("https://example.com/api/applications", {
      testimonial: 123,
    }),
  );
  assert.strictEqual(invalidPatch.status, 400);

  // Students may change only the testimonial. Protected fields are rejected
  // before the Sheets update, rather than being silently ignored or clearing
  // the testimonial when no testimonial key is supplied.
  let protectedFieldUpdates = 0;
  const protectedFieldRoute = loadRoute("app/api/applications/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [application],
      listPayments: async () => [],
      updateApplicationTestimonial: async () => {
        protectedFieldUpdates += 1;
        return application;
      },
    },
  });
  for (const body of [
    { status: "approved" },
    { email: "attacker@example.com" },
    { passer_id: "P2" },
    { testimonial: "Safe text", program_code: "CJB" },
    { paymentId: "PAY1" },
  ]) {
    const forbiddenPatch = await protectedFieldRoute.PATCH(
      jsonRequest("https://example.com/api/applications", body),
    );
    assert.strictEqual(forbiddenPatch.status, 403);
  }
  for (const body of [{}, { website: "" }, []]) {
    const missingTestimonial = await protectedFieldRoute.PATCH(
      jsonRequest("https://example.com/api/applications", body),
    );
    assert.strictEqual(missingTestimonial.status, 400);
  }
  assert.strictEqual(protectedFieldUpdates, 0);
  const detailedPatchWithoutFullForm = await protectedFieldRoute.PATCH(
    jsonRequest("https://example.com/api/applications", { first_name: "Juan" }),
  );
  assert.strictEqual(detailedPatchWithoutFullForm.status, 400);
  assert.strictEqual(protectedFieldUpdates, 0);

  // Application-only feedback leaves the proof pending. The API must still
  // allow the student to correct and resubmit the testimonial.
  let testimonialUpdate;
  const resubmissionRoute = loadRoute("app/api/applications/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [{ ...application, status: "rejected" }],
      listPayments: async () => [payment],
      updateApplicationTestimonial: async (applicationId, testimonial, actorEmail) => {
        testimonialUpdate = { applicationId, testimonial, actorEmail };
        return { ...application, status: "pending", testimonial };
      },
    },
  });
  const resubmitted = await resubmissionRoute.PATCH(
    jsonRequest("https://example.com/api/applications", {
      testimonial: "Corrected testimonial",
    }),
  );
  assert.strictEqual(resubmitted.status, 200);
  assert.deepStrictEqual(testimonialUpdate, {
    applicationId: application.application_id,
    testimonial: "Corrected testimonial",
    actorEmail: passer.email,
  });
}

async function testDetailedApplicationRoute() {
  let added;
  let uploaded;
  const route = loadRoute("app/api/applications/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [],
      listAdminEmails: async () => ["admin@example.com"],
      addApplication: async (input) => {
        added = input;
        return { ...application, application_id: "A_full" };
      },
    },
    "@/lib/google/drive": {
      uploadToDrive: async (buffer, name, mime, options) => {
        uploaded = { buffer, name, mime, options };
        return { id: "signature-drive-1", url: "https://drive.example/signature-1" };
      },
    },
  });
  const form = new FormData();
  form.set("website", "");
  form.set("form_version", "full");
  form.set("signature_confirmed", "true");
  form.set("first_name", "Juan");
  form.set("last_name", "Dela Cruz");
  form.set("personal_email", "member@example.com");
  form.set("date_of_birth", "2000-01-02");
  form.set("date_accomplished", "2026-12-26");
  form.set("testimonial", "Detailed application");
  form.set("signature", new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "signature.png", { type: "image/png" }));
  const response = await route.POST(new NextRequest("https://example.com/api/applications", {
    method: "POST",
    headers: csrfHeaders,
    body: form,
  }));
  assert.strictEqual(response.status, 201);
  assert.strictEqual(added.details.first_name, "Juan");
  assert.strictEqual(added.details.last_name, "Dela Cruz");
  assert.strictEqual(added.details.date_of_birth, "2000-01-02");
  assert.strictEqual(added.signature.id, "signature-drive-1");
  assert.strictEqual(added.signatureConfirmed, true);
  assert.strictEqual(uploaded.options.viewerEmails.includes("admin@example.com"), true);
  assert.match(uploaded.name, /MEMB-SIGNATURE/);

  const detailedJson = await route.POST(
    jsonRequest("https://example.com/api/applications", {
      first_name: "Juan",
      signature_confirmed: true,
    }),
  );
  assert.strictEqual(detailedJson.status, 400);
  const missingConfirmation = await route.POST(
    jsonRequest("https://example.com/api/applications", {
      form_version: "full",
      first_name: "Juan",
      signature_confirmed: false,
    }),
  );
  assert.strictEqual(missingConfirmation.status, 400);
}

async function testApplicationPdfRoute() {
  const sheets = {
    getApplicationById: async () => application,
    getPasserByEmail: async () => passer,
    getPasserById: async () => passer,
    getPrograms: async () => [],
    listPayments: async () => [payment],
  };
  const route = loadRoute("app/api/applications/[id]/pdf/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": sheets,
  });
  const own = await route.GET(
    new NextRequest("https://example.com/api/applications/A1/pdf"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(own.status, 200);
  assert.match(own.headers.get("content-type") || "", /application\/pdf/);
  const buffer = Buffer.from(await own.arrayBuffer());
  assert.strictEqual(buffer.subarray(0, 5).toString(), "%PDF-");

  const draftRoute = loadRoute("app/api/applications/[id]/pdf/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      ...sheets,
      getApplicationById: async () => ({ ...application, status: "draft" }),
    },
  });
  const draftResponse = await draftRoute.GET(
    new NextRequest("https://example.com/api/applications/A1/pdf"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(draftResponse.status, 409);

  const otherDraftRoute = loadRoute("app/api/applications/[id]/pdf/route.ts", {
    "@/lib/session": { getSession: async () => ({ user: { email: "other@example.com", role: "passer" } }) },
    "@/lib/google/sheets": {
      ...sheets,
      getApplicationById: async () => ({ ...application, status: "draft" }),
      getPasserByEmail: async () => ({ ...passer, passer_id: "P2", email: "other@example.com" }),
    },
  });
  const otherDraftResponse = await otherDraftRoute.GET(
    new NextRequest("https://example.com/api/applications/A1/pdf"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(otherDraftResponse.status, 403);

  const anonymousRoute = loadRoute("app/api/applications/[id]/pdf/route.ts", {
    "@/lib/session": { getSession: async () => null },
  });
  const anonymous = await anonymousRoute.GET(
    new NextRequest("https://example.com/api/applications/A1/pdf"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(anonymous.status, 401);

  const otherStudent = {
    user: { email: "other@example.com", role: "passer" },
  };
  const forbiddenRoute = loadRoute("app/api/applications/[id]/pdf/route.ts", {
    "@/lib/session": { getSession: async () => otherStudent },
    "@/lib/google/sheets": {
      ...sheets,
      getPasserByEmail: async () => ({
        ...passer,
        passer_id: "P2",
        email: "other@example.com",
      }),
    },
  });
  const forbidden = await forbiddenRoute.GET(
    new NextRequest("https://example.com/api/applications/A1/pdf"),
    { params: { id: "A1" } },
  );
  assert.strictEqual(forbidden.status, 403);

  const notConfiguredRoute = loadRoute("app/api/applications/[id]/pdf/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": sheets,
    "@/lib/application-pdf-drive": {
      applicationPdfPreviewUrl: (id) => `/api/applications/${id}/pdf`,
      saveApplicationPdfToDrive: async () => ({
        status: "not_configured",
        previewUrl: "/api/applications/A1/pdf",
      }),
    },
  });
  const notConfigured = await notConfiguredRoute.POST(
    jsonRequest("https://example.com/api/applications/A1/pdf", {}),
    { params: { id: "A1" } },
  );
  assert.strictEqual(notConfigured.status, 503);
}

async function testRenewalRoute() {
  let renewalOptions;
  const route = loadRoute("app/api/admin/renewals/[passerId]/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      getPasserById: async () => passer,
      renewMembershipForPasser: async (_passer, options) => {
        renewalOptions = options;
        return {
          membership: { membership_id: "M1", valid_until: "2028-12-26" },
          replayed: true,
        };
      },
    },
  });
  const response = await route.POST(
    jsonRequest("https://example.com/api/admin/renewals/P1", {
      periodMonths: 12,
      idempotencyKey: "manual-renewal-test",
    }),
    { params: { passerId: "P1" } },
  );
  assert.strictEqual(response.status, 200);
  assert.strictEqual(renewalOptions.idempotencyKey, "manual-renewal-test");
  assert.strictEqual((await bodyOf(response)).duplicate, true);

  const invalid = await route.POST(
    jsonRequest("https://example.com/api/admin/renewals/P1", {
      idempotencyKey: "bad\nkey",
    }),
    { params: { passerId: "P1" } },
  );
  assert.strictEqual(invalid.status, 400);

  const nonTextKey = await route.POST(
    jsonRequest("https://example.com/api/admin/renewals/P1", {
      idempotencyKey: 123,
    }),
    { params: { passerId: "P1" } },
  );
  assert.strictEqual(nonTextKey.status, 400);

  const edgeControlKey = await route.POST(
    jsonRequest("https://example.com/api/admin/renewals/P1", {
      idempotencyKey: "\n",
    }),
    { params: { passerId: "P1" } },
  );
  assert.strictEqual(edgeControlKey.status, 400);
}

async function testPaymentRoute() {
  let uploads = 0;
  let added;
  const route = loadRoute("app/api/payments/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [{ ...application, testimonial: "Ready", picture_consent: "no" }],
      listPayments: async () => [],
      listAdminEmails: async () => ["admin@example.com"],
      addPayment: async (input) => {
        added = input;
        return { ...payment, payment_id: "PAY_new", drive_file_id: input.drive_file_id };
      },
    },
    "@/lib/google/drive": {
      uploadToDrive: async (_buffer, _name, mime) => {
        uploads += 1;
        assert.strictEqual(mime, "image/png");
        return { id: "drive-new", url: "https://drive.example/new" };
      },
    },
    "@/lib/notification-service": {
      membershipDashboardUrl: () => "https://example.com/dashboard",
      notifyStudent: async () => ({ status: "skipped", provider: "test" }),
    },
  });
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const valid = await route.POST(
    formRequest(
      "https://example.com/api/payments",
      new File([validPng], "proof.png", { type: "image/png" }),
    ),
  );
  assert.strictEqual(valid.status, 201);
  assert.strictEqual(uploads, 1);
  assert.strictEqual(added.resubmission, false);

  const invalid = await route.POST(
    formRequest(
      "https://example.com/api/payments",
      new File([Buffer.from("<html>not a proof</html>")], "proof.png", { type: "image/png" }),
    ),
  );
  assert.strictEqual(invalid.status, 400);
  assert.strictEqual(uploads, 1);

  let blockedUploads = 0;
  const blockedRoute = loadRoute("app/api/payments/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [{ ...application, status: "rejected" }],
      listPayments: async () => [{ ...payment, status: "rejected" }],
    },
    "@/lib/google/drive": {
      uploadToDrive: async () => {
        blockedUploads += 1;
        return { id: "should-not-upload", url: "https://drive.example/blocked" };
      },
    },
  });
  const blocked = await blockedRoute.POST(
    formRequest(
      "https://example.com/api/payments",
      new File([validPng], "proof.png", { type: "image/png" }),
    ),
  );
  assert.strictEqual(blocked.status, 400);
  assert.strictEqual(
    blockedUploads,
    0,
    "a rejected application must be resubmitted before Drive upload",
  );

  let draftPaymentAdded = false;
  let draftPaymentApplicationId = "";
  const draftRoute = loadRoute("app/api/payments/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [
        { ...application, status: "draft", testimonial: "Ready", picture_consent: "no" },
        { ...application, application_id: "A_other_draft", passer_id: "P2", email: "other@example.com", status: "draft", testimonial: "Other", picture_consent: "yes", applied_at: "2026-12-27T00:00:00.000Z" },
      ],
      listPayments: async () => [{ ...payment, application_id: "A_other_draft" }],
      listAdminEmails: async () => ["admin@example.com"],
      addPayment: async (input) => {
        draftPaymentAdded = true;
        draftPaymentApplicationId = input.application_id;
        return { ...payment, application_id: input.application_id };
      },
    },
    "@/lib/google/drive": {
      uploadToDrive: async () => ({ id: "drive-draft", url: "https://drive.example/draft" }),
    },
  });
  const draftResponse = await draftRoute.POST(
    formRequest("https://example.com/api/payments", new File([validPng], "proof.png", { type: "image/png" })),
  );
  assert.strictEqual(draftResponse.status, 201);
  assert.strictEqual(draftPaymentAdded, true, "a completed guided draft must accept proof");
  assert.strictEqual(
    draftPaymentApplicationId,
    application.application_id,
    "proof must stay on the owned draft, not a newer draft owned by somebody else",
  );

  let incompleteUploads = 0;
  const incompleteRoute = loadRoute("app/api/payments/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [{ ...application, status: "draft", testimonial: "Ready", picture_consent: "" }],
      listPayments: async () => [],
    },
    "@/lib/google/drive": {
      uploadToDrive: async () => {
        incompleteUploads += 1;
        return { id: "should-not-upload", url: "https://drive.example/incomplete" };
      },
    },
  });
  const incompleteResponse = await incompleteRoute.POST(
    formRequest("https://example.com/api/payments", new File([validPng], "proof.png", { type: "image/png" })),
  );
  assert.strictEqual(incompleteResponse.status, 400);
  assert.strictEqual(incompleteUploads, 0);

  // A direct proof POST cannot strand an eligible legacy row with payment
  // history before the guided testimonial/consent transition has happened.
  let legacyUploads = 0;
  let legacyPaymentAdded = false;
  let legacyPayments = [];
  const legacyRoute = loadRoute("app/api/payments/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      listApplications: async () => [{ ...application, status: "pending", testimonial: "", picture_consent: "" }],
      listPayments: async () => legacyPayments,
      addPayment: async () => {
        legacyPaymentAdded = true;
        return payment;
      },
    },
    "@/lib/google/drive": {
      uploadToDrive: async () => {
        legacyUploads += 1;
        return { id: "should-not-upload", url: "https://drive.example/legacy" };
      },
    },
  });
  const legacyResponse = await legacyRoute.POST(
    formRequest("https://example.com/api/payments", new File([validPng], "proof.png", { type: "image/png" })),
  );
  assert.strictEqual(legacyResponse.status, 400);
  assert.strictEqual(legacyUploads, 0);
  assert.strictEqual(legacyPaymentAdded, false);

  // Rejected proof on the same legacy row also keeps direct proof upload
  // locked; the row cannot bypass guided onboarding through this route.
  legacyPayments = [{ ...payment, application_id: application.application_id, status: "rejected" }];
  const rejectedLegacyResponse = await legacyRoute.POST(
    formRequest("https://example.com/api/payments", new File([validPng], "proof.png", { type: "image/png" })),
  );
  assert.strictEqual(rejectedLegacyResponse.status, 400);
  assert.strictEqual(legacyUploads, 0);
  assert.strictEqual(legacyPaymentAdded, false);
}

async function testAdminOverrideRoute() {
  let overrideInput;
  let pdfInput;
  const updatedApplication = {
    ...application,
    testimonial: "Corrected testimonial",
    course: "Corrected course",
    picture_consent: "no",
  };
  const route = loadRoute("app/api/admin/passers/[passerId]/route.ts", {
    "@/lib/session": { getSession: async () => adminSession },
    "@/lib/google/sheets": {
      overrideStudentRecord: async (input) => {
        overrideInput = input;
        return {
          passer: { ...passer, full_name: "Corrected Student" },
          application: updatedApplication,
          payment: { ...payment, payment_reference: "REF-CORRECTED" },
          membership: null,
          changed: true,
          changedFields: ["application.testimonial"],
        };
      },
      getPrograms: async () => [],
    },
    "@/lib/application-pdf-drive": {
      regenerateApplicationPdfInDrive: async (input) => {
        pdfInput = input;
        return {
          status: "replaced",
          previewUrl: "/api/applications/A1/pdf",
          driveFileId: "old-file",
          driveUrl: "https://drive.example/old-file",
        };
      },
    },
  });
  const patch = (body) => new NextRequest("https://example.com/api/admin/passers/P1", {
    method: "PATCH",
    headers: { ...csrfHeaders, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const response = await route.PATCH(patch({
    application_id: "A1",
    full_name: "Corrected Student",
    testimonial: "Corrected testimonial",
    course: "Corrected course",
    payment_id: "PAY1",
    payment_date: "2026-12-25",
    payment_reference: "REF-CORRECTED",
    reason: "Verified correction",
  }), { params: { passerId: "P1" } });
  assert.strictEqual(response.status, 200);
  assert.strictEqual(overrideInput.applicationId, "A1");
  assert.strictEqual(overrideInput.details.course, "Corrected course");
  assert.strictEqual(overrideInput.paymentReference, "REF-CORRECTED");
  assert.strictEqual(pdfInput.application.application_id, "A1");
  assert.strictEqual(pdfInput.payment.payment_reference, "REF-CORRECTED");
  assert.strictEqual((await response.json()).pdf.status, "replaced");

  const consentResponse = await route.PATCH(patch({
    picture_consent: "yes",
    reason: "Crafted consent change",
  }), { params: { passerId: "P1" } });
  assert.strictEqual(consentResponse.status, 403);
  const missingReason = await route.PATCH(patch({ full_name: "No Reason" }), { params: { passerId: "P1" } });
  assert.strictEqual(missingReason.status, 400);
}

async function main() {
  await testReviewRoute();
  await testTrackingRoute();
  await testTrackingImportRoute();
  await testDeletePageRoute();
  await testProgramLogoRoutes();
  await testMembershipIdRoute();
  await testSignatureRoute();
  await testDocumentRoute();
  await testExportRoute();
  await testDraftRoute();
  await testResumedFinalizationRoute();
  await testApplicationRoute();
  await testDetailedApplicationRoute();
  await testApplicationPdfRoute();
  await testRenewalRoute();
  await testPaymentRoute();
  await testAdminOverrideRoute();
  console.log("API route tests: all passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
