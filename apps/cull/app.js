/* Cull — the screen. Everything below runs in the tab; nothing is sent anywhere. */

import {
  clusterItems, orderClusters, deleteRuns, formatBytes, stamp, stampDate, clock,
  dayKey, toCSV, makeZip, archiveName, isScroll, totalBytes, clusterSavings,
} from './core.js';
import { analyzeFile, viewBlob, archiveBlob } from './media.js';
import { archive } from './store.js';
import { sampleFiles, SAMPLE_COUNT } from './sample.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const FOLDERS = [
  { id: 'base', ko: '기본', en: 'Inbox' },
  { id: 'shopping', ko: '쇼핑', en: 'Shopping' },
  { id: 'travel', ko: '여행', en: 'Travel' },
  { id: 'food', ko: '맛집', en: 'Food' },
  { id: 'info', ko: '정보', en: 'Info' },
  { id: 'receipt', ko: '영수증', en: 'Receipts' },
];

const T = {
  ko: {
    review: '결정', of: '/', left: '남은 사진', undo: '되돌리기',
    keep: '보관', drop: '지우기', later: '나중에',
    keepBest: '가장 선명한 1장만 남기고 나머지 지우기',
    same: '같은 화면', shots: '장', session: '한 번에 찍은', single: '한 장',
    scroll: '스크롤 캡처', toFolder: '보관 위치',
    deleted: '지울 사진', kept: '보관한 사진', saved: '확보 용량',
    decisions: '든 결정', stop: '여기서 마치기', resume: '이어서 정리',
    print: '지울 목록 인쇄', csv: 'CSV', zip: '보관함 ZIP 내려받기',
    library: '보관함 열기', again: '새 사진으로 시작',
    announceDrop: '지움', announceKeep: '보관', announceLater: '나중에로 미룸',
    analyse: '읽는 중', analyseSub: '사진은 기기 안에서만 처리됩니다',
    skipped: '장은 열 수 없어 건너뛰었습니다',
    emptyLibrary: '보관함이 비어 있습니다.',
    zipBuilding: '묶는 중…', zipDone: '내려받았습니다',
    tooMany: '사진이 많습니다. 나눠서 정리하면 더 빠릅니다.',
    laterLeft: '장은 나중에로 남겨 두었습니다',
    allDone: '다 정리했습니다',
    noDelete: '지울 사진이 없습니다 — 보관하거나 미룬 사진만 있습니다.',
    runsTitle: '사진 앱에서 지우는 순서',
    runsHint: '사진 앱 → 앨범 → 스크린샷에서 최신순으로 내려가며, 아래 구간을 한 번에 선택해 지우세요.',
    copyCsv: 'filenames as CSV',
    folder: '폴더', move: '옮기기', remove: '보관함에서 빼기', note: '메모',
    noteSave: '메모 저장', download: '내려받기', close: '닫기',
    allFolders: '전체', search: '폴더·메모·날짜로 찾기', items: '장',
    original: '원본', archives: '보관본',
    confirmClear: '보관함을 모두 비울까요? 되돌릴 수 없습니다.',
  },
  en: {
    review: 'Decision', of: '/', left: 'left', undo: 'Undo',
    keep: 'Keep', drop: 'Delete', later: 'Later',
    keepBest: 'Keep the sharpest one, delete the rest',
    same: 'Same screen', shots: '', session: 'One sitting', single: 'Single',
    scroll: 'Scroll capture', toFolder: 'Save to',
    deleted: 'To delete', kept: 'Kept', saved: 'Freed',
    decisions: 'decisions', stop: 'Stop here', resume: 'Keep going',
    print: 'Print delete sheet', csv: 'CSV', zip: 'Download kept as ZIP',
    library: 'Open library', again: 'Start with new photos',
    announceDrop: 'deleted', announceKeep: 'kept', announceLater: 'moved to later',
    analyse: 'Reading', analyseSub: 'Photos stay on this device',
    skipped: 'files could not be opened and were skipped',
    emptyLibrary: 'The library is empty.',
    zipBuilding: 'Packing…', zipDone: 'Downloaded',
    tooMany: 'That is a lot. Splitting the pile is faster.',
    laterLeft: 'left for later',
    allDone: 'All cleared',
    noDelete: 'Nothing to delete — only kept or postponed photos.',
    runsTitle: 'Where to delete in Photos',
    runsHint: 'Photos → Albums → Screenshots, newest first. Select each run below and delete it at once.',
    copyCsv: 'filenames as CSV',
    folder: 'Folder', move: 'Move', remove: 'Remove from library', note: 'Note',
    noteSave: 'Save note', download: 'Download', close: 'Close',
    allFolders: 'All', search: 'Find by folder, note or date', items: '',
    original: 'original', archives: 'archived',
    confirmClear: 'Empty the whole library? This cannot be undone.',
  },
};

