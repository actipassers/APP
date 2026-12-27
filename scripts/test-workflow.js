/* Workflow and document authorization regression tests. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

function loadTs(relativePath) {
  const source = fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = { exports: {} };
  new Function("exports", "require", "module", compiled)(mod.exports, require, mod);
  return mod.exports;
}

const workflow = loadTs("lib/workflow.ts");
const documents = loadTs("lib/documents.ts");
const application = (status = "pending") => ({
  application_id: "A1",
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

assert.strictEqual(workflow.getApplicationWorkflowState(null, []), "not_started");
assert.strictEqual(workflow.canEditApplication(null, []), false);

const draft = application();
assert.strictEqual(workflow.getApplicationWorkflowState(draft, []), "awaiting_proof");
assert.strictEqual(workflow.canEditApplication(draft, []), true);
assert.strictEqual(workflow.canUploadProof(draft, []), true);

const pending = [payment("pending")];
assert.strictEqual(workflow.getApplicationWorkflowState(draft, pending), "awaiting_review");
assert.strictEqual(workflow.canEditApplication(draft, pending), false);
assert.strictEqual(workflow.canUploadProof(draft, pending), false);

const rejected = [payment("rejected")];
assert.strictEqual(workflow.getApplicationWorkflowState(draft, rejected), "needs_resubmission");
assert.strictEqual(workflow.canEditApplication(draft, rejected), true);
assert.strictEqual(workflow.canUploadProof(draft, rejected), true);

const approved = [payment("approved")];
assert.strictEqual(workflow.getApplicationWorkflowState(draft, approved), "approved");
assert.strictEqual(workflow.canEditApplication(draft, approved), false);
assert.strictEqual(workflow.canUploadProof(draft, approved), false);

// An approved application remains approved even if an older proof was rejected.
assert.strictEqual(
  workflow.getApplicationWorkflowState(application("approved"), [payment("rejected"), payment("approved", "PAY2")]),
  "approved",
);
// Payments belonging to another application never change this workflow.
assert.strictEqual(
  workflow.getApplicationWorkflowState(draft, [payment("pending", "PAY_OTHER", "A_OTHER")]),
  "awaiting_proof",
);

assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "MEMBER@example.com", "passer"), true);
assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "other@example.com", "passer"), false);
assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "admin@example.com", "admin"), true);
assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "member@example.com", null), false);
assert.strictEqual(documents.isAllowedDocumentMimeType("application/pdf; charset=binary"), true);
assert.strictEqual(documents.isAllowedDocumentMimeType("text/html"), false);

console.log("workflow and document tests: all passed");
