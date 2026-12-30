/* ==========================================================
   ACTI Control Center — Student Profiles (sariling system, WALANG Blogger)
   - Upload ng Exam List (CSV/Excel) -> auto QR per student
   - Markahan ang Pumasa / Bumagsak -> burahin ang bumagsak (sa Basura muna)
   - Sa mga pumasa: picture, Cert. No., grade, password (auto formula)
   - Profile page: kamukha ng dating Blogger page (tabs + password modal),
     pero dito na sa system natin. QR scan -> #/p/<qrToken>
   Data: browser localStorage (Phase 1). Phase 3: Supabase (tingnan ang PLAN.md).
   ========================================================== */
"use strict";

/* ---------- Programs (mula sa PDF: certDictionary + inyong Sheet programs) ---------- */
const PROGRAMS = {
  NCB:  { name: "National Certified Bookkeeper",            logo: "https://i.imgur.com/kcPdz7E.png" },
  CJB:  { name: "Certified Junior Bookkeeper",              logo: "https://i.imgur.com/kcPdz7E.png" },
  CIAS: { name: "Certified Internal Audit Specialist",      logo: "https://i.imgur.com/5L3LOXc.png" },
  CSA:  { name: "Certified Accounting System Auditor",      logo: "https://i.imgur.com/5L3LOXc.png" },
  CPS:  { name: "Certified Payroll Specialist",             logo: "https://i.imgur.com/j6gs2xq.png" },
  CFMA: { name: "Chartered Financial Management Analyst",   logo: "https://i.imgur.com/j6gs2xq.png" },
  CFAS: { name: "Certified Fundamental Accounting Specialist", logo: "https://i.imgur.com/j6gs2xq.png" },
  CFRS: { name: "Certified Financial Reporting Specialist", logo: "https://i.imgur.com/j6gs2xq.png" },
  CTP:  { name: "Chartered Tax Professional",               logo: "https://i.imgur.com/VAexdo2.png" },
  CBLP: { name: "Certified Business Law Paralegal",         logo: "https://i.imgur.com/VAexdo2.png" },
  CAS:  { name: "Cost Accounting Specialist",               logo: "https://i.imgur.com/pJNsocD.png" },
  OTHER:{ name: "Iba pang Program",                         logo: "" },
};
function programInfo(s) {
  const key = (s.programCode || "OTHER").toUpperCase();
  const base = PROGRAMS[key] || PROGRAMS.OTHER;
  const name = key === "OTHER" && s.programOther ? s.programOther : base.name;
  return { code: PROGRAMS[key] ? key : "OTHER", name, logo: base.logo };
}

