/* Sweep — the screen.
 *
 * One ledger, kept in this browser only. Everything here is drawing and
 * reading the same core.js functions the tests use. No request leaves the tab.
 */

import {
  KINDS, STATUSES, today, parseDay, daysBetween, money,
  statusOf, nextStatus, nextDate, nextLabelKey, summarize, sortEntries, countByStatus,
  esc, buildICS, toCSV, fromCSV, cleanEntry, applyStatus, makeId, isActive,
} from './core.js';
import { sampleEntries } from './sample.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const KEY = 'sweep:v1';
const LANG_KEY = 'sweep-lang';

/* ---------------- words ---------------- */

const T = {
  ko: {
    today: '오늘', over: '지남', dday: (n) => `D-${n}`,
    unit: (n) => `${n}건`,
    boardToday: '오늘 마감',
    boardMoney: '이번 달 당첨금',
    boardPending: '수령 대기',
    boardNote: (n) => `장부 ${n}건`,
    subToday: (week, over) => `이번 주 ${week}건` + (over ? ` · 지난 기한 ${over}건` : ''),
    subMoney: (n) => `이번 달 당첨 ${n}건`,
    subPending: (n, fade) => (n ? `${n}건` + (fade ? ` · 기한 임박 ${fade}건` : ' · 기한 지난 것 포함') : '당첨 기록 없음'),
    fadeFlag: '놓치면 사라지는 돈',
    fadeText: (n, sum) => `수령·후기 기한이 3일 안이거나 이미 지난 당첨 <b>${n}건</b> · <b>${sum}</b>`,
    fadeBtn: '보기',
    nextEmptyTitle: '지금 급한 건이 없습니다',
    nextEmptyDesc: '기록을 넣으면 마감·수령·후기 기한이 가까운 순서로 여기에 올라옵니다.',
    nextEmptyAdd: '응모 한 건 적기',
    ledgerEmptyTitle: '장부가 비어 있습니다',
    ledgerEmptyDesc: '체험단·공모전·설문·경품, 어디서 응모했든 한 줄씩 적어 두면 마감과 당첨금이 한 화면에 모입니다.',
    emptySample: '예시 장부로 먼저 보기',
    tabs: { all: '전체', idea: '응모 전', sent: '응모함', won: '당첨', done: '끝난 것' },
    status: { idea: '응모 전', sent: '응모함', won: '당첨', lost: '탈락', got: '수령 완료' },
    kind: { contest: '공모전', sample: '체험단', survey: '설문', giveaway: '경품', etc: '기타' },
    dateLabel: { deadline: '응모 마감', claimBy: '수령 기한', reviewBy: '후기 기한' },
    advance: { idea: '응모함으로', sent: '결과 입력', won: '수령 완료', got: '', lost: '' },
    advanceToast: { sent: '응모함으로 옮겼습니다', won: '당첨으로 옮겼습니다', got: '수령 완료로 옮겼습니다' },
    noDate: '기한 없음',
    chartTitle: '월별 당첨금',
    chartAria: (y) => `${y}년 월별 당첨금 막대 그래프`,
    chartNote: (n) => `최근 12개월 · 당첨 ${n}건`,
    yrEntries: '올해 응모',
    yrWins: '당첨',
    yrRate: '승률',
    yrGot: '받은 금액',
    yrPending: '아직 안 받은 돈',
    yrMonth: '이번 달',
    nothing: '—',
    newTitle: '응모 기록',
    editTitle: '기록 고치기',
    save: '저장', saved: '저장했습니다', deleted: '삭제했습니다',
    deleteQ: '이 기록을 지울까요? 되돌릴 수 없습니다.',
    clearQ: '장부의 모든 기록을 지울까요? 되돌릴 수 없습니다. 먼저 백업하는 것을 권합니다.',
    cleared: '장부를 비웠습니다',
    sampleLoaded: '예시 15건을 넣었습니다. 마음대로 고치거나 지우세요.',
    sampleRemoved: '예시를 지웠습니다',
    haveRecords: '이미 기록이 있습니다. 예시는 빈 장부에서만 넣습니다.',
    sampleBtn: '예시 장부로 먼저 보기',
    sampleRemoveBtn: '예시 지우기',
    exported: (name) => `${name} 파일을 내려받았습니다`,
    noEvents: '내보낼 기한이 없습니다. 날짜가 있는 기록을 먼저 넣어 주세요.',
    imported: (n, skip) => `${n}건을 더했습니다` + (skip ? ` · ${skip}건은 건너뜀` : ''),
    importFail: '파일을 읽지 못했습니다. Sweep에서 내보낸 CSV·JSON인지 확인해 주세요.',
    badCSV: '이름(제목) 열을 찾지 못했습니다. 첫 줄에 머리글이 있는지 확인해 주세요.',
    storageFail: '브라우저 저장 공간이 가득 찼습니다. 백업 후 오래된 기록을 지워 주세요.',
    statusHint: '당첨이면 수령 기한을, 체험단이면 후기 기한을 적어 두면 놓치는 돈이 줄어듭니다.',
    checksEmpty: '준비물이 없습니다',
    checkPh: '예: 통장 사본',
    linkOpen: '공고 열기',
    titleRequired: '이름을 적어 주세요',
    footnote: '기록은 이 브라우저에만 저장됩니다.',
    langBtn: 'EN',
  },
  en: {
    today: 'Today', over: 'late', dday: (n) => `D-${n}`,
    unit: (n) => `${n}`,
    boardToday: 'Due today',
    boardMoney: 'Won this month',
    boardPending: 'Waiting to claim',
    boardNote: (n) => `${n} in the ledger`,
    subToday: (week, over) => `${week} this week` + (over ? ` · ${over} past` : ''),
    subMoney: (n) => `${n} wins this month`,
    subPending: (n, fade) => (n ? `${n} win${n === 1 ? '' : 's'}` + (fade ? ` · ${fade} running out` : ' · incl. past due') : 'no wins yet'),
    fadeFlag: 'Money running out',
    fadeText: (n, sum) => `<b>${n}</b> win${n > 1 ? 's' : ''} past the claim or review date, or within three days of it · <b>${sum}</b>`,
    fadeBtn: 'Show',
    nextEmptyTitle: 'Nothing urgent right now',
    nextEmptyDesc: 'Add an entry and its deadline, claim date and review date line up here, closest first.',
    nextEmptyAdd: 'Add an entry',
    ledgerEmptyTitle: 'The ledger is empty',
    ledgerEmptyDesc: 'Sample campaigns, contests, surveys, giveaways — one line each, wherever you entered, and the deadlines and prize money sit on one screen.',
    emptySample: 'Look at an example ledger',
    tabs: { all: 'All', idea: 'Not yet', sent: 'Entered', won: 'Won', done: 'Done' },
    status: { idea: 'Not yet', sent: 'Entered', won: 'Won', lost: 'Lost', got: 'Claimed' },
    kind: { contest: 'Contest', sample: 'Sample', survey: 'Survey', giveaway: 'Giveaway', etc: 'Other' },
    dateLabel: { deadline: 'Entry deadline', claimBy: 'Claim by', reviewBy: 'Review by' },
    advance: { idea: 'Mark entered', sent: 'Record result', won: 'Mark claimed', got: '', lost: '' },
    advanceToast: { sent: 'Marked as entered', won: 'Marked as won', got: 'Marked as claimed' },
    noDate: 'No date',
    chartTitle: 'Prize money by month',
    chartAria: (y) => `Bar chart of prize money won by month in ${y}`,
    chartNote: (n) => `Last 12 months · ${n} win${n === 1 ? '' : 's'}`,
    yrEntries: 'Entered this year',
    yrWins: 'Won',
    yrRate: 'Hit rate',
    yrGot: 'Received',
    yrPending: 'Still to claim',
    yrMonth: 'This month',
    nothing: '—',
    newTitle: 'New entry',
    editTitle: 'Edit entry',
    save: 'Save', saved: 'Saved', deleted: 'Deleted',
    deleteQ: 'Delete this entry? This cannot be undone.',
    clearQ: 'Delete every entry in the ledger? This cannot be undone. Back up first.',
    cleared: 'Ledger emptied',
    sampleLoaded: '15 example entries added. Edit or delete them freely.',
    sampleRemoved: 'Examples removed',
    haveRecords: 'You already have records. Examples are only added to an empty ledger.',
    sampleBtn: 'Look at an example ledger',
    sampleRemoveBtn: 'Remove the examples',
    exported: (name) => `Downloaded ${name}`,
    noEvents: 'No dates to export yet. Add an entry with a date first.',
    imported: (n, skip) => `Added ${n}` + (skip ? ` · skipped ${skip}` : ''),
    importFail: 'Could not read the file. Check that it is a CSV or JSON exported from Sweep.',
    badCSV: 'No title column found. Check that the first row has headers.',
    storageFail: 'Browser storage is full. Back up, then delete older entries.',
    statusHint: 'A claim date for wins and a review date for samples is where money usually leaks.',
    checksEmpty: 'Nothing to prepare',
    checkPh: 'e.g. bank statement copy',
    linkOpen: 'Open the page',
    titleRequired: 'Give it a name',
    footnote: 'Records stay in this browser.',
    langBtn: '한국어',
  },
};

