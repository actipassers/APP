/* ==========================================================
   ACTI Student Profile Maker -> Blogger
   - Plain JavaScript, walang framework / walang build step.
   - Ang data ng student ay naka-save sa browser (localStorage).
   - Ang staff ay hindi kailangang mag-code: form -> preview -> copy/publish.
   ========================================================== */

"use strict";

/* ---------- Program list (base sa Google Sheets: programs) ---------- */
const PROGRAMS = {
  NCB:   { name: "National Certified Bookkeepers",                 short: "NCB",  color: "#0E7490", institute: "National Certified Bookkeepers Institute, Inc. (NCBI)" },
  CJB:   { name: "Certified Junior Bookkeepers",                   short: "CJB",  color: "#0369A1", institute: "National Certified Bookkeepers Institute, Inc. (NCBI)" },
  CFRS:  { name: "Certified Financial Reporting Specialist",       short: "CFRS", color: "#7C3AED", institute: "Institute of Accounting Technologists, Inc. (IAT)" },
  CPS:   { name: "Certified Payroll Specialist",                   short: "CPS",  color: "#6D28D9", institute: "Institute of Accounting Technologists, Inc. (IAT)" },
  OTHER: { name: "Iba pang Program",                               short: "Program", color: "#334155", institute: "ACTI" },
};
function programInfo(p) {
  const key = (p.programCode || "OTHER").toUpperCase();
  const base = PROGRAMS[key] || PROGRAMS.OTHER;
  return { ...base, displayName: key === "OTHER" && p.programOther ? p.programOther : base.name };
}

/* ---------- Storage (localStorage) ---------- */
const LS_PROFILES = "acti_student_profiles_v1";
const LS_SETTINGS = "acti_blogger_settings_v1";

function loadProfiles() {
  try { return JSON.parse(localStorage.getItem(LS_PROFILES)) || null; }
  catch { return null; }
}
function saveProfiles(list) {
  try { localStorage.setItem(LS_PROFILES, JSON.stringify(list)); }
  catch (e) {
    alert("⚠️ Napuno na ang storage ng browser na ito (baka malaki ang in-upload na photo).\n"
        + "Gumamit na lang ng public photo link, at mag-download ng Backup (JSON) sa taas.");
    throw e;
  }
}
function loadSettings() {
  try { return JSON.parse(localStorage.getItem(LS_SETTINGS)) || {}; }
  catch { return {}; }
}

/* Demo data — malinaw na naka-label na DEMO para matry agad, madaling i-delete. */
function demoProfiles() {
  const now = new Date().toISOString();
  return [
    {
      id: "demo-1", demo: true, status: "ready", createdAt: now,
      fullName: "Juan Dela Cruz (DEMO)", programCode: "NCB", programOther: "",
      batch: "Batch 154", headline: "Batch 154 Passer — NCB",
      photoUrl: "", photoDataUrl: "",
      bio: "Si Juan ay isa sa mga pumasa sa NCB. Mahilig siya sa bookkeeping at payroll, at nais niyang magtrabaho sa accounting field pagkatapos ng training.",
      skills: ["Bookkeeping", "Payroll processing", "Excel reporting"],
      testimonial: "Nakatulong ang training para maging confident ako sa totoong trabaho.",
      email: "", lmsUrl: "", labels: "NCB, Batch 154, Passers", bloggerUrl: "",
    },
    {
      id: "demo-2", demo: true, status: "draft", createdAt: now,
      fullName: "Maria Santos (DEMO)", programCode: "CJB", programOther: "",
      batch: "Batch 154", headline: "",
      photoUrl: "", photoDataUrl: "",
      bio: "Maikling bio ni Maria dito. Palitan ito ng totoong detalye ng student pag ginamit na.",
      skills: ["Basic bookkeeping", "Data entry"],
      testimonial: "", email: "", lmsUrl: "", labels: "CJB, Batch 154", bloggerUrl: "",
    },
    {
      id: "demo-3", demo: true, status: "posted", createdAt: now,
      fullName: "Ana Reyes (DEMO)", programCode: "CFRS", programOther: "",
      batch: "Batch 153", headline: "Batch 153 Passer — CFRS",
      photoUrl: "", photoDataUrl: "",
      bio: "Si Ana ay nakapasa sa CFRS. Ang focus niya ay financial reporting at paghahanda ng statements.",
      skills: ["Financial reporting", "Statement preparation"],
      testimonial: "", email: "", lmsUrl: "",
      labels: "CFRS, Batch 153", bloggerUrl: "https://www.blogger.com",
    },
  ];
}