/* ---------- Storage ---------- */
const LS_KEY = "acti_control_students_v2";
function loadStudents() {
  try { const v = JSON.parse(localStorage.getItem(LS_KEY)); return Array.isArray(v) ? v : null; }
  catch { return null; }
}
function saveStudents() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(students)); }
  catch (e) {
    alert("⚠️ Napuno ang storage ng browser (baka malaki ang photo). "
        + "Gumamit ng Drive photo link, at mag-Backup muna (button sa taas).");
    throw e;
  }
}
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => "s_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
function newToken() {
  return (crypto.randomUUID ? crypto.randomUUID() : uid() + uid());
}
function initials(name) {
  return (name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "?";
}

/* ---------- Password formula (mula sa PDF code niyo) ----------
   Unang 3 letters ng apelyido (Capitalized) + huling 3 characters ng Cert. No.
   Hal. "Juan Dela Cruz" + "NCB-2026-00123" -> "Cru123" */
function generatePassword(name, certNumber) {
  const fullName = String(name || "").trim();
  const cert = String(certNumber || "").trim();
  if (!fullName || !cert) return "";
  // Apelyido muna (comma o space format man) — formula: unang 3 letters ng apelyido + huling 3 ng Cert. No.
  const rawLast = parseNameParts(fullName).last || fullName;
  const lastName = rawLast.replace(/[^A-Za-z]/g, "");
  if (!lastName) return cert.slice(-3);
  const head = lastName.charAt(0).toUpperCase() + lastName.slice(1, 3).toLowerCase();
  return head + cert.slice(-3);
}

/* ---------- Google Drive photo link converter (mula din sa PDF niyo) ---------- */
function convertDriveLink(raw) {
  const url = String(raw || "").trim();
  if (!url) return { url: "", note: "" };
  if (/drive\.google\.com\/drive\/u\/\d*\/folders\//.test(url) || /\/folders\/[\w-]+/.test(url))
    return { url, note: "⚠️ Folder link ito — kailangang photo FILE link, hindi folder." };
  const m = url.match(/(?:file\/d\/|id=|\/d\/)([\w-]{10,})/);
  if (m && /(drive\.google\.com|googleusercontent\.com)/.test(url)) {
    return { url: `https://lh3.googleusercontent.com/d/${m[1]}=w1200`, note: "✅ Na-convert sa direct Drive image link." };
  }
  return { url, note: "" };
}

/* ---------- Dates ---------- */
function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
  if (isNaN(d)) return esc(iso);
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}
function validUntil(iso) {
  if (!iso) return "—";
  const d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
  if (isNaN(d)) return "—";
  d.setFullYear(d.getFullYear() + 2);
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/* ---------- Page URL (per student) + Drive folder (per Program / per Batch) ----------
   Pages muna bago QR: bawat student ay may sariling page URL, at ang QR ang
   magtuturo sa page na iyon. Halimbawang URL path:
     pages/ncb/batch-154/juan-dela-cruz
   Sa Drive, ang ayos na sinusunod natin:
     ACTI Student Pages / NCB / Batch 154 / Dela Cruz, Juan / <photo>        */
function slugify(text) {
  return String(text || "")
    .replace(/\(demo\)/gi, "")
    .toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "student";
}
function basePageSlug(s) {
  const code = slugify(s.programCode && s.programCode !== "OTHER" ? s.programCode : (s.programOther || "program"));
  return `${code}/${slugify(s.batch || "no-batch")}/${slugify(s.fullName || "student")}`;
}
function ensureUniqueSlug(slug, excludeId) {
  const taken = new Set(students.filter((x) => x.id !== excludeId && x.pageSlug).map((x) => x.pageSlug));
  if (!taken.has(slug)) return slug;
  let n = 2;
  while (taken.has(`${slug}-${n}`)) n++;
  return `${slug}-${n}`;
}
function computePageSlug(s) { return ensureUniqueSlug(basePageSlug(s), s.id); }
function migrateSlugs() {
  // Bigyan ng pageSlug ang mga lumang record na wala pa (gawa bago ang feature na ito).
  let changed = false;
  students.forEach((s) => {
    if (!s.pageSlug) { s.pageSlug = computePageSlug(s); changed = true; }
  });
  if (changed) { try { saveStudents(); } catch { /* demos pa lang */ } }
}
function cleanNameParts(fullName) {
  return String(fullName || "").replace(/\(demo\)/gi, "").trim().split(/\s+/).filter(Boolean);
}
function driveFolderPath(s) {
  const prog = programInfo(s);
  const progLabel = prog.code === "OTHER" ? prog.name : `${prog.code} — ${prog.name}`;
  const batch = (s.batch || "No Batch").trim();
  const parts = cleanNameParts(s.fullName);
  const last = parts[parts.length - 1] || "";
  const rest = parts.slice(0, -1).join(" ");
  const studentFolder = rest ? `${last}, ${rest}` : last;
  return `ACTI Student Pages / ${progLabel} / ${batch} / ${studentFolder}`;
}
function expectedPhotoName(s) {
  const parts = cleanNameParts(s.fullName);
  const last = parts[parts.length - 1] || "student";
  const first = parts[0] || "student";
  const code = (s.programCode || "program").toLowerCase();
  return `${code}_${slugify(s.batch || "no-batch")}_${slugify(last)}-${slugify(first)}.jpg`;
}

/* ---------- Demo data (pansubok — burahin pag totoong list na) ---------- */
function demoStudents() {
  const t = () => newToken();
  const base = { batch: "Batch 154", email: "", photoUrl: "", photoDataUrl: "",
                 testimonial: "", deletedAt: null, demo: true };
  return [
    { ...base, id: uid(), qrToken: t(), fullName: "Juan Dela Cruz (DEMO)", programCode: "NCB", programOther: "",
      examResult: "passed", address: "123 Rizal St., Brgy. Poblacion, Laya, Cordillera",
      membershipNumber: "NCB-2026-00123", finalGrade: "92%", dateOfMembership: "2026-10-15",
      membershipStatus: "In Good Standing", password: "Cru123" },
    { ...base, id: uid(), qrToken: t(), fullName: "Maria Santos (DEMO)", programCode: "CJB", programOther: "",
      examResult: "passed", address: "456 Mabini Ave., Baguio City",
      membershipNumber: "CJB-2026-00045", finalGrade: "88%", dateOfMembership: "2026-10-15",
      membershipStatus: "In Good Standing", password: "San045" },
    { ...base, id: uid(), qrToken: t(), fullName: "Pedro Lim (DEMO)", programCode: "NCB", programOther: "",
      examResult: "pending", address: "789 Luna St., La Trinidad, Benguet",
      membershipNumber: "", finalGrade: "", dateOfMembership: "",
      membershipStatus: "Pending", password: "" },
    { ...base, id: uid(), qrToken: t(), fullName: "Ana Reyes (DEMO)", programCode: "CFRS", programOther: "",
      examResult: "failed", address: "321 Session Rd., Baguio City",
      membershipNumber: "", finalGrade: "71%", dateOfMembership: "",
      membershipStatus: "Pending", password: "" },
  ];
}
let students = loadStudents();
if (!students) { students = demoStudents(); saveStudents(); }
migrateSlugs();
const activeStudents = () => students.filter((s) => !s.deletedAt);
const trashedStudents = () => students.filter((s) => s.deletedAt);

/* ---------- Profile page component (kamukha ng Blogger page sa PDF) ---------- */
function profileMarkup(s) {
  const prog = programInfo(s);
  const photo = s.photoDataUrl || s.photoUrl;
  const institute = {
    NCB: "National Certified Bookkeepers Institute, Inc. (NCBI)",
    CJB: "National Certified Bookkeepers Institute, Inc. (NCBI)",
    CFRS: "Institute of Accounting Technologists, Inc. (IAT)",
    CPS: "Institute of Accounting Technologists, Inc. (IAT)",
  }[prog.code] || "ACTI";
  return `
  <div class="sp-page" data-profile>
    <div class="sp-band">
      <div class="sp-band-logo">A</div>
      <div class="sp-band-text">
        <strong>ACTI Student Profile</strong>
        <span>${esc(institute)}</span>
      </div>
      <span class="sp-band-check">✔ Verified</span>
    </div>
    <div class="sp-tabs">
      <button type="button" class="sp-tab active" data-tab="member">Member Profile</button>
      <button type="button" class="sp-tab" data-tab="membership">Membership Information</button>
    </div>
    <section class="sp-panel active" data-panel="member">
      ${photo ? `<img class="sp-photo" src="${esc(photo)}" alt="${esc(s.fullName)}" />`
              : `<div class="sp-photo-ph">${esc(initials(s.fullName))}</div>`}
      <h2 class="sp-name">${esc(s.fullName)}</h2>
      <p class="sp-sub">${esc(prog.name)}${s.batch ? " · " + esc(s.batch) : ""}</p>
      <table class="sp-table">
        <tr><td>MEMBERSHIP STATUS:</td><td>${esc(s.membershipStatus || "Pending")}</td></tr>
        <tr><td>SINCE:</td><td>${fmtDate(s.dateOfMembership)}</td></tr>
        <tr><td>VALID UNTIL:</td><td>${validUntil(s.dateOfMembership)}</td></tr>
      </table>
    </section>
    <section class="sp-panel" data-panel="membership">
      ${prog.logo ? `<img class="sp-cert-logo" src="${esc(prog.logo)}" alt="Certification Logo" onerror="this.style.display='none'" />` : ""}
      <table class="sp-table">
        <tr><td>NAME:</td><td>${esc(s.fullName)}</td></tr>
        <tr><td>CERTIFICATION PROGRAM:</td><td>${esc(prog.name)}</td></tr>
        <tr><td>MEMBERSHIP NUMBER:</td><td>${esc(s.membershipNumber || "pending")}</td></tr>
        <tr><td>DATE OF MEMBERSHIP:</td><td>${fmtDate(s.dateOfMembership)}</td></tr>
        <tr><td>MEMBERSHIP STATUS:</td><td>${esc(s.membershipStatus || "Pending")}</td></tr>
        <tr><td>FINAL GRADE:</td><td>${esc(s.finalGrade || "Updating…")}</td></tr>
        <tr><td>ADDRESS:</td><td>${esc(s.address || "—")}</td></tr>
      </table>
      <p class="sp-validity">Valid for two (2) years from the date of membership or renewal.</p>
    </section>
    <p class="sp-pagefoot">Verified through the official ACTI QR code · ${esc(prog.name)}${s.batch ? " · " + esc(s.batch) : ""}</p>
    <div class="sp-overlay" data-overlay>
      <div class="sp-modal-box" data-modal-box>
        <h3 data-modal-title>Enter Password</h3>
        <p data-modal-text>Enter the password from your exam results email.</p>
        <input type="password" data-pw placeholder="Enter password" autocomplete="off" />
        <div><button type="button" class="sp-modal-btn" data-modal-ok>Submit</button></div>
        <p class="hint small" data-modal-msg></p>
      </div>
    </div>
  </div>`;
}

function bindProfile(container, s) {
  const root = container.querySelector("[data-profile]");
  if (!root) return;
  const tabs = root.querySelectorAll(".sp-tab");
  const panels = root.querySelectorAll(".sp-panel");
  const overlay = root.querySelector("[data-overlay]");
  const box = root.querySelector("[data-modal-box]");
  const title = root.querySelector("[data-modal-title]");
  const text = root.querySelector("[data-modal-text]");
  const input = root.querySelector("[data-pw]");
  const okBtn = root.querySelector("[data-modal-ok]");
  const msg = root.querySelector("[data-modal-msg]");
  let unlocked = false, attempts = 0, locked = false;

  function openTab(name) {
    tabs.forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    panels.forEach((p) => p.classList.toggle("active", p.dataset.panel === name));
  }
  function showModal(mode, message) {
    title.textContent = mode === "granted" ? "Access Granted!" : "Enter Password";
    text.textContent = mode === "granted"
      ? "Showing Membership Information."
      : (message || "Enter the password from your exam results email.");
    input.style.display = mode === "granted" ? "none" : "";
    okBtn.textContent = mode === "granted" ? "OK" : "Submit";
    msg.textContent = "";
    overlay.classList.add("show");
    if (mode !== "granted") setTimeout(() => input.focus(), 50);
  }
  function hideModal() { overlay.classList.remove("show"); input.value = ""; }

  function checkPassword() {
    if (locked) { showModal("pw", "Too many failed attempts. Please try again later."); return; }
    if (!s.password) { showModal("pw", "Wala pang password ang student na ito. Sabihan ang admin na maglagay sa Control Center."); return; }
    if (input.value === s.password) {
      attempts = 0; unlocked = true;
      showModal("granted");
    } else {
      attempts++;
      if (attempts >= 3) {
        locked = true;
        msg.textContent = "Too many failed attempts. Please try again later.";
        msg.style.color = "#0f766e"; msg.style.fontWeight = "700";
        setTimeout(() => { locked = false; attempts = 0; }, 60000);
      } else {
        msg.textContent = `Incorrect password. You have ${3 - attempts} attempt(s) left.`;
        msg.style.color = "#0f766e"; msg.style.fontWeight = "700";
      }
      input.value = "";
    }
  }
  okBtn.addEventListener("click", () => {
    if (title.textContent === "Access Granted!") { hideModal(); openTab("membership"); }
    else checkPassword();
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") checkPassword(); });
  overlay.addEventListener("click", (e) => { if (e.target === overlay) hideModal(); });

  tabs.forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.tab === "member") openTab("member");
    else if (unlocked) openTab("membership");
    else showModal("pw");
  }));
}

