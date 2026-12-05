/* Ledger — editor, preview and register. */
import {
  CURRENCIES, computeTotals, money, num, kindOf, nextNumber, displayStatus,
  validate, makeBlank, makeExample, formatISODate, todayISO, addDays, toCSV
} from "./model.js";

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
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
};

const clone = (value) => JSON.parse(JSON.stringify(value));

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) { return fallback; }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (_) {
    toast("This browser's storage is full — remove a logo or an old saved document.", true);
    return false;
  }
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

function download(filename, text, mime) {
  const blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------------------------------------------------------------- state */

const K = {
  draft: "ledger-draft-v1",
  docs: "ledger-docs-v1",
  clients: "ledger-clients-v1",
  logo: "ledger-logo-v1",
  prefs: "ledger-prefs-v1",
  theme: "ledger-theme"
};

const state = {
  doc: null,
  docs: [],
  clients: [],
  logo: "",
  zoom: "fit",
  example: false,
  firstRun: false
};

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
}
function setPath(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  let cur = obj;
  keys.forEach((k) => {
    if (cur[k] == null || typeof cur[k] !== "object") cur[k] = {};
    cur = cur[k];
  });
  cur[last] = value;
}

const saveDraft = debounce(() => {
  write(K.draft, { doc: state.doc, savedAt: new Date().toISOString() });
  const node = $("#save-state");
  if (node) {
    const t = new Date();
    node.textContent = `Draft saved ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  }
}, 500);

/* ---------------------------------------------------------------- boot */

function loadState() {
  state.docs = read(K.docs, []);
  if (!Array.isArray(state.docs)) state.docs = [];
  state.clients = read(K.clients, []);
  if (!Array.isArray(state.clients)) state.clients = [];
  state.logo = read(K.logo, "");
  const prefs = read(K.prefs, {});
  if (prefs.zoom) state.zoom = prefs.zoom;

  const draft = read(K.draft, null);
  if (draft && draft.doc) {
    state.doc = draft.doc;
    state.firstRun = false;
  } else {
    state.doc = makeExample();
    state.example = true;
    state.firstRun = true;
  }
  if (!state.doc.number) state.doc.number = nextNumber(state.docs, state.doc.type, state.doc.issueDate);
  if (state.doc.discount == null) state.doc.discount = { mode: "none", value: 0 };
  if (!Array.isArray(state.doc.items) || !state.doc.items.length) state.doc.items = [{ description: "", qty: 1, rate: 0 }];
  if (!state.doc.from) state.doc.from = makeBlank().from;
  if (!state.doc.to) state.doc.to = makeBlank().to;
}

/* ---------------------------------------------------------------- form */

const BIND = {
  "biz-name": "from.name",
  "biz-tagline": "from.tagline",
  "biz-email": "from.email",
  "biz-phone": "from.phone",
  "biz-web": "from.website",
  "biz-address": "from.address",
  "biz-taxid": "from.taxId",
  "to-name": "to.name",
  "to-contact": "to.contact",
  "to-email": "to.email",
  "to-address": "to.address",
  "doc-po": "po",
  "doc-project": "project",
  "doc-number": "number",
  "doc-issue": "issueDate",
  "doc-due": "dueDate",
  "discount-value": "discount.value",
  "fee": "fee",
  "tax-label": "taxLabel",
  "tax-rate": "taxRate",
  "paid": "paid",
  "payment": "payment",
  "notes": "notes",
  "terms": "terms"
};

function populateCurrencies() {
  const select = $("#doc-currency");
  select.innerHTML = CURRENCIES.map((c) => `<option value="${c.code}">${c.code} — ${esc(c.name)}</option>`).join("");
}

function fillForm() {
  const doc = state.doc;
  Object.entries(BIND).forEach(([id, path]) => {
    const input = document.getElementById(id);
    if (!input) return;
    const value = getPath(doc, path);
    input.value = value == null ? "" : value;
  });
  $("#doc-currency").value = doc.currency || "USD";
  $("#doc-type").value = doc.type || "invoice";
  $("#discount-mode").value = (doc.discount && doc.discount.mode) || "none";
  $("#tax-inclusive").checked = Boolean(doc.taxInclusive);
  $("#doc-template").value = doc.template || "modern";
  $("#doc-status").value = doc.status || "draft";
  $("#discount-value").value = doc.discount && doc.discount.value != null ? doc.discount.value : 0;

  const diff = doc.dueDate && doc.issueDate
    ? Math.round((Date.parse(doc.dueDate) - Date.parse(doc.issueDate)) / 86400000)
    : null;
  const preset = $("#due-preset");
  preset.value = ["0", "7", "14", "30", "45", "60"].includes(String(diff)) ? String(diff) : "custom";
  preset.dataset.auto = preset.value === "custom" ? "0" : "1";

  $$("#accent-swatches .swatch").forEach((s) => {
    s.classList.toggle("is-active", s.dataset.accent === doc.accent);
  });

  updateKindLabels();
  renderItems();
  renderLogo();
  renderClients();
  renderAll();
}

function bindField(input, path) {
  const handler = () => {
    let value = input.value;
    if (input.type === "number") value = input.value === "" ? 0 : num(input.value);
    setPath(state.doc, path, value);
    saveDraft();
    scheduleRender();
  };
  input.addEventListener("input", handler);
  input.addEventListener("change", handler);
}

function updateKindLabels() {
  const kind = kindOf(state.doc);
  $("#due-label").textContent = kind.due;
  const billTo = $("#billto-title");
  if (billTo) billTo.textContent = state.doc.type === "quote" ? "Prepared for" : "Bill to";
}

/* ---------------------------------------------------------------- items */

function formatQty(value) {
  const n = num(value);
  const s = Number(n.toFixed(3)).toLocaleString("en-US");
  return s;
}

function visibleItem(item) {
  return String(item.description || "").trim() !== "" || num(item.qty) * num(item.rate) !== 0;
}

function renderItems() {
  const body = $("#items-body");
  body.innerHTML = "";
  state.doc.items.forEach((item, index) => {
    const row = el("div", "item");
    row.dataset.index = String(index);
    row.innerHTML = `
      <input type="text" data-key="description" maxlength="160" placeholder="Design work, hours, licence…" aria-label="Line ${index + 1} description" value="${esc(item.description || "")}" />
      <input type="number" data-key="qty" step="0.01" min="0" inputmode="decimal" aria-label="Line ${index + 1} quantity" value="${item.qty == null ? 1 : esc(item.qty)}" />
      <input type="number" data-key="rate" step="0.01" min="0" inputmode="decimal" aria-label="Line ${index + 1} rate" value="${item.rate == null ? 0 : esc(item.rate)}" />
      <span class="item__amount" aria-label="Line ${index + 1} amount">${money(num(item.qty) * num(item.rate), state.doc.currency)}</span>
      <button type="button" class="item__drop" data-drop="${index}" aria-label="Remove line ${index + 1}" title="Remove line">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>`;
    body.appendChild(row);
  });
  $("#item-count").textContent = `${state.doc.items.length} ${state.doc.items.length === 1 ? "line" : "lines"}`;
}

function onItemInput(event) {
  const input = event.target.closest("input[data-key]");
  if (!input) return;
  const row = input.closest(".item");
  const index = Number(row.dataset.index);
  const item = state.doc.items[index];
  if (!item) return;
  const key = input.dataset.key;
  item[key] = key === "description" ? input.value : (input.value === "" ? 0 : num(input.value));
  row.querySelector(".item__amount").textContent = money(num(item.qty) * num(item.rate), state.doc.currency);
  saveDraft();
  scheduleRender();
}

function addItem() {
  state.doc.items.push({ description: "", qty: 1, rate: 0 });
  renderItems();
  const rows = $$("#items-body .item");
  const last = rows[rows.length - 1];
  if (last) last.querySelector("input").focus();
  saveDraft();
  scheduleRender();
}

function removeItem(index) {
  if (state.doc.items.length <= 1) {
    state.doc.items[0] = { description: "", qty: 1, rate: 0 };
  } else {
    state.doc.items.splice(index, 1);
  }
  renderItems();
  saveDraft();
  scheduleRender();
}

/* ---------------------------------------------------------------- totals */

function calcRows(totals) {
  const code = totals.currency;
  const rows = [];
  rows.push(["Subtotal", money(totals.subtotal, code)]);
  if (totals.discount > 0) {
    const label = totals.discountLabel === "fixed" ? "Discount" : `Discount (${totals.discountLabel})`;
    rows.push([label, "−" + money(totals.discount, code)]);
  }
  if (num(state.doc.taxRate) > 0) {
    const name = `${state.doc.taxLabel || "Tax"} ${num(state.doc.taxRate)}%`;
    rows.push([state.doc.taxInclusive ? `${name} — included` : name, money(totals.tax, code)]);
  }
  if (totals.fee > 0) rows.push(["Shipping / fee", money(totals.fee, code)]);
  rows.push(["Total", money(totals.total, code), "calc__total"]);
  if (totals.paid > 0) {
    rows.push(["Deposit paid", "−" + money(totals.paid, code)]);
    rows.push([totals.balance < 0 ? "Overpaid" : "Balance due", money(Math.abs(totals.balance), code), "calc__due"]);
  }
  return rows;
}

function renderCalc(totals) {
  const calc = $("#calc");
  calc.innerHTML = calcRows(totals).map(([label, value, cls]) =>
    `<dt class="${cls || ""}">${esc(label)}</dt><dd class="${cls || ""}">${esc(value)}</dd>`
  ).join("");
}

/* -------------------------------------------------------------- document */

const SHEET_W = 793.7;

function renderAll() {
  const totals = computeTotals(state.doc);
  renderCalc(totals);
  renderDocument(totals);
  renderIssues();
  const kind = kindOf(state.doc);
  $("#preview-name").textContent = `${kind.label} ${state.doc.number || "(no number)"}`;
}

const scheduleRender = debounce(() => renderAll(), 110);

function pagesRoot() { return $("#pages"); }

function overflows(page) {
  const f = page.flow;
  return f.scrollHeight - f.clientHeight > 1;
}

function newPage(totals, cont) {
  const sheet = el("div", `sheet t-${state.doc.template || "modern"}`);
  sheet.style.setProperty("--doc-accent", state.doc.accent || "#1f3fd1");
  const pad = el("div", "sheet__pad");
  pad.appendChild(cont ? continuationHead() : mainHead(totals));
  const flow = el("div", "pg-flow");
  pad.appendChild(flow);
  const foot = el("div", "pg-foot");
  foot.innerHTML = footInner(1, 1);
  pad.appendChild(foot);
  sheet.appendChild(pad);
  pagesRoot().appendChild(sheet);
  return { sheet, flow, foot, itemsWrap: null };
}

function mainHead(totals) {
  const doc = state.doc;
  const kind = kindOf(doc);
  const head = el("header", "pg-head");

  const brand = el("div", "pg-brand");
  if (state.logo) {
    const logo = el("div", "pg-logo");
    const img = el("img");
    img.src = state.logo;
    img.alt = "";
    logo.appendChild(img);
    brand.appendChild(logo);
  }
  const brandText = el("div");
  brandText.appendChild(el("p", "pg-biz", doc.from.name || "Your business"));
  if (String(doc.from.tagline || "").trim()) brandText.appendChild(el("p", "pg-tag", doc.from.tagline));
  brand.appendChild(brandText);

  const meta = el("div", "pg-meta");
  if ((doc.template || "modern") !== "classic") meta.appendChild(el("span", "pg-accent"));
  meta.appendChild(el("p", "pg-kind", kind.label));
  meta.appendChild(el("p", "pg-num", doc.number || "—"));

  const facts = el("dl", "pg-facts");
  const addFact = (label, value, cls) => {
    if (!value) return;
    const row = el("div", cls || "");
    row.appendChild(el("dt", "", label));
    row.appendChild(el("dd", "", value));
    facts.appendChild(row);
  };
  addFact("Issued", formatISODate(doc.issueDate));
  addFact(kind.due, formatISODate(doc.dueDate));
  if (String(doc.po || "").trim()) addFact("PO", doc.po);
  const amount = doc.type === "quote"
    ? totals.total
    : (totals.paid > 0 ? totals.balance : totals.total);
  addFact(kind.total, money(Math.abs(amount), totals.currency), "is-due");
  meta.appendChild(facts);

  head.append(brand, meta);
  return head;
}

function continuationHead() {
  const doc = state.doc;
  const kind = kindOf(doc);
  const head = el("header", "pg-head pg-head--cont");
  const brand = el("div", "pg-brand");
  const text = el("div");
  text.appendChild(el("p", "pg-cont__biz", doc.from.name || "Your business"));
  text.appendChild(el("p", "pg-cont__ref", `${kind.label} ${doc.number || ""} · continued`));
  brand.appendChild(text);
  const meta = el("div", "pg-meta");
  meta.appendChild(el("span", "pg-cont__num", doc.number || ""));
  head.append(brand, meta);
  return head;
}

function partiesEl() {
  const doc = state.doc;
  const wrap = el("div", "pg-parties");

  const from = el("section", "pg-party");
  from.appendChild(el("p", "pg-label", "From"));
  from.appendChild(el("p", "pg-strong", doc.from.name || "Your business"));
  if (doc.from.tagline) from.appendChild(el("p", "pg-lines pg-muted", doc.from.tagline));
  if (String(doc.from.address || "").trim()) from.appendChild(el("p", "pg-lines", doc.from.address));
  [doc.from.email, doc.from.phone, doc.from.website]
    .filter((v) => String(v || "").trim())
    .forEach((value) => from.appendChild(el("p", "pg-lines", value)));
  if (String(doc.from.taxId || "").trim()) from.appendChild(el("p", "pg-lines pg-muted", doc.from.taxId));

  const to = el("section", "pg-party");
  to.appendChild(el("p", "pg-label", doc.type === "quote" ? "Prepared for" : "Bill to"));
  to.appendChild(el("p", "pg-strong", doc.to.name || "Client name"));
  if (doc.to.contact) to.appendChild(el("p", "pg-lines", doc.to.contact));
  if (String(doc.to.address || "").trim()) to.appendChild(el("p", "pg-lines", doc.to.address));
  if (doc.to.email) to.appendChild(el("p", "pg-lines", doc.to.email));
  if (String(doc.project || "").trim()) to.appendChild(el("p", "pg-lines pg-muted", `Project: ${doc.project}`));

  wrap.append(from, to);
  return wrap;
}

function itemsWrapEl() {
  const wrap = el("div", "pg-items");
  const cols = el("div", "pg-cols");
  ["Description", "Qty", "Rate", "Amount"].forEach((label) => cols.appendChild(el("span", "", label)));
  wrap.appendChild(cols);
  return wrap;
}

function itemRow(item, totals) {
  const row = el("div", "pg-row");
  const desc = el("div", "pg-row__desc", item.description || "—");
  const qty = el("div", "pg-row__num", formatQty(item.qty));
  const rate = el("div", "pg-row__num", money(item.rate, totals.currency));
  const amount = el("div", "pg-row__num pg-row__num--strong", money(item.amount, totals.currency));
  row.append(desc, qty, rate, amount);
  return row;
}

function totalsTable(totals) {
  const code = totals.currency;
  const table = el("table");
  const body = el("tbody");
  const row = (label, value, cls) => {
    const tr = el("tr", cls || "");
    const th = el("th", "", label);
    th.scope = "row";
    tr.appendChild(th);
    tr.appendChild(el("td", "", value));
    body.appendChild(tr);
  };

  row("Subtotal", money(totals.subtotal, code));
  if (totals.discount > 0) {
    const label = totals.discountLabel === "fixed" ? "Discount" : `Discount (${totals.discountLabel})`;
    row(label, "−" + money(totals.discount, code));
  }
  if (num(state.doc.taxRate) > 0) {
    const name = `${state.doc.taxLabel || "Tax"} ${num(state.doc.taxRate)}%`;
    row(state.doc.taxInclusive ? `${name} — included` : name, money(totals.tax, code));
  }
  if (totals.fee > 0) row("Shipping / fee", money(totals.fee, code));

  const totalLabel = state.doc.type === "quote" ? "Quote total" : state.doc.type === "credit" ? "Credit total" : "Total";
  row(totalLabel, money(totals.total, code), "pg-total");

  if (totals.paid > 0) {
    row("Deposit paid", "−" + money(totals.paid, code), "pg-paid");
    row(totals.balance < 0 ? "Overpaid" : "Balance due", money(Math.abs(totals.balance), code), "pg-balance");
  }

  table.appendChild(body);
  return table;
}

function tailEl(totals) {
  const doc = state.doc;
  const tail = el("div", "pg-tail");

  const notes = el("div", "pg-notes");
  const addNote = (label, text) => {
    if (!String(text || "").trim()) return;
    const block = el("div", "pg-note");
    block.appendChild(el("p", "pg-note__label", label));
    block.appendChild(el("p", "pg-note__body", text));
    notes.appendChild(block);
  };
  addNote("Payment details", doc.payment);
  addNote("Notes", doc.notes);
  addNote("Terms", doc.terms);

  const totalsBox = el("div", "pg-totals");
  totalsBox.appendChild(totalsTable(totals));

  tail.append(notes, totalsBox);
  return tail;
}

function footInner(pageNo, pageCount) {
  return `
    <span><strong>${esc(state.doc.from.name || "Ledger")}</strong> · ${esc(state.doc.number || "")}</span>
    <span class="pg-foot__num">${pageCount > 1 ? `Page ${pageNo} of ${pageCount}` : "Thank you."}</span>`;
}

function renderDocument(totals) {
  const root = pagesRoot();
  root.innerHTML = "";

  const doc = state.doc;
  const pages = [];

  let page = newPage(totals, false);
  pages.push(page);
  page.flow.appendChild(partiesEl());
  let wrap = itemsWrapEl();
  page.flow.appendChild(wrap);
  page.itemsWrap = wrap;

  const items = totals.items.filter(visibleItem);
  if (!items.length) {
    const empty = el("div", "pg-row");
    empty.appendChild(el("div", "pg-row__desc pg-muted", "No line items yet."));
    empty.append(el("div", "pg-row__num", ""), el("div", "pg-row__num", ""), el("div", "pg-row__num", ""));
    wrap.appendChild(empty);
  }

  for (const item of items) {
    const row = itemRow(item, totals);
    wrap.appendChild(row);
    if (overflows(page) && wrap.querySelectorAll(".pg-row").length > 1) {
      row.remove();
      page = newPage(totals, true);
      pages.push(page);
      wrap = itemsWrapEl();
      page.flow.appendChild(wrap);
      page.itemsWrap = wrap;
      wrap.appendChild(row);
    }
  }

  const tail = tailEl(totals);
  page.flow.appendChild(tail);

  let guard = 0;
  while (overflows(page) && guard < 24) {
    guard += 1;
    const rows = page.itemsWrap ? Array.from(page.itemsWrap.querySelectorAll(".pg-row")) : [];
    if (!rows.length) break;
    const mover = rows[rows.length - 1];
    const fresh = newPage(totals, true);
    pages.push(fresh);
    const freshWrap = itemsWrapEl();
    fresh.flow.appendChild(freshWrap);
    fresh.itemsWrap = freshWrap;
    mover.remove();
    freshWrap.appendChild(mover);
    tail.remove();
    fresh.flow.appendChild(tail);
    page = fresh;
  }

  const count = pages.length;
  pages.forEach((p, index) => {
    p.foot.innerHTML = footInner(index + 1, count);
    p.sheet.dataset.page = String(index + 1);
  });

  applyZoom();
  $("#page-count").textContent = `${count} ${count === 1 ? "page" : "pages"}`;
}

/* ---------------------------------------------------------------- issues */

function renderIssues() {
  const list = validate(state.doc, state.docs);
  const severity = { error: 0, warn: 1, info: 2 };
  const sorted = list.slice().sort((a, b) => severity[a.level] - severity[b.level]);
  const shown = sorted.slice(0, 3);
  const more = sorted.length - shown.length;
  if (!sorted.length) {
    $("#issues").innerHTML = `<span class="issue ok">No problems found — ready to print.</span>`;
    return;
  }
  const extra = more > 0 ? `<span class="issue">and ${more} more</span>` : "";
  $("#issues").innerHTML = shown
    .map((i) => `<span class="issue issue--${i.level}">${esc(i.text)}</span>`)
    .join("") + extra;
}

/* ------------------------------------------------------------------ logo */

function renderLogo() {
  const img = $("#logo-img");
  const placeholder = $("#logo-preview svg");
  if (state.logo) {
    img.src = state.logo;
    img.hidden = false;
    if (placeholder) placeholder.style.display = "none";
    $("#logo-clear").hidden = false;
  } else {
    img.hidden = true;
    img.removeAttribute("src");
    if (placeholder) placeholder.style.display = "";
    $("#logo-clear").hidden = true;
  }
}

async function readImage(file) {
  if (file.type === "image/svg+xml") {
    if (file.size > 80 * 1024) throw new Error("That SVG is over 80 KB — export a smaller one.");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(file);
    });
  }
  if (file.size > 6 * 1024 * 1024) throw new Error("That image is over 6 MB — use a smaller file.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("The image could not be read."));
      image.src = url;
    });
    const max = 400;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, w, h);
    let data = canvas.toDataURL("image/webp", 0.92);
    if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/png");
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* --------------------------------------------------------------- clients */

function renderClients() {
  const select = $("#client-select");
  const current = select.value;
  const sorted = state.clients.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
  select.innerHTML = `<option value="">Load a saved client…</option>` +
    sorted.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join("");
  if (sorted.some((c) => c.name === current)) select.value = current;
  $("#client-delete").hidden = !select.value;
}

function saveClient() {
  const name = String(state.doc.to.name || "").trim();
  if (!name) { toast("Add a client name first.", true); return; }
  const entry = {
    name,
    contact: state.doc.to.contact || "",
    email: state.doc.to.email || "",
    address: state.doc.to.address || ""
  };
  const index = state.clients.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
  if (index >= 0) state.clients[index] = entry;
  else state.clients.push(entry);
  write(K.clients, state.clients);
  renderClients();
  $("#client-select").value = name;
  $("#client-delete").hidden = false;
  toast(`Saved client “${name}”.`);
}

/* -------------------------------------------------------------- register */

function statusTag(status) {
  const labels = { paid: "Paid", overdue: "Overdue", sent: "Sent", draft: "Draft", void: "Void" };
  return `<span class="tag tag--${status}">${labels[status] || status}</span>`;
}

function groupSum(entries) {
  const map = new Map();
  entries.forEach(({ amount, currency }) => {
    map.set(currency, (map.get(currency) || 0) + amount);
  });
  const parts = Array.from(map.entries()).filter(([, v]) => Math.abs(v) > 0.0001)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([code, value]) => money(value, code));
  if (!parts.length) return "—";
  return parts.join(" + ");
}

function renderRegister() {
  const body = $("#docs-body");
  const docs = state.docs.slice().sort((a, b) => {
    const da = `${a.issueDate || ""}`;
    const db = `${b.issueDate || ""}`;
    if (da !== db) return db.localeCompare(da);
    return String(b.savedAt || "").localeCompare(String(a.savedAt || ""));
  });

  body.innerHTML = docs.map((doc) => {
    const totals = computeTotals(doc);
    const status = displayStatus(doc);
    const kind = kindOf(doc);
    return `<tr data-id="${esc(doc.id || doc.number)}">
      <td><button type="button" class="doc-link" data-act="open">${esc(doc.number || "—")}</button><span class="sub">${esc(kind.label)}</span></td>
      <td>${esc((doc.to && doc.to.name) || "—")}<span class="sub">${esc(doc.project || doc.po || "")}</span></td>
      <td>${formatISODate(doc.issueDate, "short")}</td>
      <td>${formatISODate(doc.dueDate, "short")}</td>
      <td class="num">${money(totals.total, totals.currency)}</td>
      <td>${statusTag(status)}</td>
      <td>
        <div class="row-actions">
          <button type="button" data-act="open">Open</button>
          <button type="button" data-act="duplicate">Duplicate</button>
          <button type="button" data-act="delete" class="danger">Delete</button>
        </div>
      </td>
    </tr>`;
  }).join("");

  $("#docs-empty").hidden = docs.length > 0;
  $("#docs-table").hidden = docs.length === 0;

  const live = docs.filter((doc) => doc.type !== "quote" && !["void", "draft"].includes(displayStatus(doc)));
  const outstanding = live.filter((doc) => displayStatus(doc) !== "paid")
    .map((doc) => ({ amount: computeTotals(doc).balance, currency: doc.currency }));
  const overdue = live.filter((doc) => displayStatus(doc) === "overdue")
    .map((doc) => ({ amount: computeTotals(doc).balance, currency: doc.currency }));
  const paid = state.docs.filter((doc) => displayStatus(doc) === "paid")
    .map((doc) => ({ amount: computeTotals(doc).paid || computeTotals(doc).total, currency: doc.currency }));

  $("#stat-outstanding").textContent = groupSum(outstanding);
  $("#stat-overdue").textContent = groupSum(overdue);
  $("#stat-paid").textContent = groupSum(paid);

  const currencies = new Set(state.docs.map((doc) => doc.currency));
  $("#multi-currency-note").hidden = currencies.size <= 1;
  $("#csv-export").disabled = docs.length === 0;
  $("#json-export").disabled = docs.length === 0 && state.clients.length === 0;
}

function saveToRegister() {
  const doc = clone(state.doc);
  if (!String(doc.number || "").trim()) doc.number = nextNumber(state.docs, doc.type, doc.issueDate);
  const existing = state.docs.findIndex((d) => d.number === doc.number && d.type === doc.type);
  if (existing >= 0 && !window.confirm(`${doc.number} is already saved. Replace that copy with what is on screen?`)) return;
  doc.savedAt = new Date().toISOString();
  if (existing >= 0) {
    doc.id = state.docs[existing].id || `doc-${Date.now()}`;
    state.docs[existing] = doc;
  } else {
    doc.id = doc.id || `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    state.docs.unshift(doc);
  }
  state.doc.id = doc.id;
  write(K.docs, state.docs);
  write(K.draft, { doc: state.doc, savedAt: new Date().toISOString() });
  renderRegister();
  renderIssues();
  toast(`${doc.number} saved to the register.`);
}

function openSaved(id) {
  const doc = state.docs.find((d) => String(d.id) === String(id) || d.number === String(id));
  if (!doc) return;
  state.doc = clone(doc);
  state.example = false;
  $("#example-notice").hidden = true;
  fillForm();
  $("#workspace").scrollIntoView({ behavior: "smooth", block: "start" });
  toast(`${doc.number} loaded.`);
}

function duplicateSaved(id) {
  const doc = state.docs.find((d) => String(d.id) === String(id) || d.number === String(id));
  if (!doc) return;
  const copy = clone(doc);
  copy.id = "";
  copy.type = doc.type;
  copy.issueDate = todayISO();
  copy.dueDate = addDays(copy.issueDate, 30);
  copy.status = "draft";
  copy.number = nextNumber(state.docs, copy.type, copy.issueDate);
  copy.savedAt = "";
  state.doc = copy;
  state.example = false;
  $("#example-notice").hidden = true;
  fillForm();
  $("#workspace").scrollIntoView({ behavior: "smooth", block: "start" });
  toast(`Duplicated as ${copy.number} — not saved yet.`);
}

function deleteSaved(id) {
  const index = state.docs.findIndex((d) => String(d.id) === String(id) || d.number === String(id));
  if (index < 0) return;
  const doc = state.docs[index];
  if (!window.confirm(`Delete ${doc.number} from the register? This cannot be undone.`)) return;
  state.docs.splice(index, 1);
  write(K.docs, state.docs);
  renderRegister();
  renderIssues();
  toast(`${doc.number} deleted.`);
}

/* ------------------------------------------------------------------ new */

function newDocument(blank = false) {
  if (!window.confirm("Start a new document? The current draft is replaced (anything saved stays in the register).")) return;
  state.doc = blank ? makeBlank() : makeExample();
  state.doc.number = nextNumber(state.docs, state.doc.type, state.doc.issueDate);
  state.example = !blank;
  $("#example-notice").hidden = true;
  fillForm();
  saveDraft();
  toast(blank ? "Blank document ready." : "Example loaded — change anything you like.");
}

/* ---------------------------------------------------------------- print */

function syncPrintRoot() {
  const root = $("#print-root");
  root.innerHTML = "";
  $$(".sheet", $("#pages")).forEach((sheet) => root.appendChild(sheet.cloneNode(true)));
}

function printDocument() {
  renderAll();
  syncPrintRoot();
  window.print();
}

/* ---------------------------------------------------------------- zoom */

function applyZoom() {
  const root = $("#pages");
  const fit = $("#stage-fit");
  const stage = $("#stage");
  if (!root || !stage || !fit) return;
  const available = Math.max(240, stage.clientWidth - 36);
  const factor = state.zoom === "fit"
    ? Math.max(0.26, Math.min(1, available / SHEET_W))
    : Math.max(0.2, Number(state.zoom) || 1);
  fit.style.transform = `scale(${factor})`;
  fit.style.width = `${SHEET_W * factor}px`;
  fit.style.height = `${root.offsetHeight * factor}px`;
}

/* -------------------------------------------------------------- exports */

function exportCSV() {
  if (!state.docs.length) { toast("Nothing saved to export yet.", true); return; }
  download(`ledger-register-${todayISO()}.csv`, "\uFEFF" + toCSV(state.docs), "text/csv;charset=utf-8");
  toast("CSV exported.");
}

function exportJSON() {
  const payload = {
    app: "ledger",
    version: 1,
    exportedAt: new Date().toISOString(),
    documents: state.docs,
    clients: state.clients
  };
  download(`ledger-backup-${todayISO()}.json`, JSON.stringify(payload, null, 2), "application/json");
  toast("Backup exported.");
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const docs = Array.isArray(data.documents) ? data.documents.filter((d) => d && d.number) : [];
      if (!docs.length) throw new Error("No documents in that file.");
      let added = 0;
      let updated = 0;
      docs.forEach((doc) => {
        const index = state.docs.findIndex((d) => d.number === doc.number && d.type === doc.type);
        if (index >= 0) { state.docs[index] = doc; updated += 1; }
        else { doc.id = doc.id || `doc-${Date.now()}-${Math.floor(Math.random() * 1000)}`; state.docs.push(doc); added += 1; }
      });
      if (Array.isArray(data.clients)) {
        data.clients.forEach((client) => {
          if (!client || !client.name) return;
          const index = state.clients.findIndex((c) => c.name.toLowerCase() === String(client.name).toLowerCase());
          if (index >= 0) state.clients[index] = client;
          else state.clients.push(client);
        });
        write(K.clients, state.clients);
      }
      write(K.docs, state.docs);
      renderRegister();
      renderClients();
      toast(`Restored ${added} new and ${updated} updated document${added + updated === 1 ? "" : "s"}.`);
    } catch (error) {
      toast(error.message || "That file could not be read.", true);
    }
  };
  reader.readAsText(file);
}