let profiles = loadProfiles();
if (!profiles) { profiles = demoProfiles(); saveProfiles(profiles); }

/* ---------- Helpers ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));
const uid = () => "p_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
function initials(name) {
  return (name || "?").trim().split(/\s+/).slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "").join("") || "?";
}
function linesToArray(text) {
  return String(text || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
}
function splitLabels(text) {
  return String(text || "").split(",").map((s) => s.trim()).filter(Boolean);
}
function defaultHeadline(p) {
  const prog = programInfo(p).short;
  return p.batch ? `${p.batch} Passer — ${prog}` : `Passer — ${prog}`;
}
function photoSrc(p) {
  // Data URL (upload) ay pang-preview lang; sa Blogger HTML, public URL lang ang isasama.
  return p.photoDataUrl || p.photoUrl || "";
}

/* ---------- Basahin ang form -> profile object ---------- */
function readForm() {
  return {
    id: $("f_id").value || uid(),
    fullName: $("f_fullName").value.trim(),
    programCode: $("f_programCode").value,
    programOther: $("f_programOther").value.trim(),
    batch: $("f_batch").value.trim(),
    status: $("f_status").value,
    headline: $("f_headline").value.trim(),
    photoUrl: $("f_photoUrl").value.trim(),
    photoDataUrl: $("f_photoFile").dataset.dataUrl || "",
    bio: $("f_bio").value.trim(),
    skills: linesToArray($("f_skills").value),
    testimonial: $("f_testimonial").value.trim(),
    email: $("f_email").value.trim(),
    lmsUrl: $("f_lmsUrl").value.trim(),
    labels: $("f_labels").value.trim(),
    bloggerUrl: $("f_bloggerUrl").value.trim(),
  };
}
let previewProfile = null; // kasalukuyang nasa preview (form o napiling profile)
function currentProfileForPreview() {
  const p = readForm();
  return p.fullName || p.bio || p.photoUrl || p.photoDataUrl ? p : (previewProfile || p);
}

/* ---------- Blogger HTML (inline styles LANG — ito ang pinapaste sa Blogger) ---------- */
function bloggerHTML(p) {
  const prog = programInfo(p);
  const color = prog.color;
  const name = esc(p.fullName || "Pangalan ng Student");
  const headline = esc(p.headline || defaultHeadline(p));
  const skills = (p.skills || []).filter(Boolean)
    .map((s) => `<li style="margin:4px 0;">${esc(s)}</li>`).join("");
  const chips = [
    esc(prog.displayName),
    p.batch ? esc(p.batch) : "",
    p.status === "posted" ? "Posted sa Blogger" : "",
  ].filter(Boolean).map((c) =>
    `<span style="display:inline-block;background:#eef6f8;border:1px solid #d7e9ee;border-radius:999px;padding:4px 12px;font-size:13px;margin:2px 4px 2px 0;">${c}</span>`).join("");

  // Photo: Blogger URL lang ang isasama rito (hindi ang local upload).
  const photo = p.photoUrl
    ? `<img src="${esc(p.photoUrl)}" alt="${name}" style="width:118px;height:118px;object-fit:cover;border-radius:50%;border:4px solid #ffffff;background:#e2e8f0;" />`
    : `<div style="width:118px;height:118px;border-radius:50%;border:4px solid #ffffff;background:rgba(255,255,255,0.25);display:inline-block;line-height:118px;font-size:40px;font-weight:800;color:#ffffff;text-align:center;">${esc(initials(p.fullName))}</div>`;

  return `<div style="font-family:Arial,Helvetica,sans-serif;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;max-width:640px;margin:0 auto;">
  <div style="background:${color};padding:26px 22px;text-align:center;color:#ffffff;">
    ${photo}
    <h2 style="margin:14px 0 4px;font-size:26px;line-height:1.15;color:#ffffff;">${name}</h2>
    <p style="margin:0;font-size:15px;color:#ffffff;">${headline}</p>
  </div>
  <div style="padding:20px 22px;">
    <div>${chips}</div>
    ${p.bio ? `<p style="font-size:15.5px;line-height:1.65;color:#243b4a;">${esc(p.bio)}</p>` : ""}
    ${skills ? `<h3 style="margin:18px 0 6px;font-size:15px;">Skills / Achievements</h3><ul style="line-height:1.6;font-size:15px;">${skills}</ul>` : ""}
    ${p.testimonial ? `<div style="background:#f1f8fa;border-left:4px solid ${color};border-radius:8px;padding:12px 16px;margin:16px 0 0;font-style:italic;">“${esc(p.testimonial)}”</div>` : ""}
    ${p.lmsUrl ? `<p style="margin:18px 0 0;"><a href="${esc(p.lmsUrl)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:700;font-size:14px;">Visit LMS Profile</a></p>` : ""}
  </div>
  <div style="padding:12px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b;text-align:center;">${esc(prog.institute)}</div>
</div>`;
}

