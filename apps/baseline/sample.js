/* Baseline — two example comparisons.
   Every vendor name and every amount here is made up. They exist so the
   first screen shows a real calculation instead of a blank form. */
(function (root) {
  'use strict';

  function projectMoving() {
    return {
      id: 'sample-moving',
      market: 'moving',
      title: '12월 27일, 24평 → 32평 포장이사',
      sample: true,
      items: [
        { key: 'base',       ko: '기본 운송료',           en: 'Base transport fee' },
        { key: 'packing',    ko: '포장·정리',             en: 'Packing and putting back' },
        { key: 'ladderFrom', ko: '출발지 사다리차',       en: 'Ladder truck, origin' },
        { key: 'ladderTo',   ko: '도착지 사다리차',       en: 'Ladder truck, destination' },
        { key: 'elevator',   ko: '엘리베이터 사용료·보양', en: 'Lift fee and protection' },
        { key: 'ac',         ko: '에어컨 탈부착',         en: 'Air conditioner disconnect' },
        { key: 'tv',         ko: '벽걸이 TV 설치',        en: 'Wall-mounted TV' },
        { key: 'furniture',  ko: '가구 분해·조립',        en: 'Furniture take-down' },
        { key: 'waste',      ko: '폐가구·폐기물 처리',    en: 'Old furniture disposal' },
        { key: 'storage',    ko: '보관이사(창고)',        en: 'Storage days' }
      ],
      quotes: [
        {
          id: 'v-gaon',
          vendor: '가온이사',
          date: '2026-12-11',
          stated: 1180000,
          vatIncluded: true,
          discount: '', discountOn: false, discountNote: '',
          validity: '2026-12-20',
          deposit: 100000,
          memo: '전화 견적. 방문 확인은 아직.',
          items: {
            base:       { status: 'in',    amount: 1180000 },
            packing:    { status: 'in',    amount: null },
            ladderFrom: { status: 'extra', amount: 180000 },
            ladderTo:   { status: 'extra', amount: 250000 },
            ac:         { status: 'extra', amount: 100000 }
          },
          conditions: [
            { label: '당일 짐이 늘면 1톤 차 추가', amount: 150000 }
          ]
        },
        {
          id: 'v-duru',
          vendor: '두루이사',
          date: '2026-12-11',
          stated: 1490000,
          vatIncluded: true,
          discount: '', discountOn: false, discountNote: '',
          validity: '',
          deposit: 149000,
          memo: '방문 견적. 사다리차 양쪽 포함이라고 구두 확인.',
          items: {
            base:       { status: 'in', amount: 1490000 },
            packing:    { status: 'in', amount: null },
            ladderFrom: { status: 'in', amount: null },
            ladderTo:   { status: 'in', amount: null },
            furniture:  { status: 'in', amount: null },
            ac:         { status: 'extra', amount: 50000 }
          },
          conditions: []
        },
        {
          id: 'v-saejip',
          vendor: '새집이사',
          date: '2026-12-12',
          stated: 1370000,
          vatIncluded: true,
          discount: 50000, discountOn: false, discountNote: '평일 이사로 날짜를 바꾸면',
          validity: '',
          deposit: 137000,
          memo: '',
          items: {
            base:       { status: 'in',    amount: 1370000 },
            packing:    { status: 'in',    amount: null },
            ladderFrom: { status: 'extra', amount: 200000 },
            ladderTo:   { status: 'extra', amount: 250000 },
            tv:         { status: 'extra', amount: 150000 }
          },
          conditions: [
            { label: '손 없는 날로 옮기면 할증', amount: 137000 }
          ]
        }
      ],
      decision: { quoteId: '', reason: '', deposit: '', balanceDate: '', cancel: '' },
      createdAt: '2026-12-13T10:00:00.000Z'
    };
  }

  function projectClinic() {
    return {
      id: 'sample-clinic',
      market: 'clinic',
      title: '비삭발 모발이식 3,000모, 상담 3곳',
      sample: true,
      items: [
        { key: 'surgery',    ko: '수술·시술비',          en: 'Procedure fee' },
        { key: 'anesthesia', ko: '마취·수면',            en: 'Anaesthesia / sedation' },
        { key: 'meds',       ko: '약값·압박복·드레싱',   en: 'Medicine, garment, dressings' },
        { key: 'aftercare',  ko: '사후관리·경과 관찰',   en: 'Aftercare visits' },
        { key: 'revision',   ko: '재수술 시 비용',       en: 'Revision cost' },
        { key: 'stitches',   ko: '실밥 제거·추가 시술',  en: 'Stitch removal / extras' },
        { key: 'adjunct',    ko: '추가 시술·보조 요법',  en: 'Add-on treatment' }
      ],
      quotes: [
        {
          id: 'v-a',
          vendor: 'A의원',
          date: '2026-12-09',
          stated: 3300000,
          vatIncluded: true,
          discount: '', discountOn: false, discountNote: '',
          validity: '2027-01-31',
          deposit: 300000,
          memo: '비삭발 가능. 부분삭발을 권한다고 함.',
          items: {
            surgery:    { status: 'in',    amount: 3300000 },
            anesthesia: { status: 'extra', amount: 300000 },
            meds:       { status: 'extra', amount: 150000 },
            revision:   { status: 'none',  amount: null }
          },
          conditions: [
            { label: '1년 안에 재수술하면 본인부담 50%', amount: 1750000 }
          ]
        },
        {
          id: 'v-b',
          vendor: 'B의원',
          date: '2026-12-10',
          stated: 3700000,
          vatIncluded: true,
          discount: '', discountOn: false, discountNote: '',
          validity: '2026-12-31',
          deposit: 370000,
          memo: '수면마취·약값·경과 관찰 포함이라고 함. 재수술 1회 무료.',
          items: {
            surgery:    { status: 'in', amount: 3700000 },
            anesthesia: { status: 'in', amount: null },
            meds:       { status: 'in', amount: null },
            aftercare:  { status: 'in', amount: null },
            revision:   { status: 'in', amount: null }
          },
          conditions: []
        },
        {
          id: 'v-c',
          vendor: 'C의원',
          date: '2026-12-11',
          stated: 3400000,
          vatIncluded: true,
          discount: '', discountOn: false, discountNote: '',
          validity: '',
          deposit: 340000,
          memo: '',
          items: {
            surgery:    { status: 'in',    amount: 3400000 },
            anesthesia: { status: 'extra', amount: 250000 },
            meds:       { status: 'in',    amount: null },
            aftercare:  { status: 'extra', amount: 300000 },
            revision:   { status: 'extra', amount: 800000 }
          },
          conditions: []
        }
      ],
      decision: { quoteId: '', reason: '', deposit: '', balanceDate: '', cancel: '' },
      createdAt: '2026-12-11T10:00:00.000Z'
    };
  }

  root.BaselineSamples = {
    moving: projectMoving,
    clinic: projectClinic
  };
})(typeof window !== 'undefined' ? window : this);