const state = {
  lang: 'ko',
  view: 'intake',
  items: [],
  clusters: [],
  idx: 0,
  deleted: [],
  kept: [],
  later: [],
  folder: 'base',
  order: 'clusters',
  undo: [],
  skipped: 0,
  busy: false,
  folders: FOLDERS.map((f) => ({ ...f })),
  lib: [],
  libFolder: 'all',
  libQuery: '',
  libSelected: null,
  zipBusy: false,
};

const t = (key) => (T[state.lang] || T.ko)[key] ?? key;
const folderLabel = (id, lang = state.lang) => {
  const f = state.folders.find((x) => x.id === id);
  if (!f) return id;
  return f[lang] || f.ko;
};

/* ── language ─────────────────────────────────────────────────── */
function applyLang() {
  document.documentElement.lang = state.lang;
  $$('[data-ko]').forEach((el) => {
    const value = el.dataset[state.lang === 'ko' ? 'ko' : 'en'];
    if (value == null) return;
    if (el.dataset.html === '1') el.innerHTML = value;
    else el.textContent = value;
  });
  $$('[data-ko-placeholder]').forEach((el) => {
    el.placeholder = el.dataset[state.lang === 'ko' ? 'koPlaceholder' : 'enPlaceholder'] || el.placeholder;
  });
  $('#lang').textContent = state.lang === 'ko' ? 'EN' : '한국어';
  $('#lang').setAttribute('aria-label', state.lang === 'ko' ? 'Switch to English' : '한국어로 보기');
  renderFolders();
  if (state.view === 'review') renderReview();
  if (state.view === 'done') renderDone();
  if (state.view === 'library') renderLibrary();
  try { localStorage.setItem('cull-lang', state.lang); } catch (err) { /* ignore */ }
}

/* ── views ────────────────────────────────────────────────────── */
function show(view) {
  state.view = view;
  ['intake', 'loading', 'review', 'done', 'library'].forEach((name) => {
    $(`#view-${name}`).hidden = name !== view;
  });
  document.body.dataset.view = view;
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

function announce(message) {
  const live = $('#live');
  live.textContent = '';
  window.setTimeout(() => { live.textContent = message; }, 30);
}

/* ── intake ───────────────────────────────────────────────────── */
async function handleFiles(fileList) {
  const files = [...fileList].filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|heic|heif|gif|bmp)$/i.test(f.name || ''));
  if (!files.length) return;
  state.items = [];
  state.clusters = [];
  state.idx = 0;
  state.deleted = [];
  state.kept = [];
  state.later = [];
  state.undo = [];
  state.skipped = 0;
  show('loading');
  renderLoading(0, files.length);
  await processFiles(files);
}

async function processFiles(files) {
  const total = files.length;
  let done = 0;
  let id = 0;
  for await (const file of files) {
    id += 1;
    try {
      const item = await analyzeFile(file, `i${Date.now().toString(36)}${id}`);
      item.file = file;
      state.items.push(item);
    } catch (err) {
      state.skipped += 1;
    }
    done += 1;
    if (done % 4 === 0 || done === total) {
      renderLoading(done, total);
      await new Promise((r) => requestAnimationFrame(() => r()));
    }
  }
  state.clusters = clusterItems(state.items, { order: state.order });
  state.idx = 0;
  show('review');
  renderReview();
  prefetch(0);
}

function renderLoading(done, total) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  $('#load-bar').style.width = `${pct}%`;
  $('#load-count').textContent = `${done} / ${total}`;
  $('#load-pct').textContent = `${pct}%`;
}

