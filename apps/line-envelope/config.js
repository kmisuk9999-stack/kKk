/* 한 줄 봉투 설정 — 결제 링크와 광고 자리. */
window.ENVEL_CONFIG = {
  /* Gumroad 상품 직링크 (상품 생성 후 입력) */
  payUrl: 'https://kismet43.gumroad.com/l/line-envelope-pro',
  /* Pro 일회성 결제 가격 */
  priceKRW: 4900,
  priceUSD: 4.99,
  /* AdSense 자리 — 비워 두면 광고 코드를 넣지 않는다. 넣을 때는 index.html CSP의 script-src·frame-src·img-src도 함께 고친다. */
  adsenseClient: '',
  adSlot: '',
  supportEmail: '',
  version: '1.0.0'
};
