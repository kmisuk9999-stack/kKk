/* Mend — 품목 기준표.
 *
 * 출처: 공정거래위원회 고시 제2025-14호 「소비자분쟁해결기준」 (2025. 12. 18. 시행)
 *   [별표 Ⅲ] 품목별 품질보증기간 및 부품보유기간
 *   [별표 Ⅳ] 품목별 내용연수표  — 2016. 10. 26. 이후 제조·수입분은 내용연수를
 *            부품보유기간과 같게 본다(같은 고시·제조사 보증 안내 공통).
 *   [별표 Ⅱ] 품목별 해결기준 중 '전자제품' — 교환·환급 기준.
 *   각 조문은 2026-12-15 국가법령정보센터 원문에서 확인했다.
 *
 * 원칙
 *  - 고시에 없는 품목은 made-up 수치를 넣지 않는다. `other: true`로 두고
 *    "표에 없는 품목" 경고 + 보증서 직접 입력을 요구한다.
 *  - 제조사 보증서가 고시보다 길면 그쪽이 우선이다(소비자기본법 시행령
 *    [별표 1] 4.가). 그래서 화면에는 언제나 '보증서 기간' 입력칸이 있다.
 */
(function (root) {
  'use strict';

  const CITE = {
    gosi: '공정거래위원회고시 제2025-14호 (2025. 12. 18. 시행)',
    gosiDate: '2025-12-18',
    gosiChecked: '2026-12-15',
    b3: '소비자분쟁해결기준 [별표 Ⅲ]',
    b4: '소비자분쟁해결기준 [별표 Ⅳ]',
    b2: '소비자분쟁해결기준 [별표 Ⅱ] 전자제품',
    decree: '소비자기본법 시행령 [별표 1]',
  };

  // group: 화면 묶음. w: 품질보증기간(년), p: 부품보유기간(년, 제조일 기산)
  // core: 핵심부품 무상수리(년, 구입일 기산) — 있는 품목만
  const PRODUCTS = [
    // ── 큰 가전 ─────────────────────────────────────────────
    { id: 'tv', ko: 'TV', en: 'TV', group: 'big', w: 1, p: 9,
      core: { ko: '패널(CPT)', en: 'CPT', y: 3 } },
    { id: 'tv-lcd', ko: 'LCD TV', en: 'LCD TV', group: 'big', w: 1, p: 9,
      core: { ko: 'LCD 패널', en: 'LCD panel', y: 2, timer: 5000 } },
    { id: 'tv-led', ko: 'LED TV', en: 'LED TV', group: 'big', w: 1, p: 9,
      core: { ko: 'LED 패널', en: 'LED panel', y: 2, timer: 5000 } },
    { id: 'fridge', ko: '냉장고', en: 'Refrigerator', group: 'big', w: 1, p: 9,
      core: { ko: '컴프레서', en: 'compressor', y: 3 } },
    { id: 'kimchi-fridge', ko: '김치냉장고', en: 'Kimchi refrigerator', group: 'big', w: 1, p: 9, similar: true,
      core: { ko: '컴프레서', en: 'compressor', y: 3 } },
    { id: 'ac-cool', ko: '에어컨 (냉방 전용)', en: 'Air conditioner (cooling only)', group: 'big', w: 2, p: 8,
      core: { ko: '컴프레서', en: 'compressor', y: 4 } },
    { id: 'ac-both', ko: '에어컨 (냉난방 겸용)', en: 'Air conditioner (cooling + heating)', group: 'big', w: 1, p: 8,
      core: { ko: '컴프레서', en: 'compressor', y: 4 } },
    { id: 'washer', ko: '세탁기', en: 'Washing machine', group: 'big', w: 1, p: 7,
      core: { ko: '모터', en: 'motor', y: 3 } },
    { id: 'dryer', ko: '의류건조기', en: 'Clothes dryer', group: 'big', w: 1, p: 7,
      core: { ko: '컴프레서', en: 'compressor', y: 3 } },
    { id: 'air-dresser', ko: '의류관리기 (스타일러 등)', en: 'Clothes care system', group: 'big', w: 1, p: 7,
      core: { ko: '컴프레서', en: 'compressor', y: 3 } },

    // ── 주방 ────────────────────────────────────────────────
    { id: 'microwave', ko: '전자레인지', en: 'Microwave', group: 'kitchen', w: 1, p: 7,
      core: { ko: '마그네트론', en: 'magnetron', y: 3 } },
    { id: 'oven', ko: '전기·가스 오븐', en: 'Electric or gas oven', group: 'kitchen', w: 1, p: 6 },
    { id: 'gas-range', ko: '가스레인지', en: 'Gas range', group: 'kitchen', w: 1, p: 6 },
    { id: 'rice-cooker', ko: '전기압력밥솥', en: 'Electric pressure rice cooker', group: 'kitchen', w: 1, p: 6 },
    { id: 'mixer', ko: '믹서기', en: 'Blender', group: 'kitchen', w: 1, p: 6 },
    { id: 'cooker', ko: '전기조리기기 (멀티쿠커·에어프라이어·토스터 등)', en: 'Small cooking appliance', group: 'kitchen', w: 1, p: 3 },
    { id: 'water-purifier', ko: '정수기', en: 'Water purifier', group: 'kitchen', w: 1, p: 7 },
    { id: 'water-heater', ko: '전기온수기', en: 'Electric water heater', group: 'kitchen', w: 1, p: 6 },
    { id: 'cold-hot-water', ko: '냉온수기', en: 'Hot and cold water dispenser', group: 'kitchen', w: 1, p: 6 },

    // ── 생활 ────────────────────────────────────────────────
    { id: 'vacuum', ko: '전기청소기 (로봇청소기 포함)', en: 'Vacuum cleaner', group: 'living', w: 1, p: 7 },
    { id: 'humidifier', ko: '가습기', en: 'Humidifier', group: 'living', w: 1, p: 7 },
    { id: 'dehumidifier', ko: '제습기', en: 'Dehumidifier', group: 'living', w: 1, p: 7 },
    { id: 'bidet', ko: '비데', en: 'Bidet', group: 'living', w: 1, p: 6 },
    { id: 'heater', ko: '난로 (전기·가스·기름)', en: 'Space heater', group: 'living', w: 2, p: 5 },
    { id: 'fan', ko: '선풍기', en: 'Electric fan', group: 'living', w: 2, p: 5 },
    { id: 'air-cooler', ko: '냉풍기', en: 'Evaporative cooler', group: 'living', w: 2, p: 5 },
    { id: 'blanket', ko: '전기장판', en: 'Electric blanket', group: 'living', w: 2, p: 5 },
    { id: 'hair-dryer', ko: '헤어드라이어', en: 'Hair dryer', group: 'living', w: 1, p: 3 },
    { id: 'shaver', ko: '전기면도기', en: 'Electric shaver', group: 'living', w: 1, p: 3 },
    { id: 'air-cleaner', ko: '공기청정기', en: 'Air purifier', group: 'living', w: 1, p: 7, similar: true, note: 'note.aircleaner' },
    { id: 'massage', ko: '안마의자', en: 'Massage chair', group: 'living', w: 1, p: 6 },
    { id: 'foot-bath', ko: '족욕기', en: 'Foot bath', group: 'living', w: 1, p: 6 },
    { id: 'iron', ko: '다리미', en: 'Iron', group: 'living', w: 1, p: 5, similar: true, note: 'note.iron' },

    // ── 영상·음향·사무 ───────────────────────────────────────
    { id: 'home-theater', ko: '홈시어터', en: 'Home theater', group: 'av', w: 1, p: 6 },
    { id: 'camcorder', ko: '캠코더', en: 'Camcorder', group: 'av', w: 1, p: 6 },
    { id: 'dvd', ko: 'DVD·비디오 플레이어', en: 'DVD or video player', group: 'av', w: 1, p: 6 },
    { id: 'camera', ko: '카메라', en: 'Camera', group: 'av', w: 1, p: 5 },
    { id: 'earbuds', ko: '이어폰·헤드폰·블루투스 스피커', en: 'Earphones, headphones, speakers', group: 'av', w: 1, p: 4 },
    { id: 'deskphone', ko: '유·무선 전화기', en: 'Corded or cordless phone', group: 'av', w: 1, p: 6 },
    { id: 'copier', ko: '복사기', en: 'Copier', group: 'av', w: 0.5, p: 5 },

    // ── 컴퓨터·모바일 ────────────────────────────────────────
    { id: 'laptop', ko: '노트북', en: 'Laptop', group: 'pc', w: 1, p: 4,
      core: { ko: '메인보드', en: 'main board', y: 2 } },
    { id: 'desktop', ko: '데스크탑 (완성품)과 주변기기', en: 'Desktop PC and peripherals', group: 'pc', w: 1, p: 4,
      core: { ko: '메인보드', en: 'main board', y: 2 } },
    { id: 'tablet', ko: '태블릿', en: 'Tablet', group: 'pc', w: 1, p: 4 },
    { id: 'monitor', ko: '모니터', en: 'Monitor', group: 'pc', w: 1, p: 4,
      core: { ko: 'LCD·LED 패널', en: 'LCD/LED panel', y: 2, timer: 5000 } },
    { id: 'printer', ko: '프린터', en: 'Printer', group: 'pc', w: 1, p: 4, similar: true, note: 'note.printer' },
    { id: 'smartphone', ko: '스마트폰·휴대폰', en: 'Smartphone', group: 'pc', w: 2, p: 4, battery: 1 },
    { id: 'mp3', ko: '휴대용 음향기기 (MP3·CD플레이어)', en: 'Portable audio player', group: 'pc', w: 1, p: 4 },
    { id: 'nav', ko: '내비게이션', en: 'Car navigation', group: 'pc', w: 1, p: 5 },
    { id: 'console', ko: '게임기', en: 'Game console', group: 'pc', w: 1, p: 4, similar: true, note: 'note.console' },

    // ── 취미·기타 ────────────────────────────────────────────
    { id: 'piano', ko: '디지털피아노', en: 'Digital piano', group: 'etc', w: 1, p: 5 },
    { id: 'golf', ko: '골프채', en: 'Golf club', group: 'etc', w: 1, p: 5 },
    { id: 'fitness', ko: '헬스기구', en: 'Fitness equipment', group: 'etc', w: 1, p: 5 },
    { id: 'racket', ko: '라켓 (테니스·탁구·배드민턴)', en: 'Racket', group: 'etc', w: 0.5, p: 1 },
    { id: 'telescope', ko: '망원경·현미경', en: 'Telescope, microscope', group: 'etc', w: 1, p: 6 },
    { id: 'other', ko: '표에 없는 품목', en: 'Not in the table', group: 'etc', w: 1, p: 5, other: true },
  ];

  const GROUPS = [
    { id: 'big', ko: '큰 가전', en: 'Large appliances' },
    { id: 'kitchen', ko: '주방', en: 'Kitchen' },
    { id: 'living', ko: '생활', en: 'Living' },
    { id: 'av', ko: '영상·음향·사무', en: 'Audio, video, office' },
    { id: 'pc', ko: '컴퓨터·모바일', en: 'Computers, mobile' },
    { id: 'etc', ko: '취미·기타', en: 'Hobby, other' },
  ];

  const byId = {};
  PRODUCTS.forEach((p) => { byId[p.id] = p; });

  root.MendData = { PRODUCTS, GROUPS, byId, CITE };
})(typeof window !== 'undefined' ? window : globalThis);
