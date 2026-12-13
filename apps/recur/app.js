/* Recur — the screen.
 *
 * Reads the same core.js the tests use. Parsing happens in this tab, results
 * live in memory (and a session draft), and only the user's own marks are
 * written to localStorage. No request leaves the page.
 */

import {
  analyze, summarize, monthSeries, serviceName, money, shortDate, daysBetween, today,
  buildICS, toCSV,
} from './core.js';
import { sampleStatement } from './sample.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (value) => String(value == null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const KEY_DECISIONS = 'recur:decisions:v1';
const KEY_PREFS = 'recur:prefs:v1';
const KEY_DRAFT = 'recur:draft:v1';

/* --------------------------------------------------------------- words -- */

const T = {
  ko: {
    title: 'Recur — 카드 명세서에서 새는 구독 찾기',
    cat: { video: '영상', music: '음악', ai: 'AI', cloud: '클라우드', membership: '멤버십', reading: '읽을거리', app: '앱·도구', fixed: '고정비', other: '기타' },
    cadence: { monthly: '매달', quarterly: '분기', semiannual: '반년', yearly: '해마다' },
    cadenceShort: { monthly: '/월', quarterly: '/분기', semiannual: '/반년', yearly: '/년' },
    cadenceLong: { monthly: '매달', quarterly: '3개월마다', semiannual: '6개월마다', yearly: '해마다' },
    conf: { solid: '확실', likely: '가능', check: '확인 필요' },
    filter: { sub: '구독', fixed: '고정비', stopped: '중단', hidden: '숨김' },
    empty: {
      sub: '이 조건에서 보여 줄 결제가 없습니다.',
      fixed: '고정비로 분류된 결제가 없습니다. 통신비·보험료·관리비가 명세서에 있으면 여기에 나옵니다.',
      stopped: '중단된 결제가 없습니다. 60일 넘게 결제가 없는 항목이 여기에 모입니다.',
      hidden: '숨긴 항목이 없습니다. 행을 열어 ‘구독 아님’을 누르면 여기로 갑니다.',
    },
    span: (n) => `${n}개월 명세서`,
    annualLabel: '지금 페이스로 1년',
    countLabel: '개 정기결제',
    once: '1회',
    annualCell: (v) => `연 ${v}`,
    perMonth: '월 환산',
    countBadge: (n) => `${n}개 정기결제`,
    confBadge: (a, b, c) => `확실 ${a} · 가능 ${b} · 확인 ${c}`,
    savedBadge: (v) => `해지 표시로 연 ${v} 뺌`,
    weekBadge: (n, v) => `7일 안 ${n}건 · ${v}`,
    fixedOut: (v) => `고정비 ${v}/월은 합계에서 뺐습니다`,
    fixedIn: (v) => `고정비 ${v}/월 포함`,
    nearest: (name, amt, date, dd) => `가장 가까운 결제 <b>${name} ${amt}</b> · ${date} (${dd})`,
    thisWeek: (n, v) => `앞으로 7일 ${n}건 · ${v}`,
    chartNote: (n) => `최근 ${n}개월 · 실제로 나간 금액`,
    chartAria: (parts) => `월별 정기결제 합계 — ${parts}`,
    nextToday: '오늘',
    nextTomorrow: '내일',
    nextIn: (n) => `D-${n}`,
    nextOver: (n) => `${n}일 지남`,
    stoppedWhen: (date, days) => `중단 · 마지막 ${date} (${days}일 전)`,
    dueNow: '결제일 지남',
    nextOn: '다음',
    per: { monthly: '월', quarterly: '분기', semiannual: '반년', yearly: '년' },
    history: '최근 결제',
    basis: '판정 근거',
    charges: (n) => `결제 <b>${n}회</b>`,
    gap: (a, b) => `간격 <b>${a}~${b}일</b>`,
    every: (n) => `평균 <b>${n}일</b> 간격`,
    amountSame: '금액이 거의 같습니다',
    amountVar: (p) => `금액 변동 <b>±${p}%</b>`,
    raised: (p, from, to) => `가격 인상 <b>+${p}%</b> (${from} → ${to})`,
    cut: (p) => `가격 인하 <b>−${p}%</b>`,
    whySolid: '3회 이상, 간격이 규칙적이고 금액이 같아 ‘확실’로 봤습니다.',
    whyLikely: '2회 이상, 간격이 규칙적이어서 ‘가능’으로 봤습니다.',
    whyLikelyMonthly: '한 달 더 넣으면 확실해집니다.',
    whyLikelyOther: '한 번 더 결제되면 확실해집니다.',
    whyCheck: '간격이나 금액이 한 번씩 어긋나 ‘확인 필요’로 낮췄습니다. 청구서와 맞춰 보세요.',
    whyStopped: '최근 결제가 예상일보다 한참 늦습니다. 해지했거나 결제일이 바뀌었을 수 있습니다.',
    appleNote: 'Apple 청구는 여러 구독이 한 줄로 묶여 있을 수 있습니다.',
    cancel: '해지함',
    uncancel: '해지 취소',
    notsub: '구독 아님',
    restore: '되돌리기',
    cancelledFlag: '해지 표시',
    unknownMerchant: '이름 없는 가맹점',
    upcomingTotal: (n, v) => `30일 안 ${n}건 · ${v}`,
    upcomingEmpty: '앞으로 30일 안에 예상되는 결제가 없습니다.',
    readTitle: (lines, rows) => `<b>${lines}줄</b>을 읽어 <b>${rows}건</b>의 결제를 찾았습니다.`,
    readHeader: '머리글을 찾아 읽었습니다.',
    readNoHeader: '머리글 없이 한 줄씩 읽었습니다.',
    readDup: (n) => `겹친 줄 ${n}개는 한 번만 셌습니다.`,
    readRefund: (n) => `취소·환불 ${n}줄은 계산에서 뺐습니다.`,
    readSkip: (n) => `건너뛴 줄 ${n}개`,
    readSkipWhy: '날짜나 금액을 찾지 못한 줄입니다. 형식이 다르면 아래 목록을 참고하세요.',
    reason: { 'no date': '날짜 없음', 'no amount': '금액 없음', 'no merchant': '가맹점 없음', 'amount too small': '금액이 너무 작음', 'amount too large': '금액이 너무 큼', 'not enough columns': '칸이 모자람' },
    readEmpty: '읽을 수 있는 줄이 없습니다. ‘이용일 · 가맹점 · 금액’ 세 칸이 있는지 확인해 주세요.',
    readShort: (n) => `기간이 ${n}개월뿐입니다. 3개월 이상 넣으면 매달 결제를 더 안정적으로 잡습니다.`,
    noGroups: '되풀이되는 결제를 찾지 못했습니다. 기간이 짧거나, 결제가 한두 번뿐이거나, 금액이 크게 달라지는 항목일 수 있습니다.',
    toastSample: '예시 명세서를 읽었습니다',
    toastAnalyzed: (n) => `${n}건을 찾았습니다`,
    toastCopied: '요약을 복사했습니다',
    toastCSV: 'CSV를 내려받았습니다',
    toastICS: (n) => `캘린더 파일을 내려받았습니다 (${n}건)`,
    toastWipe: '모두 지웠습니다',
    toastCancel: '해지 표시했습니다 — 합계에서 뺐습니다',
    toastUncancel: '해지 표시를 취소했습니다',
    toastHide: '목록에서 숨겼습니다',
    toastRestore: '목록에 되돌렸습니다',
    toastNoCopy: '복사하지 못했습니다. 직접 선택해 주세요',
    confirmWipe: '명세서와 ‘해지함’ 표시를 모두 지울까요? 되돌릴 수 없습니다.',
    sampleLoaded: '예시 명세서',
    lines: (n) => `${n}줄`,
    changed: '내용이 바뀌었습니다 — 분석하기를 누르세요',
    pasteFirst: '명세서를 먼저 넣어 주세요',
    fileBig: '파일이 너무 큽니다 (2MB까지)',
    fileFail: '파일을 읽지 못했습니다',
    summaryOf: (from, to) => `${from} – ${to}`,
    icsName: '결제 예정',
  },
  en: {
    title: 'Recur — find the subscriptions hiding in your card statement',
    cat: { video: 'Video', music: 'Music', ai: 'AI', cloud: 'Cloud', membership: 'Membership', reading: 'Reading', app: 'Apps', fixed: 'Fixed bills', other: 'Other' },
    cadence: { monthly: 'Monthly', quarterly: 'Quarterly', semiannual: 'Twice a year', yearly: 'Yearly' },
    cadenceShort: { monthly: '/mo', quarterly: '/qtr', semiannual: '/6mo', yearly: '/yr' },
    cadenceLong: { monthly: 'every month', quarterly: 'every 3 months', semiannual: 'every 6 months', yearly: 'every year' },
    conf: { solid: 'Solid', likely: 'Likely', check: 'Check' },
    filter: { sub: 'Subs', fixed: 'Fixed', stopped: 'Stopped', hidden: 'Hidden' },
    empty: {
      sub: 'Nothing to show under this filter.',
      fixed: 'No fixed bills found. Phone, insurance and building fees appear here when present.',
      stopped: 'No stopped charges. Anything with no charge for 60+ days lands here.',
      hidden: 'Nothing hidden. Open a row and choose ‘Not a subscription’ to move it here.',
    },
    span: (n) => `${n}-month statement`,
    annualLabel: 'At the current pace, a year',
    countLabel: ' recurring charges',
    once: 'once',
    annualCell: (v) => `${v}/yr`,
    perMonth: 'Per month',
    countBadge: (n) => `${n} recurring charges`,
    confBadge: (a, b, c) => `Solid ${a} · Likely ${b} · Check ${c}`,
    savedBadge: (v) => `${v} a year removed by your marks`,
    weekBadge: (n, v) => `${n} in 7 days · ${v}`,
    fixedOut: (v) => `${v}/mo of fixed bills left out`,
    fixedIn: (v) => `${v}/mo of fixed bills included`,
    nearest: (name, amt, date, dd) => `Next up <b>${name} ${amt}</b> · ${date} (${dd})`,
    thisWeek: (n, v) => `${n} charges in 7 days · ${v}`,
    chartNote: (n) => `Last ${n} months · what actually left`,
    chartAria: (parts) => `Recurring charges by month — ${parts}`,
    nextToday: 'today',
    nextTomorrow: 'tomorrow',
    nextIn: (n) => `in ${n} days`,
    nextOver: (n) => `${n} days late`,
    stoppedWhen: (date, days) => `Stopped · last ${date} (${days} days ago)`,
    dueNow: 'Expected date passed',
    nextOn: 'Next',
    per: { monthly: 'mo', quarterly: 'qtr', semiannual: '6mo', yearly: 'yr' },
    history: 'Recent charges',
    basis: 'Why it was kept',
    charges: (n) => `<b>${n}</b> charges`,
    gap: (a, b) => `<b>${a}–${b} days</b> apart`,
    every: (n) => `<b>${n} days</b> on average`,
    amountSame: 'Amount barely moves',
    amountVar: (p) => `Amount varies <b>±${p}%</b>`,
    raised: (p, from, to) => `Price up <b>+${p}%</b> (${from} → ${to})`,
    cut: (p) => `Price down <b>−${p}%</b>`,
    whySolid: 'Three or more charges, a steady gap and a steady amount — solid.',
    whyLikely: 'Two or more charges at a steady gap — likely.',
    whyLikelyMonthly: 'One more month makes it solid.',
    whyLikelyOther: 'One more charge makes it solid.',
    whyCheck: 'The gap or the amount slipped at least once, so it stays at ‘check’. Compare it with the bill.',
    whyStopped: 'The last charge is much later than expected. It may be cancelled or the billing date moved.',
    appleNote: 'An Apple bill can cover several subscriptions in one line.',
    cancel: 'Mark cancelled',
    uncancel: 'Undo cancel',
    notsub: 'Not a subscription',
    restore: 'Restore',
    cancelledFlag: 'Marked cancelled',
    unknownMerchant: 'Unnamed merchant',
    upcomingTotal: (n, v) => `${n} charges in 30 days · ${v}`,
    upcomingEmpty: 'No charges expected in the next 30 days.',
    readTitle: (lines, rows) => `Read <b>${lines} lines</b> and found <b>${rows} charges</b>.`,
    readHeader: 'Found and used the header row.',
    readNoHeader: 'No header — read line by line.',
    readDup: (n) => `${n} repeated line${n === 1 ? '' : 's'} counted once.`,
    readRefund: (n) => `${n} refund line${n === 1 ? '' : 's'} left out.`,
    readSkip: (n) => `${n} lines skipped`,
    readSkipWhy: 'No date or amount could be read. If your format differs, the list below shows what failed.',
    reason: { 'no date': 'no date', 'no amount': 'no amount', 'no merchant': 'no merchant', 'amount too small': 'amount too small', 'amount too large': 'amount too large', 'not enough columns': 'missing columns' },
    readEmpty: 'No readable lines. Check that the text has a date, a merchant and an amount.',
    readShort: (n) => `Only ${n} month${n === 1 ? '' : 's'} of history. Three or more months makes monthly charges steadier.`,
    noGroups: 'No recurring charges found. The history may be short, the charges too few, or the amounts too uneven.',
    toastSample: 'Loaded the sample statement',
    toastAnalyzed: (n) => `Found ${n} charges`,
    toastCopied: 'Summary copied',
    toastCSV: 'CSV downloaded',
    toastICS: (n) => `Calendar file downloaded (${n} events)`,
    toastWipe: 'Everything erased',
    toastCancel: 'Marked cancelled — removed from the total',
    toastUncancel: 'Cancelled mark removed',
    toastHide: 'Hidden from the list',
    toastRestore: 'Back in the list',
    toastNoCopy: 'Could not copy — select the text yourself',
    confirmWipe: 'Erase the statement and every cancelled mark? This cannot be undone.',
    sampleLoaded: 'Sample statement',
    lines: (n) => `${n} lines`,
    changed: 'Changed — press Read it again',
    pasteFirst: 'Add a statement first',
    fileBig: 'That file is too large (2 MB max)',
    fileFail: 'Could not read that file',
    summaryOf: (from, to) => `${from} – ${to}`,
    icsName: 'Upcoming charge',
  },
};