let lang = 'ko';
try {
  const saved = localStorage.getItem(LANG_KEY);
  if (saved === 'ko' || saved === 'en') lang = saved;
  else if ((navigator.language || '').toLowerCase().startsWith('en')) lang = 'en';
} catch (err) { /* private mode */ }

const t = () => T[lang];

/* ---------------- state ---------------- */

let entries = [];
let isSample = false;
let filter = 'all';
let editingId = null;
let draftChecks = [];

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    const list = Array.isArray(data) ? data : data && data.entries;
    if (Array.isArray(list)) entries = list.map((item) => cleanEntry(item));
    isSample = Boolean(data && data.sample);
  } catch (err) {
    entries = [];
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, sample: isSample, entries, savedAt: new Date().toISOString() }));
    return true;
  } catch (err) {
    toast(t().storageFail);
    return false;
  }
}

const byId = (id) => entries.find((entry) => entry.id === id) || null;

/* ---------------- formatting ---------------- */

function humanDay(iso) {
  const d = parseDay(iso);
  if (!d) return '';
  return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-GB', {
    month: 'short', day: 'numeric',
  }).format(d);
}

function longToday() {
  return new Intl.DateTimeFormat(lang === 'ko' ? 'ko-KR' : 'en-GB', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  }).format(new Date());
}