/* ---------- QR ---------- */
function profileLink(s) {
  // Pages muna: ang QR ay magtuturo sa PAGE URL ng student (maganda at madaling basahin).
  // Fallback sa token link kung wala pang page slug.
  const base = location.origin && location.origin !== "null"
    ? location.origin + location.pathname
    : location.pathname;
  return s.pageSlug ? `${base}#/pages/${s.pageSlug}` : `${base}#/p/${s.qrToken || s.id}`;
}
function pagePath(s) { return s.pageSlug ? `#/pages/${s.pageSlug}` : `#/p/${s.qrToken || s.id}`; }
/* ---------- 2x2 QR Badge (gaya ng design ng QR Badge Generator) ---------- */
function makeBadgeDataURL(link, displayText) {
  // 600x600 canvas @300DPI: dotted QR (480px) + rounded finder squares + name/program sa ilalim.
  const SIZE = 600, QR_SIZE = 480, QR_X = (SIZE - QR_SIZE) / 2, QR_Y = 40;
  const c = document.createElement("canvas");
  c.width = SIZE; c.height = SIZE;
  const ctx = c.getContext && c.getContext("2d");
  if (!ctx) return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  };
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const text = String(link || "").trim();
  if (typeof qrcode !== "function" || !text) return c.toDataURL("image/png");
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const cell = QR_SIZE / count;
  const inFinder = (x, y) =>
    (x < 8 && y < 8) || (x >= count - 8 && y < 8) || (x < 8 && y >= count - 8);
  // normal modules: bilog na tuldok
  ctx.fillStyle = "#000000";
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
    if (!qr.isDark(y, x) || inFinder(x, y)) continue;
    ctx.beginPath();
    ctx.arc(QR_X + (x + 0.5) * cell, QR_Y + (y + 0.5) * cell, cell * 0.40, 0, Math.PI * 2);
    ctx.fill();
  }
  // finder patterns: rounded squares (itim 7, puti 5, itim 3)
  const finder = (fx, fy) => {
    rr(QR_X + fx * cell, QR_Y + fy * cell, cell * 7, cell * 7, cell * 1.2); ctx.fillStyle = "#000000"; ctx.fill();
    rr(QR_X + (fx + 1) * cell, QR_Y + (fy + 1) * cell, cell * 5, cell * 5, cell * 1.0); ctx.fillStyle = "#ffffff"; ctx.fill();
    rr(QR_X + (fx + 2) * cell, QR_Y + (fy + 2) * cell, cell * 3, cell * 3, cell * 0.8); ctx.fillStyle = "#000000"; ctx.fill();
  };
  finder(0, 0); finder(count - 7, 0); finder(0, count - 7);
  // pangalan + program sa ilalim ng QR (auto-shrink para pumasok sa 560px)
  if (displayText) {
    let fs = 26;
    ctx.textAlign = "center";
    ctx.fillStyle = "#000000";
    do {
      ctx.font = `600 ${fs}px Arial`;
      if (ctx.measureText(displayText).width <= 560) break;
      fs -= 2;
    } while (fs > 9);
    ctx.fillText(displayText, SIZE / 2, QR_Y + QR_SIZE + 44);
  }
  return c.toDataURL("image/png");
}
const parseNameParts = (full) => {
  let n = String(full || "").replace(/\s+/g, " ").trim();
  if (n.includes(",")) {
    const [last, ...rest] = n.split(",").map((x) => x.trim()).filter(Boolean);
    return { last, first: (rest.join(", ") || "").split(" ")[0] || "" };
  }
  const prefixes = ["de", "del", "dela", "delos", "di", "da", "das", "do", "dos", "du", "de la", "de los", "de las", "san", "santa"];
  const suffixRe = /\b(?:jr|sr|ii|iii|iv|v)\.?$/i;
  const toks = n.split(" ");
  while (toks.length > 1 && suffixRe.test(toks[toks.length - 1])) toks.pop();
  let li = toks.length - 1;
  const lastParts = [toks[li]];
  while (li > 0 && prefixes.includes(toks[li - 1].toLowerCase().replace(/\./g, ""))) { li--; lastParts.unshift(toks[li]); }
  return { last: lastParts.join(" "), first: toks[0] || "" };
};
function badgeSaveNames(students) {
  const strip = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "");
  const map = new Map();
  const items = students.map((s) => {
    const surname = parseNameParts(s.fullName).last || s.fullName || "Student";
    const base = strip(surname).toUpperCase() || "STUDENT";
    if (!map.has(base)) map.set(base, []);
    map.get(base).push(s);
    return { s, base, surname };
  });
  for (const [base, group] of map) {
    if (group.length === 1) { map.set(base, [`${base}.png`]); continue; }
    const firstNames = new Set(group.map((g) => parseNameParts(g.fullName).first.toUpperCase()));
    const useInitials = firstNames.size > 1;
    const used = new Map();
    for (const g of group) {
      const first = String(parseNameParts(g.fullName).first || "");
      const mid = (String(g.fullName).match(/\b([A-Za-z])\./g) || []).join("");
      const stem = useInitials ? base + first.charAt(0).toUpperCase() + mid : base;
      const n = (used.get(stem) || 0) + 1;
      used.set(stem, n);
      map.set(base + "::" + g.id, [`${stem}${n > 1 ? n : ""}.png`]);
    }
  }
  return new Map(items.map(({ s, base }) => [s.id, (map.get(base + "::" + s.id) || map.get(base) || [`${base}.png`])[0]]));
}
let qrStudent = null;
function openQrModal(s) {
  qrStudent = s;
  const link = profileLink(s);
  const disp = `${s.fullName}, ${programInfo(s).code || programInfo(s).name}`;
  $("qrTitle").textContent = "QR — " + s.fullName;
  $("qrName").textContent = s.fullName;
  $("qrMeta").textContent = `${programInfo(s).name}${s.batch ? " · " + s.batch : ""}${s.membershipNumber ? " · " + s.membershipNumber : ""}`;
  $("qrAddress").textContent = s.address ? "Address: " + s.address : "⚠️ Walang address — lagyan muna sa Edit.";
  $("qrLinkText").textContent = link;
  try {
    $("qrBadgeImg").src = makeBadgeDataURL(link, disp);
    $("qrSaveName").textContent = "Save name: " + badgeSaveNames([s]).get(s.id);
  } catch { $("qrMeta").textContent += " (Hindi ma-draw ang QR sa browser na ito.)"; }
  $("qrModal").hidden = false;
}

/* ---------- Stats / Table / Trash ---------- */
const RESULT_LABEL = { passed: "✅ Pumasa", failed: "❌ Bumagsak", pending: "⏳ Wala pang result" };

function renderStats() {
  const a = activeStudents();
  const c = {
    total: a.length,
    passed: a.filter((s) => s.examResult === "passed").length,
    failed: a.filter((s) => s.examResult === "failed").length,
    pending: a.filter((s) => s.examResult !== "passed" && s.examResult !== "failed").length,
    photo: a.filter((s) => s.photoUrl || s.photoDataUrl).length,
    password: a.filter((s) => s.password).length,
    pageQr: a.filter((s) => s.pageSlug && s.qrToken).length,
  };
  $("dashboard").innerHTML = [
    ["", c.total, "Total Students (exam list)"],
    ["green", c.passed, "✅ Pumasa"],
    ["red", c.failed, "❌ Bumagsak (buburahin)"],
    ["amber", c.pending, "⏳ Wala pang result"],
    ["", c.pageQr, "May Page + QR"],
    ["", c.photo, "May Picture"],
    ["", c.password, "May Password"],
  ].map(([cls, n, label]) => `<div class="stat ${cls}"><b>${n}</b><span>${label}</span></div>`).join("");
}

