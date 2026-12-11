/* Redline — the screen.
 *
 * Everything runs in the tab: parse the two files, compare, draw the table,
 * decide, export. No request leaves the page.
 */

import { parseFile, parseText, docxFromTable, docxFromText, norm } from './core.js';
import { buildChanges, summarise, finalBlocks, markedRuns } from './diff.js';
import { samplePair } from './sample.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const T = {
  ko: {
    mod: '수정', add: '신설', del: '삭제',
    para: '문단', table: '표', cell: '칸',
    accept: '수용', reject: '거절', accepted: '수용함', rejected: '거절함',
    oldSide: '현 행', newSide: '개 정 안',
    none: '두 문서에서 바뀐 곳을 찾지 못했습니다.', same: '두 문서가 같습니다.',
    noneNumbers: '바뀐 숫자·날짜가 없습니다.', noneNumbersSub: '금액·기간·날짜·조문 번호가 그대로면 여기에 아무것도 남지 않습니다.',
    allAccepted: '모두 수용했습니다. 최종본은 개정안과 같습니다.',
    allRejected: '모두 거절했습니다. 최종본은 현행과 같습니다.',
    someRejected: (n) => `${n}곳을 거절했습니다. 그 부분만 현행으로 돌아간 최종본이 만들어집니다.`,
    ctxMore: (n) => `그대로인 문단 ${n}개`,
    reading: '읽는 중', comparing: '비교하는 중',
    picked: '넣었습니다',
    errHwp: '.hwp는 브라우저가 읽지 못합니다. 한글에서 「다른 이름으로 저장 → HWPX」로 저장한 뒤 넣어 주세요.',
    errDoc: '예전 .doc 형식입니다. .docx나 .hwpx로 저장해서 넣어 주세요.',
    errPdf: 'PDF는 글자가 아니라 그림일 수 있어 읽지 않습니다. 원본에서 DOCX·HWPX로 내보낸 뒤 넣어 주세요.',
    errBig: '파일이 40MB를 넘습니다. 나눠서 비교해 주세요.',
    errZip: '압축이 풀리지 않는 파일입니다. 문서가 손상되지 않았는지 확인해 주세요.',
    errType: '읽을 수 없는 형식입니다. hwpx · docx · txt · md 파일을 넣어 주세요.',
    errEmpty: '문서에서 글자를 찾지 못했습니다. 표나 그림만 있는 파일인지 확인해 주세요.',
    errOld: '이 브라우저는 압축 해제를 지원하지 않습니다. Chrome·Edge·Safari 최신 버전에서 열어 주세요.',
    needBoth: '두 파일이 필요합니다.',
    exported: '내려받았습니다',
    printing: '인쇄 창을 엽니다',
    unitMoney: '금액', unitRate: '비율', unitDate: '날짜', unitArticle: '조문', unitCount: '수치',
    finalSame: '최종본은 개정안과 같습니다.',
    finalDiff: (n) => `개정안에서 ${n}곳을 되돌린 최종본입니다.`,
    printTitle: '신·구조문대비표',
    printMeta: (a, b) => `현행 ${a} · 개정안 ${b}`,
    paraCount: '문단', cellCount: '표 칸', charCount: '글자',
    changed: '바뀐 곳', numbers: '숫자·날짜', elapsed: '걸린 시간',
    over: '표시할 것이 없습니다.',
    titleChanged: (n) => `바뀐 곳 ${n}곳`,
    noChangeTitle: '바뀐 곳이 없습니다',
  },
  en: {
    mod: 'Changed', add: 'Added', del: 'Removed',
    para: 'Paragraph', table: 'Table', cell: 'cell',
    accept: 'Keep', reject: 'Revert', accepted: 'Kept', rejected: 'Reverted',
    oldSide: 'CURRENT', newSide: 'REVISION',
    none: 'No differences found between the two documents.', same: 'The two documents are identical.',
    noneNumbers: 'No numbers or dates changed.', noneNumbersSub: 'If amounts, terms, dates and article numbers stayed the same, nothing appears here.',
    allAccepted: 'Everything kept. The final text is the revision.',
    allRejected: 'Everything reverted. The final text is the current version.',
    someRejected: (n) => `${n} reverted. The final text goes back to the current wording there.`,
    ctxMore: (n) => `${n} unchanged paragraphs`,
    reading: 'Reading', comparing: 'Comparing',
    picked: 'loaded',
    errHwp: '.hwp cannot be read in a browser. In Hangul, use “Save as → HWPX”, then drop that file.',
    errDoc: 'That is the old .doc format. Save it as .docx or .hwpx first.',
    errPdf: 'A PDF may be pictures rather than text. Export DOCX or HWPX from the original, then compare that.',
    errBig: 'The file is over 40 MB. Split it and compare in parts.',
    errZip: 'The archive could not be unpacked. Check that the document is not damaged.',
    errType: 'Unsupported format. Drop an hwpx, docx, txt or md file.',
    errEmpty: 'No text was found in the document. It may be tables or images only.',
    errOld: 'This browser cannot unpack archives. Use a current Chrome, Edge or Safari.',
    needBoth: 'Both files are needed.',
    exported: 'Downloaded',
    printing: 'Opening the print dialog',
    unitMoney: 'amount', unitRate: 'rate', unitDate: 'date', unitArticle: 'article', unitCount: 'number',
    finalSame: 'The final text matches the revision.',
    finalDiff: (n) => `Final text with ${n} change(s) reverted.`,
    printTitle: 'Old and new compared',
    printMeta: (a, b) => `Current: ${a} · Revision: ${b}`,
    paraCount: 'paragraphs', cellCount: 'table cells', charCount: 'characters',
    changed: 'changes', numbers: 'numbers & dates', elapsed: 'took',
    over: 'Nothing to show.',
    titleChanged: (n) => `${n} changes`,
    noChangeTitle: 'Nothing changed',
  },
};

