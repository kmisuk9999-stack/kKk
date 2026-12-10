/* Cull — the demo pile.
   Forty-one drawn screenshots, including the three patterns the app is for:
   the same picture saved twice weeks apart, a run of captures taken in one
   sitting, and one long scroll capture. Generated on the device; no files. */

const W = 1170;
const H = 2532;
const FONT = '-apple-system, "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const INK = '#15171b';
const DIM = '#7b818c';
const LINE = '#e6e8ec';

function canvas() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.textBaseline = 'top';
  return { c, ctx };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color = INK, weight = '400', align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
  ctx.textAlign = 'left';
}

function lines(ctx, list, x, y, size, color, lh, weight = '400') {
  list.forEach((s, i) => text(ctx, s, x, y + i * lh, size, color, weight));
}

function statusBar(ctx, bg = '#ffffff', fg = INK) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, 120);
  text(ctx, '9:41', 60, 44, 40, fg, '600');
  ctx.fillStyle = fg;
  ctx.globalAlpha = 0.85;
  rr(ctx, W - 190, 52, 58, 26, 6); ctx.fill();
  ctx.globalAlpha = 0.35;
  rr(ctx, W - 118, 50, 42, 30, 8); ctx.fill();
  ctx.globalAlpha = 1;
}

function appBar(ctx, title, { bg = '#ffffff', fg = INK, back = true } = {}) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 120, W, 130);
  if (back) {
    ctx.strokeStyle = fg;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(52, 186); ctx.lineTo(78, 160); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(52, 186); ctx.lineTo(78, 212); ctx.stroke();
  }
  text(ctx, title, W / 2, 158, 44, fg, '600', 'center');
  ctx.fillStyle = LINE;
  ctx.fillRect(0, 249, W, 2);
}

/* ── screenshots ────────────────────────────────────────────── */
function chat(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#dfe4ea';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#f7f8fa');
  appBar(ctx, '민수', { bg: '#f7f8fa' });
  const msgs = [
    ['in', '이번 주말에 시간 돼?'],
    ['out', '토요일 오후는 괜찮아'],
    ['in', '그럼 성수에서 보자'],
    ['out', '좋아 몇 시?'],
    ['in', '2시 어때'],
    ['out', '오케이 👌'],
    ['in', '카페 자리 예약해둘게'],
    ['out', '고마워!'],
    ['in', '주차는 근처 공영주차장에'],
    ['out', '알겠어'],
  ].slice(0, 3 + variant);
  let y = 300;
  msgs.forEach(([side, msg], i) => {
    ctx.font = `400 38px ${FONT}`;
    const tw = Math.min(ctx.measureText(msg).width + 80, W * 0.68);
    const x = side === 'in' ? 60 : W - 60 - tw;
    ctx.fillStyle = side === 'in' ? '#ffffff' : '#f7e04a';
    rr(ctx, x, y, tw, 88, 26); ctx.fill();
    text(ctx, msg, x + 40, y + 24, 38, INK);
    y += 118;
  });
  ctx.fillStyle = '#ffffff';
  rr(ctx, 60, H - 190, W - 120, 100, 50); ctx.fill();
  text(ctx, '메시지', 110, H - 160, 34, '#9aa1ab');
  return c;
}

function receipt(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#f2f2f0';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#f2f2f0');
  appBar(ctx, '주문 상세', { bg: '#f2f2f0' });
  ctx.fillStyle = '#ffffff';
  rr(ctx, 60, 310, W - 120, 1500, 32); ctx.fill();
  text(ctx, '배달의민족', 110, 370, 40, DIM);
  text(ctx, variant ? '치킨한마리 세트' : '치킨한마리 세트', 110, 430, 52, INK, '700');
  text(ctx, '2026.12.10 19:02 결제', 110, 510, 32, DIM);
  let y = 600;
  const rows = [
    ['후라이드 치킨', variant ? '1' : '1', '19,000'],
    [variant ? '콜라 1.25L' : '콜라 1.25L', '1', '3,000'],
    ['치즈볼', variant ? '1' : '2', variant ? '4,000' : '8,000'],
    ['배달팁', '', '3,000'],
  ];
  rows.forEach(([a, b, p]) => {
    text(ctx, a, 110, y, 36, INK);
    text(ctx, b, 720, y, 36, DIM, '400', 'right');
    text(ctx, p, W - 110, y, 36, INK, '500', 'right');
    y += 74;
  });
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(110, y + 20); ctx.lineTo(W - 110, y + 20); ctx.stroke();
  text(ctx, '결제 금액', 110, y + 60, 40, INK, '600');
  text(ctx, `${(variant ? 29000 : 33000).toLocaleString()}원`, W - 110, y + 52, 48, '#1f6feb', '700', 'right');
  return c;
}

