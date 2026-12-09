/* ------------------------------------------------------------------
   Settle — 2026년 귀속 근로소득 연말정산 계산 엔진
   
   화면(index.html)과 테스트(tools/test_settle.py)가 이 파일 하나를 같이 씁니다.
   값은 모두 원 단위이고, 반올림은 원 단위에서 합니다.
   근거: 소득세법 제47조·제50조·제51조의3·제52조·제55조·제59조·제59조의2·제59조의4,
        조세특례제한법 제58조·제76조·제92조·제95조의2·제126조의2 (2026-12-10 열람).
   ------------------------------------------------------------------ */
(function (global) {
  'use strict';

  var R = {
    personal: 1500000,        // 기본공제 1명당
    senior: 1000000,          // 70세 이상 추가공제
    disabled: 2000000,        // 장애인 추가공제
    female: 500000,           // 부녀자 추가공제
    single: 1000000,          // 한부모 추가공제
    laborCap: 20000000,       // 근로소득공제 한도
    cardThreshold: 0.25,      // 신용카드 등 최저사용금액
    medicalThreshold: 0.03,   // 의료비 문턱
    medicalGeneralCap: 7000000,
    eduCap: { preschool: 3000000, school: 3000000, college: 9000000 },
    pensionCap: 9000000,      // 연금저축 + IRP
    insuranceCap: 1000000,    // 보장성 보험료
    rentCap: 10000000,
    cheongyakCap: 3000000,
    jeonchaCap: 4000000,
    donationCap: 10000000,    // 기부금 15% / 30% 갈림
    hometownCap: 20000000,
    hometownFree: 100000,
    hometownMid: 200000,
    standardCredit: 130000,
    localRate: 0.1,
    // 2026년 근로자 부담 보험료율 (자동 추정용, 월정액 가정)
    rate: { np: 0.0475, health: 0.03595, ltc: 0.1314, emp: 0.009 }
  };

  // 기본세율: [상한, 세율, 누진공제]
  var BRACKETS = [
    [14000000, 0.06, 0],
    [50000000, 0.15, 1260000],
    [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000],
    [300000000, 0.38, 19940000],
    [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000],
    [Infinity, 0.45, 65940000]
  ];

  var num = function (v) {
    var n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(/[^0-9.\-]/g, ''));
    return isFinite(n) && n > 0 ? n : 0;
  };

  /* ── 근로소득공제 (소득세법 제47조) ─────────────────────────── */
  function laborDeduction(gross) {
    gross = num(gross);
    var d;
    if (gross <= 5000000) d = gross * 0.70;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.40;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.floor(Math.min(d, R.laborCap));
  }

  /* ── 산출세액 (소득세법 제55조) ─────────────────────────────── */
  function calcTax(taxBase) {
    taxBase = num(taxBase);
    if (!taxBase) return 0;
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxBase <= BRACKETS[i][0]) {
        return Math.floor(taxBase * BRACKETS[i][1] - BRACKETS[i][2]);
      }
    }
    return 0;
  }

  /* ── 근로소득세액공제 한도 (소득세법 제59조) ────────────────── */
  function laborCreditLimit(gross) {
    gross = num(gross);
    if (gross <= 33000000) return 740000;
    if (gross <= 70000000) return Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    if (gross <= 120000000) return Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    return Math.max(200000, 500000 - (gross - 120000000) * 0.5);
  }

  /* ── 근로소득세액공제 (소득세법 제59조) ─────────────────────── */
  function laborCredit(tax, gross) {
    tax = num(tax);
    if (!tax) return 0;
    var c = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.30;
    return Math.floor(Math.min(c, laborCreditLimit(gross)));
  }

  /* ── 자녀세액공제 (소득세법 제59조의2, 2026년 귀속 9세 이상) ── */
  function childCredit(n) {
    n = Math.floor(num(n));
    if (!n) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 2) * 400000;
  }

  /* ── 신용카드 등 소득공제 (조특법 제126조의2) ───────────────── */
  function cardDeduction(s) {
    var gross = num(s.gross);
    var credit = num(s.cardCredit);
    var debit = num(s.cardDebit);
    var market = num(s.cardMarket);
    var transit = num(s.cardTransit);
    var culture = gross <= 70000000 ? num(s.cardCulture) : 0;  // 7천만 초과는 문화체육 제외

    // 최저사용금액을 채우는 순서: 신용 → 직불·현금·문화체육 → 전통시장·대중교통.
    // 어느 순서로 채워도 업종별 공제액의 합은 같아지므로, 합계가 문턱을 넘는지만 봅니다.
    var total = credit + debit + market + transit + culture;
    var threshold = Math.floor(gross * R.cardThreshold);
    var base = 0;
    if (total > threshold) {
      base = Math.floor(credit * 0.15 + debit * 0.30 + culture * 0.30 + (market + transit) * 0.40);
    }

    var kids = Math.floor(num(s.children));
    var limit;
    if (gross <= 70000000) limit = kids >= 2 ? 4000000 : kids === 1 ? 3500000 : 3000000;
    else limit = kids >= 2 ? 3000000 : kids === 1 ? 2750000 : 2500000;

    var extraCap = gross <= 70000000 ? 3000000 : 2000000;
    var extraRoom = Math.floor(market * 0.40 + transit * 0.40 + culture * 0.30);
    var over = Math.max(0, base - limit);
    var extra = Math.min(over, extraRoom, extraCap);

    return {
      total: total,
      threshold: threshold,
      gap: Math.max(0, threshold - total),
      base: base,
      limit: limit,
      extra: extra,
      amount: Math.min(base, limit) + extra,
      capped: base >= limit,
      cultureOn: gross <= 70000000
    };
  }

  /* ── 의료비 세액공제 (소득세법 제59조의4 ②) ─────────────────── */
  function medicalCredit(s) {
    var gross = num(s.gross);
    var threshold = Math.floor(gross * R.medicalThreshold);
    var rem = threshold;
    var general = num(s.medGeneral);
    var self = num(s.medSelf);        // 본인·6세 이하·65세 이상·장애인·중증
    var early = num(s.medEarly);      // 미숙아·선천성이상아
    var infert = num(s.medInfertility);

    var g = Math.max(0, general - rem); rem = Math.max(0, rem - general);
    if (g > R.medicalGeneralCap) g = R.medicalGeneralCap;
    var a = Math.max(0, self - rem); rem = Math.max(0, rem - self);
    var b = Math.max(0, early - rem); rem = Math.max(0, rem - early);
    var c = Math.max(0, infert - rem);

    return {
      threshold: threshold,
      gap: Math.max(0, threshold - (general + self + early + infert)),
      general: g,
      self: a,
      early: b,
      infertility: c,
      credit: Math.floor(g * 0.15 + a * 0.15 + b * 0.20 + c * 0.30)
    };
  }

  /* ── 교육비 세액공제 (소득세법 제59조의4 ③) ─────────────────── */
  function educationCredit(s) {
    // 한도는 자녀 1인당이므로, 자녀 수만큼 늘려 잡습니다(최소 1명).
    var kids = Math.max(1, Math.floor(num(s.children)));
    var pre = Math.min(num(s.eduPreschool), R.eduCap.preschool * kids);
    var sch = Math.min(num(s.eduSchool), R.eduCap.school * kids);
    var col = Math.min(num(s.eduCollege), R.eduCap.college * kids);
    var own = num(s.eduSelf);          // 본인·장애인: 한도 없음
    return {
      preschool: pre, school: sch, college: col, self: own,
      credit: Math.floor((pre + sch + col + own) * 0.15)
    };
  }

  /* ── 기부금 세액공제 (소득세법 제34조, 조특법 제58조) ────────── */
  function donationCredit(s, laborIncome) {
    var limit = Math.floor(num(laborIncome) * 0.30);
    var amount = Math.min(num(s.donation), limit);
    var credit = amount <= R.donationCap
      ? amount * 0.15
      : R.donationCap * 0.15 + (amount - R.donationCap) * 0.30;

    // 고향사랑기부금: 10만원까지 100/110, 10~20만원 40%, 그 위 15% (한도 2,000만원)
    var h = Math.min(num(s.donationHometown), R.hometownCap);
    var hCredit = 0;
    if (h > 0) {
      var f = Math.min(h, R.hometownFree);
      hCredit += f * (100 / 110);
      if (h > R.hometownFree) {
        var mid = Math.min(h, R.hometownMid) - R.hometownFree;
        hCredit += mid * 0.40;
      }
      if (h > R.hometownMid) hCredit += (h - R.hometownMid) * 0.15;
    }
    return {
      amount: amount,
      limit: limit,
      capped: num(s.donation) > limit,
      credit: Math.floor(credit + hCredit),
      ordinary: Math.floor(credit),
      hometown: Math.floor(hCredit)
    };
  }

  /* ── 한 번 계산 ─────────────────────────────────────────────
     s.variant: 'itemized' (기본) | 'standard' (표준세액공제 비교용)
     ──────────────────────────────────────────────────────────── */
  function computeWith(s, variant) {
    var gross = num(s.gross);
    var labor = laborDeduction(gross);
    var laborIncome = Math.max(0, gross - labor);

    var persons = 1 + (s.spouse ? 1 : 0) + Math.floor(num(s.dependents));
    var personalRaw = persons * R.personal
      + Math.floor(num(s.seniors)) * R.senior
      + Math.floor(num(s.disabledDependents)) * R.disabled
      + (s.singleParent && gross <= 30000000 ? R.single : 0)
      + (s.femaleHouseholder && gross <= 30000000 ? R.female : 0);
    var personalExtra = num(s.personalExtra);   // 배분 비교용 추가 인적공제
    var personal = Math.min(laborIncome, personalRaw + personalExtra);

    var np = num(s.np);                          // 국민연금 (연금보험료공제)
    var health = num(s.health), ltc = num(s.ltc), emp = num(s.emp);
    var insuranceDed = variant === 'standard' ? 0 : health + ltc + emp;

    var card = cardDeduction(s);

    var housingOn = !!s.noHouseOwner;
    var cheongyak = 0, jeoncha = 0;
    if (variant !== 'standard') {
      if (housingOn && gross <= 70000000) {
        cheongyak = Math.floor(Math.min(num(s.cheongyak), R.cheongyakCap) * 0.40);
      }
      if (housingOn) {
        jeoncha = Math.floor(Math.min(num(s.jeoncha), R.jeonchaCap) * 0.40);
      }
    }

    // 소득공제 종합한도 2,500만원 (보험료 소득공제는 제외)
    var cappedSum = insuranceDed + cheongyak + jeoncha + card.amount;
    var overCap = Math.max(0, cappedSum - 25000000);

    var deductions = personal + np + cappedSum - overCap;
    var taxBase = Math.max(0, laborIncome - deductions);
    var tax = calcTax(taxBase);

    var credits = {
      labor: laborCredit(tax, gross),
      child: childCredit(s.childrenEligible),
      marriage: s.married2026 ? 500000 : 0,
      birth: Math.floor(num(s.birthCredit))
    };

    var pensionLimit = R.pensionCap;
    var pensionRate = gross <= 55000000 ? 0.15 : 0.12;
    credits.pension = Math.floor(Math.min(num(s.pensionSaving), pensionLimit) * pensionRate);

    var med = medicalCredit(s);
    var edu = educationCredit(s);
    var don = donationCredit(s, laborIncome);

    var insurance = 0, medical = 0, education = 0, donation = 0, rent = 0, standard = 0;
    if (variant === 'standard') {
      standard = R.standardCredit;
      donation = don.hometown;             // 고향사랑기부금은 표준세액공제와 함께 받을 수 있습니다
    } else {
      insurance = Math.floor(Math.min(num(s.insurance), R.insuranceCap) * 0.12);
      medical = med.credit;
      education = edu.credit;
      donation = don.credit;
      if (housingOn && gross <= 80000000) {
        var rentRate = gross <= 55000000 ? 0.17 : 0.15;
        rent = Math.floor(Math.min(num(s.rent), R.rentCap) * rentRate);
      }
    }

    var creditSum = credits.labor + credits.child + credits.marriage + credits.birth
      + credits.pension + insurance + medical + education + donation + rent + standard;
    var decided = Math.max(0, tax - creditSum);

    return {
      variant: variant,
      gross: gross,
      labor: labor,
      laborIncome: laborIncome,
      persons: persons,
      personal: personal,
      personalRaw: personalRaw + personalExtra,
      np: np,
      health: health,
      ltc: ltc,
      emp: emp,
      insuranceDed: insuranceDed,
      card: card,
      cheongyak: cheongyak,
      jeoncha: jeoncha,
      overCap: overCap,
      deductions: deductions,
      taxBase: taxBase,
      tax: tax,
      credits: credits,
      creditParts: {
        insurance: insurance,
        medical: medical,
        education: education,
        donation: donation,
        rent: rent,
        standard: standard
      },
      creditSum: creditSum,
      decided: decided,
      local: Math.floor(decided * R.localRate),
      total: decided + Math.floor(decided * R.localRate),
      med: med,
      edu: edu,
      don: don,
      pensionRate: pensionRate,
      effective: gross > 0 ? decided / gross : 0
    };
  }

  function compute(s) {
    s = s || {};
    var a = computeWith(s, 'itemized');
    var b = computeWith(s, 'standard');
    var out = b.decided < a.decided ? b : a;
    out.compared = { itemized: a.decided, standard: b.decided };

    // 기납부세액이 있으면 환급·추납
    var withheldAnnual = num(s.withheldAnnual) || num(s.withheldMonthly) * 12;
    out.withheld = withheldAnnual;
    if (withheldAnnual > 0) {
      var diff = withheldAnnual - out.decided;
      out.refund = {
        diff: diff,
        local: Math.floor(Math.abs(diff) * R.localRate) * (diff < 0 ? -1 : 1),
        total: diff + Math.floor(Math.abs(diff) * R.localRate) * (diff < 0 ? -1 : 1),
        monthlyAvg: Math.floor(out.decided / 12)
      };
    } else {
      out.refund = null;
    }
    return out;
  }

  /* ── 한계 효과: 입력을 하나 바꿨을 때 늘어나는/줄어드는 세금 ── */
  function delta(s, patch) {
    var base = compute(s).total;
    var copy = {};
    for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) copy[k] = s[k];
    for (var j in patch) if (Object.prototype.hasOwnProperty.call(patch, j)) copy[j] = patch[j];
    return base - compute(copy).total;
  }

  var api = {
    R: R,
    BRACKETS: BRACKETS,
    laborDeduction: laborDeduction,
    calcTax: calcTax,
    laborCreditLimit: laborCreditLimit,
    laborCredit: laborCredit,
    childCredit: childCredit,
    cardDeduction: cardDeduction,
    medicalCredit: medicalCredit,
    educationCredit: educationCredit,
    donationCredit: donationCredit,
    compute: compute,
    delta: delta
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SettleCalc = api;
})(typeof window !== 'undefined' ? window : this);
