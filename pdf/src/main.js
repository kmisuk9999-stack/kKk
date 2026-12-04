/* ==========================================================================
   Quire — page wiring
   ========================================================================== */

import {
  inspectPdf, mergePdfs, organizePdf, splitPdf, imagesToPdf, prepareImage,
  parseRanges, groupsEvery, groupsSingle, baseName, formatBytes, PdfError,
} from './pdfops.js';
import { renderThumbnails } from './thumbs.js';
import { makeZip } from './zip.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

/* ------------------------------------------------------------------ chrome */

const THEME_KEY = 'quire-theme';
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch (_) { /* private mode */ }
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#121417' : '#f2f1ec');
}
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (_) { /* ignore */ }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved || (prefersDark ? 'dark' : 'light'));
})();
$('#theme-toggle').addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});

const toastEl = $('#toast');
let toastTimer = 0;
function toast(message, ms = 3200) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

const busyEl = $('#busy');
const busyTitle = $('#busy-title');
const busySub = $('#busy-sub');
function setBusy(on, title = 'Working…', sub = 'This happens on your device; keep the tab open.') {
  busyEl.hidden = !on;
  busyTitle.textContent = title;
  busySub.textContent = sub;
}

/* download handling: keep one object URL per anchor, revoke the previous */
function offer(anchor, data, name, mime = 'application/pdf') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  if (anchor.dataset.url) URL.revokeObjectURL(anchor.dataset.url);
  const url = URL.createObjectURL(blob);
  anchor.dataset.url = url;
  anchor.href = url;
  anchor.download = name;
  return { size: blob.size, url };
}

/* ------------------------------------------------------------------ tools */

const railButtons = $$('.rail-btn');
const panels = $$('.panel');

function activateTool(tool) {
  railButtons.forEach((btn) => {
    const on = btn.dataset.tool === tool;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', String(on));
    btn.tabIndex = on ? 0 : -1;
  });
  panels.forEach((panel) => {
    const on = panel.id === `panel-${tool}`;
    panel.hidden = !on;
    panel.classList.toggle('is-active', on);
  });
  if (location.hash !== `#${tool}` && tool !== 'merge') history.replaceState(null, '', `#${tool}`);
}

railButtons.forEach((btn) => {
  btn.addEventListener('click', () => activateTool(btn.dataset.tool));
  btn.addEventListener('keydown', (event) => {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const i = railButtons.indexOf(btn);
    let next = i;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (i + 1) % railButtons.length;
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (i - 1 + railButtons.length) % railButtons.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = railButtons.length - 1;
    railButtons[next].focus();
    activateTool(railButtons[next].dataset.tool);
  });
});
$$('[data-jump]').forEach((link) => {
  link.addEventListener('click', () => {
    activateTool(link.dataset.jump);
    document.getElementById('workshop').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
});

function wireDrop(zone, input, onFiles) {
  zone.addEventListener('click', (event) => {
    if (event.target.closest('a')) return; // let inline links through
    input.click();
  });
  zone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); }
  });
  input.addEventListener('change', () => {
    const files = Array.from(input.files || []);
    input.value = '';
    if (files.length) onFiles(files);
  });
  ['dragenter', 'dragover'].forEach((type) => zone.addEventListener(type, (event) => {
    event.preventDefault();
    zone.classList.add('is-over');
  }));
  ['dragleave', 'dragend'].forEach((type) => zone.addEventListener(type, () => zone.classList.remove('is-over')));
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    zone.classList.remove('is-over');
    const files = Array.from(event.dataTransfer?.files || []);
    if (files.length) onFiles(files);
  });
}
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  if (!e.target.closest('.drop')) e.preventDefault();
});

const ICON = {
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.4-5.3M19 4.5V9h-4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};

function iconButton(label, svg, onClick, extraClass = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `mini-btn ${extraClass}`.trim();
  btn.setAttribute('aria-label', label);
  btn.title = label;
  btn.innerHTML = svg;
  btn.addEventListener('click', onClick);
  return btn;
}

