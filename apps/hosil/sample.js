/* 호실지기 — 둘러보기용 샘플 자료. 모든 날짜는 오늘 기준 상대 날짜로 만든다. */
(function (global) {
  'use strict';
  function build(today) {
    var HS = global.HosilCore;
    var y0 = HS.monthOf(today);
    var prevYm = HS.shiftMonth(y0, -1);
    var buildings = [
      { id: 'b1', name: '햇살빌라', address: '서울 관악구 신림로 123-4', kind: '주택', memo: '', s: 1 },
      { id: 'b2', name: '연희 스튜디오', address: '서울 서대문구 연희맛로 21', kind: '상가', memo: '', s: 1 }
    ];
    var units = [
      { id: 'u101', buildingId: 'b1', label: '101호', memo: '', s: 1 },
      { id: 'u102', buildingId: 'b1', label: '102호', memo: '', s: 1 },
      { id: 'u201', buildingId: 'b1', label: '201호', memo: '', s: 1 },
      { id: 'u202', buildingId: 'b1', label: '202호', memo: '', s: 1 },
      { id: 'u301', buildingId: 'b1', label: '301호', memo: '다음 달 도배 예정', s: 1 },
      { id: 'ua', buildingId: 'b2', label: '1층 1호', memo: '', s: 1 },
      { id: 'ub', buildingId: 'b2', label: '2층 2호', memo: '', s: 1 }
    ];
    var upcomingStart = HS.addDays(today, 10);
    var leases = [
      { id: 'l1', unitId: 'u101', tenantName: '김민수', tenantPhone: '010-2000-0101', kind: 'home', deposit: 10000000, rent: 550000, manageFee: 60000, payDay: 5, start: '2025-02-05', end: '2027-02-05', reported: true, memo: '반려동물 없음 · 주차 1대', s: 1 },
      { id: 'l2', unitId: 'u102', tenantName: '이서연', tenantPhone: '010-2000-0102', kind: 'home', deposit: 10000000, rent: 500000, manageFee: 50000, payDay: 10, start: '2025-03-11', end: '2027-03-11', reported: true, memo: '', s: 1 },
      { id: 'l3', unitId: 'u201', tenantName: '박도현', tenantPhone: '010-2000-0201', kind: 'home', deposit: 12000000, rent: 580000, manageFee: 60000, payDay: 20, start: '2026-05-20', end: '2028-05-19', reported: true, memo: '에어컨 실외기 2026년 교체', s: 1 },
      { id: 'l4', unitId: 'u202', tenantName: '최유진', tenantPhone: '010-2000-0202', kind: 'home', deposit: 10000000, rent: 520000, manageFee: 50000, payDay: 1, start: '2026-09-01', end: '2028-08-31', reported: false, memo: '', s: 1 },
      { id: 'l5', unitId: 'ua', tenantName: '한지우 (한별커피)', tenantPhone: '010-2000-0301', kind: 'store', deposit: 20000000, rent: 2800000, manageFee: 0, payDay: 15, start: '2025-02-15', end: '2027-02-15', reported: false, memo: '원상복구 특약 있음', s: 1 },
      { id: 'l6', unitId: 'ub', tenantName: '서하람 (글결 디자인)', tenantPhone: '010-2000-0302', kind: 'store', deposit: 10000000, rent: 450000, manageFee: 50000, payDay: 1, start: upcomingStart, end: HS.addDays(HS.addYears(upcomingStart, 2), -1), reported: false, memo: '입주 전 책상 2개 요청', s: 1 }
    ];
    var payments = [];
    function payFor(lease, ym, amount, paidOn) {
      if (amount <= 0) return;
      payments.push({ id: 'sp_' + lease.id + '_' + ym, leaseId: lease.id, month: ym, amount: amount, paidOn: paidOn, method: '계좌이체', memo: '', s: 1 });
    }
    leases.forEach(function (l) {
      if (l.id === 'l6') return; // 아직 입주 전
      var startYm = HS.monthOf(l.start);
      var yms = HS.monthRange(startYm, y0);
      yms.forEach(function (ym) {
        var due = HS.dueDate(l.payDay, ym);
        var full = HS.chargeOf(l);
        if (l.id === 'l2' && ym === y0) { payFor(l, ym, 300000, due); return; }
        if (l.id === 'l5' && ym === y0) { return; } // 이번 달 미납
        payFor(l, ym, full, due);
      });
    });
    var expenses = [
      { id: 'se1', buildingId: 'b1', date: HS.addDays(today, -18), category: '수리', amount: 180000, memo: '보일러 수압 밸브 교체', s: 1 },
      { id: 'se2', buildingId: 'b1', date: HS.addDays(today, -14), category: '공과금', amount: 65000, memo: '공용 전기요금', s: 1 },
      { id: 'se3', buildingId: 'b2', date: HS.addDays(today, -36), category: '수리', amount: 320000, memo: '간판 LED 교체', s: 1 },
      { id: 'se4', buildingId: 'b1', date: HS.addDays(today, -84), category: '수리', amount: 90000, memo: '현관 도어락 잠금장치 교체', s: 1 },
      { id: 'se5', buildingId: 'b1', date: HS.addDays(today, -164), category: '세금·수수료', amount: 120000, memo: '임대차 신고 관련 수수료', s: 1 }
    ];
    return {
      version: 1,
      owner: { name: '박재윤', phone: '010-5620-0376', bank: '기업은행 012-345678-01-234 (예금주 박재윤)' },
      buildings: buildings, units: units, leases: leases, payments: payments, expenses: expenses,
      meta: { license: '', sample: true, createdAt: today, updatedAt: today }
    };
  }
  global.HosilSample = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