/* ── the card ─────────────────────────────────────────────────── */
const urlCache = new Map();
async function viewUrl(item) {
  const cached = urlCache.get(item.id);
  if (cached) return cached;
  const blob = await viewBlob(item.file, 1200);
  const url = URL.createObjectURL(blob);
  urlCache.set(item.id, url);
  if (urlCache.size > 14) {
    const [oldKey] = urlCache.keys();
    URL.revokeObjectURL(urlCache.get(oldKey));
    urlCache.delete(oldKey);
  }
  return url;
}

function prefetch(index) {
  const cluster = state.clusters[index + 1];
  if (!cluster || !cluster.best.file) return;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 120));
  idle(() => { viewUrl(cluster.best).catch(() => {}); });
}

function remainingPhotos() {
  return state.clusters.slice(state.idx).reduce((s, c) => s + c.items.length, 0);
}

function renderReview() {
  const cluster = state.clusters[state.idx];
  if (!cluster) { finish(); return; }
  const multi = cluster.items.length > 1;

  const total = state.clusters.length;
  $('#rv-index').textContent = String(state.idx + 1);
  $('#rv-total').textContent = String(total);
  $('#rv-bar').style.width = `${(state.idx / total) * 100}%`;
  $('#rv-left').textContent = `${remainingPhotos().toLocaleString()}${state.lang === 'ko' ? '장' : ''}`;
  $('#rv-undo').disabled = state.undo.length === 0;

  const kindEl = $('#rv-kind');
  const bits = [];
  if (cluster.kind === 'dup') bits.push(`${t('same')} ${cluster.items.length}${t('shots')}`);
  else if (cluster.kind === 'series') bits.push(`${t('session')} ${cluster.items.length}${t('shots')}`);
  else bits.push(t('single'));
  if (cluster.scroll) bits.push(t('scroll'));
  kindEl.textContent = bits.join(' · ');
  kindEl.dataset.kind = cluster.kind;

  const best = cluster.best;
  $('#rv-stamp').textContent = `${stampDate(best.ts)} · ${clock(best.ts)}`;
  $('#rv-size').textContent = `${formatBytes(best.bytes)} · ${best.w}×${best.h}`;
  $('#rv-why').textContent = cluster.kind === 'dup'
    ? (state.lang === 'ko'
      ? `같은 화면이 ${cluster.items.length}장입니다. 가장 큰 1장(${formatBytes(cluster.best.bytes)})만 남기면 보관 용량이 ${formatBytes(clusterSavings(cluster))} 줄어듭니다.`
      : `${cluster.items.length} copies of one screen. Keeping the largest (${formatBytes(cluster.best.bytes)}) saves ${formatBytes(clusterSavings(cluster))}.`)
    : cluster.kind === 'series'
      ? (state.lang === 'ko'
        ? `3분 안에 찍힌 ${cluster.items.length}장입니다. 한 번에 결정하세요.`
        : `${cluster.items.length} captures within three minutes. Decide them together.`)
      : '';

  const frame = $('#rv-frame');
  frame.dataset.kind = cluster.kind;
  const ar = best.w && best.h ? best.w / best.h : 0.5;
  frame.style.setProperty('--ar', String(Math.max(0.28, Math.min(3, ar))));
  const img = $('#rv-img');
  img.removeAttribute('src');
  img.alt = best.name;
  viewUrl(best).then((url) => {
    if (state.clusters[state.idx] !== cluster) return;
    img.src = url;
  }).catch(() => {});

  // filmstrip of the other copies
  const strip = $('#rv-strip');
  strip.innerHTML = '';
  strip.hidden = !multi;
  if (multi) {
    const others = cluster.items.filter((it) => it !== best).slice(0, 5);
    others.forEach((it) => {
      const url = URL.createObjectURL(it.thumb);
      const fig = document.createElement('figure');
      const im = document.createElement('img');
      im.src = url;
      im.alt = it.name;
      im.loading = 'lazy';
      im.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
      fig.appendChild(im);
      if (it === cluster.best) fig.dataset.best = '1';
      strip.appendChild(fig);
    });
    if (cluster.items.length - 1 > others.length) {
      const more = document.createElement('div');
      more.className = 'more';
      more.textContent = `+${cluster.items.length - 1 - others.length}`;
      strip.appendChild(more);
    }
  }

  $('#rv-keepbest').hidden = !multi;
  $('#rv-keepbest').textContent = t('keepBest');
  renderFolders();
  $('#rv-frame').style.transform = '';
  $('#rv-frame').dataset.dragging = '';
  prefetch(state.idx);
}