function visibleStudents() {
  const q = $("search").value.trim().toLowerCase();
  const prog = $("filterProgram").value;
  const res = $("filterResult").value;
  const view = $("filterView").value;
  return students.filter((s) => {
    if (view === "active" && s.deletedAt) return false;
    if (view === "trash" && !s.deletedAt) return false;
    return (!q || (s.fullName || "").toLowerCase().includes(q)) &&
           (!prog || s.programCode === prog) &&
           (!res || s.examResult === res);
  });
}

function renderTable() {
  renderStats();
  const list = visibleStudents();
  $("emptyMsg").hidden = list.length > 0;
  $("studentRows").innerHTML = list.map((s) => {
    const prog = programInfo(s);
    const photo = s.photoDataUrl || s.photoUrl;
    return `<tr>
      <td><div class="cell-student">
        ${photo ? `<img src="${esc(photo)}" alt="" />` : `<span class="cell-initials">${esc(initials(s.fullName))}</span>`}
        <div><b>${esc(s.fullName)}${s.demo ? ' <span class="badge pending">DEMO</span>' : ""}</b>
        <span>${esc(s.batch || "")}${s.deletedAt ? " · 🗑️ nasa Basura" : ""}</span></div>
      </div></td>
      <td>${esc(prog.code === "OTHER" ? prog.name : prog.code)}<br/><span class="hint small">${esc(prog.name)}</span></td>
      <td class="addr">${esc(s.address || "⚠️ wala")}</td>
      <td><span class="badge ${esc(s.examResult || "pending")}">${RESULT_LABEL[s.examResult] || RESULT_LABEL.pending}</span></td>
      <td>${esc(s.membershipNumber || "—")}</td>
      <td>${esc(s.finalGrade || "—")}</td>
      <td>${photo ? '<span class="pw-yes">✔ Meron</span>' : '<span class="pw-no">Wala pa</span>'}</td>
      <td>${s.password ? '<span class="pw-yes">✔ Meron</span>' : '<span class="pw-no">Wala pa</span>'}</td>
      <td><span class="page-url">${esc(s.pageSlug ? "#/pages/" + s.pageSlug : "— wala pang page —")}</span><br/>
          <button class="btn btn-primary" data-act="qr" data-id="${s.id}" type="button">▦ Page + QR</button></td>
      <td><div class="row-actions">
        <button class="btn btn-primary" data-act="view" data-id="${s.id}" type="button">👀 Profile</button>
        <button class="btn" data-act="edit" data-id="${s.id}" type="button">✏️ Edit</button>
        ${s.deletedAt
          ? `<button class="btn" data-act="restore" data-id="${s.id}" type="button">♻️ Restore</button>
             <button class="btn btn-danger" data-act="purge" data-id="${s.id}" type="button">Permanenteng Burahin</button>`
          : `<button class="btn btn-danger" data-act="delete" data-id="${s.id}" type="button">🗑️ Delete</button>`}
      </div></td>
    </tr>`;
  }).join("");
}

function renderTrash() {
  const trash = trashedStudents();
  $("trashList").innerHTML = trash.length
    ? trash.map((s) => `<div class="trash-item">
        <span><b>${esc(s.fullName)}</b> · ${esc(s.programCode)} · ${RESULT_LABEL[s.examResult] || ""}</span>
        <span>
          <button class="btn" data-act="restore" data-id="${s.id}" type="button">♻️ Restore</button>
          <button class="btn btn-danger" data-act="purge" data-id="${s.id}" type="button">Permanenteng Burahin</button>
        </span></div>`).join("")
    : '<p class="hint">Walang laman ang Basura.</p>';
}
function renderAll() { renderTable(); renderTrash(); renderAdminPreview(); }

/* ---------- Form ---------- */
function fillProgramSelects() {
  const opts = Object.entries(PROGRAMS).map(([k, v]) =>
    `<option value="${k}">${k === "OTHER" ? "Iba pa…" : k + " — " + v.name}</option>`).join("");
  $("f_programCode").innerHTML = opts;
  $("filterProgram").innerHTML = '<option value="">Lahat ng Program</option>' + opts;
}
function readForm() {
  return {
    id: $("f_id").value || uid(),
    qrToken: $("f_id").dataset.token || newToken(),
    pageSlug: $("f_id").dataset.slug || "",
    fullName: $("f_fullName").value.trim(),
    programCode: $("f_programCode").value,
    programOther: $("f_programOther").value.trim(),
    batch: $("f_batch").value.trim(),
    examResult: $("f_examResult").value,
    email: $("f_email").value.trim(),
    address: $("f_address").value.trim(),
    membershipNumber: $("f_membershipNumber").value.trim(),
    finalGrade: $("f_finalGrade").value.trim(),
    dateOfMembership: $("f_dateOfMembership").value,
    membershipStatus: $("f_membershipStatus").value,
    password: $("f_password").value.trim(),
    photoUrl: $("f_photoUrl").value.trim(),
    photoDataUrl: $("f_photoFile").dataset.dataUrl || "",
  };
}
let previewStudent = null;
function currentFormStudent() {
  const s = readForm();
  return s.fullName ? s : (previewStudent || s);
}
function renderFormMeta(s) {
  // Ipakita ang page URL + Drive folder (per Program / per Batch) base sa form.
  const el = $("formMeta");
  if (!el) return;
  if (!s.fullName) { el.innerHTML = ""; return; }
  const slug = s.pageSlug || computePageSlug(s);
  el.innerHTML = `
    <div class="meta-grid">
      <div><span>🔗 Page URL ng student</span><code>#/pages/${esc(slug)}</code></div>
      <div><span>📁 Drive folder (per Program → per Batch)</span><code>${esc(driveFolderPath(s))}</code></div>
      <div><span>📷 Pangalan ng photo file sa Drive</span><code>${esc(expectedPhotoName(s))}</code></div>
      <div><span>▦ QR</span><code>Gagawan ng QR na ang laman ay ang page URL sa itaas</code></div>
    </div>`;
}
function renderAdminPreview() {
  const s = currentFormStudent();
  renderFormMeta(s);
  const box = $("adminPreview");
  if (!s.fullName && !s.address) {
    box.innerHTML = '<div class="sp-notice"><h2>Profile Preview</h2><p>Mag-type sa form… dito lilitaw ang profile na kamukha ng dating Blogger page.</p></div>';
    return;
  }
  box.innerHTML = profileMarkup(s);
  bindProfile(box, s);
}
function resetForm() {
  $("studentForm").reset();
  $("f_id").value = ""; $("f_id").dataset.token = ""; $("f_id").dataset.slug = "";
  $("f_photoFile").dataset.dataUrl = "";
  $("f_examResult").value = "pending";
  $("f_membershipStatus").value = "Pending";
  $("saveMsg").textContent = "";
  previewStudent = null;
  $("formTitle").textContent = "➕ Add / Edit Student";
  renderAdminPreview();
}
function fillForm(s) {
  $("f_id").value = s.id; $("f_id").dataset.token = s.qrToken || ""; $("f_id").dataset.slug = s.pageSlug || "";
  $("f_fullName").value = s.fullName || "";
  $("f_programCode").value = s.programCode || "NCB";
  $("f_programOther").value = s.programOther || "";
  $("f_batch").value = s.batch || "";
  $("f_examResult").value = s.examResult || "pending";
  $("f_email").value = s.email || "";
  $("f_address").value = s.address || "";
  $("f_membershipNumber").value = s.membershipNumber || "";
  $("f_finalGrade").value = s.finalGrade || "";
  $("f_dateOfMembership").value = s.dateOfMembership || "";
  $("f_membershipStatus").value = s.membershipStatus || "Pending";
  $("f_password").value = s.password || "";
  $("f_photoUrl").value = s.photoUrl || "";
  $("f_photoFile").dataset.dataUrl = s.photoDataUrl || "";
  $("formTitle").textContent = "✏️ Ine-edit: " + (s.fullName || "");
  previewStudent = s;
  try { document.querySelector("#addStudent").scrollIntoView({ behavior: "smooth" }); } catch { /* browser lang */ }
  renderAdminPreview();
}