/* ------------------------------------------------------------------ MERGE */

const merge = { items: [] };
const mergeList = $('#merge-list');
const mergeRun = $('#merge-run');
const mergeClear = $('#merge-clear');
const mergeCount = $('#merge-count');
const mergeResult = $('#merge-result');

function renderMerge() {
  mergeList.innerHTML = '';
  merge.items.forEach((item, i) => {
    const li = document.createElement('li');
    li.className = `filerow${item.error ? ' is-bad' : ''}`;

    const idx = document.createElement('span');
    idx.className = 'filerow__idx';
    idx.textContent = String(i + 1).padStart(2, '0');

    const main = document.createElement('div');
    main.className = 'filerow__main';
    const name = document.createElement('span');
    name.className = 'filerow__name';
    name.textContent = item.name;
    name.title = item.name;
    const meta = document.createElement('span');
    meta.className = 'filerow__meta';
    if (item.error) {
      const warn = document.createElement('span');
      warn.className = 'warn';
      warn.textContent = item.error;
      meta.append(warn);
    } else {
      meta.textContent = `${item.pageCount} ${item.pageCount === 1 ? 'page' : 'pages'} · ${formatBytes(item.size)}`;
    }
    main.append(name, meta);

    const tools = document.createElement('div');
    tools.className = 'filerow__tools';
    tools.append(
      iconButton('Move up', ICON.up, () => moveMerge(i, -1)),
      iconButton('Move down', ICON.down, () => moveMerge(i, 1)),
      iconButton('Remove', ICON.close, () => { merge.items.splice(i, 1); renderMerge(); }, 'mini-btn--danger'),
    );
    tools.firstChild.disabled = i === 0;
    tools.children[1].disabled = i === merge.items.length - 1;

    li.append(idx, main, tools);
    mergeList.append(li);
  });

  const good = merge.items.filter((item) => !item.error);
  const pages = good.reduce((sum, item) => sum + item.pageCount, 0);
  mergeRun.disabled = good.length === 0;
  mergeClear.disabled = merge.items.length === 0;
  mergeCount.textContent = merge.items.length
    ? `${good.length} file${good.length === 1 ? '' : 's'} · ${pages} page${pages === 1 ? '' : 's'}`
    : '';
  if (merge.items.length) mergeResult.hidden = true;
}

function moveMerge(i, delta) {
  const j = i + delta;
  if (j < 0 || j >= merge.items.length) return;
  const [item] = merge.items.splice(i, 1);
  merge.items.splice(j, 0, item);
  renderMerge();
}

async function addMergeFiles(files) {
  const pdfs = files.filter((file) => /\.pdf$/i.test(file.name) || file.type === 'application/pdf');
  const skipped = files.length - pdfs.length;
  if (skipped) toast(`${skipped} file${skipped === 1 ? '' : 's'} ignored — only PDFs belong here.`);
  if (!pdfs.length) return;

  setBusy(true, 'Reading files…', 'Checking page counts on your device.');
  await nextFrame();
  for (const file of pdfs) {
    const item = { name: file.name, size: file.size, bytes: null, pageCount: 0, error: null };
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const info = await inspectPdf(bytes);
      item.bytes = bytes;
      item.pageCount = info.pageCount;
    } catch (err) {
      item.error = err instanceof PdfError ? err.message : 'Could not read this file.';
    }
    merge.items.push(item);
  }
  setBusy(false);
  renderMerge();
}

