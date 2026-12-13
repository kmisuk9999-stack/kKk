/* Recur — a synthetic statement, generated the same way every time.
 *
 * Fourteen months of ordinary card lines: seven monthly subscriptions, one of
 * which raises its price, one that skips months, one that stopped, a quarterly
 * magazine, a yearly licence, three fixed bills, weekly coffee that must NOT be
 * mistaken for a subscription, groceries that vary too much to count, a refund
 * and one duplicated row. No real person's data is in here.
 */

function pad(n) { return String(n).padStart(2, '0'); }
function day(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }
function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + n);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const LAST = '2026-12-13';
const START_Y = 2025;
const START_M = 11;

const NAMES = {
  ko: {
    netflix: '넷플릭스', spotify: '스포티파이', chatgpt: 'ChatGPT Plus', claude: 'Claude Pro',
    coupang: '쿠팡 와우', naver: '네이버플러스 멤버십', icloud: 'iCloud+', tving: '티빙',
    watcha: '왓챠', youtubeMusic: '유튜브 뮤직', millie: '밀리의 서재', adobe: 'Adobe',
    skt: 'SKT 통신요금', insurance: '삼성화재', maintenance: '아파트관리비',
    starbucks: '스타벅스', emart: '이마트', musinsa: '무신사',
  },
  en: {
    netflix: 'Netflix', spotify: 'Spotify', chatgpt: 'OpenAI ChatGPT', claude: 'Anthropic Claude',
    coupang: 'Coupang WOW', naver: 'Naver Plus', icloud: 'Apple iCloud', tving: 'TVING',
    watcha: 'Watcha', youtubeMusic: 'YouTube Music', millie: "Millie's Library", adobe: 'Adobe Systems',
    skt: 'SKT mobile', insurance: 'Samsung Fire Insurance', maintenance: 'Building maintenance',
    starbucks: 'Starbucks', emart: 'Emart', musinsa: 'Musinsa',
  },
};

function monthList() {
  const out = [];
  let y = START_Y;
  let m = START_M;
  while (y < 2026 || (y === 2026 && m <= 12)) {
    out.push({ y, m });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

export function sampleStatement(lang = 'ko') {
  const N = NAMES[lang] || NAMES.ko;
  const rows = [];
  const add = (date, name, amount) => {
    if (date > LAST) return;
    rows.push([date, name, amount]);
  };

  for (const { y, m } of monthList()) {
    // monthly subscriptions
    add(day(y, m, 1), N.coupang, 7890);
    add(day(y, m, 2), N.claude, 29000);
    add(day(y, m, 5), N.spotify, 10900);
    add(day(y, m, 9), N.icloud, 3300);
    add(day(y, m, 18), N.naver, 4900);
    add(day(y, m, 21), N.chatgpt, 29000);
    add(day(y, m, 13), N.netflix, (y === 2026 && m >= 11) ? 17000 : 13500);
    if (y < 2026 || m <= 9) add(day(y, m, 24), N.tving, 13900);

    // fixed bills, always there, never "new"
    add(day(y, m, 5), N.skt, 55000);
    add(day(y, m, 10), N.insurance, 82000);
    add(day(y, m, 25), N.maintenance, 180000);

    // groceries: monthly-ish, amounts all over the place — not a subscription
    add(day(y, m, 8 + (m % 5)), N.emart, 72000 + ((y * 13 + m * 37) % 9) * 17000);
  }

  // a service that skipped two months — kept, but marked "check"
  for (const d of [3, 4, 6, 8, 9, 10, 11, 12]) {
    if (d === 3 || d === 4) add(day(2026, d, 10), N.watcha, 5500);
    else add(day(2026, d, 9), N.watcha, 5500);
  }

  // two charges so far — "likely", not "solid"
  add('2026-11-04', N.youtubeMusic, 7900);
  add('2026-12-04', N.youtubeMusic, 7900);

  // quarterly magazine
  for (const [y, m] of [[2025, 12], [2026, 3], [2026, 6], [2026, 9]]) add(day(y, m, 15), N.millie, 29700);

  // yearly licence
  add('2025-11-20', N.adobe, 372000);
  add('2026-11-20', N.adobe, 372000);

  // one-off purchase and its refund
  add('2026-03-12', N.musinsa, 89000);
  add('2026-03-15', N.musinsa, -89000);

  // one duplicated row (a statement export that repeated a line)
  add('2026-09-13', N.netflix, 13500);

  // weekly coffee: 7-day intervals, ignored by design
  let d = '2025-11-03';
  let i = 0;
  while (d <= '2026-12-07') {
    add(d, N.starbucks, 4500 + (i % 5) * 900);
    d = addDays(d, 7);
    i += 1;
  }

  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const head = lang === 'ko' ? '이용일,가맹점,이용금액' : 'Date,Merchant,Amount';
  const body = rows.map((r) => {
    const name = /[",\n]/.test(r[1]) ? `"${r[1].replace(/"/g, '""')}"` : r[1];
    return `${r[0]},${name},${r[2]}`;
  });
  return `${head}\n${body.join('\n')}\n`;
}

export const SAMPLE_LAST = LAST;