const state = {
  lang: 'ko',
  theme: '',
  text: '',
  isSample: true,
  stale: false,
  analysis: null,
  decisions: {},
  filter: 'sub',
  open: new Set(),
  includeFixed: false,
};

const t = () => T[state.lang];

/* ------------------------------------------------------------- storage -- */

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (_) { return fallback; }
}

function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* private mode */ }
}

function readDraft() {
  try { return sessionStorage.getItem(KEY_DRAFT) || ''; } catch (_) { return ''; }
}

function writeDraft(text) {
  try {
    if (text) sessionStorage.setItem(KEY_DRAFT, text);
    else sessionStorage.removeItem(KEY_DRAFT);
  } catch (_) { /* ignore */ }
}

/* ---------------------------------------------------------------- text -- */

function applyStaticLang() {
  const lang = state.lang;
  document.documentElement.lang = lang;
  document.title = T[lang].title;
  for (const node of $$('[data-ko][data-en]')) {
    const html = node.getAttribute(lang === 'ko' ? 'data-ko' : 'data-en');
    if (html != null) node.innerHTML = html;
  }
  for (const node of $$('[data-ph-ko][data-ph-en]')) {
    node.setAttribute('placeholder', node.getAttribute(lang === 'ko' ? 'data-ph-ko' : 'data-ph-en'));
  }
  $('#lang').textContent = lang === 'ko' ? 'EN' : '한국어';
  $('#lang').setAttribute('aria-label', lang === 'ko' ? 'Switch to English' : '한국어로 전환');
  $('#theme').setAttribute('aria-label', lang === 'ko' ? '테마 바꾸기' : 'Change theme');
}