wireDrop($('#merge-drop'), $('#merge-input'), addMergeFiles);
mergeClear.addEventListener('click', () => { merge.items = []; renderMerge(); });
mergeRun.addEventListener('click', async () => {
  const good = merge.items.filter((item) => !item.error);
  if (!good.length) return;
  mergeResult.hidden = true;
  setBusy(true, 'Merging…', `Assembling ${good.length} document${good.length === 1 ? '' : 's'} in this tab.`);
  await nextFrame();
  try {
    const title = baseName(good[0].name);
    const { bytes, pageCount } = await mergePdfs(good, title);
    const name = `${title}-merged.pdf`;
    const { size } = offer($('#merge-download'), bytes, name);
    if (good.length < merge.items.length) toast('Encrypted files were left out of the merge.');
    $('#merge-out-name').textContent = name;
    $('#merge-out-meta').textContent = `${pageCount} pages · ${formatBytes(size)}`;
    mergeResult.hidden = false;
  } catch (err) {
    toast(err instanceof PdfError ? err.message : 'The merge failed. Try splitting the batch.');
  } finally {
    setBusy(false);
  }
});

/* --------------------------------------------------------------- ORGANIZE */

const org = {
  bytes: null, name: '', pageCount: 0, order: [], selected: new Set(), cache: new Map(), renderer: null, serial: 0,
};
const orgGrid = $('#organize-grid');
const orgBar = $('#organize-bar');
const orgRun = $('#organize-run');

function orgResetOrder() {
  org.order = Array.from({ length: org.pageCount }, (_, index) => ({ index, rotate: 0, id: `p${index}` }));
  org.selected.clear();
}

