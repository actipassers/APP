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

  const forbiddenRoute = loadRoute("app/api/admin/monitoring/export/route.ts", {
    "@/lib/session": { getSession: async () => studentSession },
  });
  const forbidden = await forbiddenRoute.GET(
    new NextRequest("https://example.com/api/admin/monitoring/export"),
  );
  assert.strictEqual(forbidden.status, 403);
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

async function testApplicationPdfRoute() {
  const sheets = {
    getApplicationById: async () => application,
    getPasserByEmail: async () => passer,
    getPasserById: async () => passer,
    getPrograms: async () => [],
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
      listApplications: async () => [application],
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
}

async function main() {
  await testReviewRoute();
  await testTrackingRoute();
  await testTrackingImportRoute();
  await testDeletePageRoute();
  await testDocumentRoute();
  await testExportRoute();
  await testApplicationRoute();
  await testApplicationPdfRoute();
  await testRenewalRoute();
  await testPaymentRoute();
  console.log("API route tests: all passed");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