function applyTheme() {
  const root = document.documentElement;
  if (state.theme === 'dark' || state.theme === 'light') root.setAttribute('data-theme', state.theme);
  else root.removeAttribute('data-theme');
}

/* --------------------------------------------------------------- toast -- */

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* --------------------------------------------------------------- state -- */

function saveDecisions() {
  writeJSON(KEY_DECISIONS, state.decisions);
}

function decision(key) {
  return state.decisions[key] || '';
}

function setDecision(key, value) {
  if (!value) delete state.decisions[key];
  else state.decisions[key] = value;
  saveDecisions();
}

/* ------------------------------------------------------------- rendering -- */

const DASH = '—';

function langMoney(value) { return money(value, state.lang); }

function bigMoney(value) {
  const n = Math.round(Number(value) || 0).toLocaleString('en-US');
  return state.lang === 'ko'
    ? `${n}<span class="unit">원</span><span class="per">/년</span>`
    : `<span class="unit">₩</span>${n}<span class="per">/yr</span>`;
}

function dueLabel(date) {
  if (!date) return '';
  const year = Number(date.slice(0, 4));
  const now = new Date().getFullYear();
  return year === now ? shortDate(date) : `${date.slice(0, 4)}.${date.slice(5, 7)}.${date.slice(8, 10)}`;
}