/* ---------- Preview sa screen (parehong itsura ng Blogger HTML) ---------- */
function renderPreview() {
  const p = currentProfileForPreview();
  const prog = programInfo(p);
  const src = photoSrc(p);
  const box = $("preview");
  if (!p.fullName && !p.bio && !src) {
    box.innerHTML = `<div class="sp-empty">✏️ Magsimulang mag-type sa form…<br/>Dito lilitaw ang profile card.</div>`;
    return;
  }
  const skills = (p.skills || []).map((s) => `<li>${esc(s)}</li>`).join("");
  box.innerHTML = `
  <div class="sp-card">
    <div class="sp-head" style="background:${prog.color}">
      ${src ? `<img class="sp-photo" src="${esc(src)}" alt="${esc(p.fullName)}" />`
            : `<span class="sp-initials">${esc(initials(p.fullName))}</span>`}
      <h3 class="sp-name">${esc(p.fullName || "Pangalan ng Student")}</h3>
      <p class="sp-headline">${esc(p.headline || defaultHeadline(p))}</p>
    </div>
    <div class="sp-body">
      <div class="sp-chips"><span class="sp-chip">${esc(prog.displayName)}</span>${p.batch ? `<span class="sp-chip">${esc(p.batch)}</span>` : ""}</div>
      ${p.bio ? `<p class="sp-bio">${esc(p.bio)}</p>` : ""}
      ${skills ? `<h4>Skills / Achievements</h4><ul class="sp-skills">${skills}</ul>` : ""}
      ${p.testimonial ? `<div class="sp-quote">“${esc(p.testimonial)}”</div>` : ""}
      ${p.lmsUrl ? `<a class="sp-btn" style="background:${prog.color}" href="${esc(p.lmsUrl)}" target="_blank" rel="noopener">Visit LMS Profile</a>` : ""}
    </div>
    <div class="sp-foot">${esc(prog.institute)}</div>
  </div>`;
}

/* ---------- List / Stats ---------- */
const STATUS_LABEL = { draft: "✏️ Draft", ready: "👍 Ready to Post", posted: "🌐 Posted" };

function filteredProfiles() {
  const q = $("search").value.trim().toLowerCase();
  const prog = $("filterProgram").value;
  const st = $("filterStatus").value;
  return profiles.filter((p) =>
    (!q || (p.fullName || "").toLowerCase().includes(q)) &&
    (!prog || p.programCode === prog) &&
    (!st || p.status === st));
}

function renderStats() {
  const c = { total: profiles.length, draft: 0, ready: 0, posted: 0 };
  profiles.forEach((p) => { if (c[p.status]) c[p.status]++; });
  $("stats").innerHTML = [
    ["📚", c.total, "Kabuuan ng Profiles"],
    ["✏️", c.draft, "Draft (hindi pa ready)"],
    ["👍", c.ready, "Ready to Post"],
    ["🌐", c.posted, "Na-post na sa Blogger"],
  ].map(([i, n, label]) => `<div class="stat"><b>${i} ${n}</b><span>${label}</span></div>`).join("");
}

