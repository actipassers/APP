/* Public directory privacy and membership-summary regression tests. */
const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const path = require("path");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const ts = require("typescript");

for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (module, filename) => {
    const source = fs.readFileSync(filename, "utf8");
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
      fileName: filename,
    }).outputText;
    module._compile(compiled, filename);
  };
}

const membership = require("../lib/membership.ts");
const publicProfile = require("../lib/public-profile.ts");
const Link = ({ href, children, ...props }) =>
  React.createElement("a", { href, ...props }, children);
const passer = {
  passer_id: "P1",
  program_code: "NCB",
  batch: "Batch 154",
  full_name: "Juan Dela Cruz",
  email: "private-member@example.com",
  status: "imported",
  qr_token: "qr-private",
  imported_at: "2026-12-26T00:00:00.000Z",
};
const otherPasser = {
  ...passer,
  passer_id: "P2",
  full_name: "Maria Santos",
  email: "private-other@example.com",
  qr_token: "qr-other",
};
const firstMembership = {
  membership_id: "M_private",
  passer_id: "P1",
  email: "private-member@example.com",
  program_code: "NCB",
  valid_from: "2020-01-01",
  valid_until: "2099-12-31",
  renewal_period_months: 24,
  renewal_count: 1,
  last_renewed_at: "2026-01-01T00:00:00.000Z",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  notes: "private membership notes",
};
const memberships = [
  firstMembership,
  {
    ...firstMembership,
    membership_id: "M_other",
    passer_id: "P2",
    email: "private-other@example.com",
    valid_from: "2021-02-03",
    valid_until: "2098-04-05",
  },
];

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  const stubs = {
    "next/link": { __esModule: true, default: Link },
    "@/components/Brand": { __esModule: true, default: () => null },
    "@/components/GoogleSetupNotice": {
      __esModule: true,
      default: () => React.createElement("p", null, "Setup required"),
    },
    "@/lib/google/sheets": {
      listPassers: async () => [passer, otherPasser],
      getPrograms: async () => [{
        code: "NCB",
        display_name: "NCB Program",
        heading_label: "NCB",
        theme_color: "#0E7490",
        bank_name: "private bank",
        account_name: "private account",
        account_number: "private-account-number",
        fee: 350,
      }],
      listMemberships: async () => memberships,
    },
    "@/lib/membership": membership,
    "@/lib/public-profile": publicProfile,
  };
  if (Object.prototype.hasOwnProperty.call(stubs, request)) {
    return stubs[request];
  }
  return originalLoad.call(this, request, parent, isMain);
};

let Directory;
try {
  Directory = require("../app/directory/page.tsx").default;
} finally {
  Module._load = originalLoad;
}

(async () => {
  const html = renderToStaticMarkup(await Directory());
  assert.match(html, /Juan Dela Cruz/);
  assert.match(html, /Maria Santos/);
  assert.match(html, /In Good Standing/);
  assert.match(html, /Jan 1, 2020/);
  assert.match(html, /Dec 31, 2099/);
  assert.match(html, /Feb 3, 2021/);
  assert.match(html, /Apr 5, 2098/);
  assert.doesNotMatch(html, /private-member@example.com/);
  assert.doesNotMatch(html, /private-other@example.com/);
  assert.doesNotMatch(html, /M_private/);
  assert.doesNotMatch(html, /private membership notes/);
  assert.doesNotMatch(html, /private-account-number/);
  assert.doesNotMatch(html, />imported</);
  console.log("directory privacy tests: all passed");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