function whenChip(target) {
  const gap = daysBetween(today(), target);
  if (gap == null) return { top: '—', bottom: '', cls: 'past' };
  if (gap === 0) return { top: t().today, bottom: '', cls: 'hot' };
  if (gap > 0) {
    return {
      top: t().dday(gap),
      bottom: gap === 1 ? (lang === 'ko' ? '내일' : 'tomorrow') : (lang === 'ko' ? `${gap}일 뒤` : `in ${gap}d`),
      cls: gap <= 2 ? 'hot' : gap <= 7 ? 'soon' : '',
    };
  }
  return { top: `D+${-gap}`, bottom: t().over, cls: 'past' };
}

function moneyOrDash(value) {
  return Number(value) > 0 ? money(value, lang) : t().nothing;
}

/* ---------------- render: board ---------------- */

function renderBoard() {
  const s = summarize(entries, today());
  const board = $('#board');
  board.innerHTML = `
    <div class="board-top">
      <span class="day">${esc(longToday())}</span>
      <span class="tag">TODAY</span>
      <span class="note">${esc(t().boardNote(entries.length))}</span>
    </div>
    <div class="stats">
      <div class="stat today${s.todayDue ? '' : ' zero'}">
        <div class="label">${esc(t().boardToday)}</div>
        <div class="value">${esc(s.todayDue ? t().unit(s.todayDue) : (lang === 'ko' ? '0건' : '0'))}</div>
        <div class="sub">${esc(t().subToday(s.weekDue - s.todayDue > 0 ? s.weekDue - s.todayDue : 0, s.overdue))}</div>
      </div>
      <div class="stat money${s.monthWonSum ? '' : ' zero'}">
        <div class="label">${esc(t().boardMoney)}</div>
        <div class="value">${esc(money(s.monthWonSum, lang))}</div>
        <div class="sub">${esc(t().subMoney(s.monthWon))}</div>
      </div>
      <div class="stat claim${s.pendingSum ? '' : ' zero'}">
        <div class="label">${esc(t().boardPending)}</div>
        <div class="value">${esc(money(s.pendingSum, lang))}</div>
        <div class="sub">${esc(t().subPending(s.pending, s.fading))}</div>
      </div>
    </div>`;
  $("#board").setAttribute('aria-label', `${t().boardToday} ${s.todayDue}, ${t().boardMoney} ${money(s.monthWonSum, lang)}, ${t().boardPending} ${money(s.pendingSum, lang)}`);
  renderFade(s);
}