const state = {
  lang: 'ko',
  a: null,
  b: null,
  ops: [],
  changes: [],
  accepted: new Map(),
  ms: 0,
  ctx: false,
  strike: true,
  files: { a: null, b: null },
};

const t = (key) => (typeof T[state.lang][key] === 'function' ? T[state.lang][key] : T[state.lang][key]) || key;

/* ---------------------------------------------------------------- language */

function setLang(lang) {
  state.lang = lang;
  document.documentElement.lang = lang;
  $('#lang').textContent = lang === 'ko' ? 'EN' : '한국어';
  for (const node of $$('[data-ko]')) {
    const value = node.dataset[lang];
    if (value == null) continue;
    if (/[<&]/.test(value)) node.innerHTML = value;
    else node.textContent = value;
  }
  for (const node of $$('[data-ko-placeholder]')) {
    const value = node.dataset[lang + 'Placeholder'];
    if (value != null) node.placeholder = value;
  }
  const a = $('#nameA'), b = $('#nameB');
  if (state.files.a) fillCard('a', state.files.a);
  else if (state.files.a === null) { a.textContent = lang === 'ko' ? '현행 파일을 넣으세요' : 'Drop the current file'; }
  if (state.files.b) fillCard('b', state.files.b);
  else if (state.files.b === null) { b.textContent = lang === 'ko' ? '개정안 파일을 넣으세요' : 'Drop the revision'; }
  try { localStorage.setItem('redline-lang', lang); } catch (err) { /* private mode */ }
  if (state.changes.length || state.a) renderAll();
}

/* ---------------------------------------------------------------- helpers */

function toast(text) {
  const box = $('#toast');
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('on'), 2600);
}

function busy(on, text) {
  const el = $('#busy');
  if (text) $('#busyText').textContent = text;
  el.classList.toggle('on', !!on);
}