function product(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx);
  appBar(ctx, '상품');
  ctx.fillStyle = '#f4f1ec';
  ctx.fillRect(0, 252, W, 1100);
  ctx.fillStyle = '#d9d2c6';
  rr(ctx, W / 2 - 260, 520, 520, 520, 40); ctx.fill();
  ctx.fillStyle = '#b9ae9c';
  rr(ctx, W / 2 - 170, 640, 340, 300, 24); ctx.fill();
  text(ctx, 'SONY', W / 2, 1120, 44, DIM, '600', 'center');
  const prices = ['1,089,000', '1,049,000', '1,129,000', '999,000'];
  const names = ['WH-1000XM6 무선 헤드폰', 'WH-1000XM6 무선 헤드폰', 'WH-1000XM6 (실버)', 'WH-1000XM6 무선 헤드폰'];
  text(ctx, names[variant % names.length], 60, 1420, 46, INK, '600');
  text(ctx, '노이즈캔슬링 · 최대 40시간', 60, 1490, 34, DIM);
  text(ctx, `${prices[variant % prices.length]}원`, 60, 1580, 58, INK, '700');
  text(ctx, '무료배송 · 내일 도착', 60, 1670, 34, '#1f6feb');
  const stars = '★★★★★ 4.8 (2,431)';
  text(ctx, stars, 60, 1750, 32, '#f5a623');
  return c;
}

function quote(variant) {
  const quotes = [
    ['오늘 걷지 않으면 내일은 뛰어야 한다', '— 무명'],
    ['결국 해내는 사람은, 끝까지 남아 있는 사람이다', '— 기록'],
    ['돈은 시간을 사는 도구다', '— 노트'],
    ['잘 고르는 것보다 오래 쓰는 게 낫다', '— 메모'],
    ['지금 하는 일이 3년 뒤의 나를 만든다', '— 생각'],
    ['정리란 버리는 일이 아니라 남기는 일이다', '— 정리'],
  ];
  const [line1, who] = quotes[variant % quotes.length];
  const { c, ctx } = canvas();
  const bg = ['#101418', '#1b1410', '#0f1a16', '#161016', '#12151c', '#1a1a12'][variant % 6];
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, bg, '#ffffff');
  text(ctx, line1.slice(0, 9), 110, 780, 76, '#f5f1e8', '400');
  text(ctx, line1.slice(9), 110, 880, 76, '#f5f1e8', '400');
  text(ctx, who, 110, 1060, 34, 'rgba(255,255,255,.55)');
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.fillRect(110, 1150, 220, 2);
  return c;
}

function map(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#eef1e9';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 26;
  [340, 760, 1180, 1640, 2040].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + 40); ctx.stroke(); });
  [180, 520, 900].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 30, H); ctx.stroke(); });
  ctx.fillStyle = '#d7ddcd';
  rr(ctx, 560, 820, 320, 300, 12); ctx.fill();
  ctx.fillStyle = '#e2483d';
  const px = 500 + (variant ? 8 : 0);
  ctx.beginPath(); ctx.arc(px, 700 + (variant ? 6 : 0), 30, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 16, 726); ctx.lineTo(px + 16, 726); ctx.lineTo(px, 792); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  rr(ctx, 60, H - 440, W - 120, 300, 30); ctx.fill();
  text(ctx, '성수 카페 어니언', 110, H - 390, 44, INK, '700');
  text(ctx, '서울 성동구 아차산로 8길 8', 110, H - 320, 32, DIM);
  text(ctx, '도보 6분 · 320m', 110, H - 260, 32, '#1f6feb');
  return c;
}