function renderFade(s) {
  const host = $('#fade');
  if (!s.fading) { host.innerHTML = ''; return; }
  host.innerHTML = `
    <div class="fade-strip">
      <div class="fx">
        <span class="flag">${esc(t().fadeFlag)}</span>
        <span class="txt">${t().fadeText(s.fading, money(s.fadingSum, lang))}</span>
      </div>
      <button class="btn small" type="button" data-act="filter-won">${esc(t().fadeBtn)}</button>
    </div>`;
}

/* ---------------- render: next up ---------------- */

function upcoming() {
  const now = today();
  return entries
    .filter((entry) => isActive(entry) && nextDate(entry))
    .map((entry) => ({ entry, gap: daysBetween(now, nextDate(entry)), target: nextDate(entry) }))
    .filter((row) => row.gap != null && row.gap <= 7)
    .sort((a, b) => a.gap - b.gap || (a.target < b.target ? -1 : 1));
}

function renderNext() {
  const host = $('#next-list');
  const rows = upcoming();
  if (!rows.length) {
    host.innerHTML = `
      <div class="empty">
        <h3>${esc(t().nextEmptyTitle)}</h3>
        <p>${esc(t().nextEmptyDesc)}</p>
        <div class="cta-row">
          <button class="btn primary" type="button" data-act="add">${esc(t().nextEmptyAdd)}</button>
        </div>
      </div>`;
    return;
  }
  host.innerHTML = `
    <div class="next-card">
      ${rows.map(({ entry, target }) => {
        const chip = whenChip(target);
        const key = nextLabelKey(entry);
        const action = t().advance[statusOf(entry)] || '';
        return `
        <div class="next-row" role="button" tabindex="0" data-act="edit" data-id="${esc(entry.id)}">
          <span class="when ${chip.cls}"><b>${esc(chip.top)}</b><span>${esc(chip.bottom || '')}</span></span>
          <span class="next-body">
            <span class="t">${esc(entry.title)}</span>
            <span class="m">${esc(t().dateLabel[key])} · ${esc(humanDay(target))}${entry.org ? ` · ${esc(entry.org)}` : ''}${Number(entry.value) ? ` · ${esc(money(entry.value, lang))}` : ''}</span>
          </span>
          ${action ? `<button class="btn small act" type="button" data-act="advance" data-id="${esc(entry.id)}">${esc(action)}</button>` : `<span class="pill p-${esc(statusOf(entry))} act">${esc(t().status[statusOf(entry)])}</span>`}
        </div>`;
      }).join('')}
    </div>`;
}

/* ---------------- render: ledger ---------------- */

function renderTabs() {
  const counts = countByStatus(entries);
  const tabs = [
    ['all', entries.length],
    ['idea', counts.idea],
    ['sent', counts.sent],
    ['won', counts.won],
    ['done', counts.got + counts.lost],
  ];
  $('#tabs').innerHTML = tabs.map(([key, n]) => `
    <button class="tab" type="button" data-act="tab" data-value="${key}" aria-pressed="${filter === key}">
      ${esc(t().tabs[key])} <b>${n}</b>
    </button>`).join('');
}

function filtered() {
  const list = sortEntries(entries, today());
  if (filter === 'all') return list;
  if (filter === 'done') return list.filter((entry) => ['got', 'lost'].includes(statusOf(entry)));
  return list.filter((entry) => statusOf(entry) === filter);
}

