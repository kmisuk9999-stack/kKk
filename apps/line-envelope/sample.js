/* 한 줄 봉투 — 둘러보기용 샘플 편지 7통(어제부터 7일 전까지). 오늘 기준 상대 날짜. */
(function (global) {
  'use strict';
  function build(today, license) {
    var EC = global.EnvelCore;
    var lines = [
      [7, '아침 공기가 벌써 겨울 냄새'],
      [6, '오랜만에 친구와 통화했다'],
      [5, '김치찌개 끓이다 짠맛 났다'],
      [4, '버스에서 창밖을 오래 봤다'],
      [3, '할 일은 많은데 손이 안 움직임'],
      [2, '그래도 하나는 끝냈다'],
      [1, '내일은 좀 더 일찍 자자']
    ];
    var entries = {};
    lines.forEach(function (row) {
      var d = EC.addDays(today, -row[0]);
      entries[d] = { text: EC.clamp20(row[1]), sealedAt: d + 'T22:10:00', s: 1 };
    });
    return {
      version: 1,
      entries: entries,
      meta: { license: license || '', onboarded: true, sample: true, createdAt: today, updatedAt: today },
      settings: { theme: 'paper' }
    };
  }
  global.EnvelSample = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