$("studentForm").addEventListener("submit", (e) => {
  e.preventDefault();
  let s = readForm();
  if (!s.fullName) return;
  // Auto-convert Drive link pag nag-save
  const conv = convertDriveLink(s.photoUrl);
  s.photoUrl = conv.url;
  if (conv.note) $("driveHint").textContent = conv.note;
  // Kung pumasa at may Cert. No. pero walang password, i-auto-generate ayon sa formula niyo
  if (s.examResult === "passed" && s.membershipNumber && !s.password) {
    s.password = generatePassword(s.fullName, s.membershipNumber);
  }
  // Page URL: gawin kung wala pa, o ayusin kung nagbago ang pangalan/program/batch.
  // (Kung may -2/-3 suffix dahil kapangalan, mananatili iyon hangga't hindi nagbabago ang base.)
  const desiredBase = basePageSlug(s);
  if (!s.pageSlug || !s.pageSlug.startsWith(desiredBase)) {
    s.pageSlug = computePageSlug(s);
  }
  const idx = students.findIndex((x) => x.id === s.id);
  if (idx >= 0) students[idx] = { ...students[idx], ...s, demo: false };
  else students.unshift({ ...s, deletedAt: null, demo: false });
  saveStudents();
  previewStudent = students.find((x) => x.id === s.id);
  $("f_id").value = previewStudent.id; $("f_id").dataset.token = previewStudent.qrToken || ""; $("f_id").dataset.slug = previewStudent.pageSlug || "";
  $("f_password").value = previewStudent.password || "";
  $("f_photoUrl").value = previewStudent.photoUrl || "";
  $("saveMsg").textContent = `✅ Na-save si ${s.fullName}. Page: #/pages/${s.pageSlug}${s.password ? " · Password: " + s.password : ""} Pindutin ang ▦ QR para sa QR card.`;
  renderAll();
});
$("btnNew").addEventListener("click", resetForm);
$("btnGenOnePassword").addEventListener("click", () => {
  const pw = generatePassword($("f_fullName").value, $("f_membershipNumber").value);
  if (!pw) { alert("⚠️ Kailangan ng Pangalan at Cert./Membership No. para ma-generate ang password."); return; }
  $("f_password").value = pw;
  $("saveMsg").textContent = "🔑 Password na-generate: " + pw;
  renderAdminPreview();
});
$("f_photoUrl").addEventListener("change", (e) => {
  const conv = convertDriveLink(e.target.value);
  if (conv.url) e.target.value = conv.url;
  $("driveHint").textContent = conv.note || "Sa Drive: right-click photo → Share → “Anyone with the link can view”, tapos copy link.";
  renderAdminPreview();
});
$("f_photoFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) { e.target.dataset.dataUrl = ""; renderAdminPreview(); return; }
  if (file.size > 1200000) alert("⚠️ Medyo malaki ang picture. Para sa QR/Profile na makikita ng iba, mas mabuti ang Drive photo link.");
  const r = new FileReader();
  r.onload = () => { e.target.dataset.dataUrl = r.result; renderAdminPreview(); };
  r.readAsDataURL(file);
});
document.querySelectorAll("#studentForm input, #studentForm textarea, #studentForm select")
  .forEach((el) => el.addEventListener("input", renderAdminPreview));

/* ---------- Table / Trash actions ---------- */
function handleStudentAction(act, id) {
  const s = students.find((x) => x.id === id);
  if (!s) return;
  if (act === "view") { previewStudent = s; fillForm(s); }
  if (act === "qr") openQrModal(s);
  if (act === "edit") fillForm(s);
  if (act === "delete") {
    if (!confirm(`Burahin si ${s.fullName}? Mapupunta muna sa Basura — puwede pang i-restore.`)) return;
    s.deletedAt = new Date().toISOString(); saveStudents(); renderAll();
  }
  if (act === "restore") {
    s.deletedAt = null; saveStudents(); renderAll();
  }
  if (act === "purge") {
    if (!confirm(`PERMANENTENG buburahin si ${s.fullName}? Hindi na ito mababawi.`)) return;
    students = students.filter((x) => x.id !== id); saveStudents(); renderAll(); resetForm();
  }
}
document.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (btn) handleStudentAction(btn.dataset.act, btn.dataset.id);
});
["search", "filterProgram", "filterResult", "filterView"].forEach((id) =>
  $(id).addEventListener("input", renderAll));

/* ---------- Quick actions ---------- */
$("btnDeleteFailed").addEventListener("click", () => {
  const failed = activeStudents().filter((s) => s.examResult === "failed");
  if (!failed.length) { $("actionMsg").textContent = "ℹ️ Walang bumagsak sa aktibong listahan."; return; }
  if (!confirm(`Burahin (ilipat sa Basura) ang ${failed.length} student na BUMAGSAK?\n${failed.map((s) => "• " + s.fullName).slice(0, 8).join("\n")}${failed.length > 8 ? "\n…" : ""}`)) return;
  failed.forEach((s) => { s.deletedAt = new Date().toISOString(); });
  saveStudents(); renderAll();
  $("actionMsg").textContent = `✅ ${failed.length} bumagsak ang nailipat sa Basura. Suriin sa “Basura” kung may gustong i-restore.`;
});

$("btnGenPasswords").addEventListener("click", () => {
  let made = 0, skipped = 0;
  activeStudents().forEach((s) => {
    if (s.examResult !== "passed") return;
    if (s.password) return;
    const pw = generatePassword(s.fullName, s.membershipNumber);
    if (pw) { s.password = pw; made++; } else skipped++;
  });
  saveStudents(); renderAll();
  $("actionMsg").textContent = `🔑 Na-generate ang ${made} password(s) gamit ang formula niyo.${skipped ? ` ${skipped} ang nilaktawan (walang Cert. No.).` : ""}`;
});