const sizeText = (n) => (n > 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');

function whereOf(change) {
  const b = change.new || change.old;
  if (!b) return '';
  if (b.label) {
    // a table cell reads better with the row it belongs to: "구직활동수당 · 3행 2열"
    const m = b.label.match(/^(표 \d+) (\d+)행 (\d+)열$/);
    if (m && m[3] !== '1') {
      const head = state.b.blocks.find((x) => x.label === `${m[1]} ${m[2]}행 1열`);
      const headOld = state.a.blocks.find((x) => x.label === `${m[1]} ${m[2]}행 1열`);
      const name = (head && head.text) || (headOld && headOld.text) || '';
      if (name) return `${name} · ${m[2]}행 ${m[3]}열`;
    }
    return b.label.replace(' ', ' · ');
  }
  if (b.n) return `${t('para')} ${b.n}`;
  return '';
}

function errText(err) {
  const code = (err && err.message) || '';
  const map = {
    hwp: 'errHwp', doc: 'errDoc', pdf: 'errPdf', 'too-big': 'errBig',
    'not-a-zip': 'errZip', 'unknown-zip': 'errZip', 'zip-method': 'errZip',
    'unknown-type': 'errType', 'hwpx-empty': 'errEmpty', 'docx-empty': 'errEmpty',
    'hwpx-xml': 'errZip', 'docx-xml': 'errZip', 'no-inflate': 'errOld',
  };
  const key = map[code];
  return key ? T[state.lang][key] : (state.lang === 'ko' ? '비교하지 못했습니다: ' : 'Could not compare: ') + (err && err.message ? err.message : 'unknown');
}

/* ---------------------------------------------------------------- files */

function fillCard(slot, file) {
  const drop = $(slot === 'a' ? '#dropA' : '#dropB');
  const name = $(slot === 'a' ? '#nameA' : '#nameB');
  const meta = $(slot === 'a' ? '#metaA' : '#metaB');
  const doc = slot === 'a' ? state.a : state.b;
  if (!doc) {
    name.textContent = slot === 'a'
      ? (state.lang === 'ko' ? '현행 파일을 넣으세요' : 'Drop the current file')
      : (state.lang === 'ko' ? '개정안 파일을 넣으세요' : 'Drop the revision');
    meta.textContent = 'hwpx · docx · txt';
    drop.classList.remove('filled');
    const clear = $('.clear', drop);
    if (clear) clear.remove();
    return;
  }
  name.textContent = doc.name;
  meta.textContent = `${doc.paragraphs}${state.lang === 'ko' ? '문단' : ' para'} · ${doc.chars.toLocaleString()}${state.lang === 'ko' ? '자' : ' chars'}`;
  drop.classList.add('filled');
  if (!$('.clear', drop)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clear';
    btn.textContent = '×';
    btn.setAttribute('aria-label', state.lang === 'ko' ? '이 파일 빼기' : 'Remove this file');
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      state[slot] = null;
      state.files[slot] = null;
      fillCard(slot, null);
      updateReady();
    });
    btn.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
    drop.appendChild(btn);
  }
}

function updateReady() {
  const ready = !!(state.a && state.b);
  $('#compareBtn').disabled = !ready;
  $('#readyHint').textContent = ready
    ? (state.lang === 'ko' ? '준비됐습니다. 비교해 보세요.' : 'Ready — compare them.')
    : (state.lang === 'ko' ? '두 파일을 넣으면 비교가 시작됩니다.' : 'Both files are needed to start.');
}

async function takeFile(slot, file) {
  if (!file) return;
  busy(true, T[state.lang].reading);
  try {
    const doc = await parseFile(file);
    state[slot] = doc;
    state.files[slot] = { name: file.name, size: file.size };
    fillCard(slot, file);
    busy(false);
    updateReady();
    if (state.a && state.b) compare();
  } catch (err) {
    busy(false);
    toast(errText(err));
  }
}

async function takeText(slot, text, name) {
  busy(true, T[state.lang].reading);
  try {
    const doc = parseText(text, name);
    if (!doc.blocks.length) throw new Error('hwpx-empty');
    state[slot] = doc;
    state.files[slot] = { name, size: 0 };
    fillCard(slot, { name });
    busy(false);
    updateReady();
    if (state.a && state.b) compare();
  } catch (err) {
    busy(false);
    toast(errText(err));
  }
}