function rotatedCopy(source, angle) {
  if (!angle) return source;
  const rad = (angle * Math.PI) / 180;
  const swap = angle % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? source.height : source.width;
  canvas.height = swap ? source.width : source.height;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(rad);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

function paintOrgThumb(index) {
  const source = org.cache.get(index);
  if (!source) return;
  $$(`#organize-grid [data-page="${index}"]`).forEach((slot) => {
    if (slot.dataset.ready === '1' && slot.dataset.painted === String(slot.dataset.rotate)) return;
    const angle = Number(slot.dataset.rotate || 0);
    const view = rotatedCopy(source, angle);
    slot.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.width = view.width;
    canvas.height = view.height;
    canvas.getContext('2d').drawImage(view, 0, 0);
    slot.append(canvas);
    slot.dataset.ready = '1';
    slot.dataset.painted = String(angle);
  });
}

function renderOrgGrid() {
  orgGrid.innerHTML = '';
  org.order.forEach((entry, pos) => {
    const card = document.createElement('li');
    card.className = 'pagecard';
    card.dataset.pos = String(pos);
    card.dataset.index = String(entry.index);
    card.draggable = true;

    const pick = document.createElement('input');
    pick.type = 'checkbox';
    pick.className = 'pagecard__pick';
    pick.checked = org.selected.has(entry.id);
    pick.setAttribute('aria-label', `Select page ${entry.index + 1}`);
    pick.addEventListener('change', () => {
      if (pick.checked) org.selected.add(entry.id); else org.selected.delete(entry.id);
      card.classList.toggle('is-selected', pick.checked);
      syncOrgTools();
    });

    const thumb = document.createElement('div');
    thumb.className = 'pagecard__thumb';
    thumb.dataset.page = String(entry.index);
    thumb.dataset.rotate = String(entry.rotate);
    const spinner = document.createElement('span');
    spinner.className = 'spinner';
    thumb.append(spinner);
    if (org.cache.has(entry.index)) paintOrgThumb(entry.index);

    if (entry.rotate) {
      const badge = document.createElement('span');
      badge.className = 'pagecard__rotbadge';
      badge.textContent = `${entry.rotate}°`;
      thumb.append(badge);
    }

    const bar = document.createElement('div');
    bar.className = 'pagecard__bar';
    const num = document.createElement('span');
    num.className = 'pagecard__num';
    num.textContent = `p.${entry.index + 1}`;

    const tools = document.createElement('div');
    tools.className = 'pagecard__tools';
    tools.append(
      iconButton('Move left', ICON.left, () => moveOrg(pos, -1)),
      iconButton('Move right', ICON.right, () => moveOrg(pos, 1)),
      iconButton('Rotate 90°', ICON.rotate, () => { entry.rotate = (entry.rotate + 90) % 360; renderOrgGrid(); }),
      iconButton('Remove page', ICON.close, () => { org.order.splice(pos, 1); renderOrgGrid(); }, 'mini-btn--danger'),
    );
    tools.children[0].disabled = pos === 0;
    tools.children[1].disabled = pos === org.order.length - 1;

    bar.append(num, tools);
    card.append(pick, thumb, bar);

    card.addEventListener('dragstart', (event) => {
      card.classList.add('is-dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(pos));
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('is-dragging');
      $$('.pagecard', orgGrid).forEach((c) => c.classList.remove('is-drop-target'));
    });
    card.addEventListener('dragover', (event) => {
      event.preventDefault();
      card.classList.add('is-drop-target');
    });
    card.addEventListener('dragleave', () => card.classList.remove('is-drop-target'));
    card.addEventListener('drop', (event) => {
      event.preventDefault();
      card.classList.remove('is-drop-target');
      const from = Number(event.dataTransfer.getData('text/plain'));
      if (Number.isInteger(from)) moveOrg(from, pos - from);
    });

    orgGrid.append(card);
  });

  $('#organize-name').textContent = org.name || '—';
  $('#organize-meta').textContent = org.pageCount
    ? `${org.pageCount} pages · kept ${org.order.length} · ${formatBytes(org.bytes.length)}`
    : '—';
  orgRun.disabled = !org.bytes || org.order.length === 0;
  $('#organize-count').textContent = org.bytes
    ? `${org.order.length} of ${org.pageCount} pages`
    : '';
  syncOrgTools();
}

function syncOrgTools() {
  const n = org.selected.size;
  $('#organize-rotate').disabled = n === 0;
  $('#organize-delete').disabled = n === 0;
  $('#organize-selectall').disabled = !org.bytes;
  $('#organize-selectall').textContent = n === org.order.length && n > 0 ? 'Clear selection' : 'Select all';
}

function moveOrg(from, delta) {
  if (!delta) return;
  const to = Math.max(0, Math.min(org.order.length - 1, from + delta));
  if (to === from) return;
  const [entry] = org.order.splice(from, 1);
  org.order.splice(to, 0, entry);
  renderOrgGrid();
}

async function loadOrganize(file) {
  if (!file) return;
  setBusy(true, 'Opening the document…', 'Reading pages and preparing thumbnails.');
  await nextFrame();
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = await inspectPdf(bytes);
    if (org.renderer) org.renderer.cancel();
    org.bytes = bytes;
    org.name = file.name;
    org.pageCount = info.pageCount;
    org.cache.clear();
    orgResetOrder();
    orgBar.hidden = false;
    $('#organize-empty').hidden = true;
    $('#organize-result').hidden = true;
    renderOrgGrid();
    setBusy(false);
    org.renderer = renderThumbnails(bytes, {
      pageCount: org.pageCount,
      targetWidth: 220,
      onPage: (index, canvas) => { org.cache.set(index, canvas); paintOrgThumb(index); },
    });
    await org.renderer.done.catch(() => { /* thumbnail failure is not fatal */ });
  } catch (err) {
    setBusy(false);
    toast(err instanceof PdfError ? err.message : 'Could not open that PDF.');
  }
}

wireDrop($('#organize-drop'), $('#organize-input'), (files) => loadOrganize(files[0]));

$('#organize-selectall').addEventListener('click', () => {
  if (org.selected.size === org.order.length) org.selected.clear();
  else org.order.forEach((entry) => org.selected.add(entry.id));
  renderOrgGrid();
});
$('#organize-rotate').addEventListener('click', () => {
  org.order.forEach((entry) => {
    if (org.selected.has(entry.id)) entry.rotate = (entry.rotate + 90) % 360;
  });
  renderOrgGrid();
});
$('#organize-delete').addEventListener('click', () => {
  org.order = org.order.filter((entry) => !org.selected.has(entry.id));
  org.selected.clear();
  renderOrgGrid();
});
$('#organize-reset').addEventListener('click', () => {
  orgResetOrder();
  renderOrgGrid();
});
orgRun.addEventListener('click', async () => {
  if (!org.bytes || !org.order.length) return;
  $('#organize-result').hidden = true;
  setBusy(true, 'Rebuilding the PDF…', `Writing ${org.order.length} pages in the new order.`);
  await nextFrame();
  try {
    const title = baseName(org.name);
    const { bytes, pageCount } = await organizePdf(org.bytes, org.order, title);
    const name = `${title}-reordered.pdf`;
    const { size } = offer($('#organize-download'), bytes, name);
    $('#organize-out-name').textContent = name;
    $('#organize-out-meta').textContent = `${pageCount} pages · ${formatBytes(size)}`;
    $('#organize-result').hidden = false;
  } catch (err) {
    toast(err instanceof PdfError ? err.message : 'Could not save the reordered PDF.');
  } finally {
    setBusy(false);
  }
});

/* ------------------------------------------------------------------ SPLIT */

const split = { bytes: null, name: '', pageCount: 0, groups: [], errors: [] };
const splitBody = $('#split-body');
const splitPreview = $('#split-preview');
const splitRun = $('#split-run');

function splitBase() { return baseName(split.name); }

function splitMode() {
  return ($('input[name="split-mode"]:checked') || {}).value || 'ranges';
}

function splitPlan() {
  const mode = splitMode();
  if (mode === 'ranges') return parseRanges($('#split-ranges').value, split.pageCount, splitBase());
  if (mode === 'every') return { groups: groupsEvery(split.pageCount, $('#split-size').value, splitBase()), errors: [] };
  return { groups: groupsSingle(split.pageCount, splitBase()), errors: [] };
}

function renderSplitPreview() {
  if (!split.bytes) return;
  const { groups, errors } = splitPlan();
  split.groups = groups;
  split.errors = errors;

  $('#split-range-row').hidden = splitMode() !== 'ranges';
  $('#split-every-row').hidden = splitMode() !== 'every';

  splitPreview.innerHTML = '';
  const shown = groups.slice(0, 8);
  shown.forEach((group) => {
    const row = document.createElement('div');
    row.className = 'part';
    const name = document.createElement('span');
    name.className = 'part__name';
    name.textContent = group.fileName;
    const pages = document.createElement('span');
    pages.className = 'part__pages';
    pages.textContent = `${group.label} · ${group.pages.length} page${group.pages.length === 1 ? '' : 's'}`;
    row.append(name, pages);
    splitPreview.append(row);
  });
  if (groups.length > shown.length) {
    const more = document.createElement('p');
    more.className = 'empty-note';
    more.textContent = `and ${groups.length - shown.length} more part${groups.length - shown.length === 1 ? '' : 's'}`;
    splitPreview.append(more);
  }
  errors.forEach((message) => {
    const row = document.createElement('div');
    row.className = 'part part--error';
    row.textContent = message;
    splitPreview.append(row);
  });

  const totalPages = groups.reduce((sum, group) => sum + group.pages.length, 0);
  $('#split-count').textContent = groups.length
    ? `${groups.length} file${groups.length === 1 ? '' : 's'} · ${totalPages} page${totalPages === 1 ? '' : 's'}`
    : '';
  splitRun.disabled = !groups.length || errors.length > 0;
  splitRun.textContent = groups.length > 1 ? 'Split & download ZIP' : 'Split & download';
}

async function loadSplit(file) {
  if (!file) return;
  setBusy(true, 'Opening the document…', 'Counting pages.');
  await nextFrame();
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = await inspectPdf(bytes);
    split.bytes = bytes;
    split.name = file.name;
    split.pageCount = info.pageCount;
    splitBody.hidden = false;
    $('#split-result').hidden = true;
    $('#split-name').textContent = file.name;
    $('#split-meta').textContent = `${info.pageCount} pages · ${formatBytes(bytes.length)}`;
    $('#split-ranges').value = info.pageCount > 3 ? `1-3` : `1-${info.pageCount}`;
    $('#split-ranges').max = String(info.pageCount);
    renderSplitPreview();
  } catch (err) {
    toast(err instanceof PdfError ? err.message : 'Could not open that PDF.');
  } finally {
    setBusy(false);
  }
}

