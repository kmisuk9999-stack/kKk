/* ============================================================
   Scrub — UI
   ============================================================ */

import { readMetadata, describeBlocks } from "./exif.js";
import { processImage, supportedOutputs } from "./image.js";
import { formatBytes, percent, replaceExt, safeName, uniqueName } from "./format.js";
import { makeZip } from "./zip.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const MAX_FILES = 60;

const state = {
  items: [],
  opts: { format: "keep", quality: 0.82, maxDim: 0 },
  seq: 0,
  runToken: 0,
  supported: { jpeg: true, png: true, webp: true, avif: false },
};

/* ─────────── theme ─────────── */
(function initTheme() {
  const saved = localStorage.getItem("scrub-theme");
  if (saved === "light" || saved === "dark") {
    document.documentElement.dataset.theme = saved;
  } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    document.documentElement.dataset.theme = "dark";
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", document.documentElement.dataset.theme === "dark" ? "#0b0d0c" : "#f6f5f1");
})();

$("#theme-toggle")?.addEventListener("click", () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("scrub-theme", root.dataset.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", root.dataset.theme === "dark" ? "#0b0d0c" : "#f6f5f1");
});

window.addEventListener("scroll", () => {
  $(".nav")?.classList.toggle("is-stuck", window.scrollY > 8);
}, { passive: true });

$("#year").textContent = String(new Date().getFullYear());