function ticket() {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#0e1116', '#ffffff');
  text(ctx, '예매 완료', W / 2, 260, 44, '#ffffff', '600', 'center');
  ctx.fillStyle = '#ffffff';
  rr(ctx, 90, 380, W - 180, 1500, 40); ctx.fill();
  text(ctx, 'CGV 성수', 156, 470, 40, DIM);
  text(ctx, '12월 13일 (토) 19:30', 156, 540, 52, INK, '700');
  text(ctx, 'F2 · D열 7, 8', 156, 640, 42, INK);
  const qs = 17;
  const box = 520;
  const cell = box / qs;
  for (let y = 0; y < qs; y++) {
    for (let x = 0; x < qs; x++) {
      if (((x * 7 + y * 13 + x * y) % 5) < 2) {
        ctx.fillStyle = INK;
        ctx.fillRect(156 + x * cell, 760 + y * cell, cell, cell);
      }
    }
  }
  text(ctx, '예매번호 4 8 2 1  3 0 9 6', 156, 1360, 36, DIM);
  return c;
}

function error() {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#c9cdd4';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#c9cdd4');
  ctx.fillStyle = 'rgba(20,22,26,.35)';
  ctx.fillRect(0, 120, W, H - 120);
  ctx.fillStyle = '#ffffff';
  rr(ctx, W / 2 - 320, 900, 640, 520, 34); ctx.fill();
  text(ctx, '저장할 수 없음', W / 2, 980, 44, INK, '700', 'center');
  text(ctx, '저장 공간이 부족합니다.', W / 2, 1060, 34, DIM, '400', 'center');
  text(ctx, '사진을 정리한 뒤 다시 시도해 주세요.', W / 2, 1112, 34, DIM, '400', 'center');
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 - 320, 1250); ctx.lineTo(W / 2 + 320, 1250); ctx.stroke();
  text(ctx, '확인', W / 2, 1300, 40, '#1f6feb', '600', 'center');
  return c;
}

function settings() {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#f7f8fa';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#f7f8fa');
  appBar(ctx, '저장 공간', { bg: '#f7f8fa' });
  ctx.fillStyle = '#ffffff';
  rr(ctx, 60, 330, W - 120, 460, 28); ctx.fill();
  text(ctx, 'iPhone 저장 공간', 110, 380, 32, DIM);
  const bars = [['사진', 0.62, '#4a90e2'], ['앱', 0.21, '#7ed321'], ['시스템', 0.12, '#f5a623'], ['기타', 0.05, '#9b9b9b']];
  let x = 110;
  bars.forEach(([label, frac, color]) => {
    ctx.fillStyle = color;
    rr(ctx, x, 440, (W - 220) * frac - 6, 40, 8); ctx.fill();
    x += (W - 220) * frac;
  });
  lines(ctx, ['사진 71.3 GB', '앱 24.1 GB', '시스템 13.8 GB'], 110, 520, 32, INK, 52);
  text(ctx, '전체 256 GB 중 114.6 GB 사용', 110, 700, 32, DIM);
  ctx.fillStyle = '#ffffff';
  rr(ctx, 60, 830, W - 120, 420, 28); ctx.fill();
  text(ctx, '사진 24,318장 · 동영상 1,204개', 110, 890, 34, INK);
  text(ctx, '스크린샷 3,142장', 110, 960, 34, '#e2483d', '600');
  text(ctx, '권장: 정리하면 약 20 GB 확보', 110, 1030, 32, DIM);
  return c;
}

function calendar(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx);
  appBar(ctx, '12월 2026');
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  days.forEach((d, i) => text(ctx, d, 90 + i * 142, 320, 32, DIM, '500', 'center'));
  let n = 1;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      if (n > 31) break;
      const x = 90 + col * 142;
      const y = 400 + row * 180;
      const marked = variant === 0 ? n === 13 : n === 20;
      if (marked) {
        ctx.fillStyle = '#1f6feb';
        ctx.beginPath(); ctx.arc(x, y + 30, 44, 0, Math.PI * 2); ctx.fill();
      }
      text(ctx, String(n), x, y + 10, 34, marked ? '#ffffff' : INK, marked ? '600' : '400', 'center');
      n++;
    }
  }
  return c;
}