/* ---------------------------------------------------------------- events */

function wireEvents() {
  Object.entries(BIND).forEach(([id, path]) => {
    const input = document.getElementById(id);
    if (input) bindField(input, path);
  });

  $("#doc-currency").addEventListener("change", (event) => {
    state.doc.currency = event.target.value;
    renderItems();
    saveDraft();
    renderAll();
  });

  $("#doc-type").addEventListener("change", (event) => {
    const type = event.target.value;
    const oldPrefix = kindOf(state.doc).prefix;
    state.doc.type = type;
    const newPrefix = kindOf(state.doc).prefix;
    state.doc.number = String(state.doc.number || "").replace(new RegExp(`^${oldPrefix}-`), `${newPrefix}-`);
    updateKindLabels();
    saveDraft();
    renderAll();
  });

  $("#doc-template").addEventListener("change", (event) => {
    state.doc.template = event.target.value;
    saveDraft();
    renderAll();
  });

  $("#doc-status").addEventListener("change", (event) => {
    state.doc.status = event.target.value;
    saveDraft();
    renderIssues();
  });

  $("#doc-issue").addEventListener("change", () => {
    const preset = $("#due-preset");
    if (preset.dataset.auto === "1") {
      state.doc.dueDate = addDays(state.doc.issueDate, Number(preset.value));
      $("#doc-due").value = state.doc.dueDate;
    }
    saveDraft();
    renderAll();
  });

  $("#due-preset").addEventListener("change", (event) => {
    const preset = event.target;
    if (preset.value === "custom") {
      preset.dataset.auto = "0";
      return;
    }
    preset.dataset.auto = "1";
    state.doc.dueDate = addDays(state.doc.issueDate, Number(preset.value));
    $("#doc-due").value = state.doc.dueDate;
    saveDraft();
    renderAll();
  });

  $("#doc-due").addEventListener("change", () => {
    const preset = $("#due-preset");
    const auto = addDays(state.doc.issueDate, Number(preset.value === "custom" ? 0 : preset.value));
    if (preset.value !== "custom" && state.doc.dueDate !== auto) {
      preset.value = "custom";
      preset.dataset.auto = "0";
    }
  });

  $("#discount-mode").addEventListener("change", (event) => {
    state.doc.discount.mode = event.target.value;
    if (event.target.value === "none") {
      state.doc.discount.value = 0;
      $("#discount-value").value = 0;
    }
    saveDraft();
    renderAll();
  });

  $("#tax-inclusive").addEventListener("change", (event) => {
    state.doc.taxInclusive = event.target.checked;
    saveDraft();
    renderAll();
  });

  $$("#accent-swatches .swatch").forEach((swatch) => {
    swatch.addEventListener("click", () => {
      state.doc.accent = swatch.dataset.accent;
      $$("#accent-swatches .swatch").forEach((s) => s.classList.toggle("is-active", s === swatch));
      saveDraft();
      renderAll();
    });
  });

  $("#items-body").addEventListener("input", onItemInput);
  $("#items-body").addEventListener("click", (event) => {
    const button = event.target.closest("[data-drop]");
    if (button) removeItem(Number(button.dataset.drop));
  });
  $("#item-add").addEventListener("click", addItem);

  $("#number-next").addEventListener("click", () => {
    state.doc.number = nextNumber(state.docs, state.doc.type, state.doc.issueDate);
    $("#doc-number").value = state.doc.number;
    saveDraft();
    renderAll();
  });

  $("#biz-logo").addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const data = await readImage(file);
      state.logo = data;
      write(K.logo, data);
      renderLogo();
      renderAll();
      toast("Logo added — it stays in this browser.");
    } catch (error) {
      toast(error.message || "That image could not be used.", true);
    }
  });

  $("#logo-clear").addEventListener("click", () => {
    state.logo = "";
    write(K.logo, "");
    renderLogo();
    renderAll();
  });

  $("#client-select").addEventListener("change", (event) => {
    const name = event.target.value;
    $("#client-delete").hidden = !name;
    if (!name) return;
    const client = state.clients.find((c) => c.name === name);
    if (!client) return;
    state.doc.to = { name: client.name, contact: client.contact || "", email: client.email || "", address: client.address || "" };
    $("#to-name").value = state.doc.to.name;
    $("#to-contact").value = state.doc.to.contact;
    $("#to-email").value = state.doc.to.email;
    $("#to-address").value = state.doc.to.address;
    saveDraft();
    renderAll();
  });

  $("#client-save").addEventListener("click", saveClient);
  $("#client-delete").addEventListener("click", () => {
    const name = $("#client-select").value;
    if (!name || !window.confirm(`Remove “${name}” from your saved clients?`)) return;
    state.clients = state.clients.filter((c) => c.name !== name);
    write(K.clients, state.clients);
    renderClients();
    toast("Client removed.");
  });

  $("#btn-save").addEventListener("click", saveToRegister);
  $("#btn-print").addEventListener("click", printDocument);
  $("#btn-print-2").addEventListener("click", printDocument);
  $("#btn-new").addEventListener("click", () => newDocument(true));
  $("#btn-example").addEventListener("click", () => newDocument(false));
  $("#hero-example").addEventListener("click", () => {
    if (window.confirm("Replace the current draft with a filled example?")) newDocument(false);
    $("#workspace").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("#clear-example").addEventListener("click", () => {
    state.doc = makeBlank({ number: nextNumber(state.docs, "invoice", todayISO()) });
    state.example = false;
    $("#example-notice").hidden = true;
    fillForm();
    saveDraft();
    toast("Blank document ready.");
  });
  $("#dismiss-example").addEventListener("click", () => {
    $("#example-notice").hidden = true;
    state.example = false;
  });

  $("#docs-body").addEventListener("click", (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const id = button.closest("tr").dataset.id;
    const act = button.dataset.act;
    if (act === "open") openSaved(id);
    if (act === "duplicate") duplicateSaved(id);
    if (act === "delete") deleteSaved(id);
  });

  $("#csv-export").addEventListener("click", exportCSV);
  $("#json-export").addEventListener("click", exportJSON);
  $("#json-import-btn").addEventListener("click", () => $("#json-import").click());
  $("#json-import").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file) importJSON(file);
  });

  $("#zoom-select").addEventListener("change", (event) => {
    state.zoom = event.target.value;
    write(K.prefs, { zoom: state.zoom });
    applyZoom();
  });

  window.addEventListener("beforeprint", syncPrintRoot);
  window.addEventListener("afterprint", () => { $("#print-root").innerHTML = ""; });
  window.addEventListener("pagehide", () => {
    try { localStorage.setItem(K.draft, JSON.stringify({ doc: state.doc, savedAt: new Date().toISOString() })); } catch (_) { /* full */ }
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
  const config = window.LEDGER_CONFIG || {};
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
  populateCurrencies();
  $("#example-notice").hidden = !state.firstRun;
  $("#zoom-select").value = state.zoom;
  wireEvents();
  fillForm();
  renderRegister();
  applySiteConfig();
  window.LedgerApp = { state, renderAll, computeTotals, saveToRegister };
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