wireDrop($('#split-drop'), $('#split-input'), (files) => loadSplit(files[0]));
$$('input[name="split-mode"]').forEach((radio) => radio.addEventListener('change', renderSplitPreview));
$('#split-ranges').addEventListener('input', renderSplitPreview);
$('#split-size').addEventListener('input', renderSplitPreview);

splitRun.addEventListener('click', async () => {
  if (!split.bytes || !split.groups.length) return;
  const groups = split.groups;
  $('#split-result').hidden = true;
  setBusy(true, groups.length > 1 ? 'Splitting into parts…' : 'Splitting…', 'Each part is written on your device.');
  await nextFrame();
  try {
    const files = await splitPdf(split.bytes, groups, splitBase());
    let bytes;
    let name;
    let mime = 'application/pdf';
    if (files.length === 1) {
      bytes = files[0].bytes;
      name = files[0].name;
    } else {
      bytes = makeZip(files.map((file) => ({ name: file.name, data: file.bytes })));
      name = `${splitBase()}-split.zip`;
      mime = 'application/zip';
    }
    const { size } = offer($('#split-download'), bytes, name, mime);
    $('#split-out-name').textContent = name;
    $('#split-out-meta').textContent = files.length > 1
      ? `${files.length} PDFs · ${formatBytes(size)}`
      : `${files[0].label} · ${formatBytes(size)}`;
    $('#split-result').hidden = false;
  } catch (err) {
    toast(err instanceof PdfError ? err.message : 'The split failed.');
  } finally {
    setBusy(false);
  }
});