function photo(variant) {
  const { c, ctx } = canvas();
  const g = ctx.createLinearGradient(0, 0, W, H);
  const sets = [
    ['#20303f', '#7fa8c9', '#e7c9a0'],
    ['#1f2a1c', '#6f8f5e', '#d8c48a'],
    ['#2b1f2a', '#8a5f7a', '#e2b6a2'],
  ][variant % 3];
  g.addColorStop(0, sets[0]);
  g.addColorStop(0.55, sets[1]);
  g.addColorStop(1, sets[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(10,14,18,.55)';
  ctx.beginPath();
  ctx.moveTo(0, 1500);
  ctx.lineTo(420, 1120);
  ctx.lineTo(720, 1420);
  ctx.lineTo(990, 1180);
  ctx.lineTo(W, 1400);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.beginPath(); ctx.arc(W * 0.72, 620, 90, 0, Math.PI * 2); ctx.fill();
  return c;
}

function scrollCapture() {
  const H2 = 5200;
  const c = document.createElement('canvas');
  c.width = W; c.height = H2;
  const ctx = c.getContext('2d');
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H2);
  statusBar(ctx);
  text(ctx, '2026년 청년 지원 정책 총정리', 60, 320, 48, INK, '700');
  let y = 420;
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = '#f7f8fa';
    rr(ctx, 60, y, W - 120, 260, 24); ctx.fill();
    text(ctx, `${i + 1}. ${['청년도약계좌', '평생교육이용권', '국민취업지원제도', '청년월세지원', '구직활동지원금', '청년내일채움공제', '청년창업지원', '청년주거급여', '일자리도약장려금', '청년마음건강', 'K-패스', '청년희망적금', '내일배움카드', '청년도전지원'][i]}`, 100, y + 40, 38, INK, '600');
    lines(ctx, ['지원 내용과 신청 기간을 확인하세요.', '신청 기간: 2026.01.02 ~ 2026.12.31'], 100, y + 110, 30, DIM, 44);
    y += 300;
  }
  return c;
}

function delivery(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx);
  appBar(ctx, '배송 조회');
  const steps = ['주문 접수', '상품 준비', '집화 처리', '배송 출발', '배송 중', '배송 완료'];
  const at = 2 + variant;
  let y = 360;
  steps.forEach((s, i) => {
    const done = i <= at;
    ctx.fillStyle = done ? '#1f6feb' : '#d7dbe2';
    ctx.beginPath(); ctx.arc(110, y + 20, 16, 0, Math.PI * 2); ctx.fill();
    text(ctx, s, 160, y, 38, done ? INK : DIM, done ? '600' : '400');
    text(ctx, done ? `12.10 ${18 - i}:${i % 2 ? '15' : '40'}` : '—', W - 90, y, 32, DIM, '400', 'right');
    if (i < steps.length - 1) {
      ctx.strokeStyle = done && i < at ? '#1f6feb' : '#e6e8ec';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(110, y + 44); ctx.lineTo(110, y + 130); ctx.stroke();
    }
    y += 150;
  });
  return c;
}

function menu(variant) {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#fbf7ef';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#fbf7ef');
  text(ctx, '점심 메뉴', 60, 200, 56, '#3a2f22', '700');
  text(ctx, '2026년 12월 2주차', 60, 280, 34, '#8b7a63');
  let y = 400;
  const items = variant ? ['김치찌개', '제육볶음', '된장찌개', '비빔밥', '돈까스'] : ['김치찌개', '제육볶음', '된장찌개', '비빔밥', '카레'];
  items.forEach((m, i) => {
    text(ctx, m, 60, y, 42, '#3a2f22', '600');
    text(ctx, ['7,000', '8,000', '7,000', '7,500', '7,000'][i] + '원', W - 60, y, 40, '#8b7a63', '400', 'right');
    ctx.strokeStyle = '#e9dfcc'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(60, y + 70); ctx.lineTo(W - 60, y + 70); ctx.stroke();
    y += 130;
  });
  return c;
}

