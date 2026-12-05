/* Folio — editor, preview, ATS panel and exports. */
import {
  makeBlank, makeSample, emptyExperience, emptyEducation, emptyProject, emptyCert,
  resumeText, formatMonth, dateRange, analyze, keywordMatch, SAMPLE_JD
} from "./model.js";
import { buildDocx } from "./docx.js";

/* ------------------------------------------------------------- utilities */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (value) => String(value == null ? "" : value)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

const debounce = (fn, wait) => {
  let t = 0;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
};

const clone = (value) => JSON.parse(JSON.stringify(value));

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) { return fallback; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (_) { toast("This browser's storage is full — remove a saved version.", true); return false; }
}

let toastTimer = 0;
function toast(message, bad = false) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.toggle("toast--bad", Boolean(bad));
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 3200);
}

function download(filename, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const slug = (value) => String(value || "resume").trim().replace(/[^\w\-]+/g, "-").replace(/^-+|-+$/g, "") || "resume";

/* ---------------------------------------------------------------- state */

const K = {
  draft: "folio-draft-v1",
  versions: "folio-versions-v1",
  prefs: "folio-prefs-v1",
  theme: "folio-theme"
};

const state = {
  resume: null,
  versions: [],
  zoom: "fit",
  jd: "",
  showAllIssues: false,
  firstRun: false,
  pages: 1
};

const saveDraft = debounce(() => {
  write(K.draft, { resume: state.resume, savedAt: new Date().toISOString() });
  const node = $("#save-state");
  if (node) {
    const t = new Date();
    node.textContent = `Draft saved ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  }
}, 500);

function loadState() {
  state.versions = read(K.versions, []);
  if (!Array.isArray(state.versions)) state.versions = [];
  const prefs = read(K.prefs, {});
  if (prefs.zoom) state.zoom = prefs.zoom;
  const draft = read(K.draft, null);
  if (draft && draft.resume) {
    state.resume = draft.resume;
  } else {
    state.resume = makeSample();
    state.firstRun = true;
  }
  const r = state.resume;
  r.experience = Array.isArray(r.experience) ? r.experience : [];
  r.education = Array.isArray(r.education) ? r.education : [];
  r.skills = Array.isArray(r.skills) ? r.skills : [];
  r.projects = Array.isArray(r.projects) ? r.projects : [];
  r.certs = Array.isArray(r.certs) ? r.certs : [];
  if (!r.fontSize) r.fontSize = 10;
  if (!r.pageSize) r.pageSize = "a4";
  if (!r.template) r.template = "modern";
  if (!r.accent) r.accent = "#0f5647";
}

/* ---------------------------------------------------------------- form */

const BIND = ["name", "headline", "email", "phone", "location", "linkedin", "website", "summary"];

function bindScalars() {
  BIND.forEach((id) => {
    const input = document.getElementById(id);
    if (!input) return;
    const handler = () => {
      state.resume[id] = input.value;
      if (id === "summary") updateSummaryCount();
      saveDraft();
      scheduleRender();
    };
    input.addEventListener("input", handler);
    input.addEventListener("change", handler);
  });

  $("#template").addEventListener("change", (event) => { state.resume.template = event.target.value; saveDraft(); renderResume(); });
  $("#pagesize").addEventListener("change", (event) => { state.resume.pageSize = event.target.value; applyPageRule(); saveDraft(); renderResume(); });
  $("#fontsize").addEventListener("input", (event) => {
    state.resume.fontSize = Number(event.target.value);
    $("#size-label").textContent = `${state.resume.fontSize} pt`;
    saveDraft();
    scheduleRender();
  });
  $$("#accent-swatches .swatch").forEach((swatch) => {
    swatch.addEventListener("click", () => {
      state.resume.accent = swatch.dataset.accent;
      $$("#accent-swatches .swatch").forEach((s) => s.classList.toggle("is-active", s === swatch));
      saveDraft();
      renderResume();
    });
  });
}

function updateSummaryCount() {
  const words = ($("#summary").value.match(/[A-Za-z0-9][A-Za-z0-9'’\-]*/g) || []).length;
  $("#summary-count").textContent = `${words} ${words === 1 ? "word" : "words"}`;
}

function fillForm() {
  const r = state.resume;
  BIND.forEach((id) => {
    const input = document.getElementById(id);
    if (input) input.value = r[id] || "";
  });
  $("#template").value = r.template || "modern";
  $("#pagesize").value = r.pageSize || "a4";
  $("#fontsize").value = r.fontSize || 10;
  $("#size-label").textContent = `${r.fontSize || 10} pt`;
  $$("#accent-swatches .swatch").forEach((s) => s.classList.toggle("is-active", s.dataset.accent === r.accent));
  updateSummaryCount();
  renderExperience();
  renderEducation();
  renderSkills();
  renderProjects();
  renderCerts();
  applyPageRule();
  renderResume();
  renderVersions();
}

/* ------------------------------------------------------------- repeaters */

function moveItem(list, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= list.length) return false;
  const [item] = list.splice(index, 1);
  list.splice(target, 0, item);
  return true;
}

function entryHead(index, title, total, kind) {
  return `<div class="entry__head">
    <span class="entry__num">${String(index + 1).padStart(2, "0")}</span>
    <span class="entry__name">${esc(title || "Untitled")}</span>
    <div class="entry__tools">
      <button type="button" data-act="up" data-kind="${kind}" data-index="${index}" aria-label="Move up" title="Move up" ${index === 0 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button type="button" data-act="down" data-kind="${kind}" data-index="${index}" aria-label="Move down" title="Move down" ${index === total - 1 ? "disabled" : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 10 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      <button type="button" class="danger" data-act="remove" data-kind="${kind}" data-index="${index}" aria-label="Remove" title="Remove"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
    </div>
  </div>`;
}

function renderExperience() {
  const list = $("#exp-list");
  const items = state.resume.experience;
  list.innerHTML = items.map((item, index) => `
    <div class="entry" data-index="${index}" data-kind="experience">
      ${entryHead(index, [item.title, item.company].filter(Boolean).join(" · "), items.length, "experience")}
      <div class="entry__body">
        <div class="grid grid--2">
          <label class="field"><span class="field__label">Title</span><input type="text" data-field="title" value="${esc(item.title)}" placeholder="Senior Design Engineer" maxlength="80" /></label>
          <label class="field"><span class="field__label">Company</span><input type="text" data-field="company" value="${esc(item.company)}" placeholder="Helio Robotics" maxlength="80" /></label>
          <label class="field"><span class="field__label">Location</span><input type="text" data-field="location" value="${esc(item.location)}" placeholder="Berlin, Germany" maxlength="60" /></label>
          <div class="grid grid--2">
            <label class="field"><span class="field__label">Start</span><input type="month" data-field="start" value="${esc(item.start)}" /></label>
            <label class="field"><span class="field__label">End</span><input type="month" data-field="end" value="${esc(item.end)}" ${item.current ? "disabled" : ""} /></label>
          </div>
          <label class="check field--wide"><input type="checkbox" data-field="current" ${item.current ? "checked" : ""} /><span>I still work here</span></label>
          <label class="field field--wide"><span class="field__label">Bullets — one per line</span>
            <textarea class="entry__bullets" data-field="bullets" rows="4" placeholder="Cut enclosure mass 18% by moving to a stamped frame.">${esc((item.bullets || []).join("\n"))}</textarea>
          </label>
        </div>
      </div>
    </div>`).join("");
  $("#exp-count").textContent = `${items.length} ${items.length === 1 ? "role" : "roles"}`;
}

function renderEducation() {
  const list = $("#edu-list");
  const items = state.resume.education;
  list.innerHTML = items.map((item, index) => `
    <div class="entry" data-index="${index}" data-kind="education">
      ${entryHead(index, [item.degree, item.school].filter(Boolean).join(" · "), items.length, "education")}
      <div class="entry__body">
        <div class="grid grid--2">
          <label class="field field--wide"><span class="field__label">Degree</span><input type="text" data-field="degree" value="${esc(item.degree)}" placeholder="M.Sc. Mechanical Engineering" maxlength="80" /></label>
          <label class="field"><span class="field__label">School</span><input type="text" data-field="school" value="${esc(item.school)}" placeholder="TU München" maxlength="80" /></label>
          <label class="field"><span class="field__label">Location</span><input type="text" data-field="location" value="${esc(item.location)}" placeholder="Munich, Germany" maxlength="60" /></label>
          <label class="field"><span class="field__label">Start</span><input type="month" data-field="start" value="${esc(item.start)}" /></label>
          <label class="field"><span class="field__label">End</span><input type="month" data-field="end" value="${esc(item.end)}" /></label>
          <label class="field field--wide"><span class="field__label">Notes <span class="opt">optional</span></span><input type="text" data-field="details" value="${esc(item.details)}" placeholder="Focus: robotics. Thesis on compliant grippers." maxlength="140" /></label>
        </div>
      </div>
    </div>`).join("");
  $("#edu-count").textContent = `${items.length} ${items.length === 1 ? "entry" : "entries"}`;
}

function renderSkills() {
  const list = $("#skill-list");
  const items = state.resume.skills;
  list.innerHTML = items.map((item, index) => `
    <div class="entry" data-index="${index}" data-kind="skills">
      ${entryHead(index, item.label || "Skill group", items.length, "skills")}
      <div class="entry__body">
        <div class="grid grid--2">
          <label class="field"><span class="field__label">Group</span><input type="text" data-field="label" value="${esc(item.label)}" placeholder="Software" maxlength="30" /></label>
          <label class="field field--wide"><span class="field__label">Skills, comma separated</span><input type="text" data-field="items" value="${esc(item.items)}" placeholder="SolidWorks, ANSYS, Python" maxlength="200" /></label>
        </div>
      </div>
    </div>`).join("");
  $("#skill-count").textContent = `${items.length} ${items.length === 1 ? "group" : "groups"}`;
}

function renderProjects() {
  const list = $("#proj-list");
  const items = state.resume.projects;
  list.innerHTML = items.map((item, index) => `
    <div class="entry" data-index="${index}" data-kind="projects">
      ${entryHead(index, item.name || "Project", items.length, "projects")}
      <div class="entry__body">
        <div class="grid grid--2">
          <label class="field field--wide"><span class="field__label">Project</span><input type="text" data-field="name" value="${esc(item.name)}" placeholder="Kite — open-source robot arm" maxlength="80" /></label>
          <label class="field"><span class="field__label">Your role</span><input type="text" data-field="role" value="${esc(item.role)}" placeholder="Designer and maintainer" maxlength="60" /></label>
          <div class="grid grid--2">
            <label class="field"><span class="field__label">Start</span><input type="month" data-field="start" value="${esc(item.start)}" /></label>
            <label class="field"><span class="field__label">End</span><input type="month" data-field="end" value="${esc(item.end)}" /></label>
          </div>
          <label class="field field--wide"><span class="field__label">Bullets — one per line</span>
            <textarea class="entry__bullets" data-field="bullets" rows="3">${esc((item.bullets || []).join("\n"))}</textarea>
          </label>
        </div>
      </div>
    </div>`).join("");
  $("#proj-count").textContent = `${items.length} ${items.length === 1 ? "project" : "projects"}`;
}

function renderCerts() {
  const list = $("#cert-list");
  const items = state.resume.certs;
  list.innerHTML = items.map((item, index) => `
    <div class="entry" data-index="${index}" data-kind="certs">
      ${entryHead(index, item.name || "Certification", items.length, "certs")}
      <div class="entry__body">
        <div class="grid grid--2">
          <label class="field field--wide"><span class="field__label">Name</span><input type="text" data-field="name" value="${esc(item.name)}" placeholder="Six Sigma Green Belt" maxlength="80" /></label>
          <label class="field"><span class="field__label">Issuer</span><input type="text" data-field="issuer" value="${esc(item.issuer)}" placeholder="ASQ" maxlength="60" /></label>
          <label class="field"><span class="field__label">Year</span><input type="text" data-field="year" value="${esc(item.year)}" placeholder="2022" maxlength="10" /></label>
        </div>
      </div>
    </div>`).join("");
  $("#cert-count").textContent = `${items.length} ${items.length === 1 ? "entry" : "entries"}`;
}

const REPEATERS = {
  experience: { mount: renderExperience, blank: emptyExperience },
  education: { mount: renderEducation, blank: emptyEducation },
  skills: { mount: renderSkills, blank: () => ({ label: "", items: "" }) },
  projects: { mount: renderProjects, blank: emptyProject },
  certs: { mount: renderCerts, blank: emptyCert }
};

function onRepeaterInput(event) {
  const input = event.target.closest("[data-field]");
  if (!input) return;
  const card = input.closest(".entry");
  if (!card) return;
  const kind = card.dataset.kind;
  const index = Number(card.dataset.index);
  const item = state.resume[kind][index];
  if (!item) return;
  const field = input.dataset.field;
  if (input.type === "checkbox") item[field] = input.checked;
  else if (field === "bullets") item.bullets = input.value.split("\n").map((s) => s.trim());
  else item[field] = input.value;
  saveDraft();
  scheduleRender();
  if (field === "current") {
    const end = card.querySelector('[data-field="end"]');
    if (end) { end.disabled = input.checked; if (input.checked) item.end = ""; }
  }
  if (["title", "company", "name", "degree", "school", "label"].includes(field)) {
    const label = card.querySelector(".entry__name");
    const titles = {
      experience: [item.title, item.company].filter(Boolean).join(" · "),
      education: [item.degree, item.school].filter(Boolean).join(" · "),
      projects: item.name,
      skills: item.label,
      certs: item.name
    };
    if (label) label.textContent = titles[kind] || "Untitled";
  }
}

function onRepeaterClick(event) {
  const button = event.target.closest("[data-act]");
  if (!button) return;
  const kind = button.dataset.kind;
  const index = Number(button.dataset.index);
  const list = state.resume[kind];
  const act = button.dataset.act;
  if (act === "remove") {
    list.splice(index, 1);
  } else if (act === "up" || act === "down") {
    if (!moveItem(list, index, act === "up" ? -1 : 1)) return;
  }
  REPEATERS[kind].mount();
  saveDraft();
  scheduleRender();
}

function wireRepeaters() {
  const MOUNTS = { experience: "exp-list", education: "edu-list", skills: "skill-list", projects: "proj-list", certs: "cert-list" };
  Object.entries(MOUNTS).forEach(([kind, id]) => {
    const mount = document.getElementById(id);
    if (!mount) return;
    mount.addEventListener("input", onRepeaterInput);
    mount.addEventListener("change", onRepeaterInput);
    mount.addEventListener("click", onRepeaterClick);
  });

  const add = (kind, buttonId, map) => {
    const button = document.getElementById(buttonId);
    if (!button) return;
    button.addEventListener("click", () => {
      state.resume[kind].push(REPEATERS[kind].blank());
      REPEATERS[kind].mount();
      const cards = $$(`#${map} .entry`);
      const last = cards[cards.length - 1];
      if (last) last.querySelector("input, textarea").focus();
      saveDraft();
      scheduleRender();
    });
  };
  add("experience", "exp-add", "exp-list");
  add("education", "edu-add", "edu-list");
  add("skills", "skill-add", "skill-list");
  add("projects", "proj-add", "proj-list");
  add("certs", "cert-add", "cert-list");
}

/* -------------------------------------------------------------- document */

const SHEETS = { a4: { w: 793.7, h: 1122.5, cssW: "210mm", cssH: "297mm" }, letter: { w: 816, h: 1056, cssW: "215.9mm", cssH: "279.4mm" } };

function sheetSpec() {
  return SHEETS[state.resume.pageSize] || SHEETS.a4;
}

function applyPageRule() {
  const size = state.resume.pageSize === "letter" ? "Letter" : "A4";
  let style = document.getElementById("page-rule");
  if (!style) {
    style = document.createElement("style");
    style.id = "page-rule";
    document.head.appendChild(style);
  }
  style.textContent = `@page { size: ${size}; margin: 0; }`;
}

function overflows(page) {
  const f = page.flow;
  return f.scrollHeight - f.clientHeight > 1;
}

function makePage(pages, cont) {
  const spec = sheetSpec();
  const sheet = el("div", `sheet t-${state.resume.template || "modern"}`);
  sheet.style.width = spec.cssW;
  sheet.style.height = spec.cssH;
  sheet.style.setProperty("--doc-accent", state.resume.accent || "#0f5647");
  sheet.style.setProperty("--body-size", `${state.resume.fontSize || 10}pt`);
  const pad = el("div", "sheet__pad");
  if (cont) {
    const head = el("div", "r-cont");
    head.appendChild(el("span", "r-cont__name", state.resume.name || "Résumé"));
    head.appendChild(el("span", "r-cont__page", "continued"));
    pad.appendChild(head);
  } else {
    pad.appendChild(headEl());
  }
  const flow = el("div", "r-flow");
  pad.appendChild(flow);
  const foot = el("footer", "r-foot");
  foot.innerHTML = `<span>${esc(state.resume.name || "")}${state.resume.headline ? ` · ${esc(state.resume.headline)}` : ""}</span><span class="r-foot__page">Page 1 of 1</span>`;
  pad.appendChild(foot);
  sheet.appendChild(pad);
  $("#pages").appendChild(sheet);
  const page = { sheet, flow, foot };
  pages.push(page);
  return page;
}

function headEl() {
  const r = state.resume;
  const head = el("header", "r-head");
  head.appendChild(el("div", "r-name", r.name || "Your name"));
  if (String(r.headline || "").trim()) head.appendChild(el("p", "r-role", r.headline));
  const contact = [r.email, r.phone, r.location, r.linkedin, r.website].filter((v) => String(v || "").trim());
  if (contact.length) {
    const line = el("p", "r-contact");
    contact.forEach((value) => line.appendChild(el("span", "", value)));
    head.appendChild(line);
  }
  return head;
}

function sectionsFor(r) {
  const sections = [];
  if (String(r.summary || "").trim()) {
    sections.push({ title: "Summary", entries: [{ kind: "summary", text: r.summary.trim() }] });
  }
  const roles = (r.experience || []).filter((e) => e.title || e.company);
  if (roles.length) {
    sections.push({
      title: "Experience",
      entries: roles.map((role) => ({
        kind: "role",
        title: [role.title, role.company].filter(Boolean).join(" — "),
        sub: role.location || "",
        dates: dateRange(role.start, role.end, role.current),
        bullets: (role.bullets || []).filter((b) => String(b).trim()).map((b) => String(b).trim())
      }))
    });
  }
  const schools = (r.education || []).filter((e) => e.school || e.degree);
  if (schools.length) {
    sections.push({
      title: "Education",
      entries: schools.map((edu) => ({
        kind: "education",
        title: [edu.degree, edu.school].filter(Boolean).join(" — "),
        sub: [edu.location, edu.details].filter(Boolean).join(" · "),
        dates: dateRange(edu.start, edu.end, false),
        bullets: []
      }))
    });
  }
  const skills = (r.skills || []).filter((s) => (s.label || s.items) && String(s.items || "").trim());
  if (skills.length) {
    sections.push({
      title: "Skills",
      entries: skills.map((group) => ({ kind: "skill", label: group.label || "", text: group.items || "", bullets: [] }))
    });
  }
  const projects = (r.projects || []).filter((p) => p.name);
  if (projects.length) {
    sections.push({
      title: "Projects",
      entries: projects.map((project) => ({
        kind: "project",
        title: [project.name, project.role].filter(Boolean).join(" — "),
        sub: "",
        dates: dateRange(project.start, project.end, !project.end),
        bullets: (project.bullets || []).filter((b) => String(b).trim()).map((b) => String(b).trim())
      }))
    });
  }
  const certs = (r.certs || []).filter((c) => c.name);
  if (certs.length) {
    sections.push({
      title: "Certifications",
      entries: certs.map((cert) => ({
        kind: "cert",
        title: [cert.name, cert.issuer, cert.year].filter(Boolean).join(" — "),
        sub: "",
        dates: "",
        bullets: []
      }))
    });
  }
  return sections;
}

function buildEntryEl(entry, continued) {
  const wrap = el("div", "r-entry");
  if (entry.kind === "summary") {
    wrap.className = "r-summary";
    wrap.textContent = entry.text;
    return wrap;
  }
  if (entry.kind === "skill") {
    wrap.className = "r-entry r-entry--tight";
    const line = el("p", "r-skill");
    if (entry.label) line.appendChild(el("strong", "", `${entry.label}: `));
    line.appendChild(el("span", "", entry.text));
    wrap.appendChild(line);
    return wrap;
  }
  if (entry.kind === "cert") {
    wrap.className = "r-entry r-entry--tight";
    const line = el("p", "r-skill");
    line.appendChild(el("span", "", `• ${entry.title}`));
    wrap.appendChild(line);
    return wrap;
  }
  const head = el("div", "r-entry__head");
  head.appendChild(el("span", "r-entry__title", `${entry.title || "Role"}${continued ? " (continued)" : ""}`));
  if (entry.dates) head.appendChild(el("span", "r-entry__dates", entry.dates));
  wrap.appendChild(head);
  if (entry.sub) wrap.appendChild(el("p", "r-entry__sub", entry.sub));
  if (entry.bullets && entry.bullets.length) {
    const ul = el("ul", "r-bullets");
    entry.bullets.forEach((bullet) => ul.appendChild(el("li", "", bullet)));
    wrap.appendChild(ul);
  }
  return wrap;
}

function sectionTitleEl(title, continued) {
  return el("h2", "r-section__title", `${title}${continued ? " (continued)" : ""}`);
}

function renderResume() {
  const pagesEl = $("#pages");
  pagesEl.innerHTML = "";
  const pages = [];
  let page = makePage(pages, false);

  sectionsFor(state.resume).forEach((section) => {
    let sectionCont = false;
    let sectionEl = null;

    const openSection = () => {
      sectionEl = el("section", "r-section");
      sectionEl.appendChild(sectionTitleEl(section.title, sectionCont));
      page.flow.appendChild(sectionEl);
    };

    const breakPage = () => {
      page = makePage(pages, true);
      sectionEl = null;
      sectionCont = true;
      openSection();
    };

    section.entries.forEach((entry) => {
      let current = { ...entry, bullets: (entry.bullets || []).slice() };
      let entryCont = false;
      let guard = 0;

      while (guard < 30) {
        guard += 1;
        if (!sectionEl) openSection();

        const node = buildEntryEl(current, entryCont);
        sectionEl.appendChild(node);
        if (!overflows(page)) break;

        const siblings = sectionEl.querySelectorAll(".r-entry, .r-summary").length;
        const otherContent = Array.from(page.flow.children).some((child) => child !== sectionEl && child.textContent.trim());
        node.remove();

        // 1. There is a page with content and a long bullet list: keep the part that fits.
        if ((current.bullets || []).length >= 3 && (siblings > 1 || otherContent)) {
          const keep = current.bullets.slice();
          let shown = keep.length;
          const probe = buildEntryEl(current, entryCont);
          sectionEl.appendChild(probe);
          while (overflows(page) && shown > 2) {
            const li = probe.querySelector(".r-bullets li:last-child");
            if (!li) break;
            li.remove();
            shown -= 1;
          }
          if (!overflows(page) && shown < keep.length) {
            current = { ...entry, bullets: keep.slice(shown) };
            entryCont = true;
            breakPage();
            continue;
          }
          probe.remove();
        }

        // 2. The page holds other work: move this entry whole to the next page.
        if (otherContent || siblings > 1) {
          current = { ...entry, bullets: (entry.bullets || []).slice() };
          entryCont = false;
          breakPage();
          continue;
        }

        // 3. The page is otherwise empty: trim trailing bullets until the block fits.
        const probe = buildEntryEl(current, entryCont);
        sectionEl.appendChild(probe);
        const keep = current.bullets.slice();
        let shown = keep.length;
        while (overflows(page) && shown > 0) {
          const li = probe.querySelector(".r-bullets li:last-child");
          if (!li) break;
          li.remove();
          shown -= 1;
        }
        if (!overflows(page) && shown < keep.length) {
          current = { ...entry, bullets: keep.slice(shown) };
          entryCont = true;
          breakPage();
          continue;
        }
        // Nothing fits even alone: keep it and stop rather than loop forever.
        break;
      }
    });
  });

  const count = pages.length;
  pages.forEach((p, index) => {
    const foot = p.foot;
    const pageLabel = count > 1 ? `Page ${index + 1} of ${count}` : "";
    foot.innerHTML = `<span>${esc(state.resume.name || "")}${state.resume.headline ? ` · ${esc(state.resume.headline)}` : ""}</span><span class="r-foot__page">${pageLabel}</span>`;
    p.sheet.dataset.page = String(index + 1);
  });

  state.pages = count;
  $("#page-count").textContent = `${count} ${count === 1 ? "page" : "pages"}`;
  $("#preview-name").textContent = `${state.resume.name || "Résumé"}${state.resume.headline ? ` — ${state.resume.headline}` : ""}`;
  applyZoom();
  renderCheck();
}

const scheduleRender = debounce(() => renderResume(), 160);

/* -------------------------------------------------------------- analysis */

function renderCheck() {
  const result = analyze(state.resume, { jd: state.jd, pages: state.pages });
  const score = result.score;
  const circumference = 2 * Math.PI * 18;
  const arc = $("#score-arc");
  arc.style.strokeDasharray = `${circumference}`;
  arc.style.strokeDashoffset = `${circumference * (1 - score / 100)}`;
  arc.style.stroke = score >= 85 ? "var(--good)" : score >= 70 ? "var(--accent)" : score >= 50 ? "var(--warn)" : "var(--danger)";
  $("#score-value").textContent = String(score);
  $("#score-value").style.color = score >= 85 ? "var(--good)" : score >= 50 ? "var(--ink)" : "var(--danger)";
  $("#score-verdict").textContent = result.verdict;
  $("#score-meta").textContent = `${result.errors} error${result.errors === 1 ? "" : "s"} · ${result.warnings} warning${result.warnings === 1 ? "" : "s"} · ${result.issues.length} notes`;

  $("#cats").innerHTML = result.cats.map((cat) => {
    const ratio = cat.max ? Math.round((cat.earned / cat.max) * 100) : 0;
    const cls = ratio >= 75 ? "" : ratio >= 45 ? " cat--warn" : " cat--bad";
    return `<div class="cat${cls}">
      <span class="cat__label">${esc(cat.label)}</span>
      <span class="cat__value">${cat.earned}/${cat.max}</span>
      <div class="cat__bar"><span style="width:${ratio}%"></span></div>
    </div>`;
  }).join("");

  const issues = result.issues;
  const shown = state.showAllIssues ? issues : issues.slice(0, 5);
  const list = $("#ats-issues");
  if (!issues.length) {
    list.innerHTML = `<li class="is-ok">Nothing flagged. Read it once more as a human before sending.</li>`;
  } else {
    list.innerHTML = shown.map((issue) => {
      const cls = issue.level === "error" ? "is-error" : issue.level === "tip" ? "is-tip" : "";
      return `<li class="${cls}">${esc(issue.text)}${issue.fix ? `<span class="fix">${esc(issue.fix)}</span>` : ""}</li>`;
    }).join("");
  }
  const more = $("#issues-more");
  more.hidden = issues.length <= 5;
  more.textContent = state.showAllIssues ? "Show fewer" : `Show all ${issues.length}`;

  const stats = result.stats;
  $("#ats-stats").innerHTML = `
    <dt>Words</dt><dd>${stats.words}</dd>
    <dt>Pages</dt><dd>${stats.pages || "—"}</dd>
    <dt>Bullets</dt><dd>${stats.bullets}</dd>
    <dt>With a number</dt><dd>${stats.quantified} (${stats.quantRatio}%)</dd>
    <dt>Starting with a verb</dt><dd>${stats.actionRatio}%</dd>
    <dt>Skills listed</dt><dd>${stats.skills}</dd>`;

  renderMatch(result.match);
  window.FolioApp = { state, analyze, renderResume, renderCheck, buildDocx };
}

function renderMatch(match) {
  const box = $("#match");
  if (!state.jd.trim()) {
    box.hidden = true;
    $("#jd-clear").hidden = true;
    return;
  }
  box.hidden = false;
  $("#jd-clear").hidden = false;
  if (!match || !match.total) {
    $("#match-value").textContent = "—";
    $("#match-label").textContent = "not enough distinct terms in that posting";
    $("#match-bar").style.width = "0%";
    $("#missing-terms").innerHTML = "";
    $("#matched-terms").innerHTML = "";
    return;
  }
  $("#match-value").textContent = `${match.coverage}%`;
  $("#match-label").textContent = `of ${match.total} key terms from the posting appear in your résumé`;
  $("#match-bar").style.width = `${match.coverage}%`;
  const chip = (term) => `<span>${esc(term)}</span>`;
  $("#missing-terms").innerHTML = match.missing.length
    ? match.missing.slice(0, 14).map(chip).join("")
    : `<span>Nothing missing — check the wording anyway.</span>`;
  $("#matched-terms").innerHTML = match.matched.slice(0, 14).map(chip).join("") || `<span>None yet</span>`;
}

/* --------------------------------------------------------------- exports */

function syncPrintRoot() {
  const root = $("#print-root");
  root.innerHTML = "";
  $$(".sheet", $("#pages")).forEach((sheet) => root.appendChild(sheet.cloneNode(true)));
}

function exportPDF() {
  renderResume();
  syncPrintRoot();
  window.print();
}

function exportDocx() {
  try {
    const blob = buildDocx(state.resume);
    download(`${slug(state.resume.name)}-resume.docx`, blob);
    toast("Word file exported — no tables, no columns, real text.");
  } catch (error) {
    toast("The Word file could not be built in this browser.", true);
  }
}

function exportTxt() {
  const text = resumeText(state.resume);
  download(`${slug(state.resume.name)}-resume.txt`, text, "text/plain;charset=utf-8");
  toast("Plain text exported — the version no parser can break.");
}

/* -------------------------------------------------------------- versions */

function renderVersions() {
  const body = $("#versions-body");
  const rows = state.versions.slice().sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  body.innerHTML = rows.map((v) => {
    const date = v.savedAt ? new Date(v.savedAt) : new Date();
    const stamp = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
    return `<tr data-id="${esc(v.id)}">
      <td><strong>${esc(v.label)}</strong><span class="sub" style="display:block;font-size:11px;color:var(--dim)">${esc(v.resume && v.resume.headline || "")}</span></td>
      <td>${stamp}</td>
      <td>${v.pages || "—"}</td>
      <td class="score-mini">${v.score == null ? "—" : v.score}</td>
      <td><div class="row-actions">
        <button type="button" data-act="load">Load</button>
        <button type="button" data-act="duplicate">Duplicate</button>
        <button type="button" data-act="delete" class="danger">Delete</button>
      </div></td>
    </tr>`;
  }).join("");
  $("#versions-empty").hidden = rows.length > 0;
  $("#versions-table").hidden = rows.length === 0;
}

function saveVersion() {
  const suggestion = [state.resume.name, state.resume.headline].filter(Boolean).join(" — ") || "Résumé";
  const label = window.prompt("Label this version (the company or the role you are applying for)", suggestion);
  if (label == null) return;
  const result = analyze(state.resume, { jd: state.jd, pages: state.pages });
  const entry = {
    id: `ver-${Date.now()}`,
    label: label.trim() || suggestion,
    savedAt: new Date().toISOString(),
    resume: clone(state.resume),
    score: result.score,
    pages: state.pages
  };
  state.versions.unshift(entry);
  write(K.versions, state.versions);
  renderVersions();
  toast(`Saved “${entry.label}”.`);
}

function loadVersion(id) {
  const version = state.versions.find((v) => v.id === id);
  if (!version) return;
  state.resume = clone(version.resume);
  fillForm();
  window.scrollTo({ top: $("#workspace").offsetTop - 60, behavior: "smooth" });
  toast(`Loaded “${version.label}”.`);
}

function duplicateVersion(id) {
  const version = state.versions.find((v) => v.id === id);
  if (!version) return;
  state.resume = clone(version.resume);
  fillForm();
  toast("Loaded a copy — save it under a new label when you are done.");
}

function deleteVersion(id) {
  const version = state.versions.find((v) => v.id === id);
  if (!version) return;
  if (!window.confirm(`Delete “${version.label}” from the saved versions?`)) return;
  state.versions = state.versions.filter((v) => v.id !== id);
  write(K.versions, state.versions);
  renderVersions();
  toast("Version deleted.");
}

/* ------------------------------------------------------------------ zoom */

function applyZoom() {
  const root = $("#pages");
  const fit = $("#stage-fit");
  const stage = $("#stage");
  if (!root || !fit || !stage) return;
  const spec = sheetSpec();
  const available = Math.max(240, stage.clientWidth - 36);
  const factor = state.zoom === "fit"
    ? Math.max(0.24, Math.min(1, available / spec.w))
    : Math.max(0.2, Number(state.zoom) || 1);
  fit.style.transform = `scale(${factor})`;
  fit.style.width = `${spec.w * factor}px`;
  fit.style.height = `${root.offsetHeight * factor}px`;
}

/* ---------------------------------------------------------------- events */

function wireEvents() {
  bindScalars();
  wireRepeaters();

  $("#btn-pdf").addEventListener("click", exportPDF);
  $("#btn-docx").addEventListener("click", exportDocx);
  $("#btn-txt").addEventListener("click", exportTxt);
  $("#btn-save-version").addEventListener("click", saveVersion);

  $("#btn-sample").addEventListener("click", () => {
    if (!window.confirm("Replace the current draft with the sample résumé?")) return;
    state.resume = makeSample();
    fillForm();
    saveDraft();
    toast("Sample loaded — change anything you like.");
  });
  $("#hero-sample").addEventListener("click", () => {
    if (window.confirm("Replace the current draft with a filled sample?")) {
      state.resume = makeSample();
      fillForm();
      saveDraft();
    }
    window.scrollTo({ top: $("#workspace").offsetTop - 60, behavior: "smooth" });
  });
  $("#btn-clear").addEventListener("click", () => {
    if (!window.confirm("Clear everything and start a blank résumé? Saved versions stay.")) return;
    state.resume = makeBlank();
    state.firstRun = false;
    $("#sample-notice").hidden = true;
    fillForm();
    saveDraft();
    toast("Blank résumé ready.");
  });
  $("#clear-sample").addEventListener("click", () => {
    state.resume = makeBlank();
    state.firstRun = false;
    $("#sample-notice").hidden = true;
    fillForm();
    saveDraft();
  });
  $("#dismiss-sample").addEventListener("click", () => {
    $("#sample-notice").hidden = true;
    state.firstRun = false;
  });

  $("#jd-run").addEventListener("click", () => {
    state.jd = $("#jd").value;
    renderCheck();
  });
  const jdCheck = debounce(() => {
    state.jd = $("#jd").value;
    renderCheck();
  }, 500);
  $("#jd").addEventListener("input", jdCheck);
  $("#jd-sample").addEventListener("click", () => {
    $("#jd").value = SAMPLE_JD;
    state.jd = SAMPLE_JD;
    renderCheck();
    toast("Sample posting loaded.");
  });
  $("#jd-clear").addEventListener("click", () => {
    $("#jd").value = "";
    state.jd = "";
    renderCheck();
  });

  $("#issues-more").addEventListener("click", () => {
    state.showAllIssues = !state.showAllIssues;
    renderCheck();
  });

  $("#zoom-select").addEventListener("change", (event) => {
    state.zoom = event.target.value;
    write(K.prefs, { zoom: state.zoom });
    applyZoom();
  });

  $("#versions-body").addEventListener("click", (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const id = button.closest("tr").dataset.id;
    if (button.dataset.act === "load") loadVersion(id);
    if (button.dataset.act === "duplicate") duplicateVersion(id);
    if (button.dataset.act === "delete") deleteVersion(id);
  });

  window.addEventListener("beforeprint", syncPrintRoot);
  window.addEventListener("afterprint", () => { $("#print-root").innerHTML = ""; });
  window.addEventListener("pagehide", () => {
    try { localStorage.setItem(K.draft, JSON.stringify({ resume: state.resume, savedAt: new Date().toISOString() })); } catch (_) { /* full */ }
  });
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (state.zoom === "fit") applyZoom(); }, 160);
  });
}