/* ── decisions ────────────────────────────────────────────────── */
function record(action, moved, extra = {}) {
  state.undo.push({ idx: state.idx, action, moved, ...extra });
  state.idx += 1;
}

async function decide(action) {
  if (state.busy) return;
  const cluster = state.clusters[state.idx];
  if (!cluster) return;
  // A keep writes each capture to IndexedDB before the card moves on. A second
  // keypress in that window would read the same card again and file it twice
  // (kept and deleted), so the whole decision holds the lock, not just the click.
  state.busy = true;
  try {
    await applyDecision(action, cluster);
  } finally {
    state.busy = false;
  }
  if (!cluster || state.idx >= state.clusters.length) finish();
  else renderReview();
}

async function applyDecision(action, cluster) {
  const items = cluster.items;

  if (action === 'drop') {
    state.deleted.push(...items);
    record('drop', items);
    announce(`${items.length}${state.lang === 'ko' ? '장' : ''} ${t('announceDrop')}`);
  } else if (action === 'later') {
    state.later.push(...items);
    record('later', items);
    announce(`${items.length}${state.lang === 'ko' ? '장' : ''} ${t('announceLater')}`);
  } else if (action === 'keep') {
    await keepItems(items, state.folder);
    record('keep', items);
    announce(`${items.length}${state.lang === 'ko' ? '장' : ''} ${t('announceKeep')} · ${folderLabel(state.folder)}`);
  } else if (action === 'keepBest') {
    const best = cluster.best;
    const rest = items.filter((it) => it !== best);
    await keepItems([best], state.folder);
    state.deleted.push(...rest);
    record('keepBest', items);
    announce(state.lang === 'ko'
      ? `${rest.length}장 지움 · 1장 ${t('announceKeep')}`
      : `${rest.length} deleted · 1 ${t('announceKeep')}`);
  }
}

async function keepItems(items, folder) {
  for (const item of items) {
    const kept = { ...item, folder, savedBytes: item.bytes };
    state.kept.push(kept);
    try {
      const blob = await archiveBlob(item.file, 1600, 0.85);
      kept.savedBytes = blob.size;
      await archive.put({
        id: item.id,
        folder,
        ts: item.ts,
        name: item.name,
        w: item.w,
        h: item.h,
        bytes: item.bytes,
        savedBytes: blob.size,
        thumb: item.thumb,
        blob,
        note: '',
      });
    } catch (err) {
      // the copy stays in the session even if the browser refuses storage
    }
  }
}

function undo() {
  if (state.busy) return;
  const last = state.undo.pop();
  if (!last) return;
  const ids = new Set(last.moved.map((it) => it.id));
  if (last.action === 'drop' || last.action === 'keepBest') {
    state.deleted = state.deleted.filter((it) => !ids.has(it.id));
  }
  if (last.action === 'later') state.later = state.later.filter((it) => !ids.has(it.id));
  if (last.action === 'keep' || last.action === 'keepBest') {
    const keptIds = new Set(state.kept.filter((it) => ids.has(it.id)).map((it) => it.id));
    state.kept = state.kept.filter((it) => !ids.has(it.id));
    keptIds.forEach((id) => archive.remove(id).catch(() => {}));
  }
  state.idx = Math.max(0, last.idx);
  renderReview();
  announce(t('undo'));
}