function renderList() {
  renderStats();
  const list = filteredProfiles();
  $("emptyMsg").hidden = list.length > 0;
  $("profileList").innerHTML = list.map((p) => {
    const prog = programInfo(p);
    const src = photoSrc(p);
    return `<article class="mini">
      <div class="mini-top">
        ${src ? `<img src="${esc(src)}" alt="" />`
              : `<span class="mini-initials" style="background:${prog.color}">${esc(initials(p.fullName))}</span>`}
        <div>
          <h3>${esc(p.fullName || "(Walang pangalan)")} ${p.demo ? '<span class="demo-tag">DEMO</span>' : ""}</h3>
          <div class="meta">${esc(prog.short)}${p.batch ? " · " + esc(p.batch) : ""}</div>
        </div>
      </div>
      <span class="badge ${esc(p.status)}">${STATUS_LABEL[p.status] || p.status}</span>
      ${p.bloggerUrl ? `<div style="margin-top:8px"><a class="blogger-link" href="${esc(p.bloggerUrl)}" target="_blank" rel="noopener">🌐 ${esc(p.bloggerUrl)}</a></div>` : ""}
      <div class="mini-actions">
        <button class="btn btn-primary" data-act="edit" data-id="${p.id}">✏️ Edit / Post</button>
        <button class="btn" data-act="duplicate" data-id="${p.id}">⧉ Kopyahin</button>
        <button class="btn btn-danger" data-act="delete" data-id="${p.id}">🗑️ Delete</button>
      </div>
    </article>`;
  }).join("");
}

/* ---------- Form actions ---------- */
function resetForm() {
  $("profileForm").reset();
  $("f_id").value = "";
  $("f_status").value = "draft";
  $("f_photoFile").dataset.dataUrl = "";
  $("saveMsg").textContent = "";
  previewProfile = null;
  $("formTitle").textContent = "📝 Gumawa / Mag-edit ng Profile";
  renderPreview();
}

function fillForm(p) {
  $("f_id").value = p.id || "";
  $("f_fullName").value = p.fullName || "";
  $("f_programCode").value = p.programCode || "NCB";
  $("f_programOther").value = p.programOther || "";
  $("f_batch").value = p.batch || "";
  $("f_status").value = p.status || "draft";
  $("f_headline").value = p.headline || "";
  $("f_photoUrl").value = p.photoUrl || "";
  // Ang in-upload na photo ay naka-save na sa profile; ipakita sa preview.
  $("f_photoFile").dataset.dataUrl = p.photoDataUrl || "";
  $("f_bio").value = p.bio || "";
  $("f_skills").value = (p.skills || []).join("\n");
  $("f_testimonial").value = p.testimonial || "";
  $("f_email").value = p.email || "";
  $("f_lmsUrl").value = p.lmsUrl || "";
  $("f_labels").value = p.labels || "";
  $("f_bloggerUrl").value = p.bloggerUrl || "";
  $("formTitle").textContent = "📝 Ine-edit: " + (p.fullName || "");
  window.scrollTo({ top: 0, behavior: "smooth" });
  renderPreview();
}

$("profileForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const p = readForm();
  if (!p.fullName) { $("saveMsg").textContent = "⚠️ Kailangan ang buong pangalan."; return; }
  const idx = profiles.findIndex((x) => x.id === p.id);
  const saved = { ...p, createdAt: idx >= 0 ? (profiles[idx].createdAt || new Date().toISOString()) : new Date().toISOString(),
                  demo: idx >= 0 ? !!profiles[idx].demo : false };
  // Kung edited na ang DEMO entry, mawawala na ang DEMO label.
  if (idx >= 0) profiles[idx] = saved; else profiles.unshift(saved);
  saveProfiles(profiles);
  previewProfile = saved;
  $("saveMsg").textContent = `✅ Na-save si ${saved.fullName}. Pindutin na ang “Copy Blogger HTML” sa kanan.`;
  renderList(); renderPreview();
});

$("btnNew").addEventListener("click", resetForm);

/* Photo upload -> preview lang (data URL), may babala sa UI */
$("f_photoFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) { e.target.dataset.dataUrl = ""; renderPreview(); return; }
  if (file.size > 1_200_000) {
    alert("⚠️ Medyo malaki ang photo na ito. Para hindi mapuno ang browser, "
        + "gumamit ng mas maliit na photo o mag-paste ng public photo link.");
  }
  const reader = new FileReader();
  reader.onload = () => { e.target.dataset.dataUrl = reader.result; renderPreview(); };
  reader.readAsDataURL(file);
});

/* Live preview habang nagta-type */
document.querySelectorAll("#profileForm input, #profileForm textarea, #profileForm select")
  .forEach((el) => el.addEventListener("input", renderPreview));

