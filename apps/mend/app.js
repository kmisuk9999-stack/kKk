/* Mend — 화면 조립. 엔진(core.js)은 건드리지 않는다. */
(function () {
  'use strict';

  const C = window.MendCore;
  const D = window.MendData;
  const EX = window.MendSamples || {};

  const STORE = 'mend.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  let lang = 'ko';
  let items = [];

  /* ── 사전 ────────────────────────────────────────────── */
  const T = {
    ko: {
      'a11y.skip': '본문으로',
      'hero.kicker': '고장 났을 때, 돈을 내기 전에',
      'hero.h1': '고칠까, 바꿀까.',
      'hero.lede': '세탁기 수리 42만 원, 새 제품 120만 원. 어느 쪽이 싼지는 몇 년 더 쓰는지로 갈립니다. 그 전에 먼저 물어야 할 것이 있습니다 — 이 수리, 원래 무상입니다.',
      'hero.examples': '예시로 시작',
      'form.title': '무엇이 고장 났나요',
      'form.product': '품목',
      'form.purchase': '산 날 (영수증·배송 완료일)',
      'form.purchaseHint': '모르면 비워 두세요 — 제조년월 + 3개월로 봅니다.',
      'form.made': '제조년월 (제품 라벨)',
      'form.madeHint': '부품보유기간은 제조일부터 셉니다.',
      'form.price': '산 값 (선택)',
      'form.priceHint': '부품이 없어 못 고칠 때의 환급액 계산에 씁니다.',
      'form.warranty': '보증서에 적힌 기간 (년)',
      'form.warrantyHint': '비워 두면 고시 기준. 보증서가 더 길면 그쪽이 우선입니다.',
      'form.situation': '지금 상황',
      'form.part': '고장 난 곳',
      'form.partGeneral': '일반 부위',
      'form.partCore': '핵심부품 (컴프레서·모터·패널·메인보드)',
      'form.brokenNow': '지금 고장 난 상태다',
      'form.noParts': '업체가 “부품이 없다”고 했다',
      'form.repSame': '같은 고장으로 고친 횟수',
      'form.repOther': '다른 부위를 고친 횟수',
      'form.seeVerdict': '판정 보기',
      'verdict.title': '판정',
      'verdict.cite': '근거와 계산 방법',
      'decide.title': '고칠까, 바꿀까',
      'decide.note': '같은 돈을 몇 년으로 나누는지가 답을 바꿉니다. 수리비와 새 제품 값을 넣으면 연간 비용으로 비교합니다.',
      'decide.repairCost': '수리 견적 (원)',
      'decide.newPrice': '새 제품 값 (원)',
      'decide.salvage': '지금 팔면 받을 돈 (선택)',
      'decide.extraYears': '고쳐서 더 쓸 기간 (년)',
      'decide.extraHint': '비워 두면 부품보유기간의 남은 기간을 씁니다.',
      'letter.title': '서비스센터에 보낼 말',
      'letter.note': '판정에 맞춰 문안을 만듭니다. 근거 조항과 날짜가 들어갑니다. 보내기 전에 금액·날짜만 확인하세요.',
      'letter.copy': '문안 복사',
      'letter.print': '한 장으로 인쇄',
      'letter.copied': '복사했습니다',
      'items.title': '내 물건',
      'items.note': '제품을 담아 두면 만기일이 가까운 순서로 보여 줍니다. 캘린더(.ics)·표(.csv)·백업(.json)으로 내보냅니다.',
      'items.save': '이 제품 담기',
      'items.ics': '캘린더로',
      'items.csv': '표로',
      'items.backup': '백업',
      'items.restore': '불러오기',
      'items.clear': '모두 지우기',
      'items.empty': '아직 담은 제품이 없습니다. 위에서 품목과 날짜를 넣고 “이 제품 담기”를 누르면 만기일을 계속 볼 수 있습니다.',
      'items.remove': '지우기',
      'items.saved': '담았습니다',
      'items.confirmClear': '담아 둔 제품을 모두 지울까요?',
      'about.title': '이 앱이 하는 일과 하지 않는 일',
      'foot.source': '기준',
      'foot.privacy': '개인정보처리방침',
      'foot.hub': '다른 도구',
      'foot.fine': '참고용 계산입니다. 실제 수리·교환·환급은 제조사와 판매자의 판단, 분쟁조정 결과에 따릅니다. 다툼이 있으면 1372 소비자상담센터에 상담하세요.',
      'band.title': '서랍에 넣어 두는 도구들',
      'band.pitch': '결제도 계정도 없이, 입력한 것은 브라우저 안에만.',
      'per.warranty': '품질보증 (무상수리)',
      'per.core': '핵심부품 무상수리',
      'per.parts': '부품보유기간 (수리 부품)',
      'per.battery': '배터리',
      'per.warrantyShort': '보증',
      'per.coreShort': '핵심부품',
      'per.partsShort': '부품',
      'per.end': '까지',
      'per.basisPurchase': '구입일부터',
      'per.basisMade': '제조일부터',
      'stamp.refundNoParts': '환급 요구',
      'stamp.exchange10': '교환·환급 요구',
      'stamp.exchangeRepeat': '교환·환급 요구',
      'stamp.exchange30': '교환 또는 무상수리',
      'stamp.freeWarranty': '무상수리',
      'stamp.freeCore': '핵심부품 무상수리',
      'stamp.paid': '유상 수리',
      'stamp.none': '날짜를 넣어 주세요',
      'sub.refundNoParts': '부품보유기간이 {left}일 남았는데 업체가 부품이 없다고 했습니다. 고시 별표 Ⅲ·Ⅱ 기준으로 잔여금 {residual}에 산 값의 10%를 더한 금액, {amount}을 돌려받을 근거가 있습니다.',
      'sub.exchange10': '산 지 {age}일입니다. 구입 후 10일 안에 중요한 수리가 필요하면 교환이나 산 값 환급을 요구할 수 있습니다.',
      'sub.exchange30': '산 지 {age}일입니다. 구입 후 1개월 안이면 교환 또는 무상수리를 요구할 수 있습니다.',
      'sub.exchangeRepeat': '같은 고장 {same}회, 다른 부위 {other}회 수리 이력이 있고 지금 또 고장입니다. 수리 불가능으로 보아 교환·산 값 환급을 요구할 근거가 있습니다.',
      'sub.freeWarranty': '품질보증기간이 {date}까지, {left}일 남았습니다. 정상 사용 중 고장이면 무상수리입니다.',
      'sub.freeCore': '제품 전체 보증은 끝났지만 {label} 무상수리 기간이 {date}까지, {left}일 남았습니다.',
      'sub.paid': '품질보증이 {date}에 끝났고 핵심부품 기간도 지났습니다. 유상 수리입니다 — 아래에서 고칠지 바꿀지 계산하세요.',
      'warn.futurePurchase': '산 날이 오늘보다 뒤입니다. 날짜를 다시 확인해 주세요.',
      'warn.noDate': '산 날도 제조년월도 없습니다. 둘 중 하나는 있어야 기간을 셀 수 있습니다.',
      'warn.noManufacture': '제조년월이 없어 부품보유기간을 산 날부터 셌습니다. 실제보다 늦게 잡히니 라벨의 제조년월을 넣어 주세요.',
      'warn.tableMissing': '고시 표에 없는 품목입니다. 기본값(보증 1년·부품 5년)으로 계산했으니 보증서 기간을 직접 넣어 주세요.',
      'warn.similar': '고시에 이 이름 그대로는 없는 품목이라 가장 가까운 품목 기준을 썼습니다. 보증서가 있으면 그 기간을 넣으세요.',
      'warn.partsSoon': '부품보유기간이 1년 안에 끝납니다. 그 뒤에는 같은 고장이 나도 부품이 없을 수 있습니다.',
      'date.purchase': '기산일 (보증 시작)',
      'date.made': '제조일 (부품 기산)',
      'date.life': '내용연수',
      'date.used': '지금까지',
      'date.usedVal': '{years}년 ({share})',
      'calc.purchaseFromMade': '제조일 + 3개월',
      'dday.left': '{n}일 남음',
      'dday.today': '오늘',
      'dday.over': '{n}일 지남',
      'decide.empty': '수리 견적과 새 제품 값을 넣으면 비교가 나옵니다.',
      'decide.repair': '수리',
      'decide.replace': '교체',
      'decide.perYear': '연 {v}원',
      'decide.repairSub': '수리비 {cost} ÷ {years}년',
      'decide.replaceSub': '새 제품 {cost} ÷ {years}년',
      'decide.pick': '이쪽이 유리합니다',
      'decide.close': '차이가 크지 않습니다',
      'decide.closeMsg': '연간 비용 차이는 {diff}입니다. 부품보유기간과 고장 이력을 함께 보세요.',
      'decide.repairMsg': '수리하면 연 {a}, 새로 사면 연 {b}입니다. <b>{years}년 넘게 쓸 수 있다면 고치는 쪽이 이득</b>입니다.',
      'decide.replaceMsg': '수리하면 연 {a}, 새로 사면 연 {b}입니다. <b>{years}년을 못 넘긴다면 바꾸는 쪽이 낫습니다.</b>',
      'decide.breakEven': '손익분기 {years}년',
      'decide.zeroMsg': '수리비가 0원이면 연간 비용도 0원입니다. 견적을 받아 넣으면 고칠지 바꿀지 비교가 나옵니다.',
      'decide.freeHint': '이 판정이면 수리비는 0원입니다. 먼저 무상수리(또는 교환·환급)를 요구하고, 거절당했을 때만 아래 금액으로 따져 보세요.',
      'caveat.partsSooner': '고쳐서 쓰려는 기간이 부품보유기간보다 깁니다. 그 사이 같은 고장이 나면 부품이 없을 수 있습니다.',
      'caveat.noParts': '부품보유기간이 이미 끝났습니다. 수리를 받더라도 부품 재고가 없을 수 있습니다.',
      'caveat.bigShare': '수리비가 새 제품 값의 60%를 넘습니다. 고쳐도 다른 부위가 이어서 고장 날 수 있습니다.',
      'caveat.salvageHigh': '지금 파는 값이 산 값보다 큽니다. 중고 시세를 다시 확인해 보세요.',
      'foot.cite': '공정거래위원회고시 제2025-14호 「소비자분쟁해결기준」 (2025. 12. 18. 시행) 별표 Ⅱ·Ⅲ·Ⅳ, 소비자기본법 시행령 별표 1 — 2026-12-15 국가법령정보센터 확인',
    },
    en: {
      'a11y.skip': 'Skip to content',
      'hero.kicker': 'Before you pay for the repair',
      'hero.h1': 'Mend it, or replace it.',
      'hero.lede': 'A ₩420,000 repair on a washing machine that costs ₩1,200,000 new. Which is cheaper depends on how many more years you get. But first there is a question almost nobody asks: this repair may already be free.',
      'hero.examples': 'Start from an example',
      'form.title': 'What broke',
      'form.product': 'Product',
      'form.purchase': 'Date bought (receipt or delivery)',
      'form.purchaseHint': 'Leave it empty if unknown — we use manufacture month + 3 months.',
      'form.made': 'Manufactured (label on the product)',
      'form.madeHint': 'The parts period runs from manufacture, not purchase.',
      'form.price': 'Price paid (optional)',
      'form.priceHint': 'Used for the refund when parts are gone.',
      'form.warranty': 'Warranty on your card (years)',
      'form.warrantyHint': 'Empty uses the standard table. A longer manufacturer warranty wins.',
      'form.situation': 'What is happening',
      'form.part': 'What failed',
      'form.partGeneral': 'An ordinary part',
      'form.partCore': 'A core part (compressor, motor, panel, main board)',
      'form.brokenNow': 'It is broken now',
      'form.noParts': 'The service centre said there are no parts',
      'form.repSame': 'Repairs for the same fault',
      'form.repOther': 'Repairs on other parts',
      'form.seeVerdict': 'See the verdict',
      'verdict.title': 'Verdict',
      'verdict.cite': 'Sources and how it is calculated',
      'decide.title': 'Mend it, or replace it',
      'decide.note': 'The answer changes with the number of years you divide the money by. Enter the quote and the price of a new one.',
      'decide.repairCost': 'Repair quote (KRW)',
      'decide.newPrice': 'Price of a new one (KRW)',
      'decide.salvage': 'What you could sell it for (optional)',
      'decide.extraYears': 'Years you would keep it after repair',
      'decide.extraHint': 'Empty uses the years left in the parts window.',
      'letter.title': 'What to send the service centre',
      'letter.note': 'Written from the verdict, with the dates and the clause that backs it. Check the amounts and dates before you send.',
      'letter.copy': 'Copy the message',
      'letter.print': 'Print one page',
      'letter.copied': 'Copied',
      'items.title': 'My appliances',
      'items.note': 'Keep a product here and its dates stay in view, nearest first. Export to calendar (.ics), table (.csv) or backup (.json).',
      'items.save': 'Keep this product',
      'items.ics': 'To calendar',
      'items.csv': 'To table',
      'items.backup': 'Backup',
      'items.restore': 'Restore',
      'items.clear': 'Clear all',
      'items.empty': 'Nothing kept yet. Set the product and dates above, then press “Keep this product”.',
      'items.remove': 'Remove',
      'items.saved': 'Kept',
      'items.confirmClear': 'Remove every kept product?',
      'about.title': 'What this does, and what it does not',
      'foot.source': 'Basis',
      'foot.privacy': 'Privacy',
      'foot.hub': 'More tools',
      'foot.fine': 'A reference calculation. The actual repair, exchange or refund is decided by the maker, the seller, or a dispute resolution body. For a real dispute, call the Korea Consumer Agency on 1372.',
      'band.title': 'Tools that live in a drawer',
      'band.pitch': 'No accounts, no payments, and nothing you type leaves the browser.',
      'per.warranty': 'Warranty (free repair)',
      'per.core': 'Core-part cover',
      'per.parts': 'Parts held (repairable)',
      'per.battery': 'Battery',
      'per.warrantyShort': 'Warranty',
      'per.coreShort': 'Core part',
      'per.partsShort': 'Parts',
      'per.end': '',
      'per.basisPurchase': 'from purchase',
      'per.basisMade': 'from manufacture',
      'stamp.refundNoParts': 'Claim a refund',
      'stamp.exchange10': 'Exchange or refund',
      'stamp.exchangeRepeat': 'Exchange or refund',
      'stamp.exchange30': 'Exchange or free repair',
      'stamp.freeWarranty': 'Free repair',
      'stamp.freeCore': 'Free core-part repair',
      'stamp.paid': 'Paid repair',
      'stamp.none': 'Add a date',
      'sub.refundNoParts': 'There are {left} days left in the parts window and the maker says there is no part. The standard table allows the depreciated remainder of {residual} plus 10% of what you paid — {amount}.',
      'sub.exchange10': 'It is {age} days old. Within 10 days of purchase, a repair that matters gives you the right to an exchange or your money back.',
      'sub.exchange30': 'It is {age} days old. Within one month of purchase you can ask for an exchange or a free repair.',
      'sub.exchangeRepeat': '{same} repair(s) for the same fault and {other} on other parts, and it has failed again. That reads as beyond repair, which supports an exchange or a refund.',
      'sub.freeWarranty': 'The warranty runs to {date}, {left} days from today. A failure in normal use is repaired free.',
      'sub.freeCore': 'The overall warranty has ended, but the {label} is covered to {date} — {left} days left.',
      'sub.paid': 'The warranty ended on {date} and the core-part cover has passed too. This is a paid repair — work out below whether to mend or replace.',
      'warn.futurePurchase': 'The purchase date is in the future. Please check it.',
      'warn.noDate': 'No purchase date and no manufacture date. One of them is needed to count anything.',
      'warn.noManufacture': 'Without a manufacture month the parts period was counted from purchase, which runs later than reality. Add the label date if you can.',
      'warn.tableMissing': 'This product is not in the standard table. Defaults (1 year warranty, 5 years parts) were used — enter the warranty from your card.',
      'warn.similar': 'This exact name is not in the table, so the nearest product was used. If your warranty card says otherwise, enter it.',
      'warn.partsSoon': 'The parts window closes within a year. After that, the same fault may be unrepairable.',
      'date.purchase': 'Counting from (warranty)',
      'date.made': 'Manufactured (parts)',
      'date.life': 'Service life in the table',
      'date.used': 'Used so far',
      'date.usedVal': '{years} yr ({share})',
      'calc.purchaseFromMade': 'manufacture + 3 months',
      'dday.left': '{n} days left',
      'dday.today': 'today',
      'dday.over': '{n} days ago',
      'decide.empty': 'Enter the repair quote and the price of a new one.',
      'decide.repair': 'Repair',
      'decide.replace': 'Replace',
      'decide.perYear': '₩{v} a year',
      'decide.repairSub': '{cost} over {years} years',
      'decide.replaceSub': '{cost} over {years} years',
      'decide.pick': 'the better side',
      'decide.close': 'too close to call',
      'decide.closeMsg': 'The yearly gap is {diff}. Look at the parts window and the repair history too.',
      'decide.repairMsg': 'Repairing costs {a} a year; replacing costs {b} a year. <b>If you get more than {years} years out of it, repair wins.</b>',
      'decide.replaceMsg': 'Repairing costs {a} a year; replacing costs {b} a year. <b>If you cannot reach {years} more years, replace.</b>',
      'decide.breakEven': 'break-even {years} yr',
      'decide.zeroMsg': 'A repair that costs nothing costs nothing a year. Enter a quote to compare mending with replacing.',
      'decide.freeHint': 'On this verdict the repair should cost nothing. Ask for it first, and use these figures only if you are refused.',
      'caveat.partsSooner': 'You would keep it longer than the parts window. If the same fault returns, the part may be gone.',
      'caveat.noParts': 'The parts window has already closed. Even a paid repair may be impossible.',
      'caveat.bigShare': 'The repair costs more than 60% of a new one, and another part may fail next.',
      'caveat.salvageHigh': 'The resale value is above what you paid. Re-check the used price.',
      'foot.cite': 'Fair Trade Commission Notice 2025-14, Consumer Dispute Resolution Standards (in force 18 Dec 2025), Annexes II–IV; Enforcement Decree of the Framework Act on Consumers, Annex 1 — checked at the National Law Information Centre on 2026-12-15',
    },
  };

  function t(key, vars) {
    let s = (T[lang] && T[lang][key]) || (T.ko[key] || key);
    if (vars) {
      Object.keys(vars).forEach((k) => { s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]); });
    }
    return s;
  }

  const money = (n) => (lang === 'ko' ? Number(n).toLocaleString('ko-KR') + '원' : '₩' + Number(n).toLocaleString('en-US'));
  const num = (n) => Number(n).toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US');

  const MON = { ko: null, en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
  function fdate(iso) {
    if (!iso) return '—';
    const d = C.parseISO(iso);
    if (!d) return iso;
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
    if (lang === 'ko') return y + '. ' + m + '. ' + day + '.';
    return day + ' ' + MON.en[m - 1] + ' ' + y;
  }
  function ddayText(left) {
    if (left === null || left === undefined) return '';
    if (left === 0) return t('dday.today');
    return left > 0 ? t('dday.left', { n: num(left) }) : t('dday.over', { n: num(-left) });
  }
  function pname(p) { return lang === 'ko' ? p.ko : p.en; }

  /* ── 저장 ────────────────────────────────────────────── */
  function load() {
    try {
      const raw = localStorage.getItem(STORE);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.items)) items = data.items;
      if (data && (data.lang === 'ko' || data.lang === 'en')) lang = data.lang;
      if (data && data.form) { applyForm(data.form); return true; }
    } catch (e) { /* 저장된 값이 깨졌으면 빈 상태로 시작한다 */ }
    return false;
  }
  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({ v: 1, lang, items, form: readForm() }));
    } catch (e) { /* 사생활 보호 모드 등 저장이 막힌 경우 */ }
  }

  /* ── 폼 ──────────────────────────────────────────────── */
  function fillProducts() {
    const sel = $('#product');
    const keep = sel.value;
    sel.innerHTML = '';
    D.GROUPS.forEach((g) => {
      const og = document.createElement('optgroup');
      og.label = lang === 'ko' ? g.ko : g.en;
      D.PRODUCTS.filter((p) => p.group === g.id).forEach((p) => {
        const o = document.createElement('option');
        o.value = p.id;
        o.textContent = pname(p);
        og.appendChild(o);
      });
      sel.appendChild(og);
    });
    if (keep) sel.value = keep;
  }

  function readForm() {
    return {
      productId: $('#product').value || 'other',
      purchaseISO: $('#purchase').value || null,
      madeYear: $('#madeYear').value || null,
      madeMonth: $('#madeMonth').value || null,
      price: $('#price').value || null,
      warrantyOverrideYears: $('#wOverride').value || null,
      issuePart: $('#issuePart').value,
      brokenNow: $('#brokenNow').checked,
      noParts: $('#noParts').checked,
      history: { sameDefectRepairs: $('#repSame').value || 0, otherPartRepairs: $('#repOther').value || 0 },
      repairCost: $('#repairCost').value || 0,
      newPrice: $('#newPrice').value || 0,
      salvage: $('#salvage').value || 0,
      extraYears: $('#extraYears').value || 0,
    };
  }

  function applyForm(f) {
    if (!f) return;
    if (f.productId) $('#product').value = f.productId;
    $('#purchase').value = f.purchaseISO || '';
    $('#madeYear').value = f.madeYear || '';
    $('#madeMonth').value = f.madeMonth || '';
    $('#price').value = f.price || '';
    $('#wOverride').value = f.warrantyOverrideYears || '';
    if (f.issuePart) $('#issuePart').value = f.issuePart;
    $('#brokenNow').checked = !!f.brokenNow;
    $('#noParts').checked = !!f.noParts;
    $('#repSame').value = (f.history && f.history.sameDefectRepairs) || 0;
    $('#repOther').value = (f.history && f.history.otherPartRepairs) || 0;
    $('#repairCost').value = f.repairCost || '';
    $('#newPrice').value = f.newPrice || '';
    $('#salvage').value = f.salvage || '';
    $('#extraYears').value = f.extraYears || '';
  }

  /* ── 판정 ────────────────────────────────────────────── */
  const STAMP_CLASS = {
    freeWarranty: 'stamp--ok', freeCore: 'stamp--ok',
    paid: 'stamp--check', exchange10: '', exchange30: '', exchangeRepeat: '', refundNoParts: '',
  };

  function render() {
    const form = readForm();
    const a = C.assess(form, D.byId);
    const d = a.primary ? C.decide(form, a) : { ready: false, caveats: [] };
    renderProductsNote(a);
    renderStamp(a);
    renderPeriods(a);
    renderDates(a);
    renderWarnings(a);
    renderCite(a);
    renderDecide(a, d, form);
    renderLetter(a, d, form);
    renderItems();
    save();
    return { a, d, form };
  }

  function renderProductsNote(a) {
    const p = a.product;
    const sel = $('#product');
    sel.title = p.other ? t('warn.tableMissing') : (lang === 'ko' ? p.ko : p.en);
  }

  function renderStamp(a) {
    const box = $('#stamp');
    const sub = $('#stampSub');
    box.className = 'stamp ' + (STAMP_CLASS[a.primary] || '');
    if (!a.primary) {
      box.textContent = t('stamp.none');
      sub.textContent = t('warn.noDate');
      return;
    }
    box.textContent = t('stamp.' + a.primary);
    const vars = {
      left: a.periods.parts && a.periods.parts.left !== null ? num(a.periods.parts.left) : '0',
      residual: a.claims[0] && a.claims[0].residual ? money(a.claims[0].residual) : '',
      amount: a.claims[0] && a.claims[0].amount ? money(a.claims[0].amount) : '',
      age: num(a.flags.ageDays || 0),
      same: num(a.flags.sameRepairs || 0),
      other: num(a.flags.otherRepairs || 0),
      date: fdate(a.periods.warranty.end),
      label: a.periods.core ? (lang === 'ko' ? a.periods.core.label : a.periods.core.labelEn) : '',
    };
    if (a.primary === 'freeCore') vars.date = fdate(a.periods.core.end);
    if (a.primary === 'freeCore') vars.left = num(Math.max(0, a.periods.core.left));
    if (a.primary === 'freeWarranty') vars.left = num(Math.max(0, a.periods.warranty.left));
    sub.innerHTML = t('sub.' + a.primary, vars);
  }

  function renderPeriods(a) {
    const ul = $('#periods');
    ul.innerHTML = '';
    if (!a.periods.warranty) return;
    const rows = [];
    const purchase = a.periods.purchase;
    rows.push({
      key: 'warranty', name: t('per.warranty'), start: purchase, end: a.periods.warranty.end,
      left: a.periods.warranty.left, basis: t('per.basisPurchase'),
      extra: a.periods.warranty.overridden ? (lang === 'ko' ? '보증서 기준' : 'from your card') : null,
    });
    if (a.periods.core) {
      rows.push({
        key: 'core', name: t('per.core') + ' · ' + (lang === 'ko' ? a.periods.core.label : a.periods.core.labelEn),
        start: purchase, end: a.periods.core.end, left: a.periods.core.left, basis: t('per.basisPurchase'),
        extra: a.periods.core.timer ? (lang === 'ko' ? '타이머 ' + num(a.periods.core.timer) + '시간 초과 시 만료' : 'ends after ' + num(a.periods.core.timer) + ' hours on the timer') : null,
      });
    }
    if (a.periods.battery) {
      rows.push({ key: 'battery', name: t('per.battery'), start: purchase, end: a.periods.battery.end, left: a.periods.battery.left, basis: t('per.basisPurchase'), extra: null });
    }
    rows.push({
      key: 'parts', name: t('per.parts'), start: a.periods.parts.start, end: a.periods.parts.end,
      left: a.periods.parts.left, basis: t('per.basisMade'), extra: null,
    });

    rows.forEach((r) => {
      const li = document.createElement('li');
      const total = C.diffDays(r.start, r.end) || 1;
      const used = Math.max(0, Math.min(total, C.diffDays(r.start, a.todayISO) || 0));
      const ratio = Math.max(0, Math.min(1, used / total));
      let cls = 'per';
      if (r.left !== null && r.left < 0) cls += ' is-over';
      else if (r.left !== null && r.left <= 90) cls += ' is-soon';
      else cls += ' is-on';
      li.className = cls;
      li.innerHTML =
        '<span class="per__name">' + r.name + '</span>' +
        '<span class="per__val">' + fdate(r.end) + '</span>' +
        '<span class="per__bar"><span class="per__fill" style="width:' + (ratio * 100).toFixed(1) + '%"></span></span>' +
        '<span class="per__dday">' + (r.left === null ? '' : '<b>' + ddayText(r.left) + '</b>') +
        ' · ' + r.basis + (r.extra ? ' · ' + r.extra : '') + '</span>';
      ul.appendChild(li);
    });
  }

  function renderDates(a) {
    const box = $('#dates');
    box.innerHTML = '';
    if (!a.periods.purchase) return;
    const cells = [];
    cells.push({
      k: t('date.purchase'), v: fdate(a.periods.purchase),
      n: a.periods.purchaseBasis === 'manufacture+3m' ? t('calc.purchaseFromMade') : '',
    });
    if (a.periods.manufacture) {
      cells.push({ k: t('date.made'), v: fdate(a.periods.manufacture), n: (lang === 'ko' ? '연·월만 있으면 그 달 말일' : 'month end when only year and month are printed') });
    }
    cells.push({
      k: t('date.life'), v: (lang === 'ko' ? a.periods.life.years + '년' : a.periods.life.years + ' yr'),
      n: (lang === 'ko' ? '감가상각·환급 계산의 기준' : 'basis for depreciation and refunds'),
    });
    cells.push({
      k: t('date.used'), v: num(Math.round(a.age.years * 10) / 10) + (lang === 'ko' ? '년' : ' yr'),
      n: a.age.lifeShare !== null ? (lang === 'ko' ? '내용연수의 ' + Math.round(a.age.lifeShare * 100) + '%' : Math.round(a.age.lifeShare * 100) + '% of the service life') : '',
    });
    cells.forEach((c) => {
      const div = document.createElement('div');
      div.className = 'date';
      div.innerHTML = '<div class="date__k">' + c.k + '</div><div class="date__v">' + c.v + '</div>' + (c.n ? '<div class="date__n">' + c.n + '</div>' : '');
      box.appendChild(div);
    });
  }

  function renderWarnings(a) {
    const ul = $('#warnings');
    ul.innerHTML = '';
    (a.warnings || []).forEach((w) => {
      const li = document.createElement('li');
      li.textContent = t(w);
      ul.appendChild(li);
    });
  }

  function renderCite(a) {
    const box = $('#citeBody');
    if (!a.periods.warranty) {
      box.innerHTML = '<p><b>' + t('per.warranty') + '</b> — ' + t('foot.cite') + '</p>';
      return;
    }
    const lines = [];
    const citeText = {
      b3: lang === 'ko'
        ? '<b>[별표 Ⅲ] 품목별 품질보증기간 및 부품보유기간</b> — ' + pname(a.product) + ': 품질보증 ' + a.periods.warranty.years + '년, 부품보유 제조일부터 ' + a.periods.parts.years + '년' + (a.periods.core ? '. 핵심부품(' + a.periods.core.label + ') 무상수리 ' + a.periods.core.years + '년' : '') + '.'
        : '<b>Annex III — warranty and parts periods</b>: ' + pname(a.product) + ' — warranty ' + a.periods.warranty.years + ' yr, parts held ' + a.periods.parts.years + ' yr from manufacture' + (a.periods.core ? '; core part (' + a.periods.core.labelEn + ') covered ' + a.periods.core.years + ' yr' : '') + '.',
      b4: lang === 'ko'
        ? '<b>[별표 Ⅳ] 내용연수</b> — 2016. 10. 26. 이후 제조·수입분은 내용연수를 부품보유기간과 같게 봅니다.'
        : '<b>Annex IV — service life</b>: for units made or imported after 26 Oct 2016 the service life equals the parts period.',
      b2: lang === 'ko'
        ? '<b>[별표 Ⅱ] 전자제품</b> — 구입 후 10일 안에 중요한 수리가 필요하면 교환·환급, 1개월 안이면 교환·무상수리. 같은 고장을 두 번 고친 뒤 또 고장 나면(세 번째) 수리 불가능으로 보아 교환·환급을 요구할 수 있습니다.'
        : '<b>Annex II — electronic products</b>: within 10 days of purchase, a repair that matters means exchange or refund; within a month, exchange or free repair. After the same fault has been repaired twice and fails again, it counts as unrepairable and an exchange or refund can be asked for.',
      decree: lang === 'ko'
        ? '<b>소비자기본법 시행령 [별표 1]</b> — 보증서에 적힌 기간이 기준보다 짧거나 없으면 품목별 기준을 씁니다. 산 날을 모르면 제조일부터 3개월이 지난 날부터 보증기간을 셉니다.'
        : '<b>Enforcement Decree, Annex 1</b>: where the card is shorter than the standard or missing, the standard applies. If the purchase date is unknown, the warranty is counted from three months after manufacture.',
    };
    const used = {};
    (a.claims || []).forEach((c) => (c.cite || []).forEach((k) => { used[k] = 1; }));
    ['decree', 'b3', 'b4', 'b2'].forEach((k) => { if (used[k]) lines.push(citeText[k]); });
    const formula = lang === 'ko'
      ? '<ul><li>품질보증 종료일 = 기산일 + 보증기간</li><li>핵심부품 종료일 = 산 날 + 핵심부품 기간</li><li>부품보유 종료일 = 제조일 + 부품보유기간 (연·월만 있으면 그 달 말일)</li><li>부품 없음 환급 = 산 값 × (1 − 사용 개월 ÷ 내용연수 개월) + 산 값의 10% (산 값을 넘지 않음)</li></ul>'
      : '<ul><li>warranty end = start date + warranty</li><li>core-part end = purchase + core period</li><li>parts end = manufacture date + parts period (month end when only year and month)</li><li>refund for missing parts = price × (1 − months used ÷ months of service life) + 10% of price, capped at the price</li></ul>';
    box.innerHTML = lines.map((l) => '<p>' + l + '</p>').join('') + formula +
      '<p><code>' + t('foot.cite') + '</code></p>';
  }

  /* ── 결정 ────────────────────────────────────────────── */
  function renderDecide(a, d, form) {
    const box = $('#decideBox');
    if (!$('#extraYears').value && d.suggestExtra) $('#extraYears').placeholder = String(d.suggestExtra);

    if (!d.ready) {
      box.innerHTML = '<p class="note">' + t('decide.empty') + '</p>';
      return;
    }
    const max = Math.max(d.repairPerYear, d.replacePerYear, 1);
    const rp = d.better === 'repair';
    const bar = (label, value, sub, pick) =>
      '<div class="bar' + (pick ? ' bar--pick' : '') + '">' +
        '<div class="bar__head"><span>' + label + (pick ? ' · ' + t('decide.pick') : '') + '</span><b>' + t('decide.perYear', { v: num(value) }) + '</b></div>' +
        '<div class="bar__track"><div class="bar__fill" style="width:' + Math.max(2, (value / max) * 100).toFixed(1) + '%"></div></div>' +
        '<div class="bar__sub">' + sub + '</div>' +
      '</div>';

    const repairPick = d.better === 'repair';
    const replacePick = d.better === 'replace';
    const freeHint = /^(free|refund|exchange)/.test(a.primary || '');
    let msg;
    if (d.repairCost === 0) msg = t('decide.zeroMsg');
    else if (d.better === 'close') msg = t('decide.closeMsg', { diff: money(d.diffPerYear) });
    else if (d.better === 'repair') msg = t('decide.repairMsg', { a: money(d.repairPerYear), b: money(d.replacePerYear), years: d.breakEvenYears });
    else msg = t('decide.replaceMsg', { a: money(d.repairPerYear), b: money(d.replacePerYear), years: d.breakEvenYears });

    box.innerHTML =
      (freeHint ? '<p class="callout">' + t('decide.freeHint') + '</p>' : '') +
      '<div class="bars">' +
        bar(t('decide.repair'), d.repairPerYear, t('decide.repairSub', { cost: money(d.repairCost), years: num(d.extraYears) }), repairPick) +
        bar(t('decide.replace'), d.replacePerYear, t('decide.replaceSub', { cost: money(Math.max(0, d.newPrice - d.salvage)), years: num(d.newLife) }), replacePick) +
      '</div>' +
      '<div class="callout">' + msg + '</div>' +
      (d.repairCost > 0 && d.better !== 'close' && d.breakEvenYears > 0 ? '<div class="bar__sub">' + t('decide.breakEven', { years: num(d.breakEvenYears) }) + '</div>' : '') +
      (d.caveats.length ? '<ul class="caveats">' + d.caveats.map((c) => '<li>' + t(c) + '</li>').join('') + '</ul>' : '');
  }

  /* ── 문안 ────────────────────────────────────────────── */
  function letterText(a, d, form) {
    if (!a.primary) return t('warn.noDate');
    const p = pname(a.product);
    const coreLabel = a.periods.core ? (lang === 'ko' ? a.periods.core.label : a.periods.core.labelEn) : '';
    if (lang === 'en') {
      const ask = {
        refundNoParts: 'As the parts window has not closed, the standard allows a refund of the depreciated remainder plus 10% of the price — about ' + money(a.claims[0].amount) + '.',
        exchange10: 'I ask for an exchange or a refund of the price, as the failure needs a substantial repair within 10 days of purchase.',
        exchange30: 'I ask for an exchange or a free repair, as the failure comes within one month of purchase.',
        exchangeRepeat: 'As the same fault has been repaired twice and has failed again, it counts as unrepairable. I ask for an exchange or a refund.',
        freeWarranty: 'The warranty runs to ' + fdate(a.periods.warranty.end) + '. I ask for a free repair.',
        freeCore: 'The ' + coreLabel + ' is covered to ' + fdate(a.periods.core.end) + '. I ask for a free repair of that part.',
        paid: 'The warranty has ended, so I would like a written quote before any work starts.',
      }[a.primary];
      return [
        'Hello,',
        '',
        'About my ' + p + ' (bought ' + fdate(a.periods.purchase) + '):',
        ask,
        '',
        'Basis: Fair Trade Commission Notice 2025-14, Consumer Dispute Resolution Standards, Annex III (warranty and parts periods)' + (a.periods.core ? ' and the core-part period for the ' + coreLabel : '') + '.',
        'Warranty ends ' + fdate(a.periods.warranty.end) + '; parts are held until ' + fdate(a.periods.parts.end) + '.',
        '',
        'Please confirm in writing what you will do and when.',
        '',
        'Thank you.',
        '',
        '[your name] · [phone]',
      ].join('\n');
    }
    const ask = {
      refundNoParts: '부품보유기간이 남아 있는데 부품이 없다고 하셨습니다. 소비자분쟁해결기준에 따라 감가상각한 잔여금에 구입가의 10%를 더한 ' + money(a.claims[0].amount) + '의 환급을 요청드립니다.',
      exchange10: '구입한 지 10일이 지나지 않았고 중요한 수리가 필요한 상태입니다. 교환 또는 구입가 환급을 요청드립니다.',
      exchange30: '구입한 지 1개월이 지나지 않았습니다. 교환 또는 무상수리를 요청드립니다.',
      exchangeRepeat: '같은 고장으로 두 차례 수리를 받았고 다시 같은 증상이 생겼습니다. 수리가 불가능한 것으로 보아 교환 또는 구입가 환급을 요청드립니다.',
      freeWarranty: '품질보증기간이 ' + fdate(a.periods.warranty.end) + '까지입니다. 무상수리를 요청드립니다.',
      freeCore: coreLabel + '의 무상수리 기간이 ' + fdate(a.periods.core.end) + '까지 남아 있습니다. 해당 부품의 무상수리를 요청드립니다.',
      paid: '보증기간이 지난 것은 확인했습니다. 수리를 시작하기 전에 항목별 견적과 교체 부품명을 서면으로 받고 싶습니다.',
    }[a.primary];
    return [
      '안녕하세요.',
      '',
      p + '(구입일 ' + fdate(a.periods.purchase) + ') 관련해서 연락드립니다.',
      ask,
      '',
      '근거: 공정거래위원회고시 제2025-14호 「소비자분쟁해결기준」 별표 Ⅲ(품목별 품질보증기간 및 부품보유기간)' + (a.periods.core ? ', 핵심부품(' + coreLabel + ') 무상수리 기준' : '') + '.',
      '품질보증 종료일 ' + fdate(a.periods.warranty.end) + ', 부품보유 종료일 ' + fdate(a.periods.parts.end),
      '',
      '어떻게 처리해 주실 수 있는지, 언제까지 가능한지 서면으로 회신 부탁드립니다.',
      '',
      '감사합니다.',
      '',
      '[이름] · [연락처]',
    ].join('\n');
  }

  function renderLetter(a, d, form) {
    $('#letter').textContent = letterText(a, d, form);
  }

  /* ── 내 물건 ─────────────────────────────────────────── */
  function itemDates(it) {
    const a = C.assess({
      productId: it.productId, purchaseISO: it.purchaseISO, madeYear: it.madeYear, madeMonth: it.madeMonth,
      price: it.price, warrantyOverrideYears: it.warrantyOverrideYears, issuePart: 'general',
      brokenNow: false, noParts: false, history: {},
    }, D.byId);
    const out = [];
    if (a.periods.warranty && a.periods.warranty.end) out.push({ key: 'per.warranty', date: a.periods.warranty.end, left: a.periods.warranty.left });
    if (a.periods.core && a.periods.core.end) out.push({ key: 'per.core', date: a.periods.core.end, left: a.periods.core.left });
    if (a.periods.parts && a.periods.parts.end) out.push({ key: 'per.parts', date: a.periods.parts.end, left: a.periods.parts.left });
    out.sort((x, y) => (x.date < y.date ? -1 : 1));
    return out;
  }

  function renderItems() {
    const ul = $('#items');
    ul.innerHTML = '';
    if (!items.length) {
      ul.innerHTML = '<li class="empty">' + t('items.empty') + '</li>';
      return;
    }
    const withDates = items.map((it) => {
      const ds = itemDates(it);
      const next = ds.find((x) => x.left !== null && x.left >= 0) || ds[ds.length - 1];
      return { it, ds, next };
    }).sort((x, y) => (x.next && y.next ? x.next.left - y.next.left : 0));

    withDates.forEach(({ it, next }) => {
      const p = D.byId[it.productId] || D.byId.other;
      const li = document.createElement('li');
      li.className = 'item';
      const cls = next && next.left !== null && next.left >= 0 ? (next.left <= 60 ? 'dday dday--soon' : 'dday') : 'dday dday--over';
      li.innerHTML =
        '<div><div class="item__t">' + pname(p) + '</div>' +
        '<div class="item__m">' + (lang === 'ko' ? '산 날 ' : 'bought ') + fdate(it.purchaseISO || it.madeYear) + '</div></div>' +
        '<div class="item__side">' +
          (next ? '<span class="' + cls + '">' + t(next.key.replace('per.', 'per.') .replace('per.warranty', 'per.warrantyShort').replace('per.core', 'per.coreShort').replace('per.parts', 'per.partsShort')) + ' · ' + ddayText(next.left) + '</span>' : '') +
          '<button type="button" class="item__del" data-del="' + it.id + '" aria-label="' + t('items.remove') + '">×</button>' +
        '</div>';
      ul.appendChild(li);
    });
  }

  function saveItem() {
    const f = readForm();
    if (!f.purchaseISO && !f.madeYear) {
      $('#purchase').focus();
      return;
    }
    items.push({
      id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      productId: f.productId, purchaseISO: f.purchaseISO, madeYear: f.madeYear, madeMonth: f.madeMonth,
      price: f.price, warrantyOverrideYears: f.warrantyOverrideYears, added: new Date().toISOString().slice(0, 10),
    });
    renderItems();
    save();
  }

  /* ── 내보내기 ────────────────────────────────────────── */
  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function exportIcs() {
    const events = [];
    items.forEach((it) => {
      const p = D.byId[it.productId] || D.byId.other;
      itemDates(it).forEach((d) => {
        if (d.left === null || d.left < 0) return;
        events.push({
          uid: it.id + '-' + d.key, date: d.date,
          summary: pname(p) + ' — ' + t(d.key) + ' ' + fdate(d.date),
          description: (lang === 'ko' ? 'Mend에서 담은 제품의 만기일' : 'A date kept in Mend'),
        });
      });
    });
    if (!events.length) return;
    download('mend-' + (lang === 'ko' ? '만기일' : 'dates') + '.ics', C.ics(events, {}), 'text/calendar;charset=utf-8');
  }

  function exportCsv() {
    if (!items.length) return;
    const head = ['품목', '구입일', '제조년월', '품질보증 종료', '핵심부품 종료', '부품보유 종료', '산 값'];
    const rows = [head].concat(items.map((it) => {
      const p = D.byId[it.productId] || D.byId.other;
      const a = C.assess({ productId: it.productId, purchaseISO: it.purchaseISO, madeYear: it.madeYear, madeMonth: it.madeMonth, warrantyOverrideYears: it.warrantyOverrideYears, history: {} }, D.byId);
      return [
        p.ko, it.purchaseISO || '', (it.madeYear || '') + (it.madeMonth ? '-' + String(it.madeMonth).padStart(2, '0') : ''),
        a.periods.warranty ? a.periods.warranty.end : '', a.periods.core ? a.periods.core.end : '',
        a.periods.parts ? a.periods.parts.end : '', it.price || '',
      ];
    }));
    download('mend-' + (lang === 'ko' ? '제품' : 'products') + '.csv', C.csv(rows), 'text/csv;charset=utf-8');
  }

  function exportJson() {
    download('mend-backup.json', JSON.stringify({ v: 1, items }, null, 2), 'application/json');
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || !Array.isArray(data.items)) return;
        const merged = items.slice();
        data.items.forEach((it) => {
          if (!it || !it.productId) return;
          if (!merged.some((m) => m.id === it.id)) merged.push(it);
        });
        items = merged;
        renderItems(); save();
      } catch (e) { /* 백업 파일이 아니면 아무것도 바꾸지 않는다 */ }
    };
    reader.readAsText(file);
  }

  /* ── 인쇄 한 장 ──────────────────────────────────────── */
  function renderPrint(a, d, form) {
    const sheet = $('#printSheet');
    const p = pname(a.product);
    if (!a.periods.warranty) {
      sheet.innerHTML = '<h1>Mend</h1><div class="ps-stamp">' + t('stamp.none') + '</div><p>' + t('warn.noDate') + '</p>';
      return;
    }
    const rows = [];
    const push = (k, v) => rows.push('<tr><th>' + k + '</th><td>' + v + '</td></tr>');
    push(lang === 'ko' ? '품목' : 'Product', p);
    push(lang === 'ko' ? '산 날' : 'Bought', fdate(a.periods.purchase));
    if (a.periods.manufacture) push(lang === 'ko' ? '제조일' : 'Manufactured', fdate(a.periods.manufacture));
    push(lang === 'ko' ? '품질보증 종료' : 'Warranty ends', fdate(a.periods.warranty.end) + ' (' + ddayText(a.periods.warranty.left) + ')');
    if (a.periods.core) push(lang === 'ko' ? '핵심부품 종료' : 'Core part ends', fdate(a.periods.core.end) + ' (' + ddayText(a.periods.core.left) + ')');
    push(lang === 'ko' ? '부품보유 종료' : 'Parts end', fdate(a.periods.parts.end) + ' (' + ddayText(a.periods.parts.left) + ')');
    if (d.ready) {
      push(lang === 'ko' ? '수리 / 교체 연간 비용' : 'Repair / replace per year', t('decide.perYear', { v: num(d.repairPerYear) }) + ' / ' + t('decide.perYear', { v: num(d.replacePerYear) }));
      push(lang === 'ko' ? '손익분기' : 'Break-even', (lang === 'ko' ? d.breakEvenYears + '년' : d.breakEvenYears + ' yr'));
    }
    sheet.innerHTML =
      '<h1>Mend — ' + t('hero.h1') + '</h1>' +
      '<div class="ps-stamp">' + t('stamp.' + (a.primary || 'none')) + '</div>' +
      '<p>' + (a.primary ? t('sub.' + a.primary, {
        left: a.periods.parts && a.periods.parts.left !== null ? num(a.periods.parts.left) : '0',
        residual: a.claims[0] && a.claims[0].residual ? money(a.claims[0].residual) : '',
        amount: a.claims[0] && a.claims[0].amount ? money(a.claims[0].amount) : '',
        age: num(a.flags.ageDays || 0), same: num(a.flags.sameRepairs || 0), other: num(a.flags.otherRepairs || 0),
        date: a.primary === 'freeCore' ? fdate(a.periods.core.end) : fdate(a.periods.warranty.end),
        label: a.periods.core ? a.periods.core.label : '',
      }) : t('warn.noDate')) + '</p>' +
      '<h2>' + (lang === 'ko' ? '기간' : 'Dates') + '</h2><table>' + rows.join('') + '</table>' +
      '<h2>' + t('letter.title') + '</h2><pre>' + letterText(a, d, form) + '</pre>' +
      '<p class="ps-fine">' + t('foot.fine') + '<br>' + t('foot.cite') + '</p>';
  }

  /* ── 설명 ────────────────────────────────────────────── */
  function renderAbout() {
    const ko = [
      '<p><b>무상수리 기간은 하나가 아닙니다.</b> 제품 전체 보증(보통 1년), 핵심부품만 따로 보는 기간(컴프레서 4년·모터 3년·패널 2년 등), 그리고 부품보유기간(제조일부터 9년·7년·5년)이 각각 다릅니다. 보증이 끝났다는 말만 듣고 돈을 내면, 아직 무상인 부품을 유상으로 고치는 셈이 됩니다.</p>',
      '<p><b>부품보유기간은 구입일이 아니라 제조일부터</b> 셉니다. 오래 진열된 재고품은 사는 순간 이미 몇 달이 지나 있을 수 있습니다.</p>',
      '<p><b>이 앱이 하지 않는 일</b></p>',
      '<ul><li>제조사·판매자의 의무를 확정하지 않습니다. 고시는 합의·권고의 기준이고, 실제 처리는 사업자 판단과 분쟁조정 결과에 따릅니다.</li><li>고장 원인을 판단하지 않습니다. 사용 과실·천재지변은 보증기간 안이어도 유상입니다.</li><li>제조사가 고시보다 긴 보증을 주는 경우(예: 인버터 컴프레서 10년)는 보증서 기간을 직접 넣어 주세요.</li><li>부품 재고는 알 수 없습니다. “부품이 없다”는 말을 들었을 때의 기준만 계산합니다.</li></ul>',
      '<p><b>입력한 값은 어디로도 가지 않습니다.</b> 서버도 계정도 없고, 담아 둔 제품은 이 브라우저의 저장소에만 남습니다. 백업 파일을 직접 내려받아 보관하세요.</p>',
    ];
    const en = [
      '<p><b>The cover is not one period.</b> There is the warranty on the whole product (usually a year), a longer period for a few core parts (compressor 4 years, motor 3 years, panel 2 years), and the period the maker must keep repair parts (9, 7 or 5 years from manufacture). Told only that “the warranty has ended”, people pay for a part that is still covered.</p>',
      '<p><b>The parts period runs from manufacture, not purchase.</b> A unit that sat in a warehouse is already months into it when you buy it.</p>',
      '<p><b>What this does not do</b></p>',
      '<ul><li>It does not decide what a maker or seller must do. The standard is a basis for agreement and recommendation; the outcome depends on them or on a dispute body.</li><li>It does not judge the cause. Misuse, fire or flood is chargeable even inside the warranty.</li><li>Where a maker offers longer cover than the standard (an inverter compressor for 10 years, say), enter the period from your card.</li><li>It cannot know parts stock. It only calculates the position when you are told there is no part.</li></ul>',
      '<p><b>Nothing you type leaves this page.</b> No server, no account; kept products live in this browser only. Download the backup file and keep it.</p>',
    ];
    $('#aboutBody').innerHTML = (lang === 'ko' ? ko : en).join('');
  }

  /* ── 언어 ────────────────────────────────────────────── */
  function applyLang(next) {
    lang = next;
    document.documentElement.lang = lang;
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    $$('.lang__btn').forEach((b) => b.classList.toggle('is-on', b.getAttribute('data-lang') === lang));
    fillProducts();
    renderAbout();
    const sel = $('#product');
    if (sel && sel.options.length) sel.selectedIndex = sel.selectedIndex;
    render();
  }

  /* ── 예시 ────────────────────────────────────────────── */
  function loadExample(key) {
    const ex = EX[key];
    if (!ex) return;
    applyForm(ex);
    render();
    document.getElementById('verdict').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ── 시작 ────────────────────────────────────────────── */
  function boot() {
    fillProducts();
    const restored = load();
    if (!restored && EX.washer) applyForm(EX.washer);
    applyLang(lang);

    ['#product', '#purchase', '#madeYear', '#madeMonth', '#price', '#wOverride', '#issuePart',
      '#repSame', '#repOther', '#repairCost', '#newPrice', '#salvage', '#extraYears'].forEach((s) => {
      const el = $(s);
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });
    ['#brokenNow', '#noParts'].forEach((s) => $(s).addEventListener('change', render));

    $$('[data-example]').forEach((b) => b.addEventListener('click', () => loadExample(b.getAttribute('data-example'))));
    $$('.lang__btn').forEach((b) => b.addEventListener('click', () => applyLang(b.getAttribute('data-lang'))));

    $('#saveBtn').addEventListener('click', saveItem);
    $('.items').addEventListener('click', (e) => {
      const id = e.target && e.target.getAttribute && e.target.getAttribute('data-del');
      if (!id) return;
      items = items.filter((it) => it.id !== id);
      renderItems(); save();
    });
    $('#icsBtn').addEventListener('click', exportIcs);
    $('#csvBtn').addEventListener('click', exportCsv);
    $('#jsonBtn').addEventListener('click', exportJson);
    $('#jsonLoad').addEventListener('change', (e) => { if (e.target.files && e.target.files[0]) importJson(e.target.files[0]); });
    $('#clearBtn').addEventListener('click', () => {
      if (!items.length) return;
      if (window.confirm(t('items.confirmClear'))) { items = []; renderItems(); save(); }
    });
    $('#copyLetter').addEventListener('click', async () => {
      const text = $('#letter').textContent;
      try {
        await navigator.clipboard.writeText(text);
      } catch (e) {
        const r = document.createRange();
        r.selectNodeContents($('#letter'));
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(r);
        try { document.execCommand('copy'); } catch (e2) { /* 복사가 막혀 있으면 선택만 남긴다 */ }
      }
      const btn = $('#copyLetter');
      const old = btn.textContent;
      btn.textContent = t('letter.copied');
      setTimeout(() => { btn.textContent = old; }, 1600);
    });
    $('#printBtn').addEventListener('click', () => {
      const st = readForm();
      const a = C.assess(st, D.byId);
      const d = a.primary ? C.decide(st, a) : { ready: false, caveats: [] };
      renderPrint(a, d, st);
      window.print();
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    }

    $('#footCite').textContent = t('foot.cite');
  }

  // 인쇄 한 장은 버튼과 바깥 호출이 같은 함수를 쓴다.
  window.MendApp = {
    renderPrint: function () {
      const f = readForm();
      const a = C.assess(f, D.byId);
      const d = a.primary ? C.decide(f, a) : { ready: false, caveats: [] };
      renderPrint(a, d, f);
      return true;
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