/* ---------------------------------------------------------------- compare */

function compare() {
  if (!state.a || !state.b) { toast(T[state.lang].needBoth); return; }
  const t0 = performance.now();
  const { ops, changes } = buildChanges(state.a, state.b);
  state.ms = Math.round(performance.now() - t0);
  state.ops = ops;
  state.changes = changes;
  state.accepted = new Map(changes.map((c) => [c.id, true]));
  document.body.classList.add('has-result');
  renderAll();
  const head = $('#result');
  if (head) head.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderAll() {
  const bare = (n) => String(n).replace(/\.[^.]+$/, '');
  $('#fileNameA').textContent = state.a ? bare(state.a.name) : '—';
  $('#fileNameB').textContent = state.b ? bare(state.b.name) : '—';
  $('#fileFmtA').textContent = state.a ? state.a.format : '';
  $('#fileFmtB').textContent = state.b ? state.b.format : '';
  const sum = summarise(state.changes);
  const nums = state.changes.reduce((n, c) => n + c.nums.length, 0);
  const articles = state.changes.reduce((n, c) => n + c.nums.filter((x) => x.unit === 'article').length, 0);

  $('#resultTitle').textContent = state.changes.length
    ? T[state.lang].titleChanged(state.changes.length)
    : T[state.lang].noChangeTitle;

  const counts = $('#counts');
  counts.textContent = '';
  const chip = (cls, n, label) => {
    const d = document.createElement('span');
    d.className = 'count ' + cls;
    const b = document.createElement('b');
    b.textContent = String(n);
    d.appendChild(b);
    d.appendChild(document.createTextNode(label));
    return d;
  };
  if (sum.mod) counts.appendChild(chip('mod', sum.mod, T[state.lang].mod));
  if (sum.add) counts.appendChild(chip('add', sum.add, T[state.lang].add));
  if (sum.del) counts.appendChild(chip('del', sum.del, T[state.lang].del));
  if (nums) counts.appendChild(chip('num', nums, state.lang === 'ko' ? T[state.lang].numbers : (nums === 1 ? 'number & date' : T[state.lang].numbers)));

  $('#nTable').textContent = state.changes.length ? String(state.changes.length) : '';
  $('#nNumbers').textContent = nums ? String(nums) : '';
  $('#nReview').textContent = state.changes.length ? String(state.changes.length) : '';

  renderTable();
  renderNumbers(nums, articles);
  renderReview();
  renderFacts();
}

/* ---------------------------------------------------------------- table */

function paint(segs, side) {
  const frag = document.createDocumentFragment();
  for (const s of segs || []) {
    if (!s.t) continue;
    if (s.chg) {
      const node = document.createElement(side === 'old' ? 'del' : 'ins');
      // a change that is only a space is invisible; show it as a visible gap
      if (/^\s+$/.test(s.t)) {
        node.textContent = '␣';
        node.classList.add('ws');
      } else node.textContent = s.t;
      frag.appendChild(node);
    } else {
      frag.appendChild(document.createTextNode(s.t));
    }
  }
  return frag;
}

function changeRow(change) {
  const row = document.createElement('article');
  row.className = 'row';
  row.dataset.id = change.id;
  row.dataset.type = change.type;

  const head = document.createElement('div');
  head.className = 'row-head';
  const badge = document.createElement('span');
  badge.className = 'badge ' + change.type;
  badge.textContent = T[state.lang][change.type];
  head.appendChild(badge);
  const where = document.createElement('span');
  where.className = 'where';
  where.textContent = whereOf(change);
  head.appendChild(where);

  const vue = document.createElement('span');
  vue.className = 'vue';
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.className = 'mini';
  yes.dataset.v = 'yes';
  yes.textContent = T[state.lang].accept;
  const no = document.createElement('button');
  no.type = 'button';
  no.className = 'mini';
  no.dataset.v = 'no';
  no.textContent = T[state.lang].reject;
  yes.addEventListener('click', () => decide(change.id, true));
  no.addEventListener('click', () => decide(change.id, false));
  vue.append(yes, no);
  head.appendChild(vue);
  row.appendChild(head);

  const cols = document.createElement('div');
  cols.className = 'cols';

  const oldCol = document.createElement('div');
  oldCol.className = 'col old';
  const oldTag = document.createElement('span');
  oldTag.className = 'tag';
  oldTag.textContent = T[state.lang].oldSide;
  oldCol.appendChild(oldTag);
  const pOld = document.createElement('p');
  if (change.type === 'add') {
    oldCol.classList.add('empty');
    pOld.textContent = '—';
  } else {
    pOld.appendChild(paint(change.segsOld, 'old'));
  }
  oldCol.appendChild(pOld);

  const newCol = document.createElement('div');
  newCol.className = 'col new';
  const newTag = document.createElement('span');
  newTag.className = 'tag';
  newTag.textContent = T[state.lang].newSide;
  newCol.appendChild(newTag);
  const pNew = document.createElement('p');
  if (change.type === 'del') {
    newCol.classList.add('empty');
    pNew.textContent = '—';
  } else {
    pNew.appendChild(paint(change.segsNew, 'new'));
  }
  newCol.appendChild(pNew);

  cols.append(oldCol, newCol);
  row.appendChild(cols);
  const acc = state.accepted.get(change.id) !== false;
  markRow(row, acc);
  return row;
}

function markRow(row, acc) {
  row.classList.toggle('rejected', !acc);
  for (const btn of $$('.mini', row)) {
    btn.classList.toggle('on', (btn.dataset.v === 'yes') === acc);
    if (!acc && btn.dataset.v === 'no') btn.classList.add('off');
  }
}

function renderTable() {
  const rows = $('#rows');
  rows.textContent = '';
  if (!state.changes.length) {
    rows.appendChild(emptyState(T[state.lang].none, T[state.lang].same));
    return;
  }
  let pending = [];
  for (const op of state.ops) {
    if (op.type === 'eq') { pending.push(op); continue; }
    if (state.ctx && pending.length) rows.appendChild(contextRow(pending));
    pending = [];
    rows.appendChild(changeRow(op.change));
  }
}

function contextRow(pending) {
  const div = document.createElement('div');
  div.className = 'context';
  const first = state.b.blocks[pending[0].bi];
  const text = first ? first.text.slice(0, 60) + (first.text.length > 60 ? '…' : '') : '';
  div.textContent = pending.length > 1 ? `${text} · ${T[state.lang].ctxMore(pending.length)}` : text;
  return div;
}

function emptyState(title, sub) {
  const div = document.createElement('div');
  div.className = 'empty-state';
  const b = document.createElement('b');
  b.textContent = title;
  div.appendChild(b);
  if (sub) div.appendChild(document.createTextNode(sub));
  return div;
}

/* ---------------------------------------------------------------- numbers */

function renderNumbers(numCount, articleCount) {
  const list = $('#numList');
  list.textContent = '';
  const rows = [];
  for (const c of state.changes) for (const n of c.nums) rows.push(Object.assign({ where: whereOf(c) }, n));
  if (!rows.length) {
    list.appendChild(emptyState(T[state.lang].noneNumbers, T[state.lang].noneNumbersSub));
    return;
  }
  const order = { money: 0, rate: 1, date: 2, count: 3, article: 4 };
  rows.sort((x, y) => (order[x.unit] ?? 9) - (order[y.unit] ?? 9));
  for (const r of rows) {
    const item = document.createElement('div');
    item.className = 'num-item';
    const unit = document.createElement('span');
    unit.className = 'unit ' + r.unit;
    unit.textContent = T[state.lang]['unit' + r.unit[0].toUpperCase() + r.unit.slice(1)] || r.unit;
    const body = document.createElement('div');
    const change = document.createElement('div');
    change.className = 'change';
    if (r.before) {
      const s = document.createElement('s');
      s.textContent = r.before;
      change.appendChild(s);
    }
    if (r.before && r.after) change.appendChild(document.createTextNode(' → '));
    if (r.after) {
      const ins = document.createElement('ins');
      ins.textContent = r.after;
      change.appendChild(ins);
    }
    body.appendChild(change);
    const ctx = document.createElement('div');
    ctx.className = 'ctx';
    ctx.textContent = (r.ctxNew || r.ctxOld || '').replace(/⟦|⟧/g, '');
    body.appendChild(ctx);
    item.append(unit, body);
    list.appendChild(item);
  }
}

/* ---------------------------------------------------------------- review */

function renderReview() {
  const list = $('#reviewList');
  list.textContent = '';
  if (!state.changes.length) {
    list.appendChild(emptyState(T[state.lang].none, T[state.lang].same));
  }
  for (const c of state.changes) {
    const item = document.createElement('div');
    item.className = 'review-item';
    item.dataset.id = c.id;
    const txt = document.createElement('div');
    txt.className = 'txt';
    const small = document.createElement('span');
    small.className = 'small';
    const badge = document.createElement('span');
    badge.className = 'badge ' + c.type;
    badge.textContent = T[state.lang][c.type];
    small.appendChild(badge);
    small.appendChild(document.createTextNode('  ' + whereOf(c)));
    txt.appendChild(small);
    const p = document.createElement('p');
    p.appendChild(paint(c.segsNew.length ? c.segsNew : c.segsOld, c.segsNew.length ? 'new' : 'old'));
    txt.appendChild(p);

    const sw = document.createElement('div');
    sw.className = 'sw';
    const box = document.createElement('div');
    box.className = 'switch';
    for (const [v, label] of [[true, T[state.lang].accept], [false, T[state.lang].reject]]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.v = v ? 'yes' : 'no';
      b.textContent = label;
      b.addEventListener('click', () => decide(c.id, v));
      box.appendChild(b);
    }
    sw.appendChild(box);
    item.append(txt, sw);
    const acc = state.accepted.get(c.id) !== false;
    for (const b of $$('button', box)) b.classList.toggle('on', (b.dataset.v === 'yes') === acc);
    item.classList.toggle('rejected', !acc);
    list.appendChild(item);
  }
  updateReviewHint();
}

function updateReviewHint() {
  const total = state.changes.length;
  const rejected = state.changes.filter((c) => state.accepted.get(c.id) === false).length;
  const hint = $('#reviewHint');
  if (!total) { hint.textContent = ''; return; }
  if (!rejected) hint.textContent = T[state.lang].allAccepted;
  else if (rejected === total) hint.textContent = T[state.lang].allRejected;
  else hint.textContent = T[state.lang].someRejected(rejected);
  $('#finalHint').textContent = (rejected ? T[state.lang].finalDiff(rejected) : T[state.lang].finalSame)
    + ' ' + (state.lang === 'ko' ? '표는 행 순서대로 문단으로 펼쳐집니다.' : 'Table cells unfold into paragraphs in row order.');
}

function decide(id, accepted) {
  state.accepted.set(id, accepted);
  for (const row of $$(`.row[data-id="${id}"], .review-item[data-id="${id}"]`)) {
    if (row.classList.contains('row')) markRow(row, accepted);
    else {
      row.classList.toggle('rejected', !accepted);
      for (const b of $$('button', row)) b.classList.toggle('on', (b.dataset.v === 'yes') === accepted);
    }
  }
  updateReviewHint();
}

/* ---------------------------------------------------------------- facts */

function renderFacts() {
  const dl = $('#factsList');
  dl.textContent = '';
  const add = (k, v) => {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  };
  const cells = state.b.blocks.filter((b) => b.kind === 'cell').length;
  add(T[state.lang].paraCount, state.b.paragraphs.toLocaleString());
  add(T[state.lang].cellCount, cells.toLocaleString());
  add(T[state.lang].charCount, state.b.chars.toLocaleString());
  add(T[state.lang].changed, state.changes.length.toLocaleString());
  add(T[state.lang].numbers, String(state.changes.reduce((n, c) => n + c.nums.length, 0)));
  add(T[state.lang].elapsed, state.ms + 'ms');
}

/* ---------------------------------------------------------------- export */

function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(T[state.lang].exported);
}

