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
const owner = { passer_id: "P1", email: "member@example.com" };

assert.strictEqual(workflow.ownsApplication(application(), owner), true);
assert.strictEqual(
  workflow.ownsApplication({ ...application(), passer_id: "P2" }, owner),
  false,
  "a different passer ID must win over a duplicate email",
);
assert.strictEqual(
  workflow.ownsApplication({ ...application(), passer_id: "" }, owner),
  true,
  "legacy rows without passer_id retain email fallback",
);
assert.strictEqual(
  workflow.ownsAuditRecord({ passer_id: "P2", email: owner.email }, owner),
  false,
);
assert.strictEqual(
  workflow.ownsAuditRecord({ passer_id: "", email: owner.email }, owner),
  true,
);
assert.strictEqual(
  workflow.notificationEmailForOwner(
    { passer_id: "P1", email: "stale@example.com" },
    { email: "owner@example.com" },
  ),
  "owner@example.com",
);
assert.strictEqual(
  workflow.notificationEmailForOwner(
    { passer_id: "P2", email: "stale@example.com" },
    null,
  ),
  "",
  "an unresolved ID-owned record must not fall back to another email",
);
assert.strictEqual(
  workflow.notificationEmailForOwner(
    { passer_id: "", email: "legacy@example.com" },
    null,
  ),
  "legacy@example.com",
);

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

// Application-only feedback locks the pending proof for replacement, but the
// student must still be able to correct the testimonial and resubmit it.
const applicationCorrection = [payment("pending")];
assert.strictEqual(
  workflow.canEditApplication(application("rejected"), applicationCorrection),
  true,
);
assert.strictEqual(
  workflow.canUploadProof(application("rejected"), applicationCorrection),
  false,
);

const rejected = [payment("rejected")];
assert.strictEqual(workflow.getApplicationWorkflowState(draft, rejected), "needs_resubmission");
assert.strictEqual(workflow.canEditApplication(draft, rejected), true);
assert.strictEqual(workflow.canUploadProof(draft, rejected), true);
assert.strictEqual(
  workflow.canUploadProof(application("rejected"), rejected),
  false,
  "rejected applications must be resubmitted before proof replacement",
);
assert.strictEqual(
  workflow.canUploadProof(application("pending"), rejected),
  true,
  "a resubmitted application can upload the replacement proof",
);

// Guided drafts have their own proof/finalization rules.
const guidedDraft = application("draft");
assert.strictEqual(workflow.canUploadProof(guidedDraft, []), true);
assert.strictEqual(workflow.canUploadProof(guidedDraft, [payment("rejected")]), true);
assert.strictEqual(workflow.canUploadProof(guidedDraft, [payment("pending")]), false);
assert.strictEqual(workflow.canEditApplication(guidedDraft, [payment("pending")]), true);
assert.strictEqual(workflow.getApplicationWorkflowState(guidedDraft, []), "awaiting_proof");
assert.strictEqual(workflow.getApplicationWorkflowState(guidedDraft, [payment("rejected")]), "needs_resubmission");

const approved = [payment("approved")];
assert.strictEqual(workflow.getApplicationWorkflowState(draft, approved), "approved");
assert.strictEqual(workflow.canEditApplication(draft, approved), false);
assert.strictEqual(workflow.canUploadProof(draft, approved), false);

// A rejected application cannot be hidden by an approved legacy payment row.
assert.strictEqual(workflow.isApplicationApproved(application("rejected"), approved), false);
assert.strictEqual(
  workflow.getApplicationWorkflowState(application("rejected"), approved),
  "needs_resubmission",
);
// A newer rejected replacement is not hidden by an older approved proof.
assert.strictEqual(
  workflow.getApplicationWorkflowState(draft, [payment("approved", "PAY1"), payment("rejected", "PAY2")]),
  "needs_resubmission",
);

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

// Legacy onboarding resumes only an incomplete, unreviewed row with no proof
// history. Existing proof—even rejected proof—must not be erased or bypassed.
const incompleteLegacy = {
  ...application("pending"),
  application_id: "A_legacy",
  applied_at: "2026-12-25T00:00:00.000Z",
  picture_consent: "",
};
assert.strictEqual(workflow.canResumeLegacyOnboarding(incompleteLegacy, []), true);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, status: "submitted" }, []),
  true,
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, testimonial: "Ready" }, []),
  true,
  "missing consent alone is eligible",
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, picture_consent: "yes" }, []),
  true,
  "missing testimonial alone is eligible",
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding(incompleteLegacy, [payment("rejected", "PAY_OLD", "A_legacy")]),
  false,
  "rejected historical proof keeps the legacy row locked",
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding(incompleteLegacy, [payment("pending", "PAY_OTHER", "A_OTHER")]),
  true,
  "another application's payment does not lock this row",
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, review_note: "Correction requested" }, []),
  false,
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, status: "approved" }, []),
  false,
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, status: "rejected" }, []),
  false,
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding({ ...incompleteLegacy, testimonial: "Ready", picture_consent: "no" }, []),
  false,
  "complete legacy rows do not rejoin guided onboarding",
);
assert.strictEqual(
  workflow.canResumeLegacyOnboarding(incompleteLegacy, [payment("pending", "PAY_REVIEW", "A_legacy")]),
  false,
  "pending review locks the row",
);

const selectorDraft = {
  ...application("draft"),
  application_id: "A_draft",
  applied_at: "2026-12-26T00:00:00.000Z",
  testimonial: "Ready",
  picture_consent: "no",
};
assert.strictEqual(
  workflow.selectStudentApplication([incompleteLegacy], [], owner)?.application_id,
  "A_legacy",
);
assert.strictEqual(
  workflow.selectStudentApplication([incompleteLegacy, selectorDraft], [], owner)?.application_id,
  "A_draft",
  "the newest guided draft is selected when no row is locked",
);
assert.strictEqual(
  workflow.selectStudentApplication([
    selectorDraft,
    { ...incompleteLegacy, status: "approved" },
  ], [], owner)?.application_id,
  "A_legacy",
  "a locked non-draft cannot be bypassed by an older draft",
);
assert.strictEqual(
  workflow.selectStudentApplication([
    { ...incompleteLegacy, passer_id: "P2", email: "other@example.com" },
  ], [], owner),
  null,
  "the selector excludes another passer's row even with a duplicate email",
);
assert.strictEqual(
  workflow.selectStudentApplication([
    { ...incompleteLegacy, passer_id: "P2" },
  ], [], owner),
  null,
  "a different stable passer ID wins over the session email",
);

assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "MEMBER@example.com", "passer"), true);
assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "other@example.com", "passer"), false);
assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "admin@example.com", "admin"), true);
assert.strictEqual(documents.canAccessPaymentDocument(payment("pending"), "member@example.com", null), false);
assert.strictEqual(documents.isAllowedDocumentMimeType("application/pdf; charset=binary"), true);
assert.strictEqual(documents.isAllowedDocumentMimeType("text/html"), false);

console.log("workflow and document tests: all passed");