/* ----------------------------------------------------------------- IMAGES */

const images = { items: [] };
const imagesList = $('#images-list');
const imagesRun = $('#images-run');
const imagesClear = $('#images-clear');

function renderImages() {
  imagesList.innerHTML = '';
  images.items.forEach((item, i) => {
    const li = document.createElement('li');
    li.className = 'filerow';

    const thumb = document.createElement('img');
    thumb.className = 'filerow__thumb';
    thumb.src = item.url;
    thumb.alt = '';

    const main = document.createElement('div');
    main.className = 'filerow__main';
    const name = document.createElement('span');
    name.className = 'filerow__name';
    name.textContent = item.name;
    name.title = item.name;
    const meta = document.createElement('span');
    meta.className = 'filerow__meta';
    meta.textContent = item.width && item.height
      ? `${item.width} × ${item.height} px · ${formatBytes(item.size)}`
      : formatBytes(item.size);
    main.append(name, meta);

    const tools = document.createElement('div');
    tools.className = 'filerow__tools';
    tools.append(
      iconButton('Move up', ICON.up, () => moveImage(i, -1)),
      iconButton('Move down', ICON.down, () => moveImage(i, 1)),
      iconButton('Remove', ICON.close, () => { URL.revokeObjectURL(item.url); images.items.splice(i, 1); renderImages(); }, 'mini-btn--danger'),
    );
    tools.firstChild.disabled = i === 0;
    tools.children[1].disabled = i === images.items.length - 1;

    li.append(thumb, main, tools);
    imagesList.append(li);
  });

  imagesRun.disabled = images.items.length === 0;
  imagesClear.disabled = images.items.length === 0;
  $('#images-count').textContent = images.items.length
    ? `${images.items.length} image${images.items.length === 1 ? '' : 's'}`
    : '';
  if (images.items.length) $('#images-result').hidden = true;
}