const baseName = (name) => String(name || 'document').replace(/\.[^.]+$/, '');

function tableRows() {
  return state.changes.map((c) => ({
    old: markedRuns(c.segsOld),
    new: markedRuns(c.segsNew),
  }));
}

function exportTableDocx() {
  const bytes = docxFromTable(tableRows(), {
    title: T[state.lang].printTitle,
    oldHead: T[state.lang].oldSide,
    newHead: T[state.lang].newSide,
    mark: state.strike ? 'strike' : 'underline',
  });
  download(baseName(state.b.name) + (state.lang === 'ko' ? '_대비표.docx' : '_changes.docx'), bytes, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

function exportCsv() {
  const head = state.lang === 'ko'
    ? ['번호', '유형', '위치', '현행', '개정안', '숫자 변경']
    : ['No', 'Type', 'Where', 'Current', 'Revision', 'Numbers'];
  const rows = [head];
  state.changes.forEach((c, i) => {
    rows.push([
      String(i + 1),
      T[state.lang][c.type],
      whereOf(c),
      c.oldText,
      c.newText,
      c.nums.map((n) => `${n.before || ''}→${n.after || ''}`).join(' / '),
    ]);
  });
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  download(baseName(state.b.name) + (state.lang === 'ko' ? '_변경목록.csv' : '_changes.csv'), '\ufeff' + csv, 'text/csv;charset=utf-8');
}

function finalTextBlocks() {
  return finalBlocks(state.ops, state.a, state.b, state.accepted);
}

function exportFinalDocx() {
  const blocks = finalTextBlocks();
  download(baseName(state.b.name) + (state.lang === 'ko' ? '_최종본.docx' : '_final.docx'), docxFromText(blocks, ''), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

function exportFinalTxt() {
  const blocks = finalTextBlocks();
  const text = blocks.map((b) => (b.label ? `[${b.label}] ` : '') + b.text).join('\n\n');
  download(baseName(state.b.name) + (state.lang === 'ko' ? '_최종본.txt' : '_final.txt'), text, 'text/plain;charset=utf-8');
}

/* ---------------------------------------------------------------- print */

function buildPrint() {
  const root = $('#printRoot');
  root.textContent = '';
  const h1 = document.createElement('h1');
  h1.textContent = T[state.lang].printTitle;
  root.appendChild(h1);
  const meta = document.createElement('div');
  meta.className = 'meta';
  const date = new Date().toLocaleDateString(state.lang === 'ko' ? 'ko-KR' : 'en-GB');
  meta.textContent = `${T[state.lang].printMeta(state.a.name, state.b.name)} · ${date}`;
  root.appendChild(meta);
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const label of [T[state.lang].oldSide, T[state.lang].newSide]) {
    const th = document.createElement('th');
    th.textContent = label;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const c of state.changes) {
    const tr = document.createElement('tr');
    const tdOld = document.createElement('td');
    if (c.type !== 'add') tdOld.appendChild(paint(c.segsOld, 'old'));
    const tdNew = document.createElement('td');
    if (c.type !== 'del') tdNew.appendChild(paint(c.segsNew, 'new'));
    tr.append(tdOld, tdNew);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  root.appendChild(table);
}

function doPrint() {
  if (!state.changes.length) { toast(T[state.lang].over); return; }
  buildPrint();
  toast(T[state.lang].printing);
  setTimeout(() => window.print(), 60);
}

/* ---------------------------------------------------------------- wire */

function init() {
  let lang = 'ko';
  try {
    const saved = localStorage.getItem('redline-lang');
    if (saved === 'en' || saved === 'ko') lang = saved;
    else if ((navigator.language || '').toLowerCase().startsWith('en')) lang = 'en';
  } catch (err) { /* private mode */ }
  const asked = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
  if (asked === 'en' || asked === 'ko') lang = asked;
  setLang(lang);

  $('#lang').addEventListener('click', () => setLang(state.lang === 'ko' ? 'en' : 'ko'));

  for (const slot of ['a', 'b']) {
    const input = $(slot === 'a' ? '#fileA' : '#fileB');
    const drop = $(slot === 'a' ? '#dropA' : '#dropB');
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (file) takeFile(slot, file);
    });
    for (const evt of ['dragenter', 'dragover']) {
      drop.addEventListener(evt, (e) => { e.preventDefault(); drop.classList.add('over'); });
    }
    for (const evt of ['dragleave', 'dragend']) {
      drop.addEventListener(evt, () => drop.classList.remove('over'));
    }
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) takeFile(slot, file);
    });
  }
  for (const evt of ['dragover', 'drop']) {
    window.addEventListener(evt, (e) => { if (e.target.closest && e.target.closest('.drop')) return; e.preventDefault(); });
  }

  $('#compareBtn').addEventListener('click', compare);
  $('#resetBtn').addEventListener('click', () => {
    state.a = null; state.b = null; state.files = { a: null, b: null };
    state.ops = []; state.changes = []; state.accepted = new Map();
    document.body.classList.remove('has-result');
    fillCard('a', null); fillCard('b', null); updateReady();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  $('#sampleBtn').addEventListener('click', () => {
    const pair = samplePair(state.lang);
    state.a = pair.a;
    state.b = pair.b;
    state.files = { a: { name: pair.a.name }, b: { name: pair.b.name } };
    fillCard('a', { name: pair.a.name });
    fillCard('b', { name: pair.b.name });
    updateReady();
    compare();
  });

  $('#pasteBtn').addEventListener('click', () => {
    const a = $('#pasteA').value.trim();
    const b = $('#pasteB').value.trim();
    if (!a || !b) { toast(T[state.lang].needBoth); return; }
    state.a = parseText(a, state.lang === 'ko' ? '붙여넣은 현행' : 'pasted current');
    state.b = parseText(b, state.lang === 'ko' ? '붙여넣은 개정안' : 'pasted revision');
    state.files = { a: { name: state.a.name }, b: { name: state.b.name } };
    fillCard('a', { name: state.a.name });
    fillCard('b', { name: state.b.name });
    updateReady();
    compare();
  });

  for (const tab of $$('.tab')) {
    tab.addEventListener('click', () => {
      for (const other of $$('.tab')) other.setAttribute('aria-selected', String(other === tab));
      for (const panel of $$('.panel')) panel.classList.toggle('on', panel.id === 'panel-' + tab.dataset.tab);
    });
  }

  $('#optContext').addEventListener('change', (e) => { state.ctx = e.target.checked; renderTable(); });
  $('#optStrike').addEventListener('change', (e) => {
    state.strike = e.target.checked;
    document.documentElement.dataset.mark = state.strike ? 'strike' : 'underline';
  });
  document.documentElement.dataset.mark = 'strike';

  $('#printBtn').addEventListener('click', doPrint);
  $('#expPrint').addEventListener('click', doPrint);
  $('#expDocxTable').addEventListener('click', exportTableDocx);
  $('#expCsv').addEventListener('click', exportCsv);
  $('#expDocxFinal').addEventListener('click', exportFinalDocx);
  $('#expTxtFinal').addEventListener('click', exportFinalTxt);
  $('#expDocxNew').addEventListener('click', () => {
    download(baseName(state.b.name) + '_revision.docx', docxFromText(state.b.blocks, ''), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  });

  $('#allYes').addEventListener('click', () => {
    for (const c of state.changes) state.accepted.set(c.id, true);
    renderTable(); renderReview();
  });
  $('#allNo').addEventListener('click', () => {
    for (const c of state.changes) state.accepted.set(c.id, false);
    renderTable(); renderReview();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.changes.length) {
      document.body.classList.remove('has-result');
      window.scrollTo({ top: 0 });
    }
  });
  updateReady();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
}

init();
