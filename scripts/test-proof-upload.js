/* Regression tests for proof naming and Drive organization. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

function loadTs(relativePath, stubs = {}) {
  const source = fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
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

const proof = loadTs("lib/proof-upload.ts");
assert.strictEqual(proof.detectProofMimeType(Buffer.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
assert.strictEqual(
  proof.detectProofMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/png",
);
assert.strictEqual(
  proof.detectProofMimeType(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")])),
  "image/webp",
);
assert.strictEqual(proof.detectProofMimeType(Buffer.from("%PDF-1.7\n")), "application/pdf");
assert.strictEqual(proof.detectProofMimeType(Buffer.from("<html>not a proof</html>")), null);
assert.strictEqual(proof.getLastName("Juan Dela Cruz"), "Dela Cruz");
assert.strictEqual(proof.getLastName("Maria Clara Santos"), "Santos");
assert.strictEqual(proof.getLastName("Juan de la Cruz Jr"), "de la Cruz");
assert.strictEqual(
  proof.buildProofFileName({
    fullName: "Juan Dela Cruz",
    programCode: "ncb",
    batch: "2026-Batch-1",
    extension: "PDF",
  }),
  "DELA CRUZ_NCB_2026-Batch-1.pdf",
);
assert.strictEqual(
  proof.buildProofFileName({
    fullName: "Maria Santos",
    programCode: "CJB",
    batch: "Batch 1",
    extension: "png",
  }),
  "SANTOS_CJB_Batch 1.png",
);
assert.strictEqual(
  proof.normalizeFolderComponent("2026/Batch 1", "Batch"),
  "2026-Batch 1",
);
assert.strictEqual(proof.getProofExtension("receipt", "application/pdf"), "pdf");
assert.strictEqual(proof.getProofExtension("photo.jpeg", "image/jpeg"), "jpeg");
assert.throws(
  () =>
    proof.buildProofFileName({
      fullName: "Maria Santos",
      programCode: "NCB",
      batch: "",
      extension: "pdf",
    }),
  /Batch/,
);

async function testDriveOrganization() {
  const creates = [];
  const permissions = [];
  let folderNumber = 0;
  const fakeDrive = {
    files: {
      // No folders exist yet, so the helper must create both levels.
      list: async () => ({ data: { files: [] } }),
      create: async (args) => {
        creates.push(args);
        if (args.requestBody.mimeType === "application/vnd.google-apps.folder") {
          folderNumber += 1;
          return { data: { id: `folder-${folderNumber}` } };
        }
        return {
          data: { id: "file-1", webViewLink: "https://drive.example/file-1" },
        };
      },
    },
    permissions: {
      create: async (args) => {
        permissions.push(args);
        return { data: { id: "permission-1" } };
      },
    },
  };
  const drive = loadTs("lib/google/drive.ts", {
    googleapis: { google: { drive: () => fakeDrive } },
    "./sheets": { getGoogleAuth: () => ({}) },
    "../proof-upload": proof,
  });
  process.env.GOOGLE_DRIVE_FOLDER_ID = "root-folder";

  const result = await drive.uploadToDrive(
    Buffer.from("proof"),
    "DELA CRUZ_NCB_2026-Batch-1.pdf",
    "application/pdf",
    {
      programCode: "ncb",
      batch: "2026-Batch-1",
      viewerEmails: ["Admin@Example.com", "admin@example.com"],
    },
  );

  const folderCreates = creates.filter(
    (args) => args.requestBody.mimeType === "application/vnd.google-apps.folder",
  );
  assert.deepStrictEqual(
    folderCreates.map((args) => args.requestBody.parents),
    [["root-folder"], ["folder-1"]],
  );
  assert.deepStrictEqual(
    folderCreates.map((args) => args.requestBody.name),
    ["NCB", "2026-Batch-1"],
  );
  const fileCreate = creates.find(
    (args) => args.requestBody.mimeType === "application/pdf",
  );
  assert.deepStrictEqual(fileCreate.requestBody.parents, ["folder-2"]);
  assert.strictEqual(fileCreate.requestBody.name, "DELA CRUZ_NCB_2026-Batch-1.pdf");
  assert.strictEqual(result.id, "file-1");
  assert.strictEqual(result.url, "https://drive.example/file-1");
  assert.strictEqual(permissions.length, 1);
  assert.strictEqual(permissions[0].requestBody.role, "reader");
  assert.strictEqual(permissions[0].requestBody.type, "user");
}

testDriveOrganization()
  .then(() => console.log("proof upload tests: all passed"))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