/* ---------- Upload Exam List (CSV) ---------- */
function parseCSV(text) {
  const rows = []; let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); if (row.some((v) => v.trim() !== "")) rows.push(row); }
  return rows;
}
function parseResult(v) {
  const t = String(v || "").trim().toLowerCase();
  if (["passed", "pass", "pumasa", "1", "yes", "y"].includes(t)) return "passed";
  if (["failed", "fail", "bumagsak", "0", "no", "n"].includes(t)) return "failed";
  return "pending";
}
/* ---------- Import (CSV file o Google Sheets/Drive link) ---------- */
function normNameKey(n) {
  return String(n || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}
function importRows(rows) {
  // I-import ang rows (header + data). Auto-detect ang columns (pangalan/program/result/status…).
  // Bawat student: gagawan ng Page URL + QR. Kung may kaparehong student na (pangalan + program [+batch]),
  // i-update ang result/cert/grade imbes na mag-duplicate — kaya puwedeng i-upload ulit ang file pag may result na.
  // Kung naka-check ang "Awtomatikong burahin ang mga Bumagsak", ang bumagsak ay mapupunta sa Basura.
  const autoTrash = Boolean($("autoDeleteFailed") && $("autoDeleteFailed").checked);
  if (!rows || rows.length < 2) return { error: "Walang laman ang file/listahan. Kailangang may header row + kahit 1 student." };
  const head = rows[0].map((h) => String(h).trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""));
  const col = (names) => head.findIndex((h) => names.includes(h));
  const iName = col(["name", "full_name", "student_name", "pangalan", "student"]);
  if (iName < 0) return { error: "Hindi nahanap ang column ng pangalan.\nKailangang may column na: name o full_name, program, result/status, address..." };
  const iProg = col(["program", "program_code", "course", "certification", "certification_program"]);
  const iBatch = col(["batch"]);
  const iResult = col(["result", "exam_result", "status", "status_result"]);
  const iAddr = col(["address", "home_address", "tirahan"]);
  const iEmail = col(["email"]);
  const iCert = col(["membership_number", "cert_no", "certificate_no", "cert_number", "certification_number", "membership_no"]);
  const iGrade = col(["final_grade", "grade"]);
  const iPhoto = col(["photo_url", "drive_link", "picture_link", "photo"]);
  const iDate = col(["date_of_membership", "since", "membership_date"]);
  const iPw = col(["password"]);
  const iSlug = col(["page_slug", "page_url", "slug"]);

  let added = 0, updated = 0, trashed = 0;
  for (const r of rows.slice(1)) {
    const name = String(r[iName] || "").trim();
    if (!name) continue;
    const rawProg = iProg >= 0 ? String(r[iProg] || "").trim() : "";
    const code = rawProg.toUpperCase().replace(/[^A-Z]/g, "");
    let progCode = PROGRAMS[code] ? code : "OTHER";
    if (progCode === "OTHER" && rawProg) {
      const up = rawProg.toUpperCase();
      const hit = Object.keys(PROGRAMS).find((k) => PROGRAMS[k].name && PROGRAMS[k].name.toUpperCase() === up);
      if (hit) progCode = hit;
    }
    const batch = iBatch >= 0 ? String(r[iBatch] || "").trim() : "";
    const certNo = iCert >= 0 ? String(r[iCert] || "").trim() : "";
    const result = iResult >= 0 ? parseResult(r[iResult]) : "pending";
    const photoUrl = iPhoto >= 0 ? convertDriveLink(String(r[iPhoto] || "")).url : "";
    let pw = iPw >= 0 ? String(r[iPw] || "").trim() : "";
    if (!pw && result === "passed") pw = generatePassword(name, certNo);
    const fields = {
      batch, examResult: result,
      address: iAddr >= 0 ? String(r[iAddr] || "").trim() : "",
      email: iEmail >= 0 ? String(r[iEmail] || "").trim() : "",
      membershipNumber: certNo,
      finalGrade: iGrade >= 0 ? String(r[iGrade] || "").trim() : "",
      dateOfMembership: iDate >= 0 ? String(r[iDate] || "").trim() : "",
      membershipStatus: result === "passed" ? "In Good Standing" : "Pending",
    };
    if (photoUrl) fields.photoUrl = photoUrl;
    if (pw) fields.password = pw;
    const nk = normNameKey(name);
    const existing = students.find((x) => !x.deletedAt
      && normNameKey(x.fullName) === nk
      && x.programCode === progCode
      && (progCode !== "OTHER" || !rawProg || !x.programOther || normNameKey(x.programOther) === normNameKey(rawProg))
      && (!batch || !x.batch || x.batch === batch));
    if (existing) {
      Object.assign(existing, fields);
      if (!existing.qrToken) existing.qrToken = newToken();
      if (!existing.pageSlug) existing.pageSlug = computePageSlug(existing);
      if (existing.examResult === "failed" && autoTrash) { existing.deletedAt = new Date().toISOString(); trashed++; }
      updated++;
    } else {
      const imported = {
        id: uid(), qrToken: newToken(), demo: false, deletedAt: null,
        fullName: name,
        programCode: progCode,
        programOther: progCode === "OTHER" ? rawProg : "",
        photoUrl: "", password: "", photoDataUrl: "",
        ...fields,
      };
      // Page muna: gawan ng page URL (o gamitin ang page_slug mula sa file kung meron)
      const rawSlug = iSlug >= 0 ? String((r[iSlug] || "")).trim() : "";
      const slugFromFile = rawSlug.replace(/^.*#\/pages\//, "").replace(/^\//, "");
      imported.pageSlug = slugFromFile ? ensureUniqueSlug(slugFromFile, imported.id) : computePageSlug(imported);
      if (autoTrash && imported.examResult === "failed") { imported.deletedAt = new Date().toISOString(); trashed++; }
      students.unshift(imported);
      added++;
    }
  }
  saveStudents(); renderAll();
  return { added, updated, trashed, autoTrash };
}
function importSummaryText(res, sourceLabel) {
  if (res.error) return `${sourceLabel}: ${res.error}`;
  let t = `${sourceLabel}: ${res.added} bago (may Page + QR na), ${res.updated} in-update.`;
  if (res.trashed) t += ` ${res.trashed} bumagsak ang awtomatikong napunta sa Basura.`;
  else if (res.autoTrash) t += " Walang bumagsak sa listahan.";
  return t;
}
$("csvInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  let rows;
  try { rows = parseCSV(await file.text()); }
  catch { alert("Hindi mabasa ang file."); e.target.value = ""; return; }
  const res = importRows(rows);
  const msg = importSummaryText(res, "Na-upload ang Exam List");
  $("actionMsg").textContent = msg;
  alert(msg + (res.error ? "" : "\nSusunod: para sa mga pumasa, lagyan ng picture kung wala pa sa listahan. I-generate ang QR Badges sa baba."));
  e.target.value = "";
});

/* ---------- Paste Google Sheets / Drive Link (auto-read program + passed/failed) ---------- */
$("btnFetchSheet").addEventListener("click", async () => {
  const url = $("sheetLinkInput").value.trim();
  const msg = $("fetchMsg");
  if (!url) { msg.textContent = "I-paste muna ang Google Sheets/Drive link."; return; }
  const sheetM = url.match(/spreadsheets\/d\/([a-zA-Z0-9\-_]+)/);
  const fileM = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9\-_]+)/);
  const gidM = url.match(/[#?&]gid=(\d+)/);
  if (fileM && !sheetM) {
    msg.textContent = "Excel file ito sa Drive. I-double-click muna ito sa Drive para bumukas bilang Google Sheet, tapos kopyahin ang link mula sa browser (docs.google.com/spreadsheets/...) at i-paste ulit dito.";
    return;
  }
  if (!sheetM) {
    msg.textContent = "Hindi makilala ang link. Dapat Google Sheets link (docs.google.com/spreadsheets/d/...) ang i-paste. Sa Sheets: buksan ang Share, i-set ang \"Anyone with the link → Viewer\", tapos copy link.";
    return;
  }
  const id = sheetM[1];
  const gid = gidM ? gidM[1] : "0";
  const exportUrl = "https://docs.google.com/spreadsheets/d/" + id + "/export?format=csv&gid=" + gid;
  msg.textContent = "Binabasa ang Google Sheet...";
  try {
    const resp = await fetch(exportUrl);
    if (!resp.ok) throw new Error("http " + resp.status);
    const text = await resp.text();
    if (!text || text.trim().startsWith("<")) throw new Error("not csv");
    const rows = parseCSV(text);
    const res = importRows(rows);
    const out = importSummaryText(res, "Mula sa Google Sheet link");
    msg.textContent = out;
    $("actionMsg").textContent = out;
    if (!res.error) alert(out + "\n\nAng bawat pumasa ay may Page + QR na. I-generate ang badges sa QR Badges section sa baba.");
  } catch (err) {
    msg.textContent = "Hindi mabasa ang Sheet. Siguraduhing naka-\"Anyone with the link → Viewer\" sa Share settings ng Google Sheet, tapos subukan ulit. (" + err.message + ")";
  }
});