function dayLabel(date) {
  const d = daysBetween(today(), date);
  if (d == null) return '';
  if (d === 0) return t().nextToday;
  if (d === 1) return t().nextTomorrow;
  return t().nextIn(d);
}

function spanMonths(analysis) {
  if (!analysis || !analysis.rows.length) return 0;
  const first = analysis.rows[0].date;
  const last = analysis.rows[analysis.rows.length - 1].date;
  const a = new Date(first.slice(0, 4), Number(first.slice(5, 7)) - 1, 1);
  const b = new Date(last.slice(0, 4), Number(last.slice(5, 7)) - 1, 1);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
  return Math.max(1, months);
}

function rangeLabel(analysis) {
  if (!analysis || !analysis.rows.length) return '';
  const f = analysis.rows[0].date;
  const l = analysis.rows[analysis.rows.length - 1].date;
  return `${f.slice(0, 7).replace('-', '. ')} – ${l.slice(0, 7).replace('-', '. ')}`;
}

function renderReadout() {
  const box = $('#readout');
  const a = state.analysis;
  if (!a) { box.hidden = true; return; }
  const T0 = t();
  box.hidden = false;
  const parts = [];
  if (!a.rows.length) {
    parts.push(`<span class="warn">${esc(T0.readEmpty)}</span>`);
  } else {
    parts.push(T0.readTitle(a.lines, a.rows.length));
    parts.push(a.headerUsed ? T0.readHeader : T0.readNoHeader);
    if (a.duplicates) parts.push(T0.readDup(a.duplicates));
    if (a.refunds) parts.push(T0.readRefund(a.refunds));
    if (a.skipped.length) {
      const items = a.skipped.slice(0, 8).map((s) => {
        const why = T0.reason[s.why] || s.why;
        return `<li>${s.line}. ${esc(why)} — <span>${esc(s.text)}</span></li>`;
      }).join('');
      parts.push(`${T0.readSkip(a.skipped.length)} <details><summary>${esc(T0.readSkipWhy)}</summary><ol>${items}</ol></details>`);
    }
    const months = spanMonths(a);
    if (months < 3) parts.push(`<span class="warn">${esc(T0.readShort(months))}</span>`);
  }
  box.innerHTML = parts.join(' · ');
}

