/* Redline — the example pair.
 *
 * A city youth-employment ordinance before and after amendment, plus an
 * English contract, so the page can show a real comparison before anyone
 * opens a file. Both are written for the demo; they are not real law.
 */

const P = (text) => ({ kind: 'p', label: '', text });
const C = (label, text) => ({ kind: 'cell', label, text });

function doc(name, format, blocks) {
  let n = 0;
  for (const b of blocks) b.n = b.kind === 'p' ? ++n : null;
  return {
    name,
    format,
    blocks,
    paragraphs: n,
    chars: blocks.reduce((s, b) => s + b.text.length, 0),
    tables: new Set(blocks.filter((b) => b.kind === 'cell').map((b) => b.label.split(' ').slice(0, 2).join(' '))).size,
  };
}

export const SAMPLE_KO = () => ({
  a: doc('○○시 청년 일자리 지원 조례.hwpx', 'hwpx', [
    P('○○시 청년 일자리 지원 조례'),
    P('제1조(목적) 이 조례는 ○○시 청년의 취업과 창업을 지원하여 지역 정착을 돕는 것을 목적으로 한다.'),
    P('제2조(정의) 이 조례에서 "청년"이란 19세 이상 34세 이하인 사람을 말한다.'),
    P('제3조(지원) ① 시장은 청년에게 월 50만원의 구직활동수당을 지원한다.'),
    P('② 지원 기간은 6개월로 한다.'),
    P('제4조(신청) ① 지원을 받으려는 사람은 시장에게 신청서를 제출하여야 한다.'),
    P('② 시장은 신청을 받은 날부터 14일 이내에 지원 여부를 결정한다.'),
    P('제5조(지원 금액) 지원 금액은 다음 각 호와 같다.'),
    C('표 1 2행 1열', '구분'),
    C('표 1 2행 2열', '월 지원액'),
    C('표 1 2행 3열', '기간'),
    C('표 1 3행 1열', '구직활동수당'),
    C('표 1 3행 2열', '500,000원'),
    C('표 1 3행 3열', '6개월'),
    C('표 1 4행 1열', '면접교통비'),
    C('표 1 4행 2열', '100,000원'),
    C('표 1 4행 3열', '3회'),
    P('제6조(환수) 거짓이나 그 밖의 부정한 방법으로 지원을 받은 경우 지원금을 환수한다.'),
    P('제7조(위탁) 시장은 지원 업무의 일부를 청년센터에 위탁할 수 있다.'),
    P('부칙 이 조례는 2026년 1월 1일부터 시행한다.'),
  ]),
  b: doc('○○시 청년 일자리 지원 조례 일부개정안.hwpx', 'hwpx', [
    P('○○시 청년 일자리 지원 조례'),
    P('제1조(목적) 이 조례는 ○○시 청년의 취업과 창업을 지원하고 지역 정착을 돕는 것을 목적으로 한다.'),
    P('제2조(정의) 이 조례에서 "청년"이란 19세 이상 39세 이하인 사람을 말한다.'),
    P('제3조(지원) ① 시장은 청년에게 월 70만원의 구직활동수당을 지원한다.'),
    P('② 지원 기간은 12개월로 한다.'),
    P('제4조(신청) ① 지원을 받으려는 사람은 시장에게 신청서를 제출하여야 한다.'),
    P('② 시장은 신청을 받은 날부터 10일 이내에 지원 여부를 결정하여야 한다.'),
    P('제5조(지원 금액) 지원 금액은 다음 각 호와 같다.'),
    C('표 1 2행 1열', '구분'),
    C('표 1 2행 2열', '월 지원액'),
    C('표 1 2행 3열', '기간'),
    C('표 1 3행 1열', '구직활동수당'),
    C('표 1 3행 2열', '700,000원'),
    C('표 1 3행 3열', '12개월'),
    C('표 1 4행 1열', '면접교통비'),
    C('표 1 4행 2열', '150,000원'),
    C('표 1 4행 3열', '5회'),
    P('제5조의2(청년 저축 지원) 시장은 구직활동수당을 받는 청년이 월 10만원 이상 저축하는 경우 같은 금액을 추가로 지원할 수 있다.'),
    P('제6조(환수) 거짓이나 그 밖의 부정한 방법으로 지원을 받은 경우 지원금의 전부 또는 일부를 환수한다.'),
    P('부칙 이 조례는 2027년 1월 1일부터 시행한다.'),
  ]),
});

export const SAMPLE_EN = () => ({
  a: doc('Consulting Agreement (current).docx', 'docx', [
    P('CONSULTING AGREEMENT'),
    P('1. Services. The Consultant shall provide product research and design services described in Schedule A.'),
    P('2. Term. This Agreement begins on 1 March 2026 and continues for 6 months unless terminated earlier.'),
    P('3. Fees. The Client shall pay a monthly fee of USD 4,000, invoiced on the first business day of each month.'),
    P('4. Payment terms. Invoices are payable within 30 days of receipt.'),
    P('5. Confidentiality. The Consultant shall keep the Client’s information confidential during the term.'),
    P('6. Late payment. A late payment fee of 1.5% per month applies to overdue amounts.'),
    P('7. Governing law. This Agreement is governed by the laws of the Republic of Korea.'),
  ]),
  b: doc('Consulting Agreement (revision).docx', 'docx', [
    P('CONSULTING AGREEMENT'),
    P('1. Services. The Consultant shall provide product research, design and user-testing services described in Schedule A.'),
    P('2. Term. This Agreement begins on 1 March 2026 and continues for 12 months unless terminated earlier.'),
    P('3. Fees. The Client shall pay a monthly fee of USD 5,200, invoiced on the first business day of each month.'),
    P('4. Payment terms. Invoices are payable within 14 days of receipt.'),
    P('5. Confidentiality. The Consultant shall keep the Client’s information confidential during the term and for 3 years afterwards.'),
    P('6. Late payment. A late payment fee of 2% per month applies to overdue amounts.'),
    P('7. Data protection. The Consultant shall process personal data only on the Client’s documented instructions.'),
    P('8. Governing law. This Agreement is governed by the laws of the Republic of Korea.'),
  ]),
});

export function samplePair(lang) {
  return lang === 'en' ? SAMPLE_EN() : SAMPLE_KO();
}