/* List buttons (edit / duplicate / delete) */
$("profileList").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const p = profiles.find((x) => x.id === btn.dataset.id);
  if (!p) return;
  if (btn.dataset.act === "edit") { previewProfile = p; fillForm(p); }
  if (btn.dataset.act === "duplicate") {
    const copy = { ...structuredClone(p), id: uid(), status: "draft", bloggerUrl: "", demo: false,
                   fullName: (p.fullName || "") + " (kopya)", createdAt: new Date().toISOString() };
    profiles.unshift(copy); saveProfiles(profiles); renderList();
  }
  if (btn.dataset.act === "delete") {
    if (!confirm(`Burahin si ${p.fullName || "ang profile na ito"}? Hindi na ito mababawi.`)) return;
    profiles = profiles.filter((x) => x.id !== p.id);
    saveProfiles(profiles); renderList(); resetForm();
  }
});
["search", "filterProgram", "filterStatus"].forEach((id) =>
  $(id).addEventListener("input", renderList));

/* ---------- Publish actions ---------- */
function profileToPublish() {
  const fromForm = readForm();
  if (fromForm.fullName) return fromForm;
  const p = previewProfile || profiles[0];
  if (!p) { alert("⚠️ Gumawa muna ng profile (mag-fill ng form at i-save)."); return null; }
  return p;
}
function ensureSaved(p) {
  // Tiyaking nasa listahan ang ipino-post para may status na ma-update.
  const idx = profiles.findIndex((x) => x.id === p.id);
  if (idx >= 0) { profiles[idx] = { ...profiles[idx], ...p, demo: false }; }
  else { profiles.unshift({ ...p, createdAt: new Date().toISOString() }); }
  saveProfiles(profiles); renderList();
  return profiles.find((x) => x.id === p.id);
}

$("btnCopyHtml").addEventListener("click", async () => {
  const p = profileToPublish(); if (!p) return;
  ensureSaved(p);
  const html = bloggerHTML(p);
  try {
    await navigator.clipboard.writeText(html);
    $("publishMsg").textContent = "✅ Na-copy na ang Blogger HTML! Buksan ang Blogger → New Post → HTML view → Paste (Ctrl+V) → Publish.";
  } catch {
    // Fallback para sa lumang browser: buksan ang HTML sa new window para ma-copy manual.
    const w = window.open("", "_blank");
    if (w) { w.document.write("<title>Blogger HTML — i-copy ito</title><pre>" + esc(html) + "</pre>"); w.document.close(); }
    $("publishMsg").textContent = "Binuksan ko ang HTML sa bagong tab — i-copy (Ctrl+A, Ctrl+C) tapos i-paste sa Blogger.";
  }
});

$("btnDownloadHtml").addEventListener("click", () => {
  const p = profileToPublish(); if (!p) return;
  ensureSaved(p);
  const slug = (p.fullName || "student").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  download(`${slug || "student-profile"}.html`, bloggerHTML(p), "text/html");
  $("publishMsg").textContent = "✅ Na-download ang HTML file. Buksan ito, i-copy ang laman, at i-paste sa Blogger HTML view.";
});

