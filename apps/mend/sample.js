/* Mend — 화면을 채워 보는 예시. 앱이 처음 열릴 때도 세탁기 예시로 시작한다. */
(function (root) {
  'use strict';
  root.MendSamples = {
    // 유상 수리 판정 + 교체 판단이 갈리는 쪽. 첫 화면 기본값.
    washer: {
      productId: 'washer', purchaseISO: '2022-08-20', madeYear: '2022', madeMonth: '7',
      price: '1190000', warrantyOverrideYears: '', issuePart: 'core', brokenNow: true, noParts: false,
      history: { sameDefectRepairs: 1, otherPartRepairs: 0 },
      repairCost: '350000', newPrice: '1290000', salvage: '0', extraYears: '3',
    },
    // 제품 보증은 끝났지만 핵심부품은 아직 무상인 경우.
    fridge: {
      productId: 'fridge', purchaseISO: '2024-03-15', madeYear: '2024', madeMonth: '1',
      price: '1890000', warrantyOverrideYears: '', issuePart: 'core', brokenNow: true, noParts: false,
      history: { sameDefectRepairs: 0, otherPartRepairs: 0 },
      repairCost: '420000', newPrice: '1690000', salvage: '0', extraYears: '5',
    },
    // 산 지 얼마 안 돼 교환·무상수리를 요구할 수 있는 경우.
    laptop: {
      productId: 'laptop', purchaseISO: '2026-12-02', madeYear: '2026', madeMonth: '11',
      price: '1790000', warrantyOverrideYears: '', issuePart: 'general', brokenNow: true, noParts: false,
      history: { sameDefectRepairs: 0, otherPartRepairs: 0 },
      repairCost: '380000', newPrice: '1690000', salvage: '0', extraYears: '4',
    },
    // 부품이 없다는 말을 들었을 때 — 감가상각 잔여금 + 10%.
    'tv-noparts': {
      productId: 'tv', purchaseISO: '2021-11-10', madeYear: '2021', madeMonth: '10',
      price: '1590000', warrantyOverrideYears: '', issuePart: 'general', brokenNow: true, noParts: true,
      history: { sameDefectRepairs: 0, otherPartRepairs: 0 },
      repairCost: '0', newPrice: '1490000', salvage: '0', extraYears: '4',
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
