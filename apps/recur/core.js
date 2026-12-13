/* Recur — the statement engine, with no DOM in it.
 *
 * Everything here is plain functions over plain objects so the same code runs
 * in test/run.html and in the browser. Nothing leaves the tab.
 *
 * The job: read a card statement the user pasted (CSV or copied text), keep
 * only the merchants that charge at a steady interval, and say what those
 * charges cost per month and per year.
 */

/* ---------------------------------------------------------------- dates -- */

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

export function monthLabel(key, lang = 'ko') {
  const m = /^(\d{4})-(\d{2})$/.exec(key || '');
  if (!m) return key || '';
  return lang === 'ko' ? `${Number(m[2])}월` : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1]} ${m[1].slice(2)}`;
}

/** Short date: 12/13 (both languages). */
export function shortDate(value) {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(value || '');
  return m ? `${m[1]}/${m[2]}` : (value || '');
}

/* ---------------------------------------------------------------- money -- */

export function money(value, lang = 'ko') {
  const n = Number(value) || 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  const grouped = abs.toLocaleString('en-US');
  return lang === 'ko' ? `${sign}${grouped}원` : `${sign}₩${grouped}`;
}

/** 1,234,000 → 123.4만 (ko) / 1.23M (en), for tight headlines. */
export function compactMoney(value, lang = 'ko') {
  const n = Math.round(Number(value) || 0);
  if (lang === 'ko') {
    if (Math.abs(n) >= 100000000) {
      const eok = n / 100000000;
      return `${(Math.round(eok * 10) / 10).toLocaleString('ko-KR')}억`;
    }
    if (Math.abs(n) >= 10000) {
      const man = Math.round(n / 1000) / 10;
      return `${man.toLocaleString('ko-KR')}만`;
    }
    return String(n);
  }
  if (Math.abs(n) >= 1000000) return `${Math.round(n / 10000) / 100}M`;
  if (Math.abs(n) >= 1000) return `${Math.round(n / 100) / 10}K`;
  return String(n);
}

/* ------------------------------------------------------------- services -- */

/* One list, longest alias first when matching. `fixed` marks a bill that
 * repeats every month but is not a subscription the user chose to buy. */
export const SERVICES = [
  // video
  { id: 'netflix', ko: '넷플릭스', en: 'Netflix', cat: 'video', aliases: ['넷플릭스', 'netflix'] },
  { id: 'youtube', ko: '유튜브 프리미엄', en: 'YouTube Premium', cat: 'video', aliases: ['유튜브프리미엄', '유튜브 프리미엄', 'youtube premium', 'youtube'] },
  { id: 'tving', ko: '티빙', en: 'TVING', cat: 'video', aliases: ['티빙', 'tving'] },
  { id: 'wavve', ko: '웨이브', en: 'Wavve', cat: 'video', aliases: ['웨이브', 'wavve'] },
  { id: 'watcha', ko: '왓챠', en: 'Watcha', cat: 'video', aliases: ['왓챠', 'watcha'] },
  { id: 'disney', ko: '디즈니+', en: 'Disney+', cat: 'video', aliases: ['디즈니플러스', '디즈니', 'disneyplus', 'disney'] },
  { id: 'appletv', ko: 'Apple TV+', en: 'Apple TV+', cat: 'video', aliases: ['애플tv', 'apple tv'] },
  { id: 'prime', ko: '프라임 비디오', en: 'Prime Video', cat: 'video', aliases: ['프라임비디오', '프라임 비디오', 'prime video'] },
  { id: 'coupangplay', ko: '쿠팡플레이', en: 'Coupang Play', cat: 'video', aliases: ['쿠팡플레이', 'coupang play'] },
  { id: 'laftel', ko: '라프텔', en: 'Laftel', cat: 'video', aliases: ['라프텔', 'laftel'] },
  // music
  { id: 'spotify', ko: '스포티파이', en: 'Spotify', cat: 'music', aliases: ['스포티파이', 'spotify'] },
  { id: 'melon', ko: '멜론', en: 'Melon', cat: 'music', aliases: ['멜론', 'melon'] },
  { id: 'genie', ko: '지니뮤직', en: 'Genie Music', cat: 'music', aliases: ['지니뮤직', '지니 음악', 'genie music'] },
  { id: 'flo', ko: 'FLO', en: 'FLO', cat: 'music', aliases: ['플로', 'flo'] },
  { id: 'bugs', ko: '벅스', en: 'Bugs', cat: 'music', aliases: ['벅스뮤직', 'bugs'] },
  { id: 'applemusic', ko: 'Apple Music', en: 'Apple Music', cat: 'music', aliases: ['애플뮤직', 'apple music'] },
  { id: 'youtubemusic', ko: '유튜브 뮤직', en: 'YouTube Music', cat: 'music', aliases: ['유튜브뮤직', '유튜브 뮤직', 'youtube music'] },
  // ai
  { id: 'chatgpt', ko: 'ChatGPT Plus', en: 'ChatGPT Plus', cat: 'ai', aliases: ['챗gpt', '챗gpt플러스', 'chatgpt', 'openai'] },
  { id: 'claude', ko: 'Claude Pro', en: 'Claude Pro', cat: 'ai', aliases: ['클로드', 'claude', 'anthropic'] },
  { id: 'gemini', ko: 'Gemini', en: 'Gemini', cat: 'ai', aliases: ['제미나이', '제미니', 'gemini'] },
  { id: 'copilot', ko: 'Copilot', en: 'Copilot', cat: 'ai', aliases: ['코파일럿', 'copilot'] },
  { id: 'perplexity', ko: 'Perplexity', en: 'Perplexity', cat: 'ai', aliases: ['퍼플렉시티', 'perplexity'] },
  { id: 'midjourney', ko: 'Midjourney', en: 'Midjourney', cat: 'ai', aliases: ['미드저니', 'midjourney'] },
  // cloud & storage
  { id: 'icloud', ko: 'iCloud+', en: 'iCloud+', cat: 'cloud', aliases: ['아이클라우드', 'icloud'] },
  { id: 'googleone', ko: 'Google One', en: 'Google One', cat: 'cloud', aliases: ['구글원', '구글 원', 'google one'] },
  { id: 'dropbox', ko: 'Dropbox', en: 'Dropbox', cat: 'cloud', aliases: ['드롭박스', 'dropbox'] },
  { id: 'onedrive', ko: 'OneDrive', en: 'OneDrive', cat: 'cloud', aliases: ['원드라이브', 'onedrive'] },
  // membership
  { id: 'coupangwow', ko: '쿠팡 와우', en: 'Coupang WOW', cat: 'membership', aliases: ['쿠팡와우', '쿠팡 와우', 'coupang wow'] },
  { id: 'naverplus', ko: '네이버플러스 멤버십', en: 'Naver Plus', cat: 'membership', aliases: ['네이버플러스', '네이버 플러스', 'naver plus'] },
  { id: 'musinsa', ko: '무신사 멤버십', en: 'Musinsa Membership', cat: 'membership', aliases: ['무신사멤버십', '무신사 멤버십'] },
  // reading
  { id: 'millie', ko: '밀리의 서재', en: "Millie's Library", cat: 'reading', aliases: ['밀리의서재', '밀리의 서재', '밀리', 'millie'] },
  { id: 'ridi', ko: '리디', en: 'RIDI', cat: 'reading', aliases: ['리디북스', '리디', 'ridi'] },
  { id: 'welaaa', ko: '윌라', en: 'Welaaa', cat: 'reading', aliases: ['윌라', 'welaaa'] },
  { id: 'audible', ko: 'Audible', en: 'Audible', cat: 'reading', aliases: ['오디블', 'audible'] },
  { id: 'kyobo', ko: '교보문고 SAM', en: 'Kyobo SAM', cat: 'reading', aliases: ['교보문고sam', '교보 sam', 'sam 멤버십'] },
  // apps & tools
  { id: 'adobe', ko: 'Adobe', en: 'Adobe', cat: 'app', aliases: ['어도비', 'adobe'] },
  { id: 'ms365', ko: 'Microsoft 365', en: 'Microsoft 365', cat: 'app', aliases: ['마이크로소프트365', '마이크로소프트 365', 'microsoft 365', 'office 365'] },
  { id: 'canva', ko: 'Canva', en: 'Canva', cat: 'app', aliases: ['캔바', 'canva'] },
  { id: 'notion', ko: 'Notion', en: 'Notion', cat: 'app', aliases: ['노션', 'notion'] },
  { id: 'figma', ko: 'Figma', en: 'Figma', cat: 'app', aliases: ['피그마', 'figma'] },
  { id: 'grammarly', ko: 'Grammarly', en: 'Grammarly', cat: 'app', aliases: ['그래머리', 'grammarly'] },
  { id: 'duolingo', ko: 'Duolingo', en: 'Duolingo', cat: 'app', aliases: ['듀오링고', 'duolingo'] },
  { id: 'class101', ko: '클래스101', en: 'Class101', cat: 'app', aliases: ['클래스101', 'class101'] },
  { id: 'apple', ko: 'Apple 청구', en: 'Apple bill', cat: 'app', aliases: ['apple.com/bill', 'apple bill', '애플청구'] },
  // fixed bills — repeating, but not a subscription the user chose
  { id: 'skt', ko: 'SKT 통신요금', en: 'SKT mobile', cat: 'fixed', aliases: ['skt', '에스케이텔레콤'] },
  { id: 'kt', ko: 'KT 통신요금', en: 'KT mobile', cat: 'fixed', aliases: ['kt', '케이티'] },
  { id: 'lgu', ko: 'LG U+ 통신요금', en: 'LG U+ mobile', cat: 'fixed', aliases: ['lguplus', 'lg유플러스', '유플러스'] },
  { id: 'kepco', ko: '전기요금', en: 'Electricity', cat: 'fixed', aliases: ['한국전력', 'kepco', 'electricity'] },
  { id: 'gas', ko: '도시가스', en: 'Gas', cat: 'fixed', aliases: ['도시가스', '가스요금', 'city gas'] },
  { id: 'water', ko: '수도요금', en: 'Water', cat: 'fixed', aliases: ['수도요금', '상수도'] },
  { id: 'maintenance', ko: '관리비', en: 'Building fees', cat: 'fixed', aliases: ['관리비', '아파트관리', 'building maintenance', 'maintenance fee'] },
  { id: 'insurance', ko: '보험료', en: 'Insurance', cat: 'fixed', aliases: ['삼성화재', '현대해상', 'db손해보험', 'kb손해보험', '메리츠화재', '보험료', 'samsung fire', 'hyundai marine', 'meritz', 'insurance'] },
  { id: 'coway', ko: '코웨이 렌탈', en: 'Coway rental', cat: 'fixed', aliases: ['코웨이', 'coway'] },
  { id: 'rental', ko: '정수기 렌탈', en: 'Water purifier rental', cat: 'fixed', aliases: ['sk매직', '청호나이스', '정수기렌탈'] },
  { id: 'loan', ko: '대출 이자', en: 'Loan interest', cat: 'fixed', aliases: ['대출이자', '이자상환', '원리금'] },
];

export const CATS = ['video', 'music', 'ai', 'cloud', 'membership', 'reading', 'app', 'fixed', 'other'];

/* ------------------------------------------------------------ matching -- */

const CARD_WORDS = /(신한카드|삼성카드|현대카드|kb카드|국민카드|롯데카드|우리카드|하나카드|bc카드|nh카드|농협카드|카카오뱅크|토스뱅크|케이뱅크|비씨카드|카드)/g;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Lower-case, strip card rails, branch codes and punctuation. */
export function normalizeMerchant(raw) {
  let s = String(raw == null ? '' : raw).normalize('NFKC').toLowerCase();
  s = s.replace(/[\u3000\t]/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/^(주식회사|\(주\)|㈜|유한회사|\(유\))\s*/g, '');
  // payment rails: "PAYPAL *SPOTIFY" → "spotify", "GOOGLE *YouTube" → "youtube"
  s = s.replace(/^(paypal|페이팔|stripe|스트라이프)\s*\*\s*/g, '');
  s = s.replace(/^(google|구글)\s*\*\s*/g, '');
  s = s.replace(/^apple\.?com\s*\/?\s*bill.*$/g, 'apple.com/bill');
  s = s.replace(/\s*\*[^ ]*$/g, ' ');            // trailing *code
  s = s.replace(/[()[\]{}]/g, ' ');
  s = s.replace(/\b(일시불|할부|승인|결제|해외|국내|온라인)\b/g, ' ');
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  s = s.replace(/\s+/g, ' ');
  return s;
}

const SERVICE_INDEX = (() => {
  const rows = [];
  for (const svc of SERVICES) {
    for (const alias of svc.aliases) {
      const key = normalizeMerchant(alias);
      if (key) rows.push({ key, svc });
    }
  }
  rows.sort((a, b) => b.key.length - a.key.length);
  return rows;
})();

function aliasHit(hay, needle) {
  if (!needle) return false;
  if (needle.length >= 4) return hay.includes(needle);
  return new RegExp(`(^|\\s)${escapeRe(needle)}(\\s|$)`).test(hay);
}

/** The service a merchant string belongs to, or null. */
export function matchService(raw) {
  const n = normalizeMerchant(raw);
  if (!n) return null;
  for (const row of SERVICE_INDEX) {
    if (aliasHit(n, row.key)) return row.svc;
  }
  return null;
}

/** A readable name for a merchant we do not know. */
export function cleanMerchant(raw) {
  let s = String(raw == null ? '' : raw).normalize('NFKC');
  s = s.replace(CARD_WORDS, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[,;:·ㆍ|/-]+|[,;:·ㆍ|/-]+$/g, '').trim();
  s = s.replace(/\s*\*[^ ]*$/g, '').trim();
  return s.slice(0, 60);
}

/* --------------------------------------------------------------- parse -- */

const DATE_HEADERS = ['이용일', '이용일자', '거래일', '거래일자', '승인일', '승인일자', '사용일', '사용일자', '날짜', '일자', '거래날짜', 'date', 'transactiondate', 'transdate', 'postdate'];
const NAME_HEADERS = ['가맹점', '가맹점명', '이용처', '사용처', '상호', '상호명', '내용', '적요', '거래내용', 'merchant', 'description', 'payee', 'details', 'memo'];
const AMOUNT_HEADERS = ['이용금액', '승인금액', '결제금액', '청구금액', '승인액', '금액', 'amount', 'debit', 'won', 'krw', 'price'];
const TYPE_HEADERS = ['구분', '거래구분', '취소여부', 'type', 'status'];

const normHeader = (s) => String(s == null ? '' : s).normalize('NFKC').replace(/[\s_\-().]/g, '').toLowerCase();

function headerIndex(line) {
  const cells = splitCSV(line, line.includes('\t') ? '\t' : (line.includes(';') && !line.includes(',') ? ';' : ','));
  const norm = cells.map(normHeader);
  const pick = (list) => {
    for (let i = 0; i < norm.length; i += 1) if (list.includes(norm[i])) return i;
    return -1;
  };
  const date = pick(DATE_HEADERS);
  const name = pick(NAME_HEADERS);
  const amount = pick(AMOUNT_HEADERS);
  if (date < 0 || amount < 0) return null;
  return { cells: cells.length, date, name, amount, type: pick(TYPE_HEADERS), line };
}

function splitCSV(line, delim) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i += 1; } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** '17,000원', '₩17,000', '(17,000)', '-17000' → number or null. */
export function parseAmount(value) {
  if (typeof value === 'number' && isFinite(value)) return Math.round(value);
  let s = String(value == null ? '' : value).trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  s = s.replace(/[₩원,\s]/g, '').replace(/krw/gi, '').replace(/usd/gi, '');
  const m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return null;
  let n = Number(m[0]);
  if (!isFinite(n)) return null;
  if (negative) n = -Math.abs(n);
  return Math.round(n);
}

/** Many ways a statement writes a date. Returns 'YYYY-MM-DD' or null. */
export function parseStatementDate(value, baseYear = new Date().getFullYear()) {
  let s = String(value == null ? '' : value).normalize('NFKC').trim();
  if (!s) return null;
  s = s.replace(/\s+/g, '');
  let y; let mo; let d;
  let m;
  if ((m = s.match(/^(20\d{2})[.\-/년]?(\d{1,2})[.\-/월]?(\d{1,2})일?$/))) {
    y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]);
  } else if ((m = s.match(/^(\d{2})[.\-/](\d{1,2})[.\-/](\d{1,2})$/))) {
    y = 2000 + Number(m[1]); mo = Number(m[2]); d = Number(m[3]);
  } else if ((m = s.match(/^(\d{1,2})[.\-/월](\d{1,2})일?$/))) {
    mo = Number(m[1]); d = Number(m[2]);
    // A statement usually covers the recent past: a month ahead of today means last year.
    const nowMo = new Date().getMonth() + 1;
    y = mo > nowMo + 1 ? baseYear - 1 : baseYear;
  } else if ((m = s.match(/^(20\d{2})(\d{2})(\d{2})$/))) {
    y = Number(m[1]); mo = Number(m[2]); d = Number(m[3]);
  } else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return ymd(date);
}

const DATE_FULL_RE = /(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*일?/;
const DATE_SHORT_RE = /(?:^|[\s,])(\d{1,2})\s*[./-]\s*(\d{1,2})(?=[\s,]|$)/;
const TIME_RE = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;

/** One line with no header: find a date, an amount at the end, a name between. */
function parseFreeLine(line, baseYear) {
  const text = String(line).replace(/^\uFEFF/, '');
  let date = null;
  let rest = text;
  let m = DATE_FULL_RE.exec(text);
  if (m) {
    date = parseStatementDate(m[0], baseYear);
    rest = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length);
  } else if ((m = DATE_SHORT_RE.exec(text))) {
    date = parseStatementDate(`${m[1]}/${m[2]}`, baseYear);
    rest = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length);
  }
  if (!date) return { error: 'no date' };

  let merchantPart = rest;
  const time = TIME_RE.exec(rest);
  if (time) merchantPart = rest.slice(time.index + time[0].length);
  else merchantPart = rest;

  // Amounts: the last number with a currency mark, or the last number ≥ 100.
  const amountRe = /(₩|\$)?\s*(\(\s*-?\d[\d,]{0,12}\s*\)|-?\d[\d,]{0,12})\s*(원|krw)?/gi;
  const candidates = [];
  let hit;
  while ((hit = amountRe.exec(merchantPart)) !== null) {
    const value = parseAmount(hit[2]);
    if (value == null) continue;
    const marked = Boolean(hit[1] || hit[3]);
    const digits = hit[2].replace(/[^\d]/g, '').length;
    candidates.push({ value, marked, digits, index: hit.index, length: hit[0].length });
  }
  if (!candidates.length) return { error: 'no amount' };
  let chosen = null;
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const c = candidates[i];
    if (c.marked || Math.abs(c.value) >= 100) { chosen = c; break; }
  }
  if (!chosen) chosen = candidates[candidates.length - 1];
  if (!chosen.value) return { error: 'no amount' };

  let name = merchantPart.slice(0, chosen.index).trim();
  name = name.replace(/[,;:·ㆍ|]+$/g, '').trim();
  if (!name) name = merchantPart.slice(chosen.index + chosen.length).trim();
  name = cleanMerchant(name);
  if (!name) return { error: 'no merchant' };
  return { date, merchant: name, amount: chosen.value };
}

/**
 * Read pasted text. Returns rows plus exactly what was skipped and why, so the
 * screen can say "I read 214 lines and skipped 6" instead of quietly guessing.
 */
export function parseStatement(text, opts = {}) {
  const { minAmount = 100, maxAmount = 100000000, maxRows = 5000 } = opts;
  const raw = String(text == null ? '' : text);
  const lines = raw.split(/\r?\n/);
  const rows = [];
  const skipped = [];
  const seen = new Set();
  let duplicates = 0;
  let refunds = 0;
  let header = null;
  let headerLine = -1;

  // find a header among the first ten non-empty lines
  let nonEmpty = 0;
  for (let i = 0; i < lines.length && nonEmpty < 10; i += 1) {
    if (!lines[i].trim()) continue;
    nonEmpty += 1;
    const found = headerIndex(lines[i]);
    if (found) { header = found; headerLine = i; break; }
  }

  const baseYear = new Date().getFullYear();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (i === headerLine) continue;
    let parsed;
    if (header) {
      const delim = (header.line.includes('\t') ? '\t' : (header.line.includes(';') && !header.line.includes(',') ? ';' : ','));
      const cells = splitCSV(line, delim);
      if (cells.length < 2) { skipped.push({ line: i + 1, why: 'not enough columns', text: line.slice(0, 80) }); continue; }
      const dateCell = cells[header.date];
      const nameCell = header.name >= 0 ? cells[header.name] : cells.slice(0, Math.max(1, header.amount)).join(' ');
      const amountCell = cells[header.amount];
      const typeCell = header.type >= 0 ? String(cells[header.type] || '') : '';
      if (/취소|cancel/i.test(typeCell)) { refunds += 1; continue; }
      const date = parseStatementDate(dateCell, baseYear);
      const amount = parseAmount(amountCell);
      const merchant = cleanMerchant(nameCell);
      if (!date) parsed = { error: 'no date' };
      else if (amount == null) parsed = { error: 'no amount' };
      else if (!merchant) parsed = { error: 'no merchant' };
      else parsed = { date, amount, merchant };
    } else {
      parsed = parseFreeLine(line, baseYear);
    }
    if (parsed.error) {
      skipped.push({ line: i + 1, why: parsed.error, text: line.slice(0, 80) });
      continue;
    }
    if (!parsed.merchant) { skipped.push({ line: i + 1, why: 'no merchant', text: line.slice(0, 80) }); continue; }
    if (parsed.amount < 0) { refunds += 1; continue; }
    if (parsed.amount < minAmount) { skipped.push({ line: i + 1, why: 'amount too small', text: line.slice(0, 80) }); continue; }
    if (parsed.amount > maxAmount) { skipped.push({ line: i + 1, why: 'amount too large', text: line.slice(0, 80) }); continue; }
    const key = `${parsed.date}|${normalizeMerchant(parsed.merchant)}|${parsed.amount}`;
    if (seen.has(key)) { duplicates += 1; continue; }
    seen.add(key);
    rows.push({ date: parsed.date, merchant: parsed.merchant, amount: parsed.amount });
    if (rows.length >= maxRows) break;
  }

  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    rows, skipped, duplicates, refunds,
    headerUsed: Boolean(header),
    lines: Math.max(0, lines.filter((l) => l.trim()).length - (header ? 1 : 0)),
  };
}

/* -------------------------------------------------------------- detect -- */

export const CADENCES = [
  { id: 'monthly', min: 25, max: 40, perYear: 12 },
  { id: 'quarterly', min: 80, max: 105, perYear: 4 },
  { id: 'semiannual', min: 165, max: 205, perYear: 2 },
  { id: 'yearly', min: 330, max: 400, perYear: 1 },
];

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Group one merchant's charges and keep the group only when the interval is a
 * cadence a subscription actually uses. Weekly and daily habits are ignored on
 * purpose: this is about bills that come back monthly or less often.
 */
export function detectGroups(rows, { now = new Date() } = {}) {
  const todayStr = ymd(now);
  const buckets = new Map();
  for (const row of rows) {
    const svc = matchService(row.merchant);
    const key = svc ? `svc:${svc.id}` : `m:${normalizeMerchant(row.merchant).slice(0, 40) || row.merchant.slice(0, 40)}`;
    if (!buckets.has(key)) buckets.set(key, { key, svc, charges: [], names: new Map() });
    const b = buckets.get(key);
    b.charges.push({ date: row.date, amount: row.amount });
    const name = cleanMerchant(row.merchant);
    b.names.set(name, (b.names.get(name) || 0) + 1);
  }

  const groups = [];
  for (const bucket of buckets.values()) {
    const charges = [...bucket.charges].sort((a, b) => (a.date < b.date ? -1 : 1));
    if (charges.length < 2) continue;
    const intervals = [];
    for (let i = 1; i < charges.length; i += 1) intervals.push(daysBetween(charges[i - 1].date, charges[i].date));
    if (intervals.some((d) => d == null || d <= 0)) continue;
    const med = median(intervals);
    const cadence = CADENCES.find((c) => med >= c.min && med <= c.max);
    if (!cadence) continue;
    const inRange = intervals.filter((d) => d >= cadence.min * 0.9 && d <= cadence.max * 1.1).length / intervals.length;
    if (inRange < 0.6) continue;

    const amounts = charges.map((c) => c.amount);
    const low = Math.min(...amounts);
    const high = Math.max(...amounts);
    const spread = low > 0 ? high / low : Infinity;
    if (spread > 2.2) continue;   // wildly different amounts: not a bill

    const span = daysBetween(charges[0].date, charges[charges.length - 1].date);
    if (cadence.id === 'monthly' && span < 20) continue;

    // What the user pays now: the last few charges, not the median of a year —
    // a subscription that raised its price should report the new price.
    const current = Math.round(median(charges.slice(-3).map((c) => c.amount)));
    const amount = current;
    const annual = Math.round(amount * cadence.perYear);
    const monthly = Math.round(annual / 12);
    const last = charges[charges.length - 1];
    const expected = addDays(last.date, Math.round(med));
    const daysSinceLast = daysBetween(last.date, todayStr);
    const active = daysSinceLast <= Math.max(cadence.max * 1.35, med * 1.4);

    let next = expected;
    let guard = 0;
    while (next && next < todayStr && guard < 24) { next = addDays(next, Math.round(med)); guard += 1; }
    const overdue = active && expected < todayStr && daysSinceLast > med + 7;

    // A single price rise (two distinct amounts, each seen more than once) is
    // still a subscription — it is the most useful thing this app can show.
    const counts = new Map();
    for (const a of amounts) counts.set(a, (counts.get(a) || 0) + 1);
    const stepChange = counts.size === 2 && [...counts.values()].every((n) => n >= 2);
    const steady = spread <= 1.08 || stepChange;

    let confidence = 'check';
    const mostly = inRange >= 0.8;
    if (charges.length >= 3 && mostly && steady && span >= cadence.min * 1.8) confidence = 'solid';
    else if (charges.length >= 2 && mostly && (steady || spread <= 1.25)) confidence = 'likely';

    const first = charges[0].amount;
    const change = charges.length >= 2 && first > 0
      ? (last.amount - first) / first
      : 0;

    const name = bucket.svc
      ? null
      : [...bucket.names.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];

    groups.push({
      key: bucket.key,
      svcId: bucket.svc ? bucket.svc.id : null,
      fallbackName: name,
      cat: bucket.svc ? bucket.svc.cat : 'other',
      charges,
      count: charges.length,
      cadence: cadence.id,
      perYear: cadence.perYear,
      intervalMedian: Math.round(med),
      firstDate: charges[0].date,
      lastDate: last.date,
      span,
      amount,
      monthly,
      annual,
      next,
      expected,
      active,
      overdue,
      confidence,
      spread,
      change: Math.abs(change) >= 0.03 ? change : 0,
      note: bucket.svc && bucket.svc.id === 'apple' ? 'apple' : '',
    });
  }

  groups.sort((a, b) => b.annual - a.annual || b.count - a.count);
  return groups;
}

/* -------------------------------------------------------------- analyze -- */

/** Parse and group in one step — the call the screen and the tests both use. */
export function analyze(text, opts = {}) {
  const parsed = parseStatement(text, opts);
  const groups = detectGroups(parsed.rows, opts);
  return { ...parsed, groups };
}

/* ------------------------------------------------------------ summarize -- */

/** Totals after the user's own marks: 'cancelled' or 'notsub'. */
export function summarize(groups, decisions = {}, opts = {}) {
  const { includeFixed = false, now = new Date() } = opts;
  const todayStr = ymd(now);
  const mark = (g) => decisions[g.key] || '';
  const visible = groups.filter((g) => mark(g) !== 'notsub');
  const active = visible.filter((g) => g.active);
  const subs = active.filter((g) => (g.cat === 'fixed' ? includeFixed : true));
  const live = subs.filter((g) => mark(g) !== 'cancelled');
  const fixed = active.filter((g) => g.cat === 'fixed');
  const fixedMonthly = fixed.filter((g) => mark(g) !== 'cancelled').reduce((s, g) => s + g.monthly, 0);
  const cancelled = visible.filter((g) => mark(g) === 'cancelled');
  const savedAnnual = cancelled.reduce((s, g) => s + g.annual, 0);

  const byCat = {};
  for (const g of live) byCat[g.cat] = (byCat[g.cat] || 0) + g.monthly;

  const upcoming = live
    .filter((g) => {
      const d = g.next ? daysBetween(todayStr, g.next) : null;
      return d != null && d >= 0 && d <= 30;
    })
    .sort((a, b) => (a.next < b.next ? -1 : 1));

  const stopped = groups.filter((g) => !g.active && mark(g) !== 'notsub');

  return {
    count: live.length,
    monthly: live.reduce((s, g) => s + g.monthly, 0),
    annual: live.reduce((s, g) => s + g.annual, 0),
    fixedMonthly,
    fixedCount: fixed.filter((g) => mark(g) !== 'cancelled').length,
    savedAnnual,
    cancelledCount: cancelled.length,
    upcoming,
    byCat,
    stopped,
    hidden: groups.filter((g) => mark(g) === 'notsub').length,
  };
}

/** Charges per month for the bar chart (real charges, subscription groups only). */
export function monthSeries(groups, { months = 12 } = {}) {
  const live = groups.filter((g) => g.cat !== 'fixed' && g.charges);
  const totals = new Map();
  for (const g of live) {
    for (const c of g.charges) {
      const k = monthKey(c.date);
      totals.set(k, (totals.get(k) || 0) + c.amount);
    }
  }
  const keys = [...totals.keys()].sort();
  const kept = keys.slice(-months);
  return kept.map((k) => ({ key: k, total: totals.get(k) }));
}

/* --------------------------------------------------------------- export -- */

export function toCSV(groups, decisions = {}, lang = 'ko') {
  const q = (v) => {
    const s = String(v == null ? '' : v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = lang === 'ko'
    ? ['서비스', '분류', '결제 횟수', '결제일', '최근 결제', '1회 금액', '주기', '월 환산', '연간', '다음 결제', '신뢰도', '상태']
    : ['Service', 'Category', 'Charges', 'Dates', 'Last charge', 'Amount', 'Cycle', 'Monthly', 'Yearly', 'Next', 'Confidence', 'Status'];
  const lines = [head.map(q).join(',')];
  for (const g of groups) {
    const mark = decisions[g.key] || '';
    lines.push([
      serviceName(g, lang), g.cat, g.count, g.firstDate, g.lastDate, g.amount,
      g.cadence, g.monthly, g.annual, g.next || '', g.confidence,
      mark === 'cancelled' ? (lang === 'ko' ? '해지함' : 'cancelled') : mark === 'notsub' ? (lang === 'ko' ? '구독 아님' : 'not a subscription') : (lang === 'ko' ? '유지' : 'active'),
    ].map(q).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function serviceName(group, lang = 'ko') {
  if (group.svcId) {
    const svc = SERVICES.find((s) => s.id === group.svcId);
    if (svc) return lang === 'ko' ? svc.ko : svc.en;
  }
  return group.fallbackName || (lang === 'ko' ? '이름 없는 가맹점' : 'Unnamed merchant');
}

/** All-day events with a 9am reminder the day before, one per next charge. */
export function buildICS(groups, decisions = {}, now = new Date()) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const fold = (line) => {
    const bytes = new TextEncoder().encode(line);
    if (bytes.length <= 75) return line;
    const out = [];
    let chunk = '';
    for (const ch of line) {
      if (new TextEncoder().encode(chunk + ch).length > 74) { out.push(chunk); chunk = ''; }
      chunk += ch;
    }
    if (chunk) out.push(chunk);
    return out.map((part, i) => (i === 0 ? part : ` ${part}`)).join('\r\n');
  };
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const todayStr = ymd(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Recur//Subscription calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  let made = 0;
  for (const g of groups) {
    if (!g.next || !g.active) continue;
    if ((decisions[g.key] || '') === 'cancelled' || (decisions[g.key] || '') === 'notsub') continue;
    const d = daysBetween(todayStr, g.next);
    if (d == null || d < 0 || d > 400) continue;
    const day = g.next.replace(/-/g, '');
    const name = serviceName(g, 'ko');
    lines.push('BEGIN:VEVENT');
    lines.push(fold(`UID:recur-${g.key.replace(/[^a-zA-Z0-9]/g, '')}-${day}@kKk`));
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${day}`);
    lines.push(fold(`SUMMARY:${esc(`결제 예정 · ${name} ${money(g.amount, 'ko')}`)}`));
    lines.push(fold(`DESCRIPTION:${esc(`Recur가 찾은 정기결제입니다. 금액 ${money(g.amount, 'ko')}, 주기 ${g.cadence}. 예상일은 지난 결제 간격으로 계산한 값입니다.`)}`));
    lines.push('BEGIN:VALARM');
    lines.push('ACTION:DISPLAY');
    lines.push(fold(`DESCRIPTION:${esc(`내일 ${name} ${money(g.amount, 'ko')} 결제 예정`)}`));
    lines.push('TRIGGER:-PT15H');
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
    made += 1;
  }
  lines.push('END:VCALENDAR');
  return { ics: lines.join('\r\n') + '\r\n', events: made };
}
