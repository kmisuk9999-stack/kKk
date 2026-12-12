/* Sweep — the ledger logic, with no DOM in it.
 *
 * Everything here is plain functions over plain objects so the same code can be
 * checked in test/run.html and in the browser. Nothing leaves the tab.
 */

export const KINDS = ['contest', 'sample', 'survey', 'giveaway', 'etc'];
export const STATUSES = ['idea', 'sent', 'won', 'lost', 'got'];

/* ---------- dates ---------- */

/** 'YYYY-MM-DD' for a local Date. */
export function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function today(now = new Date()) {
  return ymd(now);
}

/** Parse 'YYYY-MM-DD' to a local-midnight Date, or null. */
export function parseDay(value) {
  if (!value || typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date;
}

export function addDays(value, days) {
  const base = parseDay(value);
  if (!base) return null;
  base.setDate(base.getDate() + days);
  return ymd(base);
}

/** Whole days from a to b (b later is positive). Both 'YYYY-MM-DD'. */
export function daysBetween(a, b) {
  const da = parseDay(a);
  const db = parseDay(b);
  if (!da || !db) return null;
  return Math.round((db - da) / 86400000);
}

export function monthKey(value) {
  return typeof value === 'string' && value.length >= 7 ? value.slice(0, 7) : '';
}

export function yearOf(value) {
  return typeof value === 'string' && value.length >= 4 ? Number(value.slice(0, 4)) : null;
}

/** First and last day of the month containing `value`. */
export function monthBounds(value) {
  const d = parseDay(value);
  if (!d) return null;
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { from: ymd(first), to: ymd(last) };
}

/* ---------- money ---------- */

export function money(value, lang = 'ko') {
  const n = Number(value) || 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  const grouped = abs.toLocaleString('en-US');
  return lang === 'ko' ? `${sign}${grouped}원` : `${sign}₩${grouped}`;
}

/** Short form for tight spots: 45,000 → 4.5만 (ko) / 45K (en). */
export function moneyShort(value, lang = 'ko') {
  const n = Math.round(Number(value) || 0);
  if (!n) return lang === 'ko' ? '0원' : '₩0';
  const abs = Math.abs(n);
  if (lang === 'ko') {
    if (abs >= 100000000) return `${trim(abs / 100000000)}억`;
    if (abs >= 10000) return `${trim(abs / 10000)}만`;
    return `${abs.toLocaleString('en-US')}`;
  }
  if (abs >= 1000000) return `₩${trim(abs / 1000000)}M`;
  if (abs >= 1000) return `₩${trim(abs / 1000)}K`;
  return `₩${abs}`;
}

function trim(n) {
  const s = n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, '');
  return s;
}

/* ---------- status ---------- */

export const OPEN = ['idea', 'sent', 'won'];

export function isActive(entry) {
  return OPEN.includes(statusOf(entry));
}

export function statusOf(entry) {
  return STATUSES.includes(entry.status) ? entry.status : 'idea';
}

/** One step forward in the pipeline, or null at the end. */
export function nextStatus(status) {
  if (status === 'idea') return 'sent';
  if (status === 'sent') return 'won';
  if (status === 'won') return 'got';
  return null;
}

/**
 * The one date that matters right now, given where the entry stands.
 * idea/sent → the entry deadline; won → claim (then review); got → review.
 */
export function nextDate(entry) {
  const s = statusOf(entry);
  if (s === 'idea' || s === 'sent') return entry.deadline || '';
  if (s === 'won') {
    const candidates = [entry.claimBy, entry.reviewBy].filter(Boolean).sort();
    return candidates[0] || '';
  }
  if (s === 'got') return entry.reviewBy || '';
  return '';
}

export function nextLabelKey(entry) {
  const s = statusOf(entry);
  if (s === 'idea' || s === 'sent') return 'deadline';
  if (s === 'won') {
    if (entry.claimBy && (!entry.reviewBy || entry.claimBy <= entry.reviewBy)) return 'claimBy';
    if (entry.reviewBy) return 'reviewBy';
    return 'claimBy';
  }
  if (s === 'got') return 'reviewBy';
  return 'deadline';
}