/* ---------------------------------------------------------------- theme */

function wireTheme() {
  const saved = localStorage.getItem(K.theme);
  const dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = saved || (dark ? "dark" : "light");
  $("#theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(K.theme, next); } catch (_) { /* private mode */ }
  });
}

/* ---------------------------------------------------------------- config */

function applySiteConfig() {
  const config = window.FOLIO_CONFIG || {};
  const ads = config.adsense || {};
  $$(".ad-slot").forEach((slot) => {
    if (!ads.client || !ads.slot) { slot.remove(); return; }
    slot.hidden = false;
    const inner = slot.querySelector(".ad-slot__inner") || slot;
    const label = document.createElement("span");
    label.className = "ad-slot__label";
    label.textContent = "Advertisement";
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.dataset.adClient = ads.client;
    ins.dataset.adSlot = ads.slot;
    ins.dataset.adFormat = "auto";
    ins.dataset.fullWidthResponsive = "true";
    inner.append(label, ins);
    if (!document.querySelector("script[data-adsense]")) {
      const script = document.createElement("script");
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ads.client)}`;
      script.crossOrigin = "anonymous";
      script.dataset.adsense = "1";
      document.head.append(script);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) { /* blocked */ }
  });
  if (config.support && config.support.url) {
    const nav = $(".foot nav");
    if (nav) {
      const link = document.createElement("a");
      link.href = config.support.url;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = config.support.label || "Support this tool";
      nav.append(link);
    }
  }
}

/* ------------------------------------------------------------------ init */

function init() {
  wireTheme();
  loadState();
  $("#sample-notice").hidden = !state.firstRun;
  $("#zoom-select").value = state.zoom;
  wireEvents();
  fillForm();
  applySiteConfig();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