function moveImage(i, delta) {
  const j = i + delta;
  if (j < 0 || j >= images.items.length) return;
  const [item] = images.items.splice(i, 1);
  images.items.splice(j, 0, item);
  renderImages();
}

async function addImages(files) {
  const picked = files.filter((file) => file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i.test(file.name));
  if (!picked.length) { toast('Those files do not look like images.'); return; }
  for (const file of picked) {
    const url = URL.createObjectURL(file);
    const item = { file, url, name: file.name, size: file.size, width: 0, height: 0 };
    images.items.push(item);
    const probe = new Image();
    probe.onload = () => {
      item.width = probe.naturalWidth;
      item.height = probe.naturalHeight;
      renderImages();
    };
    probe.src = url;
  }
  renderImages();
}

wireDrop($('#images-drop'), $('#images-input'), addImages);
imagesClear.addEventListener('click', () => {
  images.items.forEach((item) => URL.revokeObjectURL(item.url));
  images.items = [];
  renderImages();
});

imagesRun.addEventListener('click', async () => {
  if (!images.items.length) return;
  const quality = Number($('#images-quality').value) || 0.92;
  const options = {
    page: $('#images-page').value,
    orientation: $('#images-orient').value,
    margin: Number($('#images-margin').value) || 0,
    quality,
  };
  $('#images-result').hidden = true;
  setBusy(true, 'Building the PDF…', `${images.items.length} image${images.items.length === 1 ? '' : 's'}, one page each.`);
  await nextFrame();
  const failures = [];
  try {
    const prepared = [];
    for (const item of images.items) {
      try {
        prepared.push({ name: item.name, prepared: await prepareImage(item.file, quality) });
      } catch (err) {
        failures.push(`${item.name}: ${err.message}`);
      }
    }
    if (!prepared.length) throw new PdfError(failures[0] || 'No image could be read.');
    const { bytes, pageCount } = await imagesToPdf(prepared, options, 'Images');
    const name = `images-to-pdf-${new Date().toISOString().slice(0, 10)}.pdf`;
    const { size } = offer($('#images-download'), bytes, name);
    $('#images-out-name').textContent = name;
    $('#images-out-meta').textContent = `${pageCount} pages · ${formatBytes(size)}`;
    $('#images-result').hidden = false;
    if (failures.length) toast(`${failures.length} image${failures.length === 1 ? '' : 's'} skipped: ${failures[0]}`);
  } catch (err) {
    toast(err instanceof PdfError ? err.message : 'Could not build the PDF.');
  } finally {
    setBusy(false);
  }
});

/* ----------------------------------------------------------- configuration */

(function applySiteConfig() {
  const config = window.QUIRE_CONFIG || {};
  const ads = config.adsense || {};
  const configured = Boolean(ads.client && ads.slot);

  $$('.ad-slot').forEach((slot) => {
    if (!configured) { slot.remove(); return; }
    slot.hidden = false;
    const label = document.createElement('span');
    label.className = 'ad-slot__label';
    label.textContent = 'Advertisement';
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ads.client;
    ins.dataset.adSlot = ads.slot;
    ins.dataset.adFormat = 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    slot.append(label, ins);
    if (!document.querySelector('script[data-adsense]')) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ads.client)}`;
      script.crossOrigin = 'anonymous';
      script.dataset.adsense = '1';
      document.head.append(script);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) { /* blocked */ }
  });

  if (config.support && config.support.url) {
    const nav = $('.footer__nav');
    if (nav) {
      const col = document.createElement('div');
      const head = document.createElement('h4');
      head.textContent = 'Support';
      const link = document.createElement('a');
      link.href = config.support.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = config.support.label || 'Buy me a coffee';
      col.append(head, link);
      nav.append(col);
    }
  }
})();

/* --------------------------------------------------------------- start-up */

renderMerge();
renderImages();
syncOrgTools();
activateTool(location.hash && /^#(merge|organize|split|images)$/.test(location.hash)
  ? location.hash.slice(1)
  : 'merge');