function renderLedger() {
  const host = $('#ledger-list');
  const list = filtered();
  if (!list.length) {
    host.innerHTML = entries.length
      ? `<div class="empty"><h3>${esc(t().ledgerEmptyTitle)}</h3><p>${esc(t().nextEmptyDesc)}</p></div>`
      : `<div class="empty">
          <h3>${esc(t().ledgerEmptyTitle)}</h3>
          <p>${esc(t().ledgerEmptyDesc)}</p>
          <div class="cta-row">
            <button class="btn primary" type="button" data-act="add">${esc(t().nextEmptyAdd)}</button>
            <button class="btn" type="button" data-act="sample">${esc(t().emptySample)}</button>
          </div>
        </div>`;
    return;
  }
  host.innerHTML = list.map((entry) => {
    const s = statusOf(entry);
    const date = nextDate(entry);
    const key = nextLabelKey(entry);
    const bits = [];
    if (date) bits.push(`<span class="d">${esc(t().dateLabel[key])} ${esc(humanDay(date))}</span>`);
    else if (s === 'lost') bits.push(`<span class="d">${esc(humanDay(entry.wonAt || ''))}</span>`);
    bits.push(`<span>${esc(t().kind[entry.kind] || entry.kind)}</span>`);
    if (entry.org) bits.push(`<span class="org">${esc(entry.org)}</span>`);
    if (entry.checklist && entry.checklist.length) {
      const done = entry.checklist.filter((item) => item.done).length;
      bits.push(`<span>${done}/${entry.checklist.length}</span>`);
    }
    return `
      <button class="row s-${s}" type="button" data-act="edit" data-id="${esc(entry.id)}">
        <span class="bar"></span>
        <span class="main">
          <span class="t">${esc(entry.title)}</span>
          <span class="meta">${bits.join('')}</span>
        </span>
        <span class="right">
          <span class="pill p-${s}">${esc(t().status[s])}</span>
          <span class="amt">${esc(Number(entry.value) ? money(entry.value, lang) : '')}</span>
        </span>
      </button>`;
  }).join('');
}

/* ---------------- render: year ---------------- */

function renderYear() {
  const s = summarize(entries, today());
  const chart = $('#chart');
  const max = Math.max(1, ...s.months.map((month) => month.sum));
  const nowKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  chart.innerHTML = s.months.map((month) => {
    const height = month.sum ? Math.max(6, Math.round((month.sum / max) * 100)) : 2;
    const label = lang === 'ko' ? `${Number(month.key.slice(5))}월` : new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(parseDay(`${month.key}-01`));
    return `<span class="bar-wrap${month.key === nowKey ? ' now' : ''}" title="${esc(label)} · ${esc(money(month.sum, lang))}">
      <span class="bar-col${month.sum ? ' has' : ''}" style="height:${height}%"></span>
      <span class="bar-lbl">${esc(label.replace('월', ''))}</span>
    </span>`;
  }).join('');
  chart.setAttribute('aria-label', t().chartAria(new Date().getFullYear()));
  chart.setAttribute('role', 'img');
  $('#chart-note').textContent = t().chartNote(s.months.reduce((acc, month) => acc + month.count, 0));

  const rate = s.winRate == null ? '—' : `${Math.round(s.winRate * 100)}%`;
  $('#year-rows').innerHTML = `
    <div class="yr"><span>${esc(t().yrEntries)}</span><b>${esc(lang === 'ko' ? `${s.yearSent}건` : String(s.yearSent))}</b></div>
    <div class="yr"><span>${esc(t().yrWins)}</span><b>${esc(lang === 'ko' ? `${s.yearWon}건` : String(s.yearWon))}</b></div>
    <div class="yr"><span>${esc(t().yrRate)}</span><b>${esc(rate)}</b></div>
    <div class="yr"><span>${esc(t().yrGot)}</span><b>${esc(money(s.yearGotSum, lang))}</b></div>
    <div class="yr"><span>${esc(t().yrPending)}</span><b>${esc(money(s.pendingSum, lang))}</b></div>
    <div class="yr"><span>${esc(t().yrMonth)}</span><b>${esc(lang === 'ko' ? `${s.monthSent}건 응모 · ${s.monthWon}건 당첨` : `${s.monthSent} entered · ${s.monthWon} won`)}</b></div>`;
}

/* ---------------- render all ---------------- */

function renderAll() {
  renderBoard();
  renderNext();
  renderTabs();
  renderLedger();
  renderYear();
  const sampleBtn = $('[data-act="sample"]');
  if (sampleBtn) {
    const visible = !entries.length || isSample;
    sampleBtn.hidden = !visible;
    const koLabel = isSample && entries.length ? T.ko.sampleRemoveBtn : T.ko.sampleBtn;
    const enLabel = isSample && entries.length ? T.en.sampleRemoveBtn : T.en.sampleBtn;
    sampleBtn.dataset.ko = koLabel;
    sampleBtn.dataset.en = enLabel;
    sampleBtn.textContent = lang === 'ko' ? koLabel : enLabel;
  }
}