function renderSummary() {
  const a = state.analysis;
  if (!a) return;
  const T0 = t();
  const sum = summarize(a.groups, state.decisions, { includeFixed: state.includeFixed });
  const months = spanMonths(a);
  $('#span-label').textContent = `${T0.span(months)} · ${rangeLabel(a)}`;
  $('#headline').innerHTML = bigMoney(sum.annual);
  $('#headline').setAttribute('aria-label', `${T0.annualLabel}: ${langMoney(sum.annual)}`);
  $('#monthly').textContent = langMoney(sum.monthly);
  $('#subline').textContent = sum.count
    ? `${T0.countBadge(sum.count)} · ${langMoney(sum.monthly)}/${T0.per.monthly}`
    : T0.noGroups;
  const fixedNote = $('#fixednote');
  if (sum.fixedMonthly) {
    fixedNote.textContent = state.includeFixed ? T0.fixedIn(langMoney(sum.fixedMonthly)) : T0.fixedOut(langMoney(sum.fixedMonthly));
  } else fixedNote.textContent = '';

  const activeSubs = a.groups.filter((g) => g.active && g.cat !== 'fixed' && decision(g.key) !== 'notsub' && decision(g.key) !== 'cancelled');
  const conf = { solid: 0, likely: 0, check: 0 };
  for (const g of activeSubs) conf[g.confidence] += 1;

  const week = sum.upcoming.filter((g) => daysBetween(today(), g.next) <= 7);
  const weekSum = week.reduce((s, g) => s + g.amount, 0);

  const badges = [];
  badges.push(`<span class="badge">${sum.count}${esc(T0.countLabel)}</span>`);
  badges.push(`<span class="badge">${esc(T0.confBadge(conf.solid, conf.likely, conf.check))}</span>`);
  if (week.length) badges.push(`<span class="badge hot"><b>${esc(T0.weekBadge(week.length, langMoney(weekSum)))}</b></span>`);
  if (sum.savedAnnual) badges.push(`<span class="badge">${esc(T0.savedBadge(langMoney(sum.savedAnnual)))}</span>`);
  $('#badges').innerHTML = badges.join('');

  const strip = $('#next-strip');
  if (sum.upcoming.length) {
    const first = sum.upcoming[0];
    const weekLine = week.length ? T0.thisWeek(week.length, langMoney(weekSum)) : '';
    strip.hidden = false;
    strip.innerHTML = `<span>${T0.nearest(
      esc(serviceName(first, state.lang)), langMoney(first.amount),
      dueLabel(first.next), dayLabel(first.next),
    )}</span>${weekLine ? `<span>${weekLine}</span>` : ''}`;
  } else {
    strip.hidden = true;
    strip.innerHTML = '';
  }
  renderChart(sum);
  return sum;
}

function renderChart(sum) {
  const a = state.analysis;
  const card = $('.chart-card');
  const data = monthSeries(a.groups, { months: 12 });
  if (data.length < 2) { card.hidden = true; return; }
  card.hidden = false;
  const max = Math.max(...data.map((d) => d.total), 1);
  const T0 = t();
  $('#chart-note').textContent = T0.chartNote(data.length);
  const bars = data.map((d, i) => {
    const h = Math.max(3, Math.round((d.total / max) * 100));
    const now = i === data.length - 1;
    return `<div class="bar-wrap" title="${esc(d.key)} · ${esc(langMoney(d.total))}">
      <span class="tip">${esc(langMoney(d.total))}</span>
      <span class="bar${now ? ' now' : ''}" style="height:${h}%"></span>
    </div>`;
  }).join('');
  const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const labels = data.map((d, i) => `<span class="${i === data.length - 1 ? 'now' : ''}">${esc(state.lang === 'ko' ? `${Number(d.key.slice(5))}월` : EN_MONTHS[Number(d.key.slice(5)) - 1])}</span>`).join('');
  $('#chart').innerHTML = bars;
  $$('.chart-labels').forEach((n) => n.remove());
  $('#chart').insertAdjacentHTML('afterend', `<div class="chart-labels">${labels}</div>`);
  $('#chart').setAttribute('aria-label', T0.chartAria(data.map((d) => `${d.key} ${langMoney(d.total)}`).join(', ')));
}

function groupsForFilter() {
  const a = state.analysis;
  if (!a) return [];
  const mark = decision;
  let list;
  if (state.filter === 'fixed') list = a.groups.filter((g) => g.active && g.cat === 'fixed' && mark(g.key) !== 'notsub');
  else if (state.filter === 'stopped') list = a.groups.filter((g) => !g.active && mark(g.key) !== 'notsub');
  else if (state.filter === 'hidden') list = a.groups.filter((g) => mark(g.key) === 'notsub');
  else list = a.groups.filter((g) => g.active && g.cat !== 'fixed' && mark(g.key) !== 'notsub');
  return list.sort((x, y) => y.annual - x.annual);
}

function renderFilters() {
  const a = state.analysis;
  if (!a) return;
  const T0 = t();
  const count = (id) => {
    if (id === 'fixed') return a.groups.filter((g) => g.active && g.cat === 'fixed' && decision(g.key) !== 'notsub').length;
    if (id === 'stopped') return a.groups.filter((g) => !g.active && decision(g.key) !== 'notsub').length;
    if (id === 'hidden') return a.groups.filter((g) => decision(g.key) === 'notsub').length;
    return a.groups.filter((g) => g.active && g.cat !== 'fixed' && decision(g.key) !== 'notsub').length;
  };
  $('#filters').innerHTML = ['sub', 'fixed', 'stopped', 'hidden'].map((id) => (
    `<button class="filter" type="button" role="tab" data-filter="${id}" aria-selected="${state.filter === id}">${esc(T0.filter[id])}<span class="n">${count(id)}</span></button>`
  )).join('');
}