/** 'YYYY-MM-DD' when this entry reached its current status, if known. */
export function statusDate(entry) {
  const s = statusOf(entry);
  if (s === 'sent') return entry.sentAt || '';
  if (s === 'won' || s === 'lost') return entry.wonAt || '';
  if (s === 'got') return entry.gotAt || '';
  return entry.createdAt || '';
}

/* ---------- summary ---------- */

/**
 * Numbers for the top board. `today` is 'YYYY-MM-DD' in the reader's timezone.
 * monthWon counts entries whose win was recorded this month; a prize recorded
 * last month still sits in pendingSum until it is claimed.
 */
export function summarize(entries, todayStr, opts = {}) {
  const horizon = opts.horizon || 7;
  const fade = opts.fade || 3;
  const list = Array.isArray(entries) ? entries : [];
  const year = yearOf(todayStr);

  const out = {
    today: todayStr,
    todayDue: 0,
    todayDueSum: 0,
    weekDue: 0,
    overdue: 0,
    pending: 0,
    pendingSum: 0,
    fading: 0,
    fadingSum: 0,
    monthWon: 0,
    monthWonSum: 0,
    monthSent: 0,
    yearSent: 0,
    yearWon: 0,
    yearGotSum: 0,
    winRate: null,
    sentSum: 0,
    openSum: 0,
    upcoming: [],
    months: [],
  };

  for (const entry of list) {
    const s = statusOf(entry);
    const value = Number(entry.value) || 0;
    const target = nextDate(entry);

    if (OPEN.includes(s)) {
      out.openSum += value;
      if (s === 'sent') out.sentSum += value;
      if (target) {
        const gap = daysBetween(todayStr, target);
        if (gap === 0) { out.todayDue += 1; out.todayDueSum += value; }
        if (gap != null && gap >= 0 && gap <= horizon) out.upcoming.push({ entry, gap, target });
        if (gap != null && gap < 0) out.overdue += 1;
      }
    }

    if (s === 'won') {
      out.pending += 1;
      out.pendingSum += value;
      if (target) {
        const gap = daysBetween(todayStr, target);
        if (gap != null && gap <= fade) { out.fading += 1; out.fadingSum += value; }
      }
    }

    if (s === 'sent' || s === 'won' || s === 'lost' || s === 'got') {
      const when = entry.sentAt || entry.createdAt || '';
      if (when && monthKey(when) === monthKey(todayStr)) out.monthSent += 1;
      if (yearOf(when) === year) out.yearSent += 1;
    }

    if (s === 'won' || s === 'got') {
      const when = entry.wonAt || '';
      if (when && monthKey(when) === monthKey(todayStr)) { out.monthWon += 1; out.monthWonSum += value; }
      if (yearOf(when) === year) out.yearWon += 1;
      if (s === 'got' && yearOf(entry.gotAt || when) === year) out.yearGotSum += value;
    }
  }

  out.weekDue = out.upcoming.filter((row) => row.gap >= 0 && row.gap <= horizon).length;
  out.upcoming.sort((a, b) => (a.target < b.target ? -1 : a.target > b.target ? 1 : 0));
  if (out.yearSent > 0) out.winRate = out.yearWon / out.yearSent;

  // twelve months of wins for the small chart
  const base = parseDay(todayStr) || new Date();
  for (let i = 11; i >= 0; i -= 1) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    let count = 0;
    let sum = 0;
    for (const entry of list) {
      if ((entry.status === 'won' || entry.status === 'got') && monthKey(entry.wonAt || '') === key) {
        count += 1;
        sum += Number(entry.value) || 0;
      }
    }
    out.months.push({ key, count, sum });
  }

  return out;
}

/** Sort for the ledger: things that need doing first, then the rest. */
export function sortEntries(entries, todayStr) {
  const weight = { won: 0, sent: 1, idea: 2, got: 3, lost: 4 };
  return [...entries].sort((a, b) => {
    const wa = weight[statusOf(a)] ?? 5;
    const wb = weight[statusOf(b)] ?? 5;
    if (wa !== wb) return wa - wb;
    const ta = nextDate(a) || '9999-12-31';
    const tb = nextDate(b) || '9999-12-31';
    if (ta !== tb) return ta < tb ? -1 : 1;
    const sa = statusDate(a) || '';
    const sb = statusDate(b) || '';
    return sa < sb ? 1 : sa > sb ? -1 : 0;
  });
}