/* ---------------- language ---------------- */

function applyStaticLang() {
  document.documentElement.lang = lang;
  document.documentElement.dataset.lang = lang;
  for (const node of $$('[data-ko]')) {
    const value = lang === 'ko' ? node.dataset.ko : node.dataset.en;
    if (value != null) node.innerHTML = value;
  }
  for (const node of $$('[data-ph-ko]')) {
    node.setAttribute('placeholder', lang === 'ko' ? node.dataset.phKo : node.dataset.phEn);
  }
  $('#lang').textContent = t().langBtn;
  $('#lang').setAttribute('aria-label', lang === 'ko' ? 'Switch to English' : '한국어로 전환');
}

function setLang(next) {
  const sheetOpen = !$('#sheet').hidden;
  if (sheetOpen && $('#f-checks .chk-row')) draftChecks = collectChecks();
  lang = next;
  try { localStorage.setItem(LANG_KEY, lang); } catch (err) { /* ignore */ }
  applyStaticLang();
  renderAll();
  if (sheetOpen) fillSheet();
}

/* ---------------- sheet ---------------- */

function openSheet(id) {
  editingId = id || null;
  const entry = id ? byId(id) : null;
  draftChecks = entry && entry.checklist ? entry.checklist.map((item) => ({ ...item })) : [];
  $('#sheet-title').textContent = entry ? t().editTitle : t().newTitle;
  fillSheet(entry);
  $('#sheet').hidden = false;
  document.body.style.overflow = 'hidden';
  window.setTimeout(() => $('#f-title').focus(), 30);
}

function fillSheet(entry = editingId ? byId(editingId) : null) {
  const e = entry || {
    title: '', kind: 'contest', status: 'sent', value: '', deadline: '', claimBy: '', reviewBy: '', org: '', link: '', note: '',
  };
  $('#f-title').value = e.title || '';
  $('#f-value').value = e.value ? e.value : '';
  $('#f-org').value = e.org || '';
  $('#f-deadline').value = e.deadline || '';
  $('#f-claim').value = e.claimBy || '';
  $('#f-review').value = e.reviewBy || '';
  $('#f-link').value = e.link || '';
  $('#f-note').value = e.note || '';
  setSeg('#f-kind', KINDS.includes(e.kind) ? e.kind : 'etc');
  setSeg('#f-status', STATUSES.includes(e.status) ? e.status : 'sent');
  renderChecks();
  $('#status-hint').textContent = t().statusHint;
  $('[data-act="delete"]').hidden = !editingId;
  $('[data-act="delete"]').textContent = lang === 'ko' ? '삭제' : 'Delete';
  $('#entry-form').querySelector('[type="submit"]').textContent = t().save;
  $('#sheet-title').textContent = editingId ? t().editTitle : t().newTitle;
}

function setSeg(sel, value) {
  for (const button of $$(sel + ' button')) {
    button.setAttribute('aria-pressed', String(button.dataset.value === value));
  }
}

function segValue(sel) {
  const active = $(sel + ' button[aria-pressed="true"]');
  return active ? active.dataset.value : '';
}

function renderChecks() {
  const host = $('#f-checks');
  if (!draftChecks.length) {
    host.innerHTML = `<div class="hint-inline">${esc(t().checksEmpty)}</div>`;
    return;
  }
  host.innerHTML = draftChecks.map((item, index) => `
    <div class="chk-row">
      <input type="checkbox" data-check="${index}" aria-label="${esc(item.t || t().checkPh)}" ${item.done ? 'checked' : ''} />
      <input type="text" data-check-text="${index}" maxlength="120" value="${esc(item.t)}" placeholder="${esc(t().checkPh)}" />
      <button class="rm" type="button" data-act="rm-check" data-index="${index}" aria-label="Remove">×</button>
    </div>`).join('');
}

function collectChecks() {
  return $$('#f-checks .chk-row').map((row) => {
    const text = row.querySelector('[data-check-text]').value.trim();
    const done = row.querySelector('[type="checkbox"]').checked;
    return text ? { t: text.slice(0, 120), done } : null;
  }).filter(Boolean);
}

function closeSheet() {
  $('#sheet').hidden = true;
  document.body.style.overflow = '';
  editingId = null;
  draftChecks = [];
}

