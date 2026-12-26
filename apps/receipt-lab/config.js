/* 영수증 작업실 랜딩 링크 설정
 * 2026-12-27 Gumroad(kismet43.gumroad.com) 상품 게시 후 실제 주소를 넣었다.
 * - 멤버십 4개: 작업대 멤버(월 $19 · 연 $190), 첫결제 코치(월 $49 · 연 $490)
 * - 실습 키트 2개: 첫 영수증 30일 — 혼자 실습 $49, 함께 실습 $99
 * - 무료 입구: 구글 폼 신청서 (2026-12-27 생성)
 */
window.RW_CONFIG = {
  joinUrl: "https://docs.google.com/forms/d/e/1FAIpQLScoZho3s5QhxpCUrLb-yGVhSkVtHkWl2gZpvKOpocE7XDv3bA/viewform",   // 무료 입구 신청서 (구글 폼)
  applyFormUrl: "https://docs.google.com/forms/d/e/1FAIpQLScoZho3s5QhxpCUrLb-yGVhSkVtHkWl2gZpvKOpocE7XDv3bA/viewform",  // 무료 입구 신청서 (구글 폼)
  memberUrl: "https://kismet43.gumroad.com/l/receipt-desk?monthly=true&wanted=true",        // Gumroad 멤버십: 작업대 멤버 · 월 $19
  memberAnnualUrl: "https://kismet43.gumroad.com/l/receipt-desk?yearly=true&wanted=true",   // Gumroad 멤버십: 작업대 멤버 · 연 $190
  coachUrl: "https://kismet43.gumroad.com/l/receipt-coach?monthly=true&wanted=true",        // Gumroad 멤버십: 첫결제 코치 · 월 $49
  coachAnnualUrl: "https://kismet43.gumroad.com/l/receipt-coach?yearly=true&wanted=true",   // Gumroad 멤버십: 첫결제 코치 · 연 $490
  courseUrl: "https://kismet43.gumroad.com/l/first-receipt-30?variant=%ED%98%BC%EC%9E%90%20%EC%8B%A4%EC%8A%B5&wanted=true",      // 첫 영수증 30일 · 혼자 실습 $49
  coursePlusUrl: "https://kismet43.gumroad.com/l/first-receipt-30?variant=%ED%95%A8%EA%BB%98%20%EC%8B%A4%EC%8A%B5&wanted=true",  // 첫 영수증 30일 · 함께 실습 $99
  landingUrl: "https://kmisuk9999-stack.github.io/kKk/apps/receipt-lab/",
  closed: false
};