function flight() {
  const { c, ctx } = canvas();
  ctx.fillStyle = '#0f1420';
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, '#0f1420', '#ffffff');
  ctx.fillStyle = '#ffffff';
  rr(ctx, 70, 300, W - 140, 1300, 40); ctx.fill();
  text(ctx, '탑승권', 130, 360, 34, DIM);
  text(ctx, 'ICN', 130, 440, 92, INK, '700');
  text(ctx, 'NRT', W - 130, 440, 92, INK, '700', 'right');
  text(ctx, '인천', 130, 560, 32, DIM);
  text(ctx, '도쿄', W - 130, 560, 32, DIM, '400', 'right');
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(130, 640); ctx.lineTo(W - 130, 640); ctx.stroke();
  lines(ctx, ['12월 21일 (월) 09:20', '게이트 27 · 좌석 32A', 'KE 703'], 130, 700, 40, INK, 80);
  return c;
}

/* ── the pile, with the timestamps that make the groups ─────── */
function plan() {
  const at = (day, hour, minute) => new Date(2026, 11, day, hour, minute, 0).getTime();
  const out = [];
  const add = (draw, name, ts, variant = 0) => out.push({ draw, variant, name, ts });

  // a chat session: eight captures in twelve minutes (one series)
  for (let i = 0; i < 8; i++) add(chat, `KakaoTalk_20261210_2241${String(10 + i * 2).padStart(2, '0')}`, at(10, 22, 41 + i * 2), i);
  // the same receipt saved twice, one more two minutes later
  [0, 0, 1].forEach((v, i) => add(receipt, `Screenshot_20261210-1902${10 + i * 2}`, at(10, 19, 2 + i), v));
  // one product page, four times, three minutes apart
  for (let i = 0; i < 4; i++) add(product, `Screenshot_20261209-1420${20 + i}`, at(9, 14, 20 + i), i);
  // six quotes, ten minutes apart: different pictures, keep or drop one by one
  for (let i = 0; i < 6; i++) add(quote, `Screenshot_20261208-081${i}`, at(8, 8, 10 + i * 10), i);
  // map twice, two days apart: the same picture
  add(map, 'Screenshot_20261207-211430', at(7, 21, 14), 0);
  add(map, 'Screenshot_20261205-093002', at(5, 9, 30), 1);
  add(ticket, 'Screenshot_20261207-204512', at(7, 20, 45), 0);
  add(flight, 'Screenshot_20261206-101500', at(6, 10, 15), 0);
  add(error, 'Screenshot_20261205-130011', at(5, 13, 0), 0);
  add(error, 'Screenshot_20261205-130044', at(5, 13, 0), 0);
  add(settings, 'Screenshot_20261205-125530', at(5, 12, 55), 0);
  add(calendar, 'Screenshot_20261205-102210', at(5, 10, 22), 0);
  add(calendar, 'Screenshot_20261204-110508', at(4, 11, 5), 1);
  add(photo, 'IMG_2481', at(3, 16, 20), 0);
  add(photo, 'IMG_2482', at(3, 16, 21), 1);
  add(photo, 'IMG_2483', at(3, 16, 22), 2);
  add(scrollCapture, 'Screenshot_20261203-091202_long', at(3, 9, 12), 0);
  add(scrollCapture, 'Screenshot_20261203-091218_long', at(3, 9, 12), 0);
  add(delivery, 'Screenshot_20261128-201501', at(28, 20, 15), 0);
  add(delivery, 'Screenshot_20261128-201545', at(28, 20, 15), 1);
  add(delivery, 'Screenshot_20261128-201603', at(28, 20, 16), 2);
  add(menu, 'Screenshot_20261128-123010', at(28, 12, 30), 0);
  add(menu, 'Screenshot_20261124-122530', at(24, 12, 25), 1);
  add(quote, 'Screenshot_20261122-230015', at(22, 23, 0), 2);
  return out;
}

/* Yields one File at a time so the caller can show progress. */
export async function* sampleFiles() {
  const list = plan();
  for (const entry of list) {
    const canvas = entry.draw(entry.variant);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    canvas.width = canvas.height = 0;
    const name = `${entry.name}.jpg`;
    let file;
    try {
      file = new File([blob], name, { type: 'image/jpeg', lastModified: entry.ts });
    } catch (err) {
      file = new Blob([blob], { type: 'image/jpeg' });
      Object.defineProperty(file, 'name', { value: name });
      Object.defineProperty(file, 'lastModified', { value: entry.ts });
    }
    yield file;
  }
}

export const SAMPLE_COUNT = plan().length;