function flagsFor(g) {
  const T0 = t();
  const flags = [];
  if (decision(g.key) === 'cancelled') flags.push(`<span class="flag leak">${esc(T0.cancelledFlag)}</span>`);
  if (!g.active) flags.push(`<span class="flag off">${esc(T0.filter.stopped)}</span>`);
  else {
    flags.push(`<span class="flag ${g.confidence}">${esc(T0.conf[g.confidence])}</span>`);
    if (g.overdue) flags.push(`<span class="flag leak">${esc(T0.dueNow)}</span>`);
    if (g.change > 0) flags.push(`<span class="flag leak">+${Math.round(g.change * 1000) / 10}%</span>`);
    if (g.change < 0) flags.push(`<span class="flag solid">−${Math.round(-g.change * 1000) / 10}%</span>`);
  }
  return flags.join('');
}

function whenFor(g) {
  const T0 = t();
  if (!g.active) {
    const days = daysBetween(g.lastDate, today());
    return { top: T0.stoppedWhen(shortDate(g.lastDate), days), cls: 'row-when' };
  }
  if (g.overdue) return { top: T0.dueNow, sub: dueLabel(g.expected), cls: 'row-when due' };
  const gap = daysBetween(today(), g.next);
  return { top: `${T0.nextOn} ${dueLabel(g.next)}`, sub: gap > 60 ? '' : dayLabel(g.next), cls: 'row-when' };
}

function historyRows(g) {
  const list = [...g.charges].slice(-8).reverse();
  return list.map((c) => `<tr><td>${esc(c.date)}</td><td>${esc(langMoney(c.amount))}</td></tr>`).join('');
}

function detailBasis(g) {
  const T0 = t();
  const gaps = [];
  for (let i = 1; i < g.charges.length; i += 1) gaps.push(daysBetween(g.charges[i - 1].date, g.charges[i].date));
  const low = Math.min(...gaps);
  const high = Math.max(...gaps);
  const spreadPct = Math.round((g.spread - 1) * 100);
  const pieces = [T0.charges(g.count), T0.gap(low, high)];
  pieces.push(spreadPct <= 2 ? T0.amountSame : T0.amountVar(spreadPct));
  if (g.change > 0) pieces.push(T0.raised(Math.round(g.change * 1000) / 10, langMoney(g.charges[0].amount), langMoney(g.charges[g.charges.length - 1].amount)));
  if (g.change < 0) pieces.push(T0.cut(Math.round(-g.change * 1000) / 10));
  let why = g.confidence === 'solid' ? T0.whySolid : g.confidence === 'likely' ? T0.whyLikely : T0.whyCheck;
  if (g.confidence === 'likely') why += ' ' + (g.cadence === 'monthly' ? T0.whyLikelyMonthly : T0.whyLikelyOther);
  if (!g.active) why = T0.whyStopped;
  const note = g.note === 'apple' ? `<p class="detail-why">${esc(T0.appleNote)}</p>` : '';
  return `<div class="detail-stats">${pieces.map((p) => `<span>${p}</span>`).join('')}</div>
    <p class="detail-why">${esc(why)}</p>${note}`;
}

function renderRows() {
  const T0 = t();
  const rows = groupsForFilter();
  const box = $('#rows');
  const empty = $('#list-empty');
  if (!rows.length) {
    box.innerHTML = '';
    empty.hidden = false;
    empty.textContent = T0.empty[state.filter];
    return;
  }
  empty.hidden = true;
  box.innerHTML = rows.map((g) => {
    const name = serviceName(g, state.lang) || T0.unknownMerchant;
    const when = whenFor(g);
    const open = state.open.has(g.key);
    const mark = decision(g.key);
    const cancelBtn = mark === 'cancelled'
      ? `<button class="btn ghost mini on" type="button" data-act="cancel" data-key="${esc(g.key)}">${esc(T0.uncancel)}</button>`
      : `<button class="btn ghost mini" type="button" data-act="cancel" data-key="${esc(g.key)}">${esc(T0.cancel)}</button>`;
    const notsubBtn = mark === 'notsub'
      ? `<button class="btn ghost mini" type="button" data-act="notsub" data-key="${esc(g.key)}">${esc(T0.restore)}</button>`
      : `<button class="btn ghost mini" type="button" data-act="notsub" data-key="${esc(g.key)}">${esc(T0.notsub)}</button>`;
    return `<article class="row" data-key="${esc(g.key)}" data-open="${open}">
      <button class="row-main" type="button" data-act="toggle" data-key="${esc(g.key)}" aria-expanded="${open}">
        <span class="row-name">
          <span class="row-title"><mark>${esc(name)}</mark><span class="chip">${esc(T0.cat[g.cat] || T0.cat.other)}</span></span>
          <span class="row-flags">${flagsFor(g)}</span>
        </span>
        <span class="row-amount">${esc(langMoney(g.amount))}<span>${esc(T0.cadenceShort[g.cadence])}</span></span>
        <span class="row-annual">${esc(g.cadence === 'yearly' ? T0.once : T0.annualCell(langMoney(g.annual)))}</span>
        <span class="${when.cls}"><b>${esc(when.top)}</b>${when.sub ? `<span>${esc(when.sub)}</span>` : ''}</span>
        <svg class="chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
      </button>
      <div class="row-detail">
        <div class="detail-grid">
          <div class="detail-block">
            <h4>${esc(T0.history)}</h4>
            <table class="history"><tbody>${historyRows(g)}</tbody></table>
          </div>
          <div class="detail-block">
            <h4>${esc(T0.basis)}</h4>
            ${detailBasis(g)}
            <div class="detail-actions">${cancelBtn}${notsubBtn}</div>
          </div>
        </div>
      </div>
    </article>`;
  }).join('');
}

