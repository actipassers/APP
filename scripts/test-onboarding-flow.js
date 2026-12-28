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
const Onboarding = loadTsx("components/MembershipOnboarding.tsx", {
  "next/navigation": routerStub,
  "@/lib/client-api": { apiFetch: async () => ({ ok: true, json: async () => ({}) }) },
  "@/lib/application-fields": fields,
  "@/lib/workflow": {
    isDraftApplication: (application) => application?.status === "draft",
    latestPaymentForApplication: () => undefined,
  },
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

const onboardingSource = fs.readFileSync(
  path.join(__dirname, "..", "components/MembershipOnboarding.tsx"),
  "utf8",
);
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

console.log("Guided onboarding and paper-form checks passed.");