function finish() {
  const deletedBytes = totalBytes(state.deleted);
  const keptOrig = totalBytes(state.kept);
  const keptSaved = state.kept.reduce((s, it) => s + (it.savedBytes || 0), 0);
  $('#done-deleted').textContent = state.deleted.length.toLocaleString();
  $('#done-freed').textContent = formatBytes(deletedBytes);
  $('#done-kept').textContent = state.kept.length.toLocaleString();
  $('#done-compressed').textContent = keptSaved ? `${formatBytes(keptOrig)} → ${formatBytes(keptSaved)}` : '—';
  $('#done-decisions').textContent = String(state.undo.length);
  $('#done-later').textContent = state.later.length
    ? (state.lang === 'ko'
      ? `${state.later.length}장은 나중에로 미뤄 두었습니다.`
      : `${state.later.length} postponed for later.`)
    : '';
  $('#btn-resume').hidden = state.later.length === 0;
  $('#btn-resume').textContent = state.lang === 'ko'
    ? `미뤄둔 ${state.later.length}장 마저 정리`
    : `Finish the ${state.later.length} postponed`;

  const runs = deleteRuns(state.deleted, 300000);
  const list = $('#runs');
  list.innerHTML = '';
  if (!state.deleted.length) {
    $('#runs-wrap').hidden = true;
  } else {
    $('#runs-wrap').hidden = false;
    runs.forEach((run) => {
      const li = document.createElement('li');
      const same = dayKey(run.from) === dayKey(run.to);
      const date = same
        ? stampDate(run.from)
        : `${stampDate(run.to)} ~ ${stampDate(run.from)}`;
      const span = same && clock(run.from) !== clock(run.to)
        ? `${clock(run.from)}–${clock(run.to)}`
        : clock(run.from);
      li.innerHTML = `<span class="run-date">${date} <b class="run-span">${span}</b></span><span class="run-count">${run.count}${state.lang === 'ko' ? '장' : ''} · ${formatBytes(run.bytes)}</span>`;
      list.appendChild(li);
    });
  }
  buildSheet(runs);
  show('done');
  return runs;
}

/* ── the printable sheet ──────────────────────────────────────── */
function buildSheet(runs) {
  const sheet = $('#print-sheet');
  const head = state.lang === 'ko'
    ? `<h1>Cull — 지울 스크린샷</h1><p>사진 앱 → 앨범 → 스크린샷에서 최신순으로 내려가며, 아래 구간을 한 번에 선택해 지우세요. ${state.deleted.length}장 · ${formatBytes(totalBytes(state.deleted))}</p>`
    : `<h1>Cull — screenshots to delete</h1><p>Photos → Albums → Screenshots, newest first. Select each run and delete it. ${state.deleted.length} items · ${formatBytes(totalBytes(state.deleted))}</p>`;
  const rows = runs.map((run, i) => {
    const same = dayKey(run.from) === dayKey(run.to);
    const date = same ? stampDate(run.from, state.lang) : `${stampDate(run.to, state.lang)} ~ ${stampDate(run.from, state.lang)}`;
    const span = same && clock(run.from) !== clock(run.to) ? `${clock(run.from)}–${clock(run.to)}` : clock(run.from);
    return `<tr><td class="n">${i + 1}</td><td>${date}</td><td>${span}</td><td class="r">${run.count}</td><td class="r">${formatBytes(run.bytes)}</td></tr>`;
  }).join('');
  const table = `<table><thead><tr><th class="n">#</th><th>${state.lang === 'ko' ? '날짜' : 'Date'}</th><th>${state.lang === 'ko' ? '시각' : 'Time'}</th><th class="r">${state.lang === 'ko' ? '장수' : 'Items'}</th><th class="r">${state.lang === 'ko' ? '용량' : 'Size'}</th></tr></thead><tbody>${rows}</tbody></table>`;
  sheet.innerHTML = `<div class="sheet-inner">${head}${table}<p class="fine">${state.lang === 'ko' ? 'Cull — 기기 안에서만 처리하는 스크린샷 정리 · ' : 'Cull — screenshots, sorted on your device · '}kmisuk9999-stack.github.io/kKk/apps/cull/</p></div>`;
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ── library ──────────────────────────────────────────────────── */
async function loadLibrary() {
  state.lib = await archive.all();
}

function folderOptions() {
  return state.folders;
}

function renderFolders() {
  const bar = $('#rv-folders');
  if (!bar) return;
  bar.innerHTML = '';
  folderOptions().forEach((f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.dataset.folder = f.id;
    b.textContent = f[state.lang] || f.ko;
    if (f.id === state.folder) b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => {
      state.folder = f.id;
      archive.setMeta('folder', f.id);
      renderFolders();
    });
    bar.appendChild(b);
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'chip chip-add';
  add.textContent = '+';
  add.setAttribute('aria-label', state.lang === 'ko' ? '폴더 추가' : 'Add folder');
  add.addEventListener('click', () => {
    const name = window.prompt(state.lang === 'ko' ? '폴더 이름' : 'Folder name', '');
    if (!name) return;
    const id = `u${Date.now().toString(36)}`;
    state.folders.push({ id, ko: name, en: name });
    archive.setMeta('folders', state.folders);
    state.folder = id;
    renderFolders();
  });
  bar.appendChild(add);
}

function renderLibrary() {
  const items = state.lib;
  const folders = new Map();
  items.forEach((it) => folders.set(it.folder, (folders.get(it.folder) || 0) + 1));

  const bar = $('#lib-folders');
  bar.innerHTML = '';
  const mkChip = (id, label, count) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = count == null ? label : `${label} ${count}`;
    if (id === state.libFolder) b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => { state.libFolder = id; renderLibrary(); });
    bar.appendChild(b);
  };
  mkChip('all', t('allFolders'), items.length);
  [...folders.keys()].forEach((id) => mkChip(id, folderLabel(id), folders.get(id)));

  const q = state.libQuery.trim().toLowerCase();
  const shown = items.filter((it) => {
    if (state.libFolder !== 'all' && it.folder !== state.libFolder) return false;
    if (!q) return true;
    return [it.note, it.name, folderLabel(it.folder), stampDate(it.ts, state.lang), dayKey(it.ts)]
      .filter(Boolean).some((s) => String(s).toLowerCase().includes(q));
  });

  const totalSaved = items.reduce((s, it) => s + (it.blob?.size || 0), 0);
  const totalOriginal = items.reduce((s, it) => s + (it.bytes || 0), 0);
  $('#lib-stats').textContent = items.length
    ? `${items.length}${state.lang === 'ko' ? '장' : ' items'} · ${formatBytes(totalSaved)} (${t('original')} ${formatBytes(totalOriginal)})`
    : '';

  const grid = $('#lib-grid');
  grid.innerHTML = '';
  $('#lib-empty').hidden = items.length > 0;
  shown.forEach((it) => {
    const url = URL.createObjectURL(it.thumb);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile';
    btn.innerHTML = `<img src="${url}" alt="" loading="lazy"><span class="tile-folder">${folderLabel(it.folder)}</span>`;
    btn.addEventListener('click', () => openItem(it));
    const img = btn.querySelector('img');
    img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
    grid.appendChild(btn);
  });
  $('#lib-count').textContent = `${shown.length}${state.lang === 'ko' ? '장' : ' shown'}`;
  const badge = $('#lib-badge');
  if (badge) {
    badge.textContent = items.length ? String(items.length) : '';
    badge.hidden = !items.length;
  }
}