function renderUpcoming() {
  const a = state.analysis;
  if (!a) return;
  const T0 = t();
  const sum = summarize(a.groups, state.decisions, { includeFixed: state.includeFixed });
  const list = $('#upcoming');
  const empty = $('#upcoming-empty');
  const total = sum.upcoming.reduce((s, g) => s + g.amount, 0);
  $('#upcoming-total').textContent = sum.upcoming.length ? T0.upcomingTotal(sum.upcoming.length, langMoney(total)) : '';
  if (!sum.upcoming.length) {
    list.innerHTML = '';
    empty.hidden = false;
    empty.textContent = T0.upcomingEmpty;
    return;
  }
  empty.hidden = true;
  list.innerHTML = sum.upcoming.map((g) => {
    const name = serviceName(g, state.lang) || T0.unknownMerchant;
    return `<li>
      <span class="when"><b>${esc(shortDate(g.next))}</b>${esc(dayLabel(g.next))}</span>
      <span class="what">${esc(name)}</span>
      <span class="amt">${esc(langMoney(g.amount))}<span>${esc(T0.per[g.cadence])}</span></span>
    </li>`;
  }).join('');
}

function renderAll() {
  if (!state.analysis) return;
  renderReadout();
  renderSummary();
  renderFilters();
  renderRows();
  renderUpcoming();
}

/* ------------------------------------------------------------- analysis -- */

function setText(text, { sample = false } = {}) {
  $('#statement').value = text;
  state.text = text;
  state.isSample = sample;
  $('#sample-ribbon').hidden = !sample;
  updateCount();
}

function updateCount() {
  const value = $('#statement').value;
  const lines = value.split(/\r?\n/).filter((l) => l.trim()).length;
  const el = $('#count');
  if (!lines) { el.textContent = ''; return; }
  el.textContent = `${t().lines(lines)}${state.stale ? ' · ' + t().changed : ''}`;
}