export function countByStatus(entries) {
  const out = { idea: 0, sent: 0, won: 0, lost: 0, got: 0 };
  for (const entry of entries) out[statusOf(entry)] += 1;
  return out;
}

/* ---------- escaping ---------- */

export function esc(text) {
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------- calendar file ---------- */

function icsText(text) {
  return String(text == null ? '' : text)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Fold a content line at 75 UTF-8 bytes, continuation lines start with a space. */
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let current = '';
  let used = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    const limit = out.length === 0 ? 75 : 74;
    if (used + size > limit) {
      out.push(current);
      current = '';
      used = 0;
    }
    current += char;
    used += size;
  }
  if (current) out.push(current);
  return out.join('\r\n ');
}

function utcStamp(date) {
  const p = (n) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}` +
    `T${p(date.getUTCHours())}${p(date.getUTCMinutes())}${p(date.getUTCSeconds())}Z`
  );
}

/**
 * One all-day-ish reminder per date at 09:00 local, with alarms the day before
 * and two hours before. Times are converted to UTC so every calendar app agrees.
 */
export function buildICS(events, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sweep//Entry ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  const stamp = utcStamp(now);
  for (const event of events) {
    const day = parseDay(event.date);
    if (!day) continue;
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0, 0);
    const end = new Date(start.getTime() + 30 * 60000);
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${event.uid}@sweep`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${utcStamp(start)}`);
    lines.push(`DTEND:${utcStamp(end)}`);
    lines.push(fold(`SUMMARY:${icsText(event.summary)}`));
    if (event.description) lines.push(fold(`DESCRIPTION:${icsText(event.description)}`));
    if (event.url && /^https?:\/\//i.test(event.url)) lines.push(fold(`URL:${event.url}`));
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT2H', fold(`DESCRIPTION:${icsText(event.summary)}`), 'END:VALARM');
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D', fold(`DESCRIPTION:${icsText(event.summary)}`), 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

/* ---------- CSV ---------- */

const CSV_HEAD = {
  ko: ['이름', '종류', '상태', '상금', '응모마감', '수령기한', '후기기한', '주최', '링크', '메모'],
  en: ['Title', 'Kind', 'Status', 'Value', 'Deadline', 'Claim by', 'Review by', 'Organiser', 'Link', 'Note'],
};

export function toCSV(entries, lang = 'ko') {
  const head = CSV_HEAD[lang] || CSV_HEAD.ko;
  const cell = (value) => {
    const text = value == null ? '' : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = [head.join(',')];
  for (const entry of entries) {
    rows.push([
      entry.title,
      entry.kind,
      statusOf(entry),
      Number(entry.value) || 0,
      entry.deadline || '',
      entry.claimBy || '',
      entry.reviewBy || '',
      entry.org || '',
      entry.link || '',
      entry.note || '',
    ].map(cell).join(','));
  }
  return `\uFEFF${rows.join('\r\n')}\r\n`;
}

/** RFC 4180-ish reader: handles quotes, CRLF, and BOM. */
export function parseCSV(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 1; } else { quoted = false; }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === ',') { row.push(cell); cell = ''; continue; }
    if (ch === '\r') continue;
    if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
    cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

const HEADER_ALIASES = {
  title: ['이름', '제목', 'title', 'name'],
  kind: ['종류', 'kind', 'type'],
  status: ['상태', 'status'],
  value: ['상금', '금액', '가액', 'value', 'prize'],
  deadline: ['응모마감', '마감', '마감일', 'deadline', 'due'],
  claimBy: ['수령기한', '수령', 'claim', 'claim by', 'claimby'],
  reviewBy: ['후기기한', '후기', '리뷰', 'review', 'review by', 'reviewby'],
  org: ['주최', '기관', 'organiser', 'organizer', 'org'],
  link: ['링크', 'link', 'url'],
  note: ['메모', 'note', 'notes'],
};

function normHeader(text) {
  return String(text || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Rows → entries. Unknown headers are ignored; blank titles are dropped. */
export function fromCSV(text, makeId = () => Math.random().toString(36).slice(2, 10)) {
  const rows = parseCSV(text);
  if (!rows.length) return { entries: [], skipped: 0 };
  const header = rows[0].map(normHeader);
  const col = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    const index = header.findIndex((h) => aliases.includes(h));
    if (index >= 0) col[key] = index;
  }
  if (col.title == null) return { entries: [], skipped: rows.length - 1, noHeader: true };
  const entries = [];
  let skipped = 0;
  for (const row of rows.slice(1)) {
    const title = String(row[col.title] || '').trim();
    if (!title) { skipped += 1; continue; }
    const statusRaw = col.status != null ? String(row[col.status] || '').trim().toLowerCase() : '';
    const entry = {
      id: makeId(),
      title: title.slice(0, 160),
      kind: KINDS.includes(col.kind != null ? String(row[col.kind] || '').trim() : '') ? String(row[col.kind]).trim() : 'etc',
      status: STATUSES.includes(statusRaw) ? statusRaw : 'sent',
      value: Math.max(0, Math.round(Number(String(col.value != null ? row[col.value] || '' : '').replace(/[^\d.-]/g, '')) || 0)),
      deadline: parseDay(col.deadline != null ? row[col.deadline] : '') ? String(row[col.deadline]).trim() : '',
      claimBy: parseDay(col.claimBy != null ? row[col.claimBy] : '') ? String(row[col.claimBy]).trim() : '',
      reviewBy: parseDay(col.reviewBy != null ? row[col.reviewBy] : '') ? String(row[col.reviewBy]).trim() : '',
      org: col.org != null ? String(row[col.org] || '').trim().slice(0, 80) : '',
      link: col.link != null ? String(row[col.link] || '').trim().slice(0, 500) : '',
      note: col.note != null ? String(row[col.note] || '').trim().slice(0, 500) : '',
      checklist: [],
      createdAt: today(),
      updatedAt: today(),
    };
    entries.push(entry);
  }
  return { entries, skipped };
}

/* ---------- ids ---------- */

export function makeId() {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Keep only fields we own, so a bad import cannot poison the store. */
export function cleanEntry(raw, fallbackId = makeId()) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const status = STATUSES.includes(source.status) ? source.status : 'idea';
  const day = (v) => (parseDay(v) ? v : '');
  const value = Math.max(0, Math.round(Number(source.value) || 0));
  const checklist = Array.isArray(source.checklist)
    ? source.checklist
      .filter((item) => item && typeof item.t === 'string' && item.t.trim())
      .slice(0, 30)
      .map((item) => ({ t: item.t.trim().slice(0, 120), done: Boolean(item.done) }))
    : [];
  return {
    id: typeof source.id === 'string' && source.id ? source.id.slice(0, 40) : fallbackId,
    title: String(source.title || '').trim().slice(0, 160) || 'Untitled',
    org: String(source.org || '').trim().slice(0, 80),
    kind: KINDS.includes(source.kind) ? source.kind : 'etc',
    status,
    value,
    deadline: day(source.deadline),
    claimBy: day(source.claimBy),
    reviewBy: day(source.reviewBy),
    link: /^https?:\/\//i.test(String(source.link || '')) ? String(source.link).slice(0, 500) : '',
    note: String(source.note || '').slice(0, 500),
    checklist,
    createdAt: day(source.createdAt) || today(),
    updatedAt: day(source.updatedAt) || today(),
    sentAt: day(source.sentAt),
    wonAt: day(source.wonAt),
    gotAt: day(source.gotAt),
  };
}

/** Apply a status change and stamp the date that status was reached. */
export function applyStatus(entry, status, day = today()) {
  if (!STATUSES.includes(status)) return entry;
  const next = { ...entry, status, updatedAt: day };
  if (status === 'sent' && !next.sentAt) next.sentAt = day;
  if (status === 'won' || status === 'lost') next.wonAt = day;
  if (status === 'got') {
    next.gotAt = day;
    if (!next.wonAt) next.wonAt = day;
  }
  return next;
}