async function openItem(item) {
  state.libSelected = item;
  const sheet = $('#item-sheet');
  const url = URL.createObjectURL(item.blob);
  $('#item-img').src = url;
  $('#item-img').alt = item.name;
  $('#item-img').dataset.url = url;
  $('#item-meta').textContent = `${stampDate(item.ts, state.lang)} · ${clock(item.ts)} · ${formatBytes(item.bytes)} → ${formatBytes(item.blob.size)}`;
  $('#item-note').value = item.note || '';
  const select = $('#item-folder');
  select.innerHTML = '';
  state.folders.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.textContent = f[state.lang] || f.ko;
    if (f.id === item.folder) opt.selected = true;
    select.appendChild(opt);
  });
  sheet.hidden = false;
  sheet.setAttribute('aria-hidden', 'false');
}

function closeItem() {
  const sheet = $('#item-sheet');
  const img = $('#item-img');
  if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
  img.removeAttribute('src');
  img.dataset.url = '';
  sheet.hidden = true;
  sheet.setAttribute('aria-hidden', 'true');
  state.libSelected = null;
}

/* ── exports ──────────────────────────────────────────────────── */
async function exportZip(ev) {
  if (state.zipBusy) return;
  state.zipBusy = true;
  const btn = ev && ev.currentTarget ? ev.currentTarget : $('#btn-zip');
  const label = btn.dataset.label || btn.textContent;
  btn.dataset.label = label;
  btn.textContent = t('zipBuilding');
  btn.disabled = true;
  try {
    await loadLibrary();
    const items = state.lib;
    const entries = [];
    const counts = new Map();
    for (const it of items) {
      const index = counts.get(it.folder) || 0;
      counts.set(it.folder, index + 1);
      const buffer = new Uint8Array(await it.blob.arrayBuffer());
      entries.push({ name: archiveName(folderLabel(it.folder), it, index), data: buffer, date: new Date(it.ts) });
    }
    const zip = makeZip(entries);
    download(new Blob([zip], { type: 'application/zip' }), `cull-${dayKey(Date.now())}.zip`);
    btn.textContent = t('zipDone');
    setTimeout(() => { btn.textContent = label; }, 2200);
  } catch (err) {
    btn.textContent = label;
    announce('ZIP failed');
  } finally {
    btn.disabled = false;
    state.zipBusy = false;
  }
}

