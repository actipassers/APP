/* Focused guided-onboarding and paper-form regression checks. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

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

function loadTsx(relativePath, stubs = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: relativePath,
  }).outputText;
  const mod = { exports: {} };
  const localRequire = (id) => Object.prototype.hasOwnProperty.call(stubs, id)
    ? stubs[id]
    : require(id);
  new Function("exports", "require", "module", compiled)(
    mod.exports,
    localRequire,
    mod,
  );
  return mod.exports;
}

function componentStub(label) {
  return {
    __esModule: true,
    default: () => React.createElement("div", null, label),
  };
}

const routerStub = { useRouter: () => ({ refresh() {} }) };
const fields = require("../lib/application-fields.ts");
const workflow = require("../lib/workflow.ts");
const { isLegacyOnboardingIncomplete } = workflow;
const Onboarding = loadTsx("components/MembershipOnboarding.tsx", {
  "next/navigation": routerStub,
  "@/lib/client-api": { apiFetch: async () => ({ ok: true, json: async () => ({}) }) },
  "@/lib/application-fields": fields,
  "@/lib/workflow": workflow,
  "./ApplyForm": componentStub("apply form"),
  "./Brand": componentStub("brand"),
  "./PaymentInstructions": componentStub("payment instructions"),
  "./ProofUpload": componentStub("proof upload"),
  "./SignOutButton": componentStub("sign out"),
  "./StatusBadge": componentStub("status"),
}).default;

const passer = {
  passer_id: "SYNTHETIC_PASSER",
  program_code: "TEST",
  batch: "Synthetic batch",
  full_name: "Synthetic Student",
  email: "student@example.invalid",
  status: "active",
  qr_token: "synthetic",
  imported_at: "2026-12-26T00:00:00.000Z",
};
const initialHtml = renderToStaticMarkup(React.createElement(Onboarding, {
  passer,
  application: null,
  payments: [],
}));
assert.match(initialHtml, /START HERE/);
assert.doesNotMatch(initialHtml, /Requirements checklist/);
assert.doesNotMatch(initialHtml, /Your testimonial/);
assert.doesNotMatch(initialHtml, /Upload proof of payment/);
assert.doesNotMatch(initialHtml, /pdf-like-form/);
assert.equal(isLegacyOnboardingIncomplete({ status: "pending", testimonial: "", picture_consent: "" }), true);
assert.equal(isLegacyOnboardingIncomplete({ status: "pending", testimonial: "Ready", picture_consent: "no" }), false);
assert.equal(isLegacyOnboardingIncomplete({ status: "approved", testimonial: "", picture_consent: "" }), false);
assert.equal(isLegacyOnboardingIncomplete({ status: "draft", testimonial: "", picture_consent: "" }), false);

const onboardingSource = fs.readFileSync(
  path.join(__dirname, "..", "components/MembershipOnboarding.tsx"),
  "utf8",
);
const startPanelSource = onboardingSource.slice(
  onboardingSource.indexOf('{visibleStep === "start" && ('),
  onboardingSource.indexOf('{visibleStep === "checklist" && ('),
);
assert.match(startPanelSource, /place-items-center/);
assert.doesNotMatch(startPanelSource, /bg-white|rounded-2xl|shadow-sm/);
assert.match(onboardingSource, /draft && isDraftApplication\(draft\)/);
assert.match(onboardingSource, /setCurrentApplication\(data\.application\)/);
const startTransition = onboardingSource.indexOf('setStep("checklist")');
const testimonialTransition = onboardingSource.indexOf('setStep("testimonial");');
const proofTransition = onboardingSource.indexOf('setStep("proof");');
const applicationTransition = onboardingSource.indexOf('setStep("application");');
assert.ok(startTransition >= 0);
assert.ok(testimonialTransition >= 0);
assert.ok(proofTransition >= 0);
assert.ok(applicationTransition >= 0);
assert.match(onboardingSource, /onContinue=\{continueToApplication\}/);
const panelOrder = [
  'visibleStep === "start"',
  'visibleStep === "checklist"',
  'visibleStep === "testimonial"',
  'visibleStep === "proof"',
  'visibleStep === "application"',
].map((panel) => onboardingSource.indexOf(panel));
assert.ok(panelOrder.every((index) => index >= 0));
assert.deepStrictEqual([...panelOrder].sort((a, b) => a - b), panelOrder);
assert.match(
  onboardingSource,
  /The signature submitted during enrollment will be used on your membership ID\./,
);

const ApplyForm = loadTsx("components/ApplyForm.tsx", {
  "next/navigation": routerStub,
  "@/lib/client-api": { apiFetch: async () => ({ ok: true, json: async () => ({}) }) },
  "@/lib/application-fields": fields,
  "@/lib/workflow": { isDraftApplication: (application) => application?.status === "draft" },
  "./Honeypot": componentStub("honeypot"),
}).default;
const application = {
  application_id: "SYNTHETIC_APPLICATION",
  passer_id: passer.passer_id,
  email: passer.email,
  program_code: passer.program_code,
  batch: passer.batch,
  status: "draft",
  applied_at: "2026-12-26T00:00:00.000Z",
  testimonial: "Synthetic testimonial",
  picture_consent: "no",
  first_name: "Synthetic",
  last_name: "Student",
  personal_email: passer.email,
  date_accomplished: "2026-12-26",
  signature_drive_file_id: "synthetic-signature",
};
const paperHtml = renderToStaticMarkup(React.createElement(ApplyForm, {
  application,
  initialEmail: passer.email,
  editing: true,
  finalizeDraft: true,
  requireOnboardingConsent: true,
  pdfLike: true,
}));
assert.match(paperHtml, /pdf-like-form/);
assert.match(paperHtml, /Date accomplished/);
assert.match(paperHtml, /Synthetic testimonial/);
assert.match(paperHtml, /NO/);
assert.doesNotMatch(paperHtml, /id="application-testimonial"/);
assert.doesNotMatch(paperHtml, /name="picture_consent"/);

const standardHtml = renderToStaticMarkup(React.createElement(ApplyForm, {
  application,
  initialEmail: passer.email,
  editing: true,
  finalizeDraft: true,
  requireOnboardingConsent: true,
}));
assert.match(standardHtml, /id="application-testimonial"/);
assert.match(standardHtml, /name="picture_consent"/);
assert.doesNotMatch(standardHtml, /pdf-like-form/);

async function testDashboardSelection() {
  let rows = [];
  let payments = [];
  const documentLookups = [];
  const Dashboard = loadTsx("app/dashboard/page.tsx", {
    "next/navigation": {
      redirect: (url) => { throw new Error(`unexpected redirect: ${url}`); },
    },
    "@/lib/session": {
      getSession: async () => ({ user: { email: passer.email, role: "passer" } }),
    },
    "@/lib/google/sheets": {
      getPasserByEmail: async () => passer,
      getPrograms: async () => [],
      listApplications: async () => rows,
      listPayments: async () => payments,
      getMembershipByPasserId: async () => null,
      listActivityLogs: async () => [],
      listRenewalLogs: async () => [],
    },
    "@/components/StudentDashboard": componentStub("student dashboard"),
    "@/components/SignOutButton": componentStub("sign out"),
    "@/lib/workflow": workflow,
    "@/lib/google/app-data": {
      getApplicationDocument: async (applicationId) => {
        documentLookups.push(applicationId);
        return { file_url: `https://drive.example/${applicationId}` };
      },
    },
  }).default;
  const legacy = {
    ...application,
    application_id: "A_legacy",
    status: "pending",
    applied_at: "2026-12-25T00:00:00.000Z",
    testimonial: "",
    picture_consent: "",
  };
  const draft = {
    ...application,
    application_id: "A_draft",
    status: "draft",
    applied_at: "2026-12-26T00:00:00.000Z",
    testimonial: "Ready",
    picture_consent: "no",
  };
  const other = {
    ...application,
    application_id: "A_other",
    passer_id: "P_other",
    email: "other@example.com",
    status: "approved",
  };

  rows = [legacy, other];
  payments = [];
  let element = await Dashboard();
  assert.strictEqual(element.props.application.application_id, "A_legacy");
  assert.deepStrictEqual(element.props.payments, []);
  assert.deepStrictEqual(documentLookups, ["A_legacy"]);

  rows = [legacy, draft, other];
  payments = [
    { payment_id: "PAY_draft", application_id: "A_draft", status: "pending" },
    { payment_id: "PAY_other", application_id: "A_other", status: "pending" },
  ];
  documentLookups.length = 0;
  element = await Dashboard();
  assert.strictEqual(element.props.application.application_id, "A_draft");
  assert.deepStrictEqual(
    element.props.payments.map((payment) => payment.payment_id),
    ["PAY_draft"],
  );
  assert.deepStrictEqual(documentLookups, ["A_draft"]);
  assert.strictEqual(element.props.applicationPdfUrl, "https://drive.example/A_draft");
}

testDashboardSelection().then(() => {
  console.log("Guided onboarding, dashboard selection, and paper-form checks passed.");
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