function download(filename, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

/* ---------- Blogger Settings + API publish (Phase 2) ---------- */
const settings = loadSettings();
$("s_blogId").value = settings.blogId || "";
$("s_accessToken").value = settings.accessToken || "";
$("s_isDraft").checked = !!settings.isDraft;

$("btnSaveSettings").addEventListener("click", () => {
  const s = { blogId: $("s_blogId").value.trim(), accessToken: $("s_accessToken").value.trim(),
              isDraft: $("s_isDraft").checked };
  try { localStorage.setItem(LS_SETTINGS, JSON.stringify(s)); }
  catch { $("settingsMsg").textContent = "⚠️ Hindi ma-save ang settings sa browser na ito."; return; }
  $("settingsMsg").textContent = "✅ Na-save ang Blogger settings sa browser na ito.";
});

$("btnPublishApi").addEventListener("click", async () => {
  const blogId = $("s_blogId").value.trim();
  const token = $("s_accessToken").value.trim();
  if (!blogId || !token) {
    $("publishMsg").textContent = "ℹ️ Wala pang Blog ID/Token. Gamitin muna ang Copy Blogger HTML (sapat na iyon), "
      + "o sundin ang docs/BLOGGER-SETUP.md para sa auto-post.";
    return;
  }
  const p = profileToPublish(); if (!p) return;
  const saved = ensureSaved(p);
  const isDraft = $("s_isDraft").checked;
  $("publishMsg").textContent = "⏳ Ipo-post sa Blogger…";
  try {
    const res = await fetch(
      `https://www.googleapis.com/blogger/v3/blogs/${encodeURIComponent(blogId)}/posts/?isDraft=${isDraft}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "blogger#post",
          title: saved.headline || defaultHeadline(saved),
          content: bloggerHTML(saved),
          labels: splitLabels(saved.labels),
        }),
      });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
    saved.bloggerUrl = data.url || saved.bloggerUrl || "";
    saved.status = isDraft ? "ready" : "posted";
    profiles = profiles.map((x) => (x.id === saved.id ? saved : x));
    saveProfiles(profiles); renderList(); fillForm(saved);
    $("publishMsg").textContent = isDraft
      ? `✅ Na-save bilang Draft sa Blogger${data.url ? ": " + data.url : ""}`
      : `🎉 Na-post na sa Blogger! ${data.url || ""}`;
  } catch (err) {
    $("publishMsg").textContent = `⚠️ Hindi natuloy ang auto-post: ${err.message}. `
      + "Subukan muna ang Copy Blogger HTML, o i-check ang token/Blog ID sa gabay.";
  }
});

/* ---------- Import CSV (Google Sheets: passers) ---------- */
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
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

$("csvInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const text = await file.text();
  const rows = parseCSV(text);
  if (rows.length < 2) { alert("⚠️ Walang laman ang CSV na ito. I-export muna ang 'passers' sheet bilang CSV."); return; }
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (names) => head.findIndex((h) => names.includes(h));
  const iName = col(["full_name", "fullname", "name", "student_name"]);
  const iProg = col(["program_code", "program", "course"]);
  const iBatch = col(["batch"]);
  const iEmail = col(["email"]);
  if (iName < 0) {
    alert("⚠️ Hindi nahanap ang column na 'full_name'.\nSiguraduhing ang headers ay mula sa 'passers' sheet:\n"
        + "passer_id, program_code, full_name, email, status, qr_token, imported_at, batch");
    return;
  }
  let added = 0;
  for (const r of rows.slice(1)) {
    const name = (r[iName] || "").trim();
    if (!name) continue;
    const code = (iProg >= 0 ? (r[iProg] || "").trim().toUpperCase() : "OTHER") || "OTHER";
    profiles.unshift({
      id: uid(), demo: false, status: "draft", createdAt: new Date().toISOString(),
      fullName: name,
      programCode: PROGRAMS[code] ? code : "OTHER",
      programOther: PROGRAMS[code] ? "" : code,
      batch: iBatch >= 0 ? (r[iBatch] || "").trim() : "",
      headline: "", photoUrl: "", photoDataUrl: "", bio: "", skills: [], testimonial: "",
      email: iEmail >= 0 ? (r[iEmail] || "").trim() : "",
      lmsUrl: "", bloggerUrl: "",
      labels: [code, iBatch >= 0 ? (r[iBatch] || "").trim() : ""].filter(Boolean).join(", "),
    });
    added++;
  }
  saveProfiles(profiles); renderList();
  alert(added ? `✅ Na-import ang ${added} profile(s) bilang Draft.\nNgayon, i-edit isa-isa (lagyan ng bio/photo), tapos i-post sa Blogger.`
              : "⚠️ Walang ma-import na pangalan sa CSV na ito.");
  e.target.value = "";
});

/* ---------- Backup / Restore ---------- */
$("btnBackup").addEventListener("click", () => {
  download("acti-student-profiles-backup.json", JSON.stringify({ exportedAt: new Date().toISOString(), profiles }, null, 2), "application/json");
});
$("restoreInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data.profiles;
    if (!Array.isArray(list)) throw new Error("invalid");
    if (!confirm(`I-restore ang ${list.length} profile(s)? Mapapalitan ang kasalukuyang listahan sa browser na ito.`)) return;
    profiles = list; saveProfiles(profiles); renderList(); resetForm();
    alert("✅ Na-restore na ang backup.");
  } catch { alert("⚠️ Hindi mabasa ang file na ito. Pumili ng JSON backup na galing sa system na ito."); }
  e.target.value = "";
});

/* ---------- Help modal ---------- */
$("btnHelp").addEventListener("click", () => { $("helpModal").hidden = false; });
$("btnCloseHelp").addEventListener("click", () => { $("helpModal").hidden = true; });
$("helpModal").addEventListener("click", (e) => { if (e.target === $("helpModal")) $("helpModal").hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("helpModal").hidden = true; });

/* ---------- Init ---------- */
resetForm();
renderList();
renderPreview();
