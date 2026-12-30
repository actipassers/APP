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
  const parts = fullName.split(/\s+/);
  const lastName = parts[parts.length - 1];
  let head;
  if (lastName.length >= 3) head = lastName.charAt(0).toUpperCase() + lastName.slice(1, 3).toLowerCase();
  else head = lastName.charAt(0).toUpperCase() + lastName.slice(1).toLowerCase();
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
const activeStudents = () => students.filter((s) => !s.deletedAt);
const trashedStudents = () => students.filter((s) => s.deletedAt);

/* ---------- Profile page component (kamukha ng Blogger page sa PDF) ---------- */
function profileMarkup(s) {
  const prog = programInfo(s);
  const photo = s.photoDataUrl || s.photoUrl;
  return `
  <div class="sp-page" data-profile>
    <div class="sp-tabs">
      <button type="button" class="sp-tab active" data-tab="member">Member Profile</button>
      <button type="button" class="sp-tab" data-tab="membership">Membership Information</button>
    </div>
    <section class="sp-panel active" data-panel="member">
      ${photo ? `<img class="sp-photo" src="${esc(photo)}" alt="${esc(s.fullName)}" />`
              : `<div class="sp-photo-ph">${esc(initials(s.fullName))}</div>`}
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
        msg.style.color = "#b91c1c";
        setTimeout(() => { locked = false; attempts = 0; }, 60000);
      } else {
        msg.textContent = `Incorrect password. You have ${3 - attempts} attempt(s) left.`;
        msg.style.color = "#b91c1c";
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
  const base = location.origin && location.origin !== "null"
    ? location.origin + location.pathname
    : location.pathname;
  return base + "#/p/" + (s.qrToken || s.id);
}
function drawQR(el, text) {
  // Gamit ang vendored QRCode library: new QRCode(element, {text, width, height, useSVG})
  if (typeof QRCode !== "function" || !el) return false;
  try {
    el.innerHTML = "";
    new QRCode(el, {
      text, width: 240, height: 240, useSVG: true,
      colorDark: "#000000", colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.M,
    });
    return true;
  } catch { return false; }
}
let qrStudent = null;
function openQrModal(s) {
  qrStudent = s;
  const link = profileLink(s);
  $("qrTitle").textContent = "QR — " + s.fullName;
  $("qrName").textContent = s.fullName;
  $("qrMeta").textContent = `${programInfo(s).name}${s.batch ? " · " + s.batch : ""}${s.membershipNumber ? " · " + s.membershipNumber : ""}`;
  $("qrAddress").textContent = s.address ? "Address: " + s.address : "⚠️ Walang address — lagyan muna sa Edit.";
  $("qrLinkText").textContent = link;
  if (!drawQR($("qrBox"), link)) $("qrMeta").textContent += " (Hindi ma-draw ang QR sa browser na ito.)";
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
  };
  $("dashboard").innerHTML = [
    ["", c.total, "Total Students (exam list)"],
    ["green", c.passed, "✅ Pumasa"],
    ["red", c.failed, "❌ Bumagsak (buburahin)"],
    ["amber", c.pending, "⏳ Wala pang result"],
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
      <td><button class="btn" data-act="qr" data-id="${s.id}" type="button">▦ QR</button></td>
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
function renderAdminPreview() {
  const s = currentFormStudent();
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
  $("f_id").value = ""; $("f_id").dataset.token = "";
  $("f_photoFile").dataset.dataUrl = "";
  $("f_examResult").value = "pending";
  $("f_membershipStatus").value = "Pending";
  $("saveMsg").textContent = "";
  previewStudent = null;
  $("formTitle").textContent = "➕ Add / Edit Student";
  renderAdminPreview();
}
function fillForm(s) {
  $("f_id").value = s.id; $("f_id").dataset.token = s.qrToken || "";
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
  const idx = students.findIndex((x) => x.id === s.id);
  if (idx >= 0) students[idx] = { ...students[idx], ...s, demo: false };
  else students.unshift({ ...s, deletedAt: null, demo: false });
  saveStudents();
  previewStudent = students.find((x) => x.id === s.id);
  $("f_id").value = previewStudent.id; $("f_id").dataset.token = previewStudent.qrToken || "";
  $("f_password").value = previewStudent.password || "";
  $("f_photoUrl").value = previewStudent.photoUrl || "";
  $("saveMsg").textContent = `✅ Na-save si ${s.fullName}.${s.password ? " Password: " + s.password : ""} Pindutin ang ▦ QR para sa QR card.`;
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
$("csvInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const rows = parseCSV(await file.text());
  if (rows.length < 2) { alert("⚠️ Walang laman ang file. I-export muna ang exam list bilang CSV."); return; }
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const col = (names) => head.findIndex((h) => names.includes(h));
  const iName = col(["name", "full_name", "student_name", "pangalan"]);
  if (iName < 0) {
    alert("⚠️ Hindi nahanap ang pangalan.\nKailangang may column na: name (o full_name), program, result, address…\nTingnan ang data/sample-exam-list.csv sa project.");
    e.target.value = ""; return;
  }
  const iProg = col(["program", "program_code", "course", "certification"]);
  const iBatch = col(["batch"]);
  const iResult = col(["result", "exam_result", "status", "status_result"]);
  const iAddr = col(["address", "home_address", "tirahan"]);
  const iEmail = col(["email"]);
  const iCert = col(["membership_number", "cert_no", "certificate_no", "cert_no.", "membership_no"]);
  const iGrade = col(["final_grade", "grade"]);
  const iPhoto = col(["photo_url", "drive_link", "picture_link", "photo"]);
  const iDate = col(["date_of_membership", "since", "membership_date"]);
  const iPw = col(["password"]);

  let added = 0;
  for (const r of rows.slice(1)) {
    const name = (r[iName] || "").trim();
    if (!name) continue;
    const rawProg = iProg >= 0 ? (r[iProg] || "").trim() : "";
    const code = rawProg.toUpperCase();
    const certNo = iCert >= 0 ? (r[iCert] || "").trim() : "";
    const result = iResult >= 0 ? parseResult(r[iResult]) : "pending";
    const photoUrl = iPhoto >= 0 ? convertDriveLink(r[iPhoto] || "").url : "";
    let pw = iPw >= 0 ? (r[iPw] || "").trim() : "";
    if (!pw && result === "passed") pw = generatePassword(name, certNo);
    students.unshift({
      id: uid(), qrToken: newToken(), demo: false, deletedAt: null,
      fullName: name,
      programCode: PROGRAMS[code] ? code : "OTHER",
      programOther: PROGRAMS[code] ? "" : rawProg,
      batch: iBatch >= 0 ? (r[iBatch] || "").trim() : "",
      examResult: result,
      address: iAddr >= 0 ? (r[iAddr] || "").trim() : "",
      email: iEmail >= 0 ? (r[iEmail] || "").trim() : "",
      membershipNumber: certNo,
      finalGrade: iGrade >= 0 ? (r[iGrade] || "").trim() : "",
      dateOfMembership: iDate >= 0 ? (r[iDate] || "").trim() : "",
      membershipStatus: result === "passed" ? "In Good Standing" : "Pending",
      password: pw,
      photoUrl, photoDataUrl: "",
    });
    added++;
  }
  saveStudents(); renderAll();
  alert(added
    ? `✅ Na-upload ang ${added} student(s) — lahat ay may QR na.\nSusunod: markahan ang bumagsak at pindutin ang “Burahin ang mga Bumagsak”,\nlagyan ang pumasa ng picture/password.`
    : "⚠️ Walang student na na-import.");
  e.target.value = "";
});

/* ---------- Export / Backup / Restore ---------- */
function download(filename, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
$("btnExportCsv").addEventListener("click", () => {
  const head = ["name", "program", "batch", "result", "address", "email", "membership_number", "final_grade", "date_of_membership", "photo_url", "password", "profile_link"];
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [head.join(",")];
  activeStudents().forEach((s) => lines.push([
    s.fullName, s.programCode === "OTHER" ? s.programOther : s.programCode, s.batch,
    s.examResult, s.address, s.email, s.membershipNumber, s.finalGrade,
    s.dateOfMembership, s.photoUrl, s.password, profileLink(s),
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
  location.hash = "#/p/" + (qrStudent.qrToken || qrStudent.id);
});
$("btnPrintQr").addEventListener("click", () => { if (qrStudent) printQrCards([qrStudent]); });
$("btnPrintQrList").addEventListener("click", () => {
  const list = activeStudents();
  if (!list.length) { $("actionMsg").textContent = "ℹ️ Walang estudyante para i-print."; return; }
  printQrCards(list);
});
function printQrCards(list) {
  const wrap = $("printQrCards");
  wrap.innerHTML = list.map((s) => `
    <div class="print-qr-card" data-qr="${esc(s.id)}">
      <h2 style="margin:0 0 4px;font-size:18px;">${esc(s.fullName)}</h2>
      <p style="margin:0 0 10px;font-size:13px;">${esc(programInfo(s).name)}${s.batch ? " · " + esc(s.batch) : ""}</p>
      <div class="qr-box"></div>
      <p style="margin:10px 0 0;font-size:12.5px;">${esc(s.address || "")}</p>
      <p style="margin:2px 0 0;font-size:11px;color:#555;">I-scan para makita ang profile</p>
    </div>`).join("");
  list.forEach((s) => {
    const card = wrap.querySelector(`[data-qr="${s.id}"] .qr-box`);
    if (card) drawQR(card, profileLink(s));
  });
  setTimeout(() => window.print(), 150);
}

/* ---------- Public profile routing (#/p/<token>) ---------- */
function route() {
  const m = location.hash.match(/^#\/p\/(.+)$/);
  const admin = $("adminView"), pub = $("publicView");
  if (!m) { pub.hidden = true; admin.hidden = false; renderAdminPreview(); return; }
  const key = decodeURIComponent(m[1]);
  const s = students.find((x) => x.qrToken === key) || students.find((x) => x.id === key);
  admin.hidden = true; pub.hidden = false;
  $("publicVerifiedBadge").hidden = !(s && s.qrToken === key);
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