function runAnalysis({ scroll = false, quiet = false } = {}) {
  const text = $('#statement').value;
  if (!text.trim()) {
    toast(t().pasteFirst);
    $('#statement').focus();
    return;
  }
  state.text = text;
  state.stale = false;
  if (state.isSample) writeDraft('');
  else writeDraft(text);
  const result = analyze(text, { now: new Date() });
  state.analysis = result;
  $('#result').hidden = false;
  document.body.classList.toggle('has-result', result.rows.length > 0);
  renderAll();
  updateCount();
  if (!quiet && result.rows.length) {
    toast(state.isSample ? t().toastSample : t().toastAnalyzed(result.groups.length));
  }
  if (scroll) {
    const target = $('#result');
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function loadSample({ scroll = false } = {}) {
  const text = sampleStatement(state.lang);
  setText(text, { sample: true });
  state.stale = false;
  runAnalysis({ scroll, quiet: false });
}

/* --------------------------------------------------------------- exports -- */

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function exportCSV() {
  if (!state.analysis) return;
  const csv = toCSV(state.analysis.groups, state.decisions, state.lang);
  download(`recur-${today()}.csv`, csv, 'text/csv;charset=utf-8');
  toast(t().toastCSV);
}

function exportICS() {
  if (!state.analysis) return;
  const { ics, events } = buildICS(state.analysis.groups, state.decisions);
  download(`recur-${today()}.ics`, ics, 'text/calendar;charset=utf-8');
  toast(t().toastICS(events));
}

async function copySummary() {
  if (!state.analysis) return;
  const T0 = t();
  const sum = summarize(state.analysis.groups, state.decisions, { includeFixed: state.includeFixed });
  const lines = [
    state.lang === 'ko'
      ? `카드 명세서에서 찾은 정기결제 ${sum.count}개`
      : `${sum.count} recurring charges found in my card statement`,
    state.lang === 'ko'
      ? `월 ${langMoney(sum.monthly)} · 연 ${langMoney(sum.annual)}`
      : `${langMoney(sum.monthly)}/mo · ${langMoney(sum.annual)}/yr`,
    ...sum.upcoming.slice(0, 5).map((g) => `${shortDate(g.next)} ${serviceName(g, state.lang)} ${langMoney(g.amount)}`),
    'recur — kmisuk9999-stack.github.io/kKk/apps/recur/',
  ];
  const text = lines.join('\n');
  try {
    await navigator.clipboard.writeText(text);
    toast(T0.toastCopied);
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand && document.execCommand('copy');
    ta.remove();
    toast(ok ? T0.toastCopied : T0.toastNoCopy);
  }
}

/* ---------------------------------------------------------------- events -- */

function bind() {
  $('#lang').addEventListener('click', () => {
    state.lang = state.lang === 'ko' ? 'en' : 'ko';
    savePrefs();
    applyStaticLang();
    if (state.isSample) {
      const text = sampleStatement(state.lang);
      setText(text, { sample: true });
      runAnalysis({ quiet: true });
    } else {
      renderAll();
      updateCount();
    }
  });

  $('#theme').addEventListener('click', () => {
    const darkNow = document.documentElement.getAttribute('data-theme') === 'dark'
      || (!document.documentElement.getAttribute('data-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    state.theme = darkNow ? 'light' : 'dark';
    savePrefs();
    applyTheme();
  });

  $('#analyze').addEventListener('click', () => runAnalysis({ scroll: true }));
  $('#sample').addEventListener('click', () => loadSample({ scroll: true }));
  $('#hero-sample').addEventListener('click', () => {
    if (state.analysis && !state.isSample && !state.stale) {
      $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    loadSample({ scroll: true });
  });

  $('#use-mine').addEventListener('click', () => {
    setText('', { sample: false });
    state.analysis = null;
    document.body.classList.remove('has-result');
    $('#result').hidden = true;
    $('#readout').hidden = true;
    writeDraft('');
    $('#statement').focus();
  });

  $('#clear').addEventListener('click', () => {
    setText('', { sample: false });
    state.analysis = null;
    state.stale = false;
    document.body.classList.remove('has-result');
    $('#result').hidden = true;
    $('#readout').hidden = true;
    $('#sample-ribbon').hidden = true;
    writeDraft('');
    updateCount();
    $('#statement').focus();
  });

  $('#statement').addEventListener('input', () => {
    state.isSample = false;
    state.stale = Boolean(state.analysis);
    $('#sample-ribbon').hidden = true;
    updateCount();
  });

  $('#statement').addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      runAnalysis({ scroll: true });
    }
  });

  $('#pick-file').addEventListener('click', () => $('#file').click());
  $('#file').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) readFile(file);
    event.target.value = '';
  });

  const zone = $('#dropzone');
  ['dragenter', 'dragover'].forEach((name) => zone.addEventListener(name, (event) => {
    event.preventDefault();
    zone.classList.add('dragging');
  }));
  ['dragleave', 'drop'].forEach((name) => zone.addEventListener(name, (event) => {
    event.preventDefault();
    zone.classList.remove('dragging');
  }));
  zone.addEventListener('drop', (event) => {
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) readFile(file);
  });

  $('#include-fixed').addEventListener('change', (event) => {
    state.includeFixed = event.target.checked;
    renderSummary();
    renderUpcoming();
  });

  $('#filters').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-filter]');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    renderFilters();
    renderRows();
  });

  $('#rows').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-act]');
    if (!btn) return;
    const key = btn.dataset.key;
    if (btn.dataset.act === 'toggle') {
      if (state.open.has(key)) state.open.delete(key); else state.open.add(key);
      renderRows();
      return;
    }
    if (btn.dataset.act === 'cancel') {
      const on = decision(key) === 'cancelled';
      setDecision(key, on ? '' : 'cancelled');
      renderAll();
      toast(on ? t().toastUncancel : t().toastCancel);
      return;
    }
    if (btn.dataset.act === 'notsub') {
      const on = decision(key) === 'notsub';
      setDecision(key, on ? '' : 'notsub');
      renderAll();
      toast(on ? t().toastRestore : t().toastHide);
    }
  });

  $('#print').addEventListener('click', () => window.print());
  $('#csv').addEventListener('click', exportCSV);
  $('#ics').addEventListener('click', exportICS);
  $('#copy').addEventListener('click', copySummary);

  $('#wipe').addEventListener('click', () => {
    if (!window.confirm(t().confirmWipe)) return;
    state.decisions = {};
    saveDecisions();
    sessionStorage.removeItem(KEY_DRAFT);
    state.analysis = null;
    state.open.clear();
    document.body.classList.remove('has-result');
    setText('', { sample: false });
    $('#result').hidden = true;
    $('#readout').hidden = true;
    updateCount();
    toast(t().toastWipe);
  });
}

function readFile(file) {
  if (file.size > 2 * 1024 * 1024) { toast(t().fileBig); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || '');
    setText(text, { sample: false });
    state.isSample = false;
    runAnalysis({ scroll: true });
  };
  reader.onerror = () => toast(t().fileFail);
  reader.readAsText(file);
}

/* --------------------------------------------------------------- prefs -- */

function savePrefs() {
  writeJSON(KEY_PREFS, { lang: state.lang, theme: state.theme });
}

function loadPrefs() {
  const prefs = readJSON(KEY_PREFS, {});
  if (prefs.lang === 'ko' || prefs.lang === 'en') state.lang = prefs.lang;
  if (prefs.theme === 'dark' || prefs.theme === 'light') state.theme = prefs.theme;
}

/* ---------------------------------------------------------------- boot -- */

function boot() {
  loadPrefs();
  state.decisions = readJSON(KEY_DECISIONS, {});
  applyTheme();
  applyStaticLang();
  bind();

  const draft = readDraft();
  if (draft && draft.trim()) {
    setText(draft, { sample: false });
    runAnalysis({ quiet: true });
  } else {
    loadSample({ quiet: true });
  }
  updateCount();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }
}

boot();
