/* 한 줄 봉투 — 계산 로직 (순수 함수만. DOM·저장소를 건드리지 않는다) */
(function (global) {
  'use strict';
  var EC = {};
  var MAX_CHARS = 20;
  EC.MAX_CHARS = MAX_CHARS;
  EC.FREE_WINDOW = 14;

  /* ---------- 날짜 ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  EC.pad = pad;
  EC.fmt = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  EC.today = function () { return EC.fmt(new Date()); };
  EC.parse = function (s) { var p = String(s).split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); };
  EC.isDate = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && EC.fmt(EC.parse(s)) === String(s); };
  EC.daysBetween = function (a, b) {
    var A = Date.UTC(Number(a.slice(0, 4)), Number(a.slice(5, 7)) - 1, Number(a.slice(8, 10)));
    var B = Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1, Number(b.slice(8, 10)));
    return Math.round((B - A) / 86400000);
  };
  EC.addDays = function (s, n) { var d = EC.parse(s); d.setDate(d.getDate() + n); return EC.fmt(d); };
  EC.addMonths = function (s, n) {
    var y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)) - 1 + n, d = Number(s.slice(8, 10));
    var ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
    var dim = new Date(ty, tm + 1, 0).getDate();
    return ty + '-' + pad(tm + 1) + '-' + pad(Math.min(d, dim));
  };
  EC.addYears = function (s, n) { return EC.addMonths(s, n * 12); };
  EC.daysInMonth = function (ym) { return new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate(); };
  EC.weekdayIdx = function (s) { return (EC.parse(s).getDay() + 6) % 7; }; /* 월=0 … 일=6 */
  EC.weekday = function (s) { return '월화수목금토일'.charAt(EC.weekdayIdx(s)); };
  EC.weekdayFull = function (s) { return ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일'][EC.weekdayIdx(s)]; };
  EC.weekStart = function (s) { return EC.addDays(s, -EC.weekdayIdx(s)); };
  EC.weekDates = function (s) { var a = EC.weekStart(s), out = []; for (var i = 0; i < 7; i++) out.push(EC.addDays(a, i)); return out; };
  EC.monthOf = function (s) { return String(s).slice(0, 7); };
  EC.shiftMonth = function (ym, n) {
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n;
    var ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
    return ty + '-' + pad(tm + 1);
  };
  EC.monthLabel = function (ym) { return ym.slice(0, 4) + '년 ' + Number(ym.slice(5, 7)) + '월'; };
  EC.shortDate = function (s) { return Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8, 10)) + '일'; };
  EC.yearAgo = function (s) { return EC.addYears(s, -1); };
  EC.isoWeek = function (s) {
    var d = EC.parse(s); var day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day + 3);
    var firstThu = new Date(d.getFullYear(), 0, 4); var fday = (firstThu.getDay() + 6) % 7; firstThu.setDate(firstThu.getDate() - fday + 3);
    var week = 1 + Math.round((d - firstThu) / 604800000);
    return { year: d.getFullYear(), week: week };
  };

  /* ---------- 20자 규칙 ---------- */
  EC.chars = function (text) { return Array.from(String(text == null ? '' : text).trim()); };
  EC.count = function (text) { return EC.chars(text).length; };
  EC.clamp20 = function (text) {
    var t = String(text == null ? '' : text).replace(/[\r\n]+/g, ' ').trim();
    var a = Array.from(t);
    return (a.length > MAX_CHARS ? a.slice(0, MAX_CHARS).join('') : t).trim();
  };

  /* ---------- 상태 ---------- */
  EC.blankState = function () {
    return { version: 1, entries: {}, meta: { license: '', onboarded: false, sample: false, createdAt: '', updatedAt: '' }, settings: { theme: 'paper' } };
  };
  EC.normalize = function (s) {
    var b = EC.blankState();
    s = s && typeof s === 'object' ? s : {};
    b.entries = s.entries && typeof s.entries === 'object' && !Array.isArray(s.entries) ? s.entries : {};
    b.meta = Object.assign(b.meta, s.meta || {});
    b.settings = Object.assign(b.settings, s.settings || {});
    if (!EC.themeById(b.settings.theme)) b.settings.theme = 'paper';
    return b;
  };
  EC.getEntry = function (entries, date) {
    var e = entries && entries[date];
    if (!e) return null;
    if (typeof e === 'string') return { text: e, sealedAt: '' };
    return { text: String(e.text || ''), sealedAt: e.sealedAt || '' };
  };
  EC.datesOf = function (entries) {
    return Object.keys(entries || {}).filter(function (d) { return EC.isDate(d); }).sort();
  };

  /* ---------- 연속 기록 ---------- */
  EC.streak = function (entries, today) {
    var d = today, n = 0;
    if (!EC.getEntry(entries, d)) d = EC.addDays(d, -1);
    while (EC.getEntry(entries, d)) { n++; d = EC.addDays(d, -1); }
    return n;
  };
  EC.longestStreak = function (entries) {
    var ds = EC.datesOf(entries); var best = 0, run = 0, prev = null;
    ds.forEach(function (d) {
      if (prev && EC.daysBetween(prev, d) === 1) run++; else run = 1;
      if (run > best) best = run;
      prev = d;
    });
    return best;
  };
  EC.stats = function (entries, today) {
    var ds = EC.datesOf(entries);
    var curYm = EC.monthOf(today), curYear = today.slice(0, 4);
    var thisMonth = 0, thisYear = 0;
    ds.forEach(function (d) { if (EC.monthOf(d) === curYm) thisMonth++; if (d.slice(0, 4) === curYear) thisYear++; });
    return { total: ds.length, thisMonth: thisMonth, thisYear: thisYear, streak: EC.streak(entries, today), longest: EC.longestStreak(entries), firstDate: ds[0] || null, lastDate: ds[ds.length - 1] || null };
  };

  /* ---------- 편지함 ---------- */
  EC.isArchiveLocked = function (date, today, pro) {
    if (pro) return false;
    return EC.daysBetween(date, today) > EC.FREE_WINDOW;
  };
  /* 최신순. 오늘 봉투는 sealed=true */
  EC.archive = function (entries, today, pro) {
    var list = [];
    EC.datesOf(entries).forEach(function (d) {
      if (d > today) return;
      var e = EC.getEntry(entries, d);
      if (!e.text) return;
      list.push({ date: d, text: e.text, sealedAt: e.sealedAt || '', sealed: d === today, locked: EC.isArchiveLocked(d, today, pro), weekday: EC.weekday(d) });
    });
    return list.reverse();
  };
  EC.monthEntries = function (entries, ym) {
    return EC.datesOf(entries).filter(function (d) { return EC.monthOf(d) === ym; }).map(function (d) { return { date: d, text: EC.getEntry(entries, d).text }; });
  };
  EC.searchEntries = function (entries, q, today, pro) {
    var query = String(q == null ? '' : q).trim().toLowerCase();
    if (!query) return [];
    return EC.archive(entries, today || EC.today(), pro).filter(function (e) {
      return !e.locked && e.text.toLowerCase().indexOf(query) >= 0;
    });
  };
  EC.lastYearToday = function (entries, today) {
    var d = EC.yearAgo(today); var e = EC.getEntry(entries, d);
    return e && e.text ? { date: d, text: e.text } : null;
  };
  EC.monthGrid = function (entries, ym) {
    var first = ym + '-01'; var dim = EC.daysInMonth(ym); var lead = EC.weekdayIdx(first);
    var cells = [];
    for (var i = 0; i < lead; i++) cells.push({ date: null });
    for (var d = 1; d <= dim; d++) { var ds = ym + '-' + pad(d); var e = EC.getEntry(entries, ds); cells.push({ date: ds, day: d, has: !!(e && e.text) }); }
    while (cells.length % 7 !== 0) cells.push({ date: null });
    return cells;
  };

  /* ---------- 테마 ---------- */
  EC.THEMES = [
    { id: 'paper', name: '종이', pro: false, paper: '#fffdf8', ink: '#2a2520', sub: '#8a7c6b', accent: '#b0472f', card: '#fffdf8', line: '#e4d9c7' },
    { id: 'night', name: '밤하늘', pro: true, paper: '#1c2536', ink: '#edf2fb', sub: '#8ea0bd', accent: '#e8b04a', card: '#232f44', line: '#3a4a66' },
    { id: 'green', name: '초록', pro: true, paper: '#eef4ec', ink: '#1e3528', sub: '#65826f', accent: '#2f7350', card: '#f8fbf7', line: '#cfe0d3' },
    { id: 'sunset', name: '노을', pro: true, paper: '#fdf0e6', ink: '#4a2a1e', sub: '#a0745e', accent: '#c8542a', card: '#fff8f2', line: '#f1d6c3' },
    { id: 'postcard', name: '우편엽서', pro: true, paper: '#f3ead7', ink: '#2d2a24', sub: '#8a806b', accent: '#3c6e8f', card: '#fbf6ea', line: '#d8ccb2' },
    { id: 'mono', name: '흑백', pro: true, paper: '#f4f4f4', ink: '#1d1d1d', sub: '#7c7c7c', accent: '#1d1d1d', card: '#ffffff', line: '#d8d8d8' }
  ];
  EC.themeById = function (id) { var r = EC.THEMES.filter(function (t) { return t.id === id; })[0]; return r || null; };

  /* ---------- 오늘의 질문 ---------- */
  EC.PROMPTS = [
    '오늘 가장 오래 남은 장면 하나', '누구에게 고마웠나', '오늘 내가 한 좋은 일', '지금 마음에 남는 한 마디',
    '내일의 나에게 한 줄', '오늘 아쉬웠던 한 가지', '오늘 처음 해 본 것', '오늘 웃긴 순간 하나',
    '지금 창밖에 보이는 것', '오늘 참았던 말 하나', '오늘 먹은 것 중 기억나는 것', '이번 주에 바라는 것 하나'
  ];
  EC.promptFor = function (date) {
    var n = Math.floor(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86400000);
    return EC.PROMPTS[((n % EC.PROMPTS.length) + EC.PROMPTS.length) % EC.PROMPTS.length];
  };

  /* ---------- 라이선스 ---------- */
  EC.PRO_PRICE = 4900;
  EC.PRO_PRICE_USD = 4.99;

  function sha256Bytes(bytes) {
    var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var l = bytes.length, bitLen = l * 8;
    var withPad = new Uint8Array((((l + 9) >> 6) + 1) << 6);
    withPad.set(bytes); withPad[l] = 0x80;
    var dv = new DataView(withPad.buffer);
    dv.setUint32(withPad.length - 4, bitLen >>> 0, false);
    dv.setUint32(withPad.length - 8, Math.floor(bitLen / 4294967296), false);
    var w = new Uint32Array(64);
    for (var off = 0; off < withPad.length; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (i = 16; i < 64; i++) {
        var s0 = ((w[i-15] >>> 7) | (w[i-15] << 25)) ^ ((w[i-15] >>> 18) | (w[i-15] << 14)) ^ (w[i-15] >>> 3);
        var s1 = ((w[i-2] >>> 17) | (w[i-2] << 15)) ^ ((w[i-2] >>> 19) | (w[i-2] << 13)) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
      }
      var a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
      for (i = 0; i < 64; i++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
      }
      H[0]=(H[0]+a)>>>0; H[1]=(H[1]+b)>>>0; H[2]=(H[2]+c)>>>0; H[3]=(H[3]+d)>>>0;
      H[4]=(H[4]+e)>>>0; H[5]=(H[5]+f)>>>0; H[6]=(H[6]+g)>>>0; H[7]=(H[7]+h)>>>0;
    }
    var out = new Uint8Array(32);
    for (i = 0; i < 8; i++) { out[i*4]=H[i]>>>24; out[i*4+1]=(H[i]>>>16)&255; out[i*4+2]=(H[i]>>>8)&255; out[i*4+3]=H[i]&255; }
    return out;
  }
  function hmacSha256(keyBytes, msgBytes) {
    var B = 64, k = keyBytes.length > B ? sha256Bytes(keyBytes) : keyBytes;
    var kk = new Uint8Array(B); kk.set(k);
    var ip = new Uint8Array(B + msgBytes.length), op = new Uint8Array(B + 32);
    for (var i = 0; i < B; i++) { ip[i] = kk[i] ^ 0x36; op[i] = kk[i] ^ 0x5c; }
    ip.set(msgBytes, B);
    var inner = sha256Bytes(ip); op.set(inner, B);
    return sha256Bytes(op);
  }
  function hexOf(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16); return s; }
  function bytesOfHex(h) { var out = []; for (var i = 0; i < h.length; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return new Uint8Array(out); }

  /* tools/gen_license.py 와 같은 비밀값(조각으로 나눠 둠) */
  var SECRET_PARTS = [53,187,29,222,81,144,6,199,117,64,238,12,171,95,44,208,132,73,251,18,160,39,226,101,57,184,120,9,77,205,33,146];
  var SECRET = new Uint8Array(SECRET_PARTS.map(function (n, i) { return (n ^ ((i * 71 + 19) & 255)) & 255; }));

  EC.keyPayload = function (payloadHex) {
    var mac = hmacSha256(SECRET, new TextEncoder().encode('envel-pro-v1:' + payloadHex));
    return hexOf(mac.slice(0, 8)).toUpperCase();
  };
  EC.verifyLicense = function (raw) {
    if (!raw) return { ok: false, reason: 'empty' };
    var k = String(raw).trim().toUpperCase().replace(/\s+/g, '');
    k = k.replace(/^ENVEL[-_]?/, '');
    var parts = k.split('-').filter(Boolean);
    if (parts.length !== 2 || !/^[0-9A-F]{8}$/.test(parts[0]) || !/^[0-9A-F]{16}$/.test(parts[1])) return { ok: false, reason: 'format' };
    if (EC.keyPayload(parts[0]) !== parts[1]) return { ok: false, reason: 'signature' };
    var p = bytesOfHex(parts[0]);
    if (p[0] !== 1 || p[1] !== 1) return { ok: false, reason: 'version' };
    return { ok: true, tier: 'pro', serial: parts[0].slice(2), key: 'ENVEL-' + parts[0] + '-' + parts[1] };
  };
  EC.makeKey = function () {
    var rnd = Math.floor(Math.random() * 65536);
    var pHex = hexOf(new Uint8Array([1, 1, (rnd >> 8) & 255, rnd & 255])).toUpperCase();
    return 'ENVEL-' + pHex + '-' + EC.keyPayload(pHex);
  };
  EC.isPro = function (state) { return EC.verifyLicense(state.meta && state.meta.license).ok; };

  global.EnvelCore = EC;
  if (typeof module !== 'undefined' && module.exports) module.exports = EC;
})(typeof window !== 'undefined' ? window : globalThis);