/* XLSX START — Excel database writer (totoong .xlsx, walang library) */
const _crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = _crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function zipStoredBlob(files, mime) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const f of files) {
    const data = typeof f.content === "string" ? enc.encode(f.content) : f.content;
    const nameBytes = enc.encode(f.name);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true); lh.setUint16(10, 0, true); lh.setUint16(12, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameBytes.length, true); lh.setUint16(28, 0, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 0, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameBytes.length, true); ch.setUint32(42, offset, true);
    parts.push(new Uint8Array(lh.buffer), nameBytes, data);
    central.push(new Uint8Array(ch.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)],
    { type: mime || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function xlsxEsc(s) {
  return String(s ?? "").replace(/[<>&"']/g, (c) =>
    ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));
}
function colLetters(n) {
  let s = "";
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function sheetXml(rows, widths) {
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const body = rows.map((row, ri) => {
    const style = ri === 0 ? ' s="1"' : (ri % 2 === 0 ? ' s="2"' : "");
    const cells = row.map((v, ci) => {
      const ref = `${colLetters(ci + 1)}${ri + 1}`;
      if (typeof v === "number") return `<c r="${ref}"${style}><v>${v}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xlsxEsc(v)}</t></is></c>`;
    }).join("");
    return `<row r="${ri + 1}">${cells}</row>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}
const EXCEL_HEADERS = ["Page URL", "QR Token", "Full Name", "Program Code", "Program Name", "Batch",
  "Exam Result (passed/failed/pending)", "Address", "Email", "Membership / Cert No.", "Final Grade",
  "Date of Membership", "Valid Until", "Membership Status", "Password (internal — private)",
  "Photo URL", "Drive Folder (per Program/Batch)", "Expected Photo Filename", "Status in System"];
const EXCEL_WIDTHS = [38, 38, 26, 13, 30, 13, 20, 38, 24, 20, 12, 16, 14, 17, 18, 42, 52, 34, 15];
function excelRow(s) {
  const prog = programInfo(s);
  return [
    pagePath(s), s.qrToken || "", s.fullName || "", prog.code, prog.name, s.batch || "",
    s.examResult || "pending", s.address || "", s.email || "", s.membershipNumber || "",
    s.finalGrade || "", s.dateOfMembership || "", s.dateOfMembership ? validUntil(s.dateOfMembership) : "",
    s.membershipStatus || "", s.password || "", s.photoUrl || "",
    driveFolderPath(s), expectedPhotoName(s), s.deletedAt ? "Nasa Basura" : "Aktibo",
  ];
}
function buildExcelBlob(list) {
  // Summary per Program + Batch (aktibo lang ang binibilang)
  const groups = {};
  list.filter((s) => !s.deletedAt).forEach((s) => {
    const key = `${programInfo(s).code}\n${s.batch || "(walang batch)"}`;
    const g = groups[key] || (groups[key] = { program: programInfo(s).code, batch: s.batch || "(walang batch)", total: 0, passed: 0, failed: 0, pending: 0, photo: 0, password: 0 });
    g.total++;
    if (s.examResult === "passed") g.passed++; else if (s.examResult === "failed") g.failed++; else g.pending++;
    if (s.photoUrl || s.photoDataUrl) g.photo++;
    if (s.password) g.password++;
  });
  const summaryRows = [["Program", "Batch", "Total", "Pumasa", "Bumagsak", "Wala pang Result", "May Picture", "May Password"]];
  Object.values(groups).sort((a, b) => (a.program + a.batch).localeCompare(b.program + b.batch))
    .forEach((g) => summaryRows.push([g.program, g.batch, g.total, g.passed, g.failed, g.pending, g.photo, g.password]));

  const sheets = [
    { name: "Summary", rows: summaryRows, widths: [14, 16, 10, 10, 11, 17, 13, 14] },
    { name: "Database_All", rows: [EXCEL_HEADERS, ...list.map(excelRow)], widths: EXCEL_WIDTHS },
  ];
  const codes = [...new Set(list.map((s) => programInfo(s).code))].sort();
  codes.forEach((code) => {
    const rows = [EXCEL_HEADERS, ...list.filter((s) => programInfo(s).code === code).map(excelRow)];
    sheets.push({ name: code === "OTHER" ? "Other" : code, rows, widths: EXCEL_WIDTHS });
  });

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0D9488"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6FFFA"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"><color rgb="FFD9E2EC"/></left><right style="thin"><color rgb="FFD9E2EC"/></right><top style="thin"><color rgb="FFD9E2EC"/></top><bottom style="thin"><color rgb="FFD9E2EC"/></bottom></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  const sheetListXml = sheets.map((sh, i) =>
    `<sheet name="${xlsxEsc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("");
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>${sheetListXml}</sheets></workbook>`;
  const rels = sheets.map((_, i) =>
    `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  const overrides = sheets.map((_, i) =>
    `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `${overrides}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

  return zipStoredBlob([
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rootRels },
    { name: "xl/workbook.xml", content: workbook },
    { name: "xl/_rels/workbook.xml.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>` },
    { name: "xl/styles.xml", content: styles },
    ...sheets.map((sh, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, content: sheetXml(sh.rows, sh.widths) })),
  ]);
}
function saveBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
/* XLSX END */

/* ---------- Export / Backup / Restore ---------- */
function download(filename, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
$("btnExcelDb").addEventListener("click", () => {
  if (!students.length) { $("actionMsg").textContent = "ℹ️ Walang student sa database."; return; }
  saveBlob(buildExcelBlob(students), "ACTI-Student-Database.xlsx");
  $("actionMsg").textContent = `✅ Na-download ang Excel database (${students.length} student(s)): Summary + Database_All + sheet per program. Ingatan — may Password column ito.`;
});
$("btnExportCsv").addEventListener("click", () => {
  const head = ["name", "program", "batch", "result", "address", "email", "membership_number", "final_grade", "date_of_membership", "photo_url", "password", "page_slug", "profile_link"];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [head.join(",")];
  activeStudents().forEach((s) => lines.push([
    s.fullName, s.programCode === "OTHER" ? s.programOther : s.programCode, s.batch,
    s.examResult, s.address, s.email, s.membershipNumber, s.finalGrade,
    s.dateOfMembership, s.photoUrl, s.password, s.pageSlug || "", profileLink(s),
  ].map(q).join(",")));
  download("acti-students-export.csv", lines.join("\n"), "text/csv");
  $("actionMsg").textContent = "✅ Na-export ang aktibong listahan (CSV) — puwedeng ibalik/kopyahin sa Google Sheets.";
});
$("btnBackup").addEventListener("click", () => {
  download("acti-control-center-backup.json",
    JSON.stringify({ exportedAt: new Date().toISOString(), version: 2, students }, null, 2), "application/json");
});
$("restoreInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.students;
    if (!Array.isArray(list)) throw new Error("invalid");
    if (!confirm(`I-restore ang ${list.length} student(s)? Mapapalitan ang kasalukuyang data sa browser na ito.`)) return;
    students = list; saveStudents(); renderAll(); resetForm();
    alert("✅ Na-restore na ang backup.");
  } catch { alert("⚠️ Hindi mabasa ang file. Dapat JSON backup mula sa Control Center na ito."); }
  e.target.value = "";
});

/* ---------- QR Modal buttons / Print ---------- */
function closeModal(id) { $(id).hidden = true; }
document.querySelectorAll("[data-close]").forEach((b) =>
  b.addEventListener("click", () => closeModal(b.dataset.close)));
["qrModal", "helpModal"].forEach((id) =>
  $(id).addEventListener("click", (e) => { if (e.target === $(id)) closeModal(id); }));
$("btnHelp").addEventListener("click", () => { $("helpModal").hidden = false; });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { closeModal("qrModal"); closeModal("helpModal"); }
});

$("btnCopyQrLink").addEventListener("click", async () => {
  if (!qrStudent) return;
  const link = profileLink(qrStudent);
  try { await navigator.clipboard.writeText(link); alert("✅ Na-copy ang profile link:\n" + link); }
  catch { prompt("Kopyahin ang profile link na ito:", link); }
});
$("btnOpenProfile").addEventListener("click", () => {
  if (!qrStudent) return;
  location.hash = pagePath(qrStudent);
});
$("btnDlBadgePng").addEventListener("click", () => { if (qrStudent) downloadBadgePng(qrStudent); });
$("btnPrintQr").addEventListener("click", () => { if (qrStudent) printQrCards([qrStudent]); });
$("btnPrintQrList").addEventListener("click", () => {
  const list = activeStudents();
  if (!list.length) { $("actionMsg").textContent = "ℹ️ Walang estudyante para i-print."; return; }
  printQrCards(list);
});
function printQrCards(list) {
  const wrap = $("printQrCards");
  wrap.innerHTML = list.map((s) => `
    <div class="print-qr-card">
      <img class="qr-badge-print" src="${makeBadgeDataURL(profileLink(s), badgeDisplayText(s))}" alt="QR Badge" />
      <p style="margin:8px 0 0;font-size:12.5px;">${esc(s.address || "")}</p>
      <p style="margin:2px 0 0;font-size:11px;color:#555;">I-scan para makita ang profile</p>
    </div>`).join("");
  setTimeout(() => window.print(), 150);
}

/* ---------- QR Badges gallery + PNG/ZIP download (2x2 design) ---------- */
function badgeDisplayText(s) { return `${s.fullName}, ${programInfo(s).code || programInfo(s).name}`; }
function downloadBadgePng(s) {
  const names = badgeSaveNames([s]);
  const a = document.createElement("a");
  a.href = makeBadgeDataURL(profileLink(s), badgeDisplayText(s));
  a.download = names.get(s.id) || "QR.png";
  document.body.appendChild(a); a.click(); a.remove();
}
function dataUrlToBytes(dataUrl) {
  const b64 = String(dataUrl).split(",")[1] || "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function downloadBadgesZip(list, label) {
  if (!list.length) return;
  const names = badgeSaveNames(list);
  const files = list.map((s) => {
    const info = programInfo(s);
    const progFolder = `${info.code || "OTHER"} — ${info.name}`;
    const batchFolder = s.batch ? String(s.batch) : "No Batch";
    return {
      name: `qr-badges/${progFolder}/${batchFolder}/${names.get(s.id) || "QR.png"}`,
      content: dataUrlToBytes(makeBadgeDataURL(profileLink(s), badgeDisplayText(s))),
    };
  });
  saveBlob(zipStoredBlob(files, "application/zip"), "ACTI-QR-Badges.zip");
  $("badgeMsg").textContent = `✅ Na-download ang ${list.length} badge(s) (${label}) bilang ZIP — nakaayos per Program → per Batch.`;
}
let badgeStudents = [];
function refreshBadgeBar() {
  const n = document.querySelectorAll(".badge-chk:checked").length;
  $("btnDlSelBadges").disabled = n === 0;
  $("btnSelAllBadges").disabled = !badgeStudents.length;
  $("btnDeselBadges").disabled = !badgeStudents.length;
  $("btnDlAllBadges").disabled = !badgeStudents.length;
  $("badgeCnt").textContent = badgeStudents.length
    ? `(${badgeStudents.length} badge(s)${n ? " · " + n + " selected" : ""})` : "";
}
function renderBadgeGrid(list) {
  badgeStudents = list;
  const grid = $("qrGrid");
  if (!list.length) {
    grid.innerHTML = `<p class="hint" style="grid-column:1/-1;text-align:center;padding:30px 10px">Walang aktibong student na may Page + QR. Mag-upload muna ng Exam List o i-paste ang Google Sheet link sa itaas.</p>`;
    refreshBadgeBar();
    return;
  }
  const names = badgeSaveNames(list);
  grid.innerHTML = list.map((s) => `
    <div class="qr-card-x">
      <label class="chk"><input type="checkbox" class="badge-chk" value="${s.id}" checked /></label>
      <img src="${makeBadgeDataURL(profileLink(s), badgeDisplayText(s))}" alt="QR Badge" />
      <div class="cname" title="${esc(s.fullName)}">${esc(s.fullName)}</div>
      <div class="csave" title="${esc(names.get(s.id) || "")}">${esc(names.get(s.id) || "")}</div>
      <div class="cact">
        <button type="button" class="btn badge-view" data-id="${s.id}">👀 Page+QR</button>
        <button type="button" class="btn badge-dl" data-id="${s.id}">⬇️ PNG</button>
      </div>
    </div>`).join("");
  refreshBadgeBar();
}
$("btnGenBadges").addEventListener("click", () => {
  const list = activeStudents().filter((s) => s.pageSlug || s.qrToken);
  renderBadgeGrid(list);
  $("badgeMsg").textContent = list.length
    ? `🎨 Na-generate ang ${list.length} badge(s). Piliin ang i-da-download, o i-ZIP lahat.`
    : "";
});
$("btnSelAllBadges").addEventListener("click", () => {
  document.querySelectorAll(".badge-chk").forEach((c) => { c.checked = true; });
  refreshBadgeBar();
});
$("btnDeselBadges").addEventListener("click", () => {
  document.querySelectorAll(".badge-chk").forEach((c) => { c.checked = false; });
  refreshBadgeBar();
});
$("btnDlSelBadges").addEventListener("click", () => {
  const ids = Array.from(document.querySelectorAll(".badge-chk:checked")).map((c) => c.value);
  downloadBadgesZip(badgeStudents.filter((s) => ids.includes(s.id)), "selected");
});
$("btnDlAllBadges").addEventListener("click", () => {
  const list = badgeStudents.length ? badgeStudents : activeStudents().filter((s) => s.pageSlug || s.qrToken);
  downloadBadgesZip(list, "lahat");
});
$("qrGrid").addEventListener("change", (e) => {
  if (e.target.classList && e.target.classList.contains("badge-chk")) refreshBadgeBar();
});
$("qrGrid").addEventListener("click", (e) => {
  const btn = e.target.closest ? e.target.closest(".badge-view,.badge-dl") : null;
  if (!btn) return;
  const s = students.find((x) => x.id === btn.dataset.id);
  if (!s) return;
  if (btn.classList.contains("badge-view")) openQrModal(s);
  else downloadBadgePng(s);
});

/* ---------- Public profile routing ---------- */
function route() {
  // Bagong page URL:  #/pages/<program>/<batch>/<student>
  // Luma (token):     #/p/<qrToken>   — gumagana pa rin para sa lumang QR cards
  const mPage = location.hash.match(/^#\/pages\/(.+)$/);
  const mTok = location.hash.match(/^#\/p\/(.+)$/);
  const admin = $("adminView"), pub = $("publicView");
  if (!mPage && !mTok) { pub.hidden = true; admin.hidden = false; renderAdminPreview(); return; }
  const key = decodeURIComponent((mPage || mTok)[1]);
  const s = mPage
    ? students.find((x) => x.pageSlug === key)
    : (students.find((x) => x.qrToken === key) || students.find((x) => x.id === key));
  admin.hidden = true; pub.hidden = false;
  $("publicVerifiedBadge").hidden = !(s && (s.qrToken === key || s.pageSlug === key));
  const box = $("publicProfile");
  if (!s || s.deletedAt) {
    box.innerHTML = `<div class="sp-notice"><h2>Profile Not Available</h2>
      <p>Wala nang profile na ito sa system (posibleng nabura na).</p></div>`;
    $("publicFootName").textContent = "";
    return;
  }
  if (s.examResult === "failed") {
    box.innerHTML = `<div class="sp-notice"><h2>Profile Not Available</h2>
      <p>Ang student na ito ay hindi kasama sa listahan ng mga pumasa.</p></div>`;
    $("publicFootName").textContent = s.fullName;
    return;
  }
  box.innerHTML = profileMarkup(s);
  bindProfile(box, s);
  $("publicFootName").textContent = s.fullName;
  window.scrollTo({ top: 0 });
}
$("publicBack").addEventListener("click", (e) => {
  e.preventDefault();
  history.pushState(null, "", location.pathname + location.search);
  route();
});
window.addEventListener("hashchange", route);

/* ---------- Init ---------- */
fillProgramSelects();
resetForm();
renderAll();
route();