function exportCSV() {
  const rows = [[
    state.lang === 'ko' ? '파일' : 'file',
    state.lang === 'ko' ? '시각' : 'timestamp',
    state.lang === 'ko' ? '바이트' : 'bytes',
  ], ...state.deleted.map((it) => [it.name, new Date(it.ts).toISOString(), it.bytes])];
  download(new Blob(['\ufeff' + toCSV(rows)], { type: 'text/csv;charset=utf-8' }), `cull-delete-${dayKey(Date.now())}.csv`);
}

function printSheet() { window.print(); }

/* ── wiring ───────────────────────────────────────────────────── */
function wire() {
  $('#lang').addEventListener('click', () => {
    state.lang = state.lang === 'ko' ? 'en' : 'ko';
    applyLang();
  });

  const input = $('#file-input');
  input.addEventListener('change', () => {
    if (input.files && input.files.length) handleFiles(input.files);
  });
  $$('[data-pick]').forEach((el) => el.addEventListener('click', () => input.click()));

  $('#btn-sample').addEventListener('click', async () => {
    show('loading');
    renderLoading(0, 1);
    const files = [];
    let i = 0;
    for await (const file of sampleFiles()) {
      files.push(file);
      i += 1;
      renderLoading(i, SAMPLE_COUNT);
    }
    await handleFiles(files);
  });

  const stage = $('#rv-frame');
  let drag = null;
  stage.addEventListener('pointerdown', (ev) => {
    if (state.busy) return;
    drag = { x: ev.clientX, y: ev.clientY, dx: 0, dy: 0 };
    stage.setPointerCapture?.(ev.pointerId);
    stage.dataset.dragging = '1';
  });
  stage.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    drag.dx = ev.clientX - drag.x;
    drag.dy = ev.clientY - drag.y;
    const rotate = Math.max(-12, Math.min(12, drag.dx / 22));
    stage.style.transform = `translate(${drag.dx}px, ${drag.dy}px) rotate(${rotate}deg)`;
    stage.dataset.leaning = drag.dx < -40 ? 'left' : drag.dx > 40 ? 'right' : drag.dy < -40 ? 'up' : '';
  });
  const release = () => {
    if (!drag) return;
    const { dx, dy } = drag;
    drag = null;
    stage.dataset.dragging = '';
    stage.dataset.leaning = '';
    stage.style.transform = '';
    if (dx < -90) decide('drop');
    else if (dx > 90) decide('keep');
    else if (dy < -90) decide('later');
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('pointerleave', (ev) => { if (drag && ev.buttons === 0) release(); });

  $('#rv-drop').addEventListener('click', () => decide('drop'));
  $('#rv-keep').addEventListener('click', () => decide('keep'));
  $('#rv-later').addEventListener('click', () => decide('later'));
  $('#rv-keepbest').addEventListener('click', () => decide('keepBest'));
  $('#rv-undo').addEventListener('click', undo);
  $('#rv-stop').addEventListener('click', finish);

  document.addEventListener('keydown', (ev) => {
    if (state.view !== 'review') return;
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); decide('drop'); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); decide('keep'); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); decide('later'); }
    else if (ev.key === 'z' || ev.key === 'Z' || ev.key === 'Backspace') { ev.preventDefault(); undo(); }
    else if (ev.key === 'Enter') { ev.preventDefault(); decide('keep'); }
  });

  const zoom = () => $('#zoom');
  $('#rv-frame').addEventListener('click', () => {
    const img = $('#rv-img');
    if (!img.src) return;
    zoom().querySelector('img').src = img.src;
    zoom().hidden = false;
    zoom().setAttribute('aria-hidden', 'false');
  });
  zoom().addEventListener('click', () => {
    zoom().hidden = true;
    zoom().setAttribute('aria-hidden', 'true');
    zoom().querySelector('img').removeAttribute('src');
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !zoom().hidden) zoom().click(); }, true);

  $('#btn-print').addEventListener('click', printSheet);
  $('#btn-csv').addEventListener('click', exportCSV);
  $('#btn-zip').addEventListener('click', exportZip);
  $('#btn-library').addEventListener('click', async () => {
    await loadLibrary();
    show('library');
    renderLibrary();
  });
  $('#btn-again').addEventListener('click', () => {
    state.items = []; state.clusters = []; state.deleted = []; state.kept = []; state.later = []; state.undo = [];
    show('intake');
  });
  $('#btn-resume').addEventListener('click', async () => {
    const later = [...state.later];
    state.later = [];
    state.deleted = [];
    state.kept = [];
    state.undo = [];
    state.clusters = clusterItems(state.items.filter((it) => later.some((l) => l.id === it.id)), { order: state.order });
    state.idx = 0;
    show('review');
    renderReview();
  });

  $('#lib-search').addEventListener('input', (ev) => {
    state.libQuery = ev.target.value;
    renderLibrary();
  });
  $('#lib-close').addEventListener('click', () => { show('intake'); });
  $('#hdr-lib').addEventListener('click', async () => {
    await loadLibrary();
    show('library');
    renderLibrary();
  });
  $('#lib-zip').addEventListener('click', exportZip);
  $('#lib-clear').addEventListener('click', async () => {
    if (!window.confirm(t('confirmClear'))) return;
    await archive.clear();
    await loadLibrary();
    renderLibrary();
  });

  $('#item-close').addEventListener('click', closeItem);
  $('#item-sheet').addEventListener('click', (ev) => { if (ev.target.id === 'item-sheet') closeItem(); });
  $('#item-folder').addEventListener('change', async (ev) => {
    const item = state.libSelected;
    if (!item) return;
    item.folder = ev.target.value;
    await archive.put(item);
    await loadLibrary();
    renderLibrary();
  });
  $('#item-note-save').addEventListener('click', async () => {
    const item = state.libSelected;
    if (!item) return;
    item.note = $('#item-note').value.slice(0, 500);
    await archive.put(item);
    await loadLibrary();
    renderLibrary();
    announce(t('noteSave'));
  });
  $('#item-remove').addEventListener('click', async () => {
    const item = state.libSelected;
    if (!item) return;
    await archive.remove(item.id);
    closeItem();
    await loadLibrary();
    renderLibrary();
  });
  $('#item-download').addEventListener('click', () => {
    const item = state.libSelected;
    if (!item) return;
    download(item.blob, item.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg');
  });

  /* drop files anywhere on the landing */
  ['dragenter', 'dragover'].forEach((name) => {
    window.addEventListener(name, (ev) => { ev.preventDefault(); document.body.dataset.dragging = '1'; });
  });
  ['dragleave', 'drop'].forEach((name) => {
    window.addEventListener(name, (ev) => { ev.preventDefault(); if (name === 'drop') document.body.dataset.dragging = ''; });
  });
  window.addEventListener('drop', (ev) => {
    if (ev.dataTransfer && ev.dataTransfer.files?.length) handleFiles(ev.dataTransfer.files);
  });

  window.addEventListener('beforeunload', (ev) => {
    if (state.view === 'review' && state.idx < state.clusters.length) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  });
}

async function boot() {
  try {
    const saved = localStorage.getItem('cull-lang');
    if (saved === 'en') state.lang = 'en';
  } catch (err) { /* ignore */ }
  const savedFolders = await archive.meta('folders', null);
  if (Array.isArray(savedFolders) && savedFolders.length) state.folders = savedFolders;
  state.folder = await archive.meta('folder', 'base');
  wire();
  applyLang();
  show('intake');
  loadLibrary().then(() => {
    const n = state.lib.length;
    const badge = $('#lib-badge');
    badge.textContent = n ? String(n) : '';
    badge.hidden = !n;
  });
  window.__CULL__ = { state, decide, finish, handleFiles, clusterItems };
}

boot();