function submitForm(event) {
  event.preventDefault();
  const title = $('#f-title').value.trim();
  if (!title) {
    $('#f-title').focus();
    toast(t().titleRequired);
    return;
  }
  const now = today();
  const previous = editingId ? byId(editingId) : null;
  const raw = {
    id: previous ? previous.id : makeId(),
    title,
    org: $('#f-org').value,
    kind: segValue('#f-kind') || 'etc',
    status: segValue('#f-status') || 'sent',
    value: $('#f-value').value,
    deadline: $('#f-deadline').value,
    claimBy: $('#f-claim').value,
    reviewBy: $('#f-review').value,
    link: $('#f-link').value,
    note: $('#f-note').value,
    checklist: collectChecks(),
    createdAt: previous ? previous.createdAt : now,
    updatedAt: now,
    sentAt: previous ? previous.sentAt : '',
    wonAt: previous ? previous.wonAt : '',
    gotAt: previous ? previous.gotAt : '',
  };
  let entry = cleanEntry(raw, raw.id);
  if (!previous) {
    if (entry.status === 'idea') entry.status = 'idea';
    else entry = applyStatus(entry, entry.status, now);
  } else if (previous.status !== entry.status) {
    entry = applyStatus(entry, entry.status, now);
  } else {
    entry.status = previous.status;
  }
  const index = entries.findIndex((item) => item.id === entry.id);
  if (index >= 0) entries[index] = entry;
  else entries.push(entry);
  isSample = false;
  save();
  renderAll();
  closeSheet();
  toast(t().saved);
}

/* ---------------- actions ---------------- */

function advance(id) {
  const entry = byId(id);
  if (!entry) return;
  const next = nextStatus(statusOf(entry));
  if (!next) return;
  if (next === 'won' && statusOf(entry) === 'sent') {
    // A result is not automatic: let the reader choose won or lost.
    openSheet(id);
    return;
  }
  const updated = applyStatus(entry, next, today());
  const index = entries.findIndex((item) => item.id === id);
  entries[index] = updated;
  save();
  renderAll();
  toast(t().advanceToast[next] || t().saved);
}

function removeEntry() {
  if (!editingId) return;
  if (!window.confirm(t().deleteQ)) return;
  entries = entries.filter((entry) => entry.id !== editingId);
  save();
  renderAll();
  closeSheet();
  toast(t().deleted);
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(t().exported(name));
}

function exportICS() {
  const events = [];
  for (const entry of entries) {
    if (!isActive(entry)) continue;
    const date = nextDate(entry);
    if (!date) continue;
    const key = nextLabelKey(entry);
    const kind = t().kind[entry.kind] || entry.kind;
    const pieces = [
      `${t().dateLabel[key]} · ${entry.title}`,
      entry.org ? `${entry.org}` : '',
      Number(entry.value) ? money(entry.value, lang) : '',
      entry.note || '',
      entry.link || '',
    ].filter(Boolean);
    events.push({
      uid: `${entry.id}-${key}`,
      date,
      summary: `[Sweep] ${t().dateLabel[key]} · ${entry.title}`,
      description: pieces.join('\n'),
      url: entry.link || '',
    });
  }
  if (!events.length) { toast(t().noEvents); return; }
  download(`sweep-${today()}.ics`, buildICS(events), 'text/calendar;charset=utf-8');
}

function exportCSV() {
  download(`sweep-${today()}.csv`, toCSV(entries, lang), 'text/csv;charset=utf-8');
}

function exportJSON() {
  download(`sweep-backup-${today()}.json`, JSON.stringify({ v: 1, sample: isSample, entries }, null, 2), 'application/json');
}

function loadCSV(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const result = fromCSV(String(reader.result || ''), makeId);
    if (result.noHeader) { toast(t().badCSV); return; }
    if (!result.entries.length) { toast(t().importFail); return; }
    const fresh = result.entries.map((entry) => cleanEntry(entry));
    for (const entry of fresh) {
      while (entries.some((item) => item.id === entry.id)) entry.id = makeId();
      entries.push(entry);
    }
    isSample = false;
    save();
    renderAll();
    toast(t().imported(fresh.length, result.skipped));
  };
  reader.onerror = () => toast(t().importFail);
  reader.readAsText(file, 'utf-8');
}

function loadJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ''));
      const list = Array.isArray(data) ? data : data.entries;
      if (!Array.isArray(list)) { toast(t().importFail); return; }
      let added = 0;
      for (const raw of list) {
        const entry = cleanEntry(raw);
        const index = entries.findIndex((item) => item.id === entry.id);
        if (index >= 0) entries[index] = entry;
        else { entries.push(entry); added += 1; }
      }
      isSample = false;
      save();
      renderAll();
      toast(t().imported(added, 0));
    } catch (err) {
      toast(t().importFail);
    }
  };
  reader.onerror = () => toast(t().importFail);
  reader.readAsText(file, 'utf-8');
}

function loadSample() {
  if (entries.length && !isSample) { toast(t().haveRecords); return; }
  if (isSample && entries.length) {
    entries = [];
    isSample = false;
    save();
    renderAll();
    toast(t().sampleRemoved);
    return;
  }
  entries = sampleEntries(lang).map((entry) => cleanEntry(entry));
  isSample = true;
  save();
  renderAll();
  toast(t().sampleLoaded);
  document.getElementById('board').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function clearAll() {
  if (!window.confirm(t().clearQ)) return;
  entries = [];
  isSample = false;
  save();
  renderAll();
  toast(t().cleared);
}

let toastTimer = null;
function toast(text) {
  const node = $('#toast');
  node.textContent = text;
  node.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.remove('show'), 2600);
}

/* ---------------- events ---------------- */

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-act]');
  if (!target) return;
  const act = target.dataset.act;
  const id = target.dataset.id;

  if (act === 'add') { event.preventDefault(); openSheet(null); return; }
  if (act === 'close-sheet') { event.preventDefault(); closeSheet(); return; }
  if (act === 'edit') { event.preventDefault(); openSheet(id); return; }
  if (act === 'advance') { event.preventDefault(); event.stopPropagation(); advance(id); return; }
  if (act === 'tab') { filter = target.dataset.value; renderTabs(); renderLedger(); return; }
  if (act === 'filter-won') { filter = 'won'; renderTabs(); renderLedger(); $('#ledger').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (act === 'delete') { event.preventDefault(); removeEntry(); return; }
  if (act === 'add-check') {
    event.preventDefault();
    draftChecks = collectChecks().concat([{ t: '', done: false }]);
    renderChecks();
    const inputs = $$('#f-checks [data-check-text]');
    if (inputs.length) inputs[inputs.length - 1].focus();
    return;
  }
  if (act === 'rm-check') {
    const index = Number(target.dataset.index);
    draftChecks = collectChecks().filter((_, i) => i !== index);
    renderChecks();
    return;
  }
  if (act === 'sample') { loadSample(); return; }
  if (act === 'export-ics') { exportICS(); return; }
  if (act === 'export-csv') { exportCSV(); return; }
  if (act === 'export-json') { exportJSON(); return; }
  if (act === 'import-csv') { $('#csv-file').click(); return; }
  if (act === 'import-json') { $('#json-file').click(); return; }
  if (act === 'clear-all') { clearAll(); return; }
});

document.addEventListener('click', (event) => {
  const seg = event.target.closest('.seg button');
  if (!seg) return;
  setSeg(`#${seg.parentElement.id}`, seg.dataset.value);
});

$('#lang').addEventListener('click', () => setLang(lang === 'ko' ? 'en' : 'ko'));
$('#entry-form').addEventListener('submit', submitForm);
$('#csv-file').addEventListener('change', (event) => {
  const file = event.target.files && event.target.files[0];
  if (file) loadCSV(file);
  event.target.value = '';
});
$('#json-file').addEventListener('change', (event) => {
  const file = event.target.files && event.target.files[0];
  if (file) loadJSON(file);
  event.target.value = '';
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('#sheet').hidden) closeSheet();
  const row = event.target.closest('.next-row');
  if (row && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    openSheet(row.dataset.id);
  }
});

window.addEventListener('scroll', () => {
  const top = $('#top');
  if (window.scrollY > 4) top.classList.add('stuck');
  else top.classList.remove('stuck');
}, { passive: true });

/* ---------------- boot ---------------- */

load();
applyStaticLang();
renderAll();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

// A single object for the local test page and for console checks.
window.Sweep = { summarize, nextDate, nextLabelKey, upcoming, renderAll, get entries() { return entries; } };
