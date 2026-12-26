/* 호실지기 — 계산 로직 (순수 함수만. DOM·저장소를 건드리지 않는다) */
(function (global) {
  'use strict';
  var HS = {};

  /* ---------- 날짜 ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  HS.pad = pad;
  HS.fmt = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  HS.today = function () { return HS.fmt(new Date()); };
  HS.parse = function (s) { var p = String(s).split('-'); return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])); };
  HS.isDate = function (s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && HS.fmt(HS.parse(s)) === String(s); };
  HS.daysBetween = function (a, b) {
    var A = Date.UTC(Number(a.slice(0, 4)), Number(a.slice(5, 7)) - 1, Number(a.slice(8, 10)));
    var B = Date.UTC(Number(b.slice(0, 4)), Number(b.slice(5, 7)) - 1, Number(b.slice(8, 10)));
    return Math.round((B - A) / 86400000);
  };
  HS.addDays = function (s, n) {
    var d = HS.parse(s); d.setDate(d.getDate() + n); return HS.fmt(d);
  };
  HS.daysInMonth = function (ym) { return new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate(); };
  HS.addMonths = function (s, n) {
    var y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)) - 1 + n, d = Number(s.slice(8, 10));
    var ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
    var dim = new Date(ty, tm + 1, 0).getDate();
    return ty + '-' + pad(tm + 1) + '-' + pad(Math.min(d, dim));
  };
  HS.addYears = function (s, n) { return HS.addMonths(s, n * 12); };
  HS.weekday = function (s) { return '일월화수목금토'.charAt(HS.parse(s).getDay()); };
  HS.monthOf = function (s) { return String(s).slice(0, 7); };
  HS.yearOf = function (s) { return String(s).slice(0, 4); };
  HS.shiftMonth = function (ym, n) {
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) - 1 + n;
    var ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
    return ty + '-' + pad(tm + 1);
  };
  HS.prevMonth = function (ym) { return HS.shiftMonth(ym, -1); };
  HS.nextMonth = function (ym) { return HS.shiftMonth(ym, 1); };
  HS.monthLabel = function (ym) { return ym.slice(0, 4) + '년 ' + Number(ym.slice(5, 7)) + '월'; };
  HS.shortDate = function (s) { return Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8, 10)) + '일'; };
  HS.monthRange = function (aYm, bYm) {
    var out = [], ym = aYm, guard = 0;
    while (ym <= bYm && guard < 600) { out.push(ym); ym = HS.shiftMonth(ym, 1); guard++; }
    return out;
  };
  /* 납부일 → 그 달의 실제 청구 기한 (2월 31일 → 2월 말일) */
  HS.dueDate = function (payDay, ym) {
    var d = Math.max(1, Math.min(31, Number(payDay) || 1));
    return ym + '-' + pad(Math.min(d, HS.daysInMonth(ym)));
  };

  /* ---------- 숫자·문자 ---------- */
  HS.num = function (n) { n = Math.round(Number(n) || 0); return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  HS.won = function (n) { return HS.num(n) + '원'; };
  HS.parseNum = function (v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v) : 0;
    var s = String(v == null ? '' : v).replace(/[^0-9.-]/g, '');
    var n = Number(s); return isFinite(n) ? Math.round(n) : 0;
  };
  HS.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var seq = 0;
  HS.uid = function (prefix) {
    seq = (seq + 1) % 100000;
    return (prefix || 'id') + '_' + Date.now().toString(36) + seq.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  };

  /* ---------- 상태 기본값 ---------- */
  HS.KINDS = {
    home: { label: '주택', law: '주택임대차보호법', beforeClose: 2, renewYears: 2, arrearsPeriods: 2 },
    store: { label: '상가', law: '상가건물임대차보호법', beforeClose: 1, renewYears: 1, arrearsPeriods: 3 }
  };
  HS.BUILDING_KINDS = ['주택', '상가', '오피스텔', '기타'];
  HS.EXPENSE_CATS = ['수리', '공과금', '세금·수수료', '관리비', '기타'];
  HS.METHODS = ['계좌이체', '현금', '카드', '기타'];

  HS.blankState = function () {
    return {
      version: 1,
      owner: { name: '', phone: '', bank: '' },
      buildings: [], units: [], leases: [], payments: [], expenses: [],
      meta: { license: '', sample: false, createdAt: '', updatedAt: '' }
    };
  };
  HS.normalize = function (s) {
    var b = HS.blankState();
    s = s && typeof s === 'object' ? s : {};
    b.owner = Object.assign(b.owner, s.owner || {});
    b.meta = Object.assign(b.meta, s.meta || {});
    ['buildings', 'units', 'leases', 'payments', 'expenses'].forEach(function (k) {
      b[k] = Array.isArray(s[k]) ? s[k] : [];
    });
    return b;
  };

  /* ---------- 청구·수납 ---------- */
  /* 계약 조건 이력: 재계약으로 금액이 바뀌어도 지난 달 청구는 그대로 남도록 월별 조건을 고른다. */
  HS.termsOf = function (lease) {
    if (!Array.isArray(lease.terms) || !lease.terms.length) {
      return [{ from: lease.start, deposit: Number(lease.deposit) || 0, rent: Number(lease.rent) || 0, manageFee: Number(lease.manageFee) || 0 }];
    }
    return lease.terms.slice().sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
  };
  HS.termFor = function (lease, when) {
    var terms = HS.termsOf(lease);
    var t = String(when || lease.end || '9999-12').slice(0, 7);
    var pick = terms[0];
    for (var i = 0; i < terms.length; i++) { if (String(terms[i].from).slice(0, 7) <= t) pick = terms[i]; }
    return pick;
  };
  HS.chargeOf = function (lease, when) { var x = HS.termFor(lease, when); return (Number(x.rent) || 0) + (Number(x.manageFee) || 0); };
  HS.leaseCoversMonth = function (lease, ym) {
    if (!lease.start || !lease.end) return false;
    return HS.monthOf(lease.start) <= ym && ym <= HS.monthOf(lease.end);
  };
  HS.monthCharge = function (lease, ym) {
    if (!HS.leaseCoversMonth(lease, ym)) return 0;
    return HS.chargeOf(lease, ym);
  };
  HS.paidIn = function (state, leaseId, ym) {
    var sum = 0;
    for (var i = 0; i < state.payments.length; i++) {
      var p = state.payments[i];
      if (p.leaseId === leaseId && p.month === ym) sum += Number(p.amount) || 0;
    }
    return sum;
  };
  /* 월별 상태: none | paid | partial | unpaid | upcoming */
  HS.monthStat = function (state, lease, ym, today) {
    var due = HS.monthCharge(lease, ym);
    var paid = HS.paidIn(state, lease.id, ym);
    if (!due) return { ym: ym, due: 0, paid: paid, balance: 0, overpaid: 0, state: 'none', dueDate: null, overdueDays: 0 };
    var bal = Math.max(0, due - paid);
    var dd = HS.dueDate(lease.payDay, ym);
    var st;
    if (bal <= 0) st = 'paid';
    else if (paid > 0) st = 'partial';
    else st = today > dd ? 'unpaid' : 'upcoming';
    var overdueDays = bal > 0 && today > dd ? HS.daysBetween(dd, today) : 0;
    return { ym: ym, due: due, paid: paid, balance: bal, overpaid: Math.max(0, paid - due), state: st, dueDate: dd, overdueDays: overdueDays };
  };
  HS.stateLabel = function (k) {
    return ({ paid: '완납', partial: '부분납', unpaid: '미납', upcoming: '예정', none: '—' })[k] || k;
  };

  /* 연체 누적: 임대 시작 월 ~ 오늘(또는 종료 월) 사이 잔액 합계 */
  HS.arrears = function (state, lease, today) {
    var charge = HS.chargeOf(lease);
    var out = { amount: 0, charge: charge, months: [], oldest: null, maxOverdue: 0, periods: 0, reached: false, threshold: HS.KINDS[lease.kind === 'store' ? 'store' : 'home'].arrearsPeriods };
    if (!lease.start || !lease.end) return out;
    var startYm = HS.monthOf(lease.start);
    var bound = lease.end < today ? HS.monthOf(lease.end) : HS.monthOf(today);
    if (bound < startYm) return out;
    HS.monthRange(startYm, bound).forEach(function (ym) {
      var st = HS.monthStat(state, lease, ym, today);
      if (st.balance > 0) {
        out.amount += st.balance;
        out.months.push({ ym: ym, balance: st.balance, overdueDays: st.overdueDays });
        if (st.overdueDays > out.maxOverdue) out.maxOverdue = st.overdueDays;
        if (!out.oldest) out.oldest = ym;
      }
    });
    out.periods = charge > 0 ? out.amount / charge : 0;
    out.reached = charge > 0 && out.amount >= out.threshold * charge;
    return out;
  };

  /* 계약 진행 단계 */
  HS.leasePhase = function (lease, today) {
    if (lease.status === 'ended') return 'ended';
    if (today < lease.start) return 'upcoming';
    if (today > lease.end) return 'ended';
    return 'active';
  };
  HS.leasePhaseLabel = function (p) { return ({ active: '임대중', upcoming: '입주 예정', ended: '종료' })[p] || p; };

  /* 법정 갱신 통지 기간: 주택 = 만료 6개월 전 ~ 2개월 전, 상가 = 만료 6개월 전 ~ 1개월 전 */
  HS.leaseNotice = function (lease, today) {
    var k = HS.KINDS[lease.kind === 'store' ? 'store' : 'home'];
    var open = HS.addMonths(lease.end, -6);
    var deadline = HS.addMonths(lease.end, -k.beforeClose);
    var dEnd = HS.daysBetween(today, lease.end);
    var dDead = HS.daysBetween(today, deadline);
    var phase;
    if (today > lease.end || lease.status === 'ended') phase = 'ended';
    else if (today < open) phase = 'wait';
    else if (today <= deadline) phase = 'window';
    else phase = 'passed';
    return { kind: lease.kind === 'store' ? 'store' : 'home', law: k.law, open: open, deadline: deadline, end: lease.end,
      daysToEnd: dEnd, daysToDeadline: dDead, phase: phase, renewYears: k.renewYears, beforeClose: k.beforeClose };
  };
  HS.noticePhaseLabel = function (p) {
    return ({ wait: '통지 전', window: '통지 기간', passed: '통지 기간 지남', ended: '만료' })[p] || p;
  };

  /* 주택임대차 신고: 보증금 6천만 원 초과 또는 월세 30만 원 초과 (주택·주거용 오피스텔) */
  HS.REPORT_DEPOSIT = 60000000;
  HS.REPORT_RENT = 300000;
  HS.reportInfo = function (lease, today) {
    var applicable = lease.kind !== 'store' && ((Number(lease.deposit) || 0) > HS.REPORT_DEPOSIT || (Number(lease.rent) || 0) > HS.REPORT_RENT);
    var due = lease.start ? HS.addDays(lease.start, 30) : null;
    var daysLeft = due ? HS.daysBetween(today, due) : null;
    var reported = !!lease.reported;
    return { applicable: applicable, due: due, daysLeft: daysLeft, reported: reported,
      overdue: applicable && !reported && due != null && today > due,
      needsAction: applicable && !reported };
  };

  /* 월 전체 요약 */
  HS.monthSummary = function (state, ym, today) {
    var out = { ym: ym, due: 0, paid: 0, unpaid: 0, expected: 0, rate: 0, total: 0, paidCount: 0, partialCount: 0, unpaidCount: 0, upcomingCount: 0, rows: [] };
    state.leases.forEach(function (l) {
      if (!HS.leaseCoversMonth(l, ym)) return;
      var st = HS.monthStat(state, l, ym, today);
      out.due += st.due; out.paid += st.paid;
      out.total++;
      if (st.state === 'paid') out.paidCount++;
      else if (st.state === 'partial') { out.partialCount++; out.unpaid += st.balance; }
      else if (st.state === 'unpaid') { out.unpaidCount++; out.unpaid += st.balance; }
      else if (st.state === 'upcoming') { out.upcomingCount++; out.expected += st.balance; }
      out.rows.push({ lease: l, stat: st });
    });
    out.rate = out.due > 0 ? Math.min(100, Math.round(out.paid / out.due * 100)) : 0;
    return out;
  };

  /* 연간 요약 (월별·건물별) */
  HS.yearSummary = function (state, year, today) {
    var months = [], t = { due: 0, paid: 0, unpaid: 0, expenses: 0, net: 0 };
    for (var m = 1; m <= 12; m++) {
      var ym = year + '-' + pad(m);
      var ms = HS.monthSummary(state, ym, today);
      var exp = 0;
      state.expenses.forEach(function (e) { if (HS.monthOf(e.date) === ym) exp += Number(e.amount) || 0; });
      var row = { ym: ym, due: ms.due, paid: ms.paid, unpaid: ms.unpaid, expenses: exp, net: ms.paid - exp };
      t.due += row.due; t.paid += row.paid; t.unpaid += row.unpaid; t.expenses += exp; t.net += row.net;
      months.push(row);
    }
    var byBuilding = state.buildings.map(function (b) {
      var units = state.units.filter(function (u) { return u.buildingId === b.id; });
      var uIds = units.map(function (u) { return u.id; });
      var lIds = state.leases.filter(function (l) { return uIds.indexOf(l.unitId) >= 0; }).map(function (l) { return l.id; });
      var paid = 0, due = 0, unpaid = 0, exp = 0;
      for (var mm = 1; mm <= 12; mm++) {
        var yym = year + '-' + pad(mm);
        state.leases.forEach(function (l) {
          if (lIds.indexOf(l.id) < 0) return;
          var st = HS.monthStat(state, l, yym, today);
          due += st.due; paid += st.paid;
          if (st.state === 'unpaid' || st.state === 'partial') unpaid += st.balance;
        });
      }
      state.expenses.forEach(function (e) { if (e.buildingId === b.id && HS.yearOf(e.date) === year) exp += Number(e.amount) || 0; });
      return { building: b, units: units.length, due: due, paid: paid, unpaid: unpaid, expenses: exp, net: paid - exp };
    });
    return { year: year, months: months, totals: t, byBuilding: byBuilding };
  };

  /* 퇴거 정산: 보증금 − 미납 − 공제 + 조정 */
  HS.settle = function (state, lease, moveOutDate, deductions, adjustment) {
    var yms = HS.monthRange(HS.monthOf(lease.start), HS.monthOf(moveOutDate));
    var arrears = 0;
    yms.forEach(function (ym) { arrears += HS.monthStat(state, lease, ym, moveOutDate).balance; });
    var ded = 0;
    (deductions || []).forEach(function (d) { ded += Number(d.amount) || 0; });
    var adj = Number(adjustment) || 0;
    var ym = HS.monthOf(moveOutDate);
    var dim = HS.daysInMonth(ym);
    var day = Number(moveOutDate.slice(8, 10));
    var prorated = Math.round(HS.chargeOf(lease, moveOutDate) * day / dim);
    return {
      moveOutDate: moveOutDate, deposit: Number(lease.deposit) || 0, arrears: arrears,
      deductions: ded, adjustment: adj,
      refund: (Number(lease.deposit) || 0) - arrears - ded + adj,
      prorated: prorated, usedDays: day, daysInMonth: dim
    };
  };

  /* 오늘 챙길 일 목록 */
  HS.agenda = function (state, today) {
    var items = [];
    function unitOf(l) {
      var u = state.units.filter(function (x) { return x.id === l.unitId; })[0];
      var b = u ? state.buildings.filter(function (x) { return x.id === u.buildingId; })[0] : null;
      return { unit: u, building: b, label: (b ? b.name + ' ' : '') + (u ? u.label : '') };
    }
    state.leases.forEach(function (l) {
      var ph = HS.leasePhase(l, today);
      var u = unitOf(l);
      if (ph === 'ended') return;
      var n = HS.leaseNotice(l, today);
      if (ph === 'active') {
        if (n.phase === 'window') {
          items.push({ key: 'notice:' + l.id, kind: 'notice', urgency: n.daysToDeadline <= 7 ? 1 : 2, days: n.daysToDeadline, leaseId: l.id,
            title: u.label + ' · 갱신 통지 마감', detail: '만료 ' + l.end + ' · ' + (n.kind === 'store' ? '상가 1개월 전' : '주택 2개월 전') + '까지 ' + HS.shortDate(n.deadline) });
        } else if (n.phase === 'passed') {
          items.push({ key: 'notice_passed:' + l.id, kind: 'notice_passed', urgency: 1, days: n.daysToEnd, leaseId: l.id,
            title: u.label + ' · 통지 기간이 지났어요', detail: '통지 없이 지나면 같은 조건으로 자동 갱신(묵시적 갱신)됩니다. 만료 ' + l.end });
        } else if (ph === 'active' && n.daysToEnd <= 90) {
          items.push({ key: 'expiry:' + l.id, kind: 'expiry', urgency: 3, days: n.daysToEnd, leaseId: l.id,
            title: u.label + ' · 만기 D-' + n.daysToEnd, detail: '만료 ' + l.end + ' · 통지 시작 ' + HS.shortDate(n.open) });
        }
        var ar = HS.arrears(state, l, today);
        if (ar.amount > 0) {
          var reach = ar.reached ? (ar.threshold === 3 ? ' · 3기 연체 도달(해지 가능 기준)' : ' · 2기 연체 도달(갱신거절 사유 기준)') : '';
          items.push({ key: 'arrears:' + l.id, kind: 'arrears', urgency: 1, days: -ar.maxOverdue, leaseId: l.id,
            title: u.label + ' · 미납 ' + HS.won(ar.amount), detail: (l.tenantName || '') + (ar.maxOverdue > 0 ? ' · ' + ar.maxOverdue + '일 지남' : '') + reach });
        }
      }
      if (ph === 'upcoming' && HS.daysBetween(today, l.start) <= 30) {
        items.push({ key: 'movein:' + l.id, kind: 'movein', urgency: 3, days: HS.daysBetween(today, l.start), leaseId: l.id,
          title: u.label + ' · 입주 D-' + HS.daysBetween(today, l.start), detail: (l.tenantName || '') + ' · ' + l.start + ' 시작' });
      }
      var rep = HS.reportInfo(l, today);
      if (rep.needsAction && rep.due) {
        items.push({ key: 'report:' + l.id, kind: 'report', urgency: rep.overdue ? 1 : (rep.daysLeft <= 7 ? 1 : 2), days: rep.daysLeft, leaseId: l.id,
          title: u.label + ' · 주택임대차 신고 ' + (rep.overdue ? '기한 지남' : 'D-' + rep.daysLeft), detail: '기한 ' + rep.due + ' (계약일 +30일)' });
      }
    });
    items.sort(function (a, b) { return (a.urgency - b.urgency) || (a.days - b.days); });
    return items;
  };

  /* 전체 현황 */
  HS.ownerTotals = function (state, today) {
    var out = { buildings: state.buildings.length, units: state.units.length, occupied: 0, vacant: 0, upcoming: 0, monthlyExpected: 0, deposits: 0, arrearsTotal: 0, arrearsLeases: 0, renewSoon: 0 };
    state.units.forEach(function (u) {
      var ls = state.leases.filter(function (l) { return l.unitId === u.id; });
      var ph = ls.map(function (l) { return HS.leasePhase(l, today); });
      if (ph.indexOf('active') >= 0) out.occupied++;
      else if (ph.indexOf('upcoming') >= 0) out.upcoming++;
      else out.vacant++;
    });
    state.leases.forEach(function (l) {
      var p = HS.leasePhase(l, today);
      if (p === 'active') {
        out.monthlyExpected += HS.chargeOf(l);
        out.deposits += Number(l.deposit) || 0;
        var ar = HS.arrears(state, l, today);
        if (ar.amount > 0) { out.arrearsTotal += ar.amount; out.arrearsLeases++; }
        var n = HS.leaseNotice(l, today);
        if (n.phase === 'window' || n.phase === 'passed') out.renewSoon++;
      }
    });
    return out;
  };

  /* ---------- 무료 한도·라이선스 ---------- */
  HS.LIMITS = { units: 3, payments: 30 };
  HS.PRO_PRICE = 39000;
  HS.PRO_PRICE_USD = 29;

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
  var SECRET_PARTS = [37,211,19,148,92,7,233,61,174,88,250,33,120,196,55,11,142,229,76,3,168,101,47,214,26,135,79,241,64,183,30,207];
  var SECRET = new Uint8Array(SECRET_PARTS.map(function (n, i) { return (n ^ ((i * 53 + 7) & 255)) & 255; }));

  HS.keyPayload = function (payloadHex) {
    var mac = hmacSha256(SECRET, new TextEncoder().encode('hosil-pro-v1:' + payloadHex));
    return hexOf(mac.slice(0, 8)).toUpperCase();
  };
  HS.verifyLicense = function (raw) {
    if (!raw) return { ok: false, reason: 'empty' };
    var k = String(raw).trim().toUpperCase().replace(/\s+/g, '');
    k = k.replace(/^HOSIL[-_]?/, '');
    var parts = k.split('-').filter(Boolean);
    if (parts.length !== 2 || !/^[0-9A-F]{8}$/.test(parts[0]) || !/^[0-9A-F]{16}$/.test(parts[1])) {
      return { ok: false, reason: 'format' };
    }
    var want = HS.keyPayload(parts[0]);
    if (want !== parts[1]) return { ok: false, reason: 'signature' };
    var p = bytesOfHex(parts[0]);
    if (p[0] !== 1 || p[1] !== 1) return { ok: false, reason: 'version' };
    return { ok: true, tier: 'pro', serial: parts[0].slice(2), key: 'HOSIL-' + parts[0] + '-' + parts[1] };
  };
  HS.makeKey = function () {
    var rnd = Math.floor(Math.random() * 65536);
    var pHex = hexOf(new Uint8Array([1, 1, (rnd >> 8) & 255, rnd & 255])).toUpperCase();
    return 'HOSIL-' + pHex + '-' + HS.keyPayload(pHex);
  };
  HS.isPro = function (state) { return HS.verifyLicense(state.meta && state.meta.license).ok; };
  HS.usage = function (state) {
    function own(list) { return list.filter(function (x) { return !x.s; }).length; }
    return { units: own(state.units), payments: own(state.payments), buildings: own(state.buildings) };
  };

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  HS.toCSV = function (rows) { return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); };

  /* ---------- 문자 문구 초안 ---------- */
  HS.smsTemplate = function (kind, d) {
    var unit = (d.building ? d.building + ' ' : '') + (d.unit || '');
    if (kind === 'remind1') {
      return '[월세 납부 안내] ' + (d.tenant || '') + '님, 안녕하세요. ' + unit + ' ' + d.monthText + '분 월세 ' + HS.won(d.amount) + '이 ' + HS.shortDate(d.dueDate) + ' 납부일 기준으로 아직 확인되지 않아 안내드립니다. ' + (d.bank ? '입금 계좌: ' + d.bank + '. ' : '') + '이체하실 때 호수를 꼭 남겨 주세요. 감사합니다.';
    }
    if (kind === 'remind2') {
      return '[월세 재안내] ' + (d.tenant || '') + '님, ' + unit + ' ' + d.monthText + '분 월세 ' + HS.won(d.amount) + '이 납부일(' + HS.shortDate(d.dueDate) + ')을 지나 아직 확인되지 않았습니다. ' + (d.bank ? '입금 계좌: ' + d.bank + '. ' : '') + '확인 후 연락 부탁드립니다. 일정에 어려움이 있으면 편하게 말씀 주세요.';
    }
    if (kind === 'final') {
      return '[최종 안내] ' + (d.tenant || '') + '님, ' + unit + ' 미납 월세 ' + HS.won(d.amount) + '에 대해 두 차례 안내드렸으나 아직 확인되지 않았습니다. ' + (d.dueText || '') + '금일까지 입금 확인이 어려우면 계약 조건에 따른 절차를 진행해야 하는 점 양해 부탁드립니다. ' + (d.bank ? '입금 계좌: ' + d.bank : '');
    }
    if (kind === 'expiry') {
      return '[계약 만기 안내] ' + (d.tenant || '') + '님, 안녕하세요. ' + unit + ' 임대차 계약이 ' + d.endText + ' 만료될 예정입니다. 계속 거주하실지, 이사 계획이 있으신지 ' + d.replyBy + '까지 회신 부탁드립니다. 감사합니다.';
    }
    return '';
  };

  global.HosilCore = HS;
  if (typeof module !== 'undefined' && module.exports) module.exports = HS;
})(typeof window !== 'undefined' ? window : globalThis);