/* ─────────── config (optional monetisation) ─────────── */
(async function loadConfig() {
  let cfg = {};
  try {
    const res = await fetch("./config.json", { cache: "no-store" });
    if (res.ok) cfg = await res.json();
  } catch (_) { /* opened from file:// or offline: defaults are fine */ }

  const support = cfg?.support?.url;
  if (typeof support === "string" && /^https:\/\//.test(support)) {
    const a = $("#support-link");
    if (a) {
      a.href = support;
      a.textContent = cfg.support.label || "Support this tool";
      a.hidden = false;
    }
  }

  const ads = cfg?.adsense;
  const slot = $("#ad-studio");
  if (ads?.client && ads?.slot && slot) {
    slot.hidden = false;
    slot.removeAttribute("aria-hidden");
    slot.innerHTML = `<ins class="adsbygoogle" style="display:block" data-ad-client="${ads.client}" data-ad-slot="${ads.slot}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(ads.client);
    s.crossOrigin = "anonymous";
    document.head.appendChild(s);
    s.onload = () => { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {} };
  }
})();

/* ─────────── output capability detection ─────────── */
(async function detectSupport() {
  state.supported = await supportedOutputs();
  const avif = $('#opt-format option[value="avif"]');
  if (avif && !state.supported.avif) {
    avif.disabled = true;
    avif.textContent = "AVIF — not in this browser";
  }
  if (!state.supported.webp) {
    const webp = $('#opt-format option[value="webp"]');
    if (webp) { webp.disabled = true; webp.textContent = "WebP — not in this browser"; }
  }
})();

/* ─────────── add files ─────────── */
const fileInput = $("#file-input");
const dropzone = $("#dropzone");
const workspace = $("#workspace");
const filelist = $("#filelist");

dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
});
fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = "";
});
$("#add-more")?.addEventListener("click", () => fileInput.click());

["dragenter", "dragover"].forEach((type) => {
  dropzone.addEventListener(type, (e) => {
    e.preventDefault();
    dropzone.classList.add("is-over");
  });
});
["dragleave", "drop"].forEach((type) => {
  dropzone.addEventListener(type, () => dropzone.classList.remove("is-over"));
});
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  addFiles(e.dataTransfer?.files);
});

/* Keep a stray drop from navigating away from the page. */
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

window.addEventListener("paste", (e) => {
  const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith("image/"));
  if (files.length) addFiles(files);
});

function isImage(file) {
  return /^image\//.test(file.type) || /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(file.name);
}

async function addFiles(list) {
  if (!list || !list.length) return;
  const incoming = Array.from(list).filter(isImage);
  if (!incoming.length) {
    flashSummary("Those files are not images. JPEG, PNG, WebP and AVIF work.");
    return;
  }

  const room = Math.max(0, MAX_FILES - state.items.length);
  if (room === 0) {
    flashSummary(`That is ${MAX_FILES} photos already — save or clear some first.`);
    return;
  }

  const slice = incoming.slice(0, room);
  const overflow = incoming.length - slice.length;

  for (const file of slice) {
    const item = {
      id: `f${++state.seq}`,
      file,
      name: file.name || "pasted-image.png",
      size: file.size,
      status: "queued",
      srcUrl: URL.createObjectURL(file),
      meta: null,
      out: null,
      error: null,
      detailsOpen: false,
    };
    state.items.push(item);
    filelist.appendChild(createRow(item));
  }

  workspace.hidden = false;
  updateSummary();
  if (overflow > 0) flashSummary(`Added ${slice.length}. ${overflow} more kept out of this pass (${MAX_FILES} at a time).`);
  requestAnimationFrame(() => workspace.scrollIntoView({ block: "nearest", behavior: "smooth" }));

  readMetaFor(slice);
  processAll();
}

async function readMetaFor(files) {
  for (const item of state.items) {
    if (item.meta || !files.includes(item.file)) continue;
    try {
      const head = item.file.slice(0, Math.min(item.size, 4 * 1024 * 1024));
      const bytes = new Uint8Array(await head.arrayBuffer());
      item.meta = readMetadata(bytes);
    } catch (err) {
      item.meta = null;
    }
    updateRow(item);
  }
  updateSummary();
}

/* ─────────── processing ─────────── */
async function processAll() {
  const token = ++state.runToken;
  const queue = state.items.slice();
  let cursor = 0;

  const workers = Array.from({ length: 2 }, async () => {
    while (cursor < queue.length) {
      const item = queue[cursor++];
      if (token !== state.runToken) return;
      await processOne(item, token);
    }
  });
  await Promise.all(workers);
  if (token !== state.runToken) return;
  updateSummary();
  const done = state.items.filter((i) => i.status === "done");
  const allClean = done.length > 0 && done.every((i) => i.out?.verified);
  $("#all-clean").hidden = !allClean;
}

async function processOne(item, token) {
  if (item.out?.url) URL.revokeObjectURL(item.out.url);
  item.out = null;
  item.error = null;
  item.status = "working";
  updateRow(item);
  updateSummary();

  try {
    if (/heic|heif/i.test(item.file.type)) {
      throw new Error("This browser cannot decode HEIC. Safari can, or export the photo as JPEG first.");
    }
    const out = await processImage(item.file, state.opts);
    if (token !== state.runToken) return;

    const bytes = new Uint8Array(await out.blob.arrayBuffer());
    const check = readMetadata(bytes);
    item.out = {
      blob: out.blob,
      bytes,
      ext: out.ext,
      mime: out.mime,
      width: out.width,
      height: out.height,
      resized: out.resized,
      url: URL.createObjectURL(out.blob),
      verified: check.blocks.length === 0,
      leftover: check.blocks,
    };
    item.status = "done";
  } catch (err) {
    if (token !== state.runToken) return;
    item.status = "error";
    item.error = err?.message || "Could not process this file.";
  }
  updateRow(item);
  updateSummary();
}

/* ─────────── row rendering ─────────── */
const ICON_DL = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 4v10m0 0 3.5-3.5M12 14l-3.5-3.5M5 19h14"/></svg>`;

function createRow(item) {
  const li = document.createElement("li");
  li.className = "file";
  li.dataset.id = item.id;

  li.innerHTML = `
    <div class="thumb"><img alt="" loading="lazy" decoding="async" /></div>
    <div class="file-main">
      <div class="file-top"><span class="fname"></span><span class="fsize"></span></div>
      <div class="file-sub"></div>
      <details>
        <summary>What it carries</summary>
        <div class="meta-body"></div>
      </details>
    </div>
    <div class="file-actions">
      <a class="save-link" aria-disabled="true">${ICON_DL} Save</a>
      <button class="remove-btn" type="button" aria-label="Remove this photo">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>`;

  li.querySelector(".fname").textContent = item.name;
  li.querySelector(".remove-btn").addEventListener("click", () => removeItem(item));
  li.querySelector("details").addEventListener("toggle", (e) => {
    item.detailsOpen = e.target.open;
  });
  if (item.detailsOpen) li.querySelector("details").open = true;

  item.el = li;
  updateRow(item);
  return li;
}

function thumbUrl(item) {
  return item.out?.verified ? item.out.url : item.srcUrl;
}

function updateRow(item) {
  const li = item.el;
  if (!li) return;

  const img = li.querySelector(".thumb img");
  const thumb = li.querySelector(".thumb");
  if (img.getAttribute("src") !== thumbUrl(item)) img.src = thumbUrl(item);
  img.alt = item.name;
  thumb.classList.toggle("is-busy", item.status === "queued" || item.status === "working");

  const fsize = li.querySelector(".fsize");
  if (item.out) {
    const pct = percent(item.size - item.out.blob.size, item.size);
    fsize.innerHTML = `<s>${formatBytes(item.size)}</s> → <b>${formatBytes(item.out.blob.size)}</b>`;
    void pct;
  } else {
    fsize.textContent = formatBytes(item.size);
  }

  // chips
  const sub = li.querySelector(".file-sub");
  const chips = [];
  const meta = item.meta;

  if (item.status === "error") {
    chips.push(`<span class="chip err">${escapeHtml(item.error)}</span>`);
  } else {
    if (meta?.gps) chips.push(`<span class="chip gps">GPS ${item.status === "done" ? "removed" : "found"}</span>`);
    else if (meta?.hasMetadata) chips.push(`<span class="chip gps">metadata ${item.status === "done" ? "removed" : "found"}</span>`);
    else if (meta?.clean) chips.push(`<span class="chip neutral">already clean</span>`);

    if (item.status === "done" && item.out) {
      const saved = percent(item.size - item.out.blob.size, item.size);
      if (saved > 0) chips.push(`<span class="chip good">−${saved}%</span>`);
      else if (saved < 0) chips.push(`<span class="chip neutral">+${Math.abs(saved)}%</span>`);
      chips.push(`<span class="chip neutral">${item.out.width}×${item.out.height}</span>`);
      if (item.out.verified) chips.push(`<span class="chip good">re-scan clean ✓</span>`);
      else chips.push(`<span class="chip err">metadata survived</span>`);
    } else if (item.status === "working") {
      chips.push(`<span class="chip neutral">working…</span>`);
    } else {
      chips.push(`<span class="chip neutral">queued</span>`);
    }
  }
  sub.innerHTML = chips.join("");

  // save link
  const save = li.querySelector(".save-link");
  if (item.status === "done" && item.out) {
    save.href = item.out.url;
    save.download = cleanName(item);
    save.setAttribute("aria-disabled", "false");
  } else {
    save.removeAttribute("href");
    save.setAttribute("aria-disabled", "true");
  }

  // metadata details
  const body = li.querySelector(".meta-body");
  if (body.dataset.for !== `${item.status}:${meta ? "m" : "x"}`) {
    body.dataset.for = `${item.status}:${meta ? "m" : "x"}`;
    body.replaceChildren(...metaNodes(item));
  }
}

function metaNodes(item) {
  const nodes = [];
  const meta = item.meta;

  if (!meta) {
    const p = document.createElement("p");
    p.className = "metadata-note";
    p.textContent = "Metadata could not be read from this file, but the image is still re-encoded from pixels — nothing can carry over.";
    nodes.push(p);
    return nodes;
  }

  if (meta.tags?.length) {
    const dl = document.createElement("dl");
    dl.className = "meta-table";
    for (const tag of meta.tags) {
      const dt = document.createElement("dt");
      dt.textContent = tag.name;
      const dd = document.createElement("dd");
      dd.textContent = String(tag.value);
      dl.append(dt, dd);
    }
    nodes.push(dl);
  }

  const labels = describeBlocks(meta);
  if (labels.length) {
    const p = document.createElement("p");
    p.className = "metadata-note";
    p.textContent = `Blocks found: ${labels.join(" · ")}`;
    nodes.push(p);
  } else {
    const p = document.createElement("p");
    p.className = "metadata-note";
    p.textContent = "No metadata blocks in the original file.";
    nodes.push(p);
  }

  if (item.out) {
    const p = document.createElement("p");
    p.className = "metadata-note";
    p.style.color = item.out.verified ? "var(--good)" : "var(--bad)";
    p.textContent = item.out.verified
      ? `Output re-scanned: 0 metadata blocks · ${item.out.width}×${item.out.height} · ${item.out.ext.toUpperCase()}`
      : `Output re-scan found ${item.out.leftover.map((b) => b.label).join(", ")}`;
    nodes.push(p);
  }
  return nodes;
}

function cleanName(item) {
  return safeName(replaceExt(item.name, item.out.ext));
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function removeItem(item) {
  URL.revokeObjectURL(item.srcUrl);
  if (item.out?.url) URL.revokeObjectURL(item.out.url);
  item.el?.remove();
  state.items = state.items.filter((i) => i !== item);
  if (!state.items.length) resetStudio();
  else { updateSummary(); processAll(); }
}

function resetStudio() {
  state.items = [];
  workspace.hidden = true;
  filelist.replaceChildren();
  $("#all-clean").hidden = true;
  $("#stat-before").textContent = "—";
  $("#stat-after").textContent = "—";
  $("#stat-saved").textContent = "—";
  const clean = $("#stat-clean");
  clean.textContent = "—";
  clean.classList.add("is-idle");
}

/* ─────────── summary ─────────── */
let flashTimer = null;
function flashSummary(text) {
  const summary = $("#summary");
  if (!summary) return;
  summary.textContent = text;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(updateSummary, 4200);
}

function updateSummary() {
  const items = state.items;
  if (!items.length) return;
  const done = items.filter((i) => i.status === "done" && i.out);
  const before = items.reduce((n, i) => n + i.size, 0);
  const after = done.reduce((n, i) => n + i.out.blob.size, 0);
  const saved = done.length ? percent(before - after, before) : 0;
  const working = items.filter((i) => i.status === "working" || i.status === "queued").length;
  const clean = done.filter((i) => i.out.verified).length;

  const summary = $("#summary");
  if (working) {
    summary.innerHTML = `<b>${done.length}</b> of ${items.length} ready${done.length ? ` · ${formatBytes(after)} so far` : ""}…`;
  } else {
    summary.innerHTML = `<b>${items.length}</b> ${items.length === 1 ? "photo" : "photos"} · ${formatBytes(before)} → <b>${formatBytes(after)}</b>${saved > 0 ? ` · <b>−${saved}%</b>` : ""}`;
  }

  $("#stat-before").textContent = formatBytes(before);
  $("#stat-after").textContent = done.length ? formatBytes(after) : "—";
  $("#stat-saved").textContent = done.length ? `${saved > 0 ? "−" : "+"}${Math.abs(saved)}%` : "—";
  const cleanEl = $("#stat-clean");
  cleanEl.classList.toggle("is-idle", !done.length);
  cleanEl.textContent = done.length
    ? `${clean}/${done.length} verified clean`
    : "Processing…";

  $("#download-all").disabled = !done.length;
  $("#all-clean").hidden = !(done.length && clean === done.length);
}

/* ─────────── settings ─────────── */
const fmtSel = $("#opt-format");
const qRange = $("#opt-quality");
const qOut = $("#opt-quality-val");
const qField = $("#quality-field");
const sizeSel = $("#opt-size");

function syncQualityField() {
  const format = fmtSel.value;
  const supportsQuality = format !== "png";
  qRange.disabled = !supportsQuality;
  qField.style.opacity = supportsQuality ? "1" : ".45";
}

fmtSel.addEventListener("change", () => {
  state.opts.format = fmtSel.value;
  syncQualityField();
  processAll();
});
qRange.addEventListener("input", () => {
  state.opts.quality = Number(qRange.value) / 100;
  qOut.textContent = qRange.value;
});
qRange.addEventListener("change", () => processAll());
sizeSel.addEventListener("change", () => {
  state.opts.maxDim = Number(sizeSel.value);
  processAll();
});
syncQualityField();

/* ─────────── clear / zip ─────────── */
$("#clear-all").addEventListener("click", () => {
  for (const item of state.items) {
    URL.revokeObjectURL(item.srcUrl);
    if (item.out?.url) URL.revokeObjectURL(item.out.url);
  }
  resetStudio();
});

$("#download-all").addEventListener("click", async () => {
  const done = state.items.filter((i) => i.status === "done" && i.out);
  if (!done.length) return;
  const btn = $("#download-all");
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = "Packing…";
  try {
    const taken = new Set();
    const entries = done.map((item) => ({
      name: uniqueName(cleanName(item), taken),
      data: item.out.bytes,
    }));
    const zip = makeZip(entries);
    const url = URL.createObjectURL(zip);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scrub-${new Date().toISOString().slice(0, 10)}-${entries.length}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (err) {
    flashSummary(`Could not build the ZIP: ${err.message}`);
  } finally {
    btn.innerHTML = original;
    btn.disabled = false;
  }
});
