/* ------------------------------------------------------------------
   Itemize: core engine (original, dependency-free, no network).

   The hospital bill says $6,232. The EOB says $2,370 allowed and a
   $474 share. Itemize is a hospital-bill audit desk: it takes the
   lines from your own itemized bill and your own Explanation of
   Benefits, checks each line for the flags you mark (duplicate,
   not received, upcoded, unbundled, not covered, surprise balance
   bill, above a good faith estimate, arithmetic), totals the amount
   in dispute, and drafts the letters and the deadline calendar.

   It does not read a bill, does not decide whether a charge is
   medically necessary or covered under a particular plan, and does
   not give legal or medical advice. Every figure is arithmetic on
   the numbers the user enters; nothing leaves the tab.

   Exported as `ItemizeCore` in the browser and as a CommonJS module
   for a test runner.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ItemizeCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var VERSION = "1.0.0";

  var CURRENCIES = [
    { code: "USD", symbol: "$", locale: "en-US", en: "US dollar", ko: "미국 달러" },
    { code: "GBP", symbol: "£", locale: "en-GB", en: "British pound", ko: "영국 파운드" },
    { code: "EUR", symbol: "€", locale: "de-DE", en: "Euro", ko: "유로" },
    { code: "CAD", symbol: "C$", locale: "en-CA", en: "Canadian dollar", ko: "캐나다 달러" },
    { code: "AUD", symbol: "A$", locale: "en-AU", en: "Australian dollar", ko: "호주 달러" },
    { code: "INR", symbol: "₹", locale: "en-IN", en: "Indian rupee", ko: "인도 루피" },
    { code: "KRW", symbol: "₩", locale: "ko-KR", en: "Korean won", ko: "대한민국 원" }
  ];

  var DEFAULTS = {
    currency: "USD",
    coverage: "commercial"
  };

  var CUR_BY_CODE = {};
  CURRENCIES.forEach(function (c) { CUR_BY_CODE[c.code] = c; });

  function currencyById(code) { return CUR_BY_CODE[code] || CUR_BY_CODE.USD; }

  /* ---------- coverage types ---------- */

  var COVERAGES = [
    { id: "commercial", en: "Commercial or ACA plan", ko: "일반 건강보험(ACA·직장 보험)" },
    { id: "medicare", en: "Original Medicare (Part A / B)", ko: "미국 메디케어 오리지널(A/B)" },
    { id: "uninsured", en: "Uninsured or self-pay", ko: "무보험 또는 자비 부담(self-pay)" }
  ];

  function coverageById(id) {
    for (var i = 0; i < COVERAGES.length; i++) if (COVERAGES[i].id === id) return COVERAGES[i];
    return COVERAGES[0];
  }

  /* ---------- issue flags ---------- */

  var FLAGS = [
    { id: "none", en: "No issue", ko: "이상 없음",
      enNote: "Matches the service you received.", koNote: "받은 진료와 일치합니다." },
    { id: "duplicate", en: "Duplicate charge", ko: "중복 청구",
      enNote: "The same service is billed twice, or on two dates.", koNote: "같은 진료가 두 번, 또는 다른 날짜에 다시 청구됐습니다." },
    { id: "notreceived", en: "Service not received", ko: "받지 않은 진료",
      enNote: "Cancelled, declined, never given, or another patient's item.", koNote: "취소·거절했거나 받지 않았거나 다른 환자의 항목입니다." },
    { id: "upcoded", en: "Upcoded (higher level)", ko: "상향 코딩(높은 등급)",
      enNote: "A higher-level code or longer time than the note supports. Enter the expected amount in Reference.", koNote: "기록보다 높은 등급의 코드나 긴 시간이 청구됐습니다. 참고 금액 칸에 기대 금액을 넣으세요." },
    { id: "unbundled", en: "Unbundled", ko: "묶음 분리 청구",
      enNote: "One procedure split into parts billed separately. Enter the expected bundled amount in Reference if you know it.", koNote: "한 시술을 여러 항목으로 나눠 따로 청구했습니다. 묶음 기대 금액을 알면 참고 금액에 넣으세요." },
    { id: "noncovered", en: "Denied or not covered", ko: "부인·비급여 처리",
      enNote: "The plan denied it or called it not covered, and you believe it should be covered.", koNote: "보험이 부인했거나 비급여로 처리했지만 보장돼야 한다고 생각합니다." },
    { id: "surprise", en: "Surprise balance bill", ko: "예상 밖 잔액 청구",
      enNote: "Out-of-network balance bill for emergency care, an in-network facility, or air ambulance. The disputed amount is the charge above the allowed amount.", koNote: "응급실·네트워크 내 시설·항공 앰뷸런스의 비네트워크 잔액 청구입니다. 허용 금액을 넘는 부분이 분쟁 금액입니다." },
    { id: "gfe", en: "Above good faith estimate", ko: "견적서 초과",
      enNote: "Uninsured or self-pay: billed more than the good faith estimate. Enter the estimate for this line in Reference, or the total in the case fields.", koNote: "무보험·자비 부담: 사전 견적(good faith estimate)보다 많이 청구됐습니다. 이 줄의 견적 금액을 참고 금액에, 총액은 사건 칸에 넣으세요." },
    { id: "math", en: "Arithmetic or units error", ko: "계산·수량 오류",
      enNote: "Units times rate does not match the charge, or a number is mistyped. Enter the expected amount in Reference if you have it.", koNote: "수량 × 단가가 청구액과 다르거나 숫자가 잘못 적혔습니다. 기대 금액이 있으면 참고 금액에 넣으세요." }
  ];

  var FLAG_BY_ID = {};
  FLAGS.forEach(function (f) { FLAG_BY_ID[f.id] = f; });

  function flagById(id) { return FLAG_BY_ID[id] || FLAG_BY_ID.none; }

  /* ---------- tiers ---------- */

  var TIERS = [
    { id: "clean", en: "Nothing flagged", ko: "걸리는 항목 없음",
      enRange: "the lines match what you enter", koRange: "입력한 내용과 줄이 일치" },
    { id: "minor", en: "Worth a question", ko: "확인해 볼 만함",
      enRange: "under $100 in dispute or under 2% of the bill", koRange: "분쟁 금액 $100 미만 또는 청구액의 2% 미만" },
    { id: "dispute", en: "Dispute the bill", ko: "이의 제기",
      enRange: "$100 to $499, or 2% to 15% of the bill", koRange: "$100~$499 또는 청구액의 2~15%" },
    { id: "major", en: "A major audit flag", ko: "큰 오류 가능성",
      enRange: "$500 or more, or 15% or more of the bill", koRange: "$500 이상 또는 청구액의 15% 이상" }
  ];

  function tierById(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i];
    return TIERS[0];
  }

  /* ---------- numbers ---------- */

  function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "string") {
      v = v.trim();
      if (v === "") return null;
      if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, "");
      else if (/^-?\d+(,\d+)$/.test(v)) v = v.replace(",", ".");
      else v = v.replace(/,/g, "");
      v = v.replace(/^[$£€₹₩]\s*/, "");
    }
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function round2(x) { return Math.round(x * 100) / 100; }
  function round4(x) { return Math.round(x * 10000) / 10000; }

  function fmtMoney(n, code, opts) {
    opts = opts || {};
    if (n === null || n === undefined || !isFinite(n)) return "";
    var c = currencyById(code);
    var frac = opts.decimals;
    if (frac === undefined) frac = c.code === "KRW" ? 0 : (Math.abs(n - Math.round(n)) < 0.0001 ? 0 : 2);
    try {
      return new Intl.NumberFormat(c.locale, {
        style: "currency", currency: c.code,
        minimumFractionDigits: frac, maximumFractionDigits: frac
      }).format(n);
    } catch (e) {
      var r = Number(n).toFixed(frac).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
      return c.symbol + r;
    }
  }

  function fmtPct(x, digits) {
    if (!isFinite(x)) return "0%";
    var d = digits === undefined ? 1 : digits;
    var p = x * 100;
    return (Math.round(p * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d).replace(/\.0+$/, "") + "%";
  }

  /* ---------- dates ---------- */

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  function isoToUTC(s) {
    if (typeof s !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt.getTime();
  }

  function utcToISO(t) {
    var d = new Date(t);
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  }

  function addDays(iso, n) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    return utcToISO(t + n * 86400000);
  }

  function addMonths(iso, months) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    var d = new Date(t);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + months, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return utcToISO(Date.UTC(y, m, Math.min(day, last)));
  }

  /* 4 months after receipt of the notice, as 45 CFR 147.136(d)(2)(i)
     describes it: if there is no corresponding date four months later,
     the request may be filed by the first day of the fifth month; a
     Saturday, Sunday or federal holiday moves to the next business day
     (weekends handled here, holidays noted in the guide). */
  function addFourMonths(iso) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    var d = new Date(t);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + 4, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var dt = (day <= last) ? Date.UTC(y, m, day) : Date.UTC(y, m + 1, 1);
    var wd = new Date(dt).getUTCDay();
    if (wd === 6) dt += 2 * 86400000;
    else if (wd === 0) dt += 1 * 86400000;
    return utcToISO(dt);
  }

  function isISO(s) { return typeof s === "string" && isoToUTC(s) !== null; }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function daysBetween(fromIso, toIso) {
    var a = isoToUTC(fromIso), b = isoToUTC(toIso);
    if (a === null || b === null) return null;
    return Math.round((b - a) / 86400000);
  }

  var MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  function fmtDate(iso, lang) {
    if (!isISO(iso)) return iso || "";
    var d = new Date(isoToUTC(iso));
    if (lang === "ko") return d.getUTCFullYear() + "년 " + (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일";
    var mo = MONTHS_EN[d.getUTCMonth()].slice(0, 3);
    return d.getUTCDate() + " " + mo + " " + d.getUTCFullYear();
  }

  /* ---------- one line ---------- */

  function lineCalc(line, opts) {
    opts = opts || {};
    line = line || {};
    var units = num(line.units);
    if (units === null || units < 0) units = 1;
    var charge = num(line.charge); if (charge === null || charge < 0) charge = 0;
    var allowed = num(line.allowed); if (allowed !== null && allowed < 0) allowed = 0;
    var planPaid = num(line.planPaid); if (planPaid !== null && planPaid < 0) planPaid = 0;
    var patientResp = num(line.patientResp); if (patientResp !== null && patientResp < 0) patientResp = 0;
    var ref = num(line.ref); if (ref !== null && ref < 0) ref = 0;
    var flag = flagById(line.flag && FLAG_BY_ID[line.flag] ? line.flag : "none").id;

    var unitCharge = units > 0 ? round4(charge / units) : charge;
    var eobPatient = allowed !== null ? round2(Math.max(0, allowed - (planPaid || 0))) : null;
    var patientGap = (eobPatient !== null && patientResp !== null) ? round2(Math.max(0, patientResp - eobPatient)) : 0;
    var balanceGap = allowed !== null ? round2(Math.max(0, charge - allowed)) : 0;

    var flagAmount = 0;
    if (flag === "duplicate" || flag === "notreceived" || flag === "noncovered") {
      flagAmount = charge;
    } else if (flag === "surprise") {
      flagAmount = ref !== null ? Math.max(0, charge - ref) : (allowed !== null ? Math.max(0, charge - allowed) : charge);
    } else if (flag === "gfe" || flag === "upcoded" || flag === "unbundled" || flag === "math") {
      flagAmount = ref !== null ? Math.max(0, charge - ref) : (allowed !== null && flag === "upcoded" ? Math.max(0, charge - allowed) : charge);
    }
    flagAmount = round2(flagAmount);

    var issue = flagAmount > 0 ? flag : (patientGap > 0 ? "eob" : "none");
    var disputed = flagAmount > 0 ? round2(Math.max(flagAmount, patientGap)) : patientGap;

    var patientShare;
    if (patientResp !== null) patientShare = patientResp;
    else if (allowed !== null && planPaid !== null) patientShare = round2(Math.max(0, charge - planPaid));
    else patientShare = charge;

    return {
      no: 0,
      desc: (line.desc || "").trim(),
      code: (line.code || "").trim(),
      note: (line.note || "").trim(),
      units: units,
      charge: round2(charge),
      unitCharge: unitCharge,
      allowed: allowed === null ? null : round2(allowed),
      planPaid: planPaid === null ? null : round2(planPaid),
      patientResp: patientResp === null ? null : round2(patientResp),
      ref: ref === null ? null : round2(ref),
      flag: flag,
      issue: issue,
      flagAmount: flagAmount,
      eobPatient: eobPatient,
      patientGap: patientGap,
      balanceGap: balanceGap,
      disputed: round2(disputed),
      patientShare: round2(patientShare)
    };
  }

  /* ---------- assessment ---------- */

  function tierIdFor(disputed, share) {
    if (disputed <= 0.005) return "clean";
    if (disputed >= 500 || share >= 0.15) return "major";
    if (disputed >= 100 || share >= 0.02) return "dispute";
    return "minor";
  }

  function assess(input) {
    input = input || {};
    var currency = currencyById(input.currency).code;
    var coverage = coverageById(input.coverage).id;
    var today = isISO(input.today) ? input.today : todayISO();
    var gfe = num(input.gfe); if (gfe !== null && gfe < 0) gfe = null;

    var lines = (input.lines || []).map(function (r, i) {
      var c = lineCalc(r);
      c.no = i + 1;
      return c;
    });

    var total = {
      charge: 0, allowed: 0, planPaid: 0, patientResp: 0, eobPatient: 0,
      patientGap: 0, disputed: 0, patientAtRisk: 0, balanceGap: 0, flagAmount: 0
    };
    lines.forEach(function (r) {
      total.charge += r.charge;
      if (r.allowed !== null) total.allowed += r.allowed;
      if (r.planPaid !== null) total.planPaid += r.planPaid;
      if (r.patientResp !== null) total.patientResp += r.patientResp;
      if (r.eobPatient !== null) total.eobPatient += r.eobPatient;
      total.patientGap += r.patientGap;
      total.disputed += r.disputed;
      total.flagAmount += r.flagAmount;
      total.balanceGap += r.balanceGap;
      if (r.disputed > 0.005) total.patientAtRisk += r.patientShare;
    });
    ["charge", "allowed", "planPaid", "patientResp", "eobPatient",
      "patientGap", "disputed", "patientAtRisk", "balanceGap", "flagAmount"].forEach(function (k) {
      total[k] = round2(total[k]);
    });

    var flaggedCount = lines.filter(function (r) { return r.disputed > 0.005; }).length;
    var share = total.charge > 0 ? total.disputed / total.charge : 0;
    var correctedTotal = round2(Math.max(0, total.charge - total.disputed));

    var verdict, tierId;
    if (lines.length === 0 || (total.charge <= 0 && total.disputed <= 0.005)) {
      verdict = "empty"; tierId = "clean";
    } else if (total.disputed <= 0.005) {
      verdict = "clean"; tierId = "clean";
    } else {
      verdict = "flagged"; tierId = tierIdFor(total.disputed, share);
    }

    var gfeOver = (gfe !== null) ? round2(total.charge - gfe) : null;
    var ppdrEligible = !!(coverage === "uninsured" && gfe !== null && gfeOver >= 400);

    return {
      version: VERSION,
      currency: currency,
      coverage: coverage,
      today: today,
      gfe: gfe,
      gfeOver: gfeOver,
      ppdrEligible: ppdrEligible,
      lines: lines,
      lineCount: lines.length,
      flaggedCount: flaggedCount,
      totals: {
        charge: total.charge, allowed: total.allowed, planPaid: total.planPaid,
        patientResp: total.patientResp, eobPatient: total.eobPatient,
        patientGap: total.patientGap, disputed: total.disputed,
        patientAtRisk: total.patientAtRisk, balanceGap: total.balanceGap,
        flagAmount: total.flagAmount, correctedTotal: correctedTotal
      },
      share: share,
      verdict: verdict,
      tier: tierId,
      tierName: tierById(tierId)
    };
  }

  /* ---------- deadlines ---------- */

  var DEADLINE_RULES = {
    internal: {
      en: "Internal appeal: 180 days from the adverse benefit determination",
      ko: "내부 이의: 보험 부인 통지를 받은 날부터 180일",
      cite: "29 CFR 2560.503-1(h)(3)(i)"
    },
    external: {
      en: "External review request: 4 months from the notice of adverse benefit determination",
      ko: "외부 검토 요청: 보험 부인 통지(또는 최종 내부 부인)를 받은 날부터 4개월",
      cite: "45 CFR 147.136(c)(2)(vi), (d)(2)(i)"
    },
    redetermination: {
      en: "Medicare redetermination: 120 days from the initial determination notice (MSN or RA)",
      ko: "메디케어 재결정(redetermination): 최초 결정 통지(MSN·RA)를 받은 날부터 120일",
      cite: "CMS MLN006562 (September 2025)"
    },
    reconsideration: {
      en: "Medicare reconsideration: 180 days from the redetermination notice",
      ko: "메디케어 재심사(reconsideration): 재결정 통지를 받은 날부터 180일",
      cite: "CMS MLN006562"
    },
    ppdr: {
      en: "Patient-provider dispute resolution: 120 calendar days from the initial bill (at least $400 above your good faith estimate, $25 fee)",
      ko: "환자-의료기관 분쟁조정(PPDR): 첫 청구서를 받은 날부터 120일(사전 견적보다 $400 이상 많을 때, 수수료 $25)",
      cite: "45 CFR 149.620(c)(1), (b)(1)(ii)"
    },
    fap240: {
      en: "Financial assistance application period: 240 days from the first post-discharge billing statement (nonprofit hospitals)",
      ko: "의료비 지원 신청 기간: 퇴원 후 첫 청구서를 받은 날부터 240일(비영리 병원)",
      cite: "26 CFR 1.501(r)-1 (application period); 1.501(r)-6"
    },
    fap120: {
      en: "Collection hold: the hospital must refrain from extraordinary collection actions for 120 days from the first post-discharge bill",
      ko: "추심 유예: 병원은 퇴원 후 첫 청구서를 받은 날부터 120일 동안 강제 추심을 하지 않아야 함",
      cite: "26 CFR 1.501(r)-6(c)(3)(i)"
    },
    hipaa30: {
      en: "Records request: the provider must answer a request for your medical records within 30 days (one 30-day extension allowed)",
      ko: "기록 요청: 의료기관은 진료기록 요청에 30일 안에 응해야 함(30일 연장 1회 가능)",
      cite: "45 CFR 164.524(b)(2)"
    },
    send: { en: "Send the first letter", ko: "첫 편지 발송", cite: "" },
    followup: { en: "Follow up if there is no reply", ko: "회신이 없으면 다시 연락", cite: "" },
    escalate: { en: "If still unresolved: file the insurer appeal, the No Surprises complaint or the state complaint", ko: "아직 해결되지 않았으면 보험 이의·No Surprises 민원·주(州) 민원 접수", cite: "" }
  };

  function deadlines(input, res) {
    input = input || {};
    res = res || assess(input);
    var d = input.details || {};
    var today = res.today;
    var coverage = res.coverage;
    var billDate = isISO(d.billDate) ? d.billDate : null;
    var eobDate = isISO(d.eobDate) ? d.eobDate : null;
    var list = [];
    function add(id, date, rule) {
      if (!date) return;
      var r = DEADLINE_RULES[id] || { en: id, ko: id, cite: "" };
      list.push({
        id: id, date: date,
        daysLeft: daysBetween(today, date),
        en: r.en, ko: r.ko, cite: r.cite
      });
    }

    add("send", addDays(today, 1));
    add("followup", addDays(today, 14));
    add("escalate", addDays(today, 30));

    if (coverage === "commercial") {
      if (eobDate) {
        add("internal", addDays(eobDate, 180));
        add("external", addFourMonths(eobDate));
      }
    } else if (coverage === "medicare") {
      if (eobDate) {
        add("redetermination", addDays(eobDate, 120));
        list.push({
          id: "reconsideration-info", date: null, daysLeft: null,
          en: DEADLINE_RULES.reconsideration.en, ko: DEADLINE_RULES.reconsideration.ko
        });
      }
    } else if (coverage === "uninsured") {
      if (billDate && res.ppdrEligible) add("ppdr", addDays(billDate, 120));
    }

    if (billDate) {
      add("fap120", addDays(billDate, 120));
      add("fap240", addDays(billDate, 240));
    }
    list.push({
      id: "hipaa30-info", date: addDays(today, 30), daysLeft: 30,
      en: DEADLINE_RULES.hipaa30.en, ko: DEADLINE_RULES.hipaa30.ko, cite: DEADLINE_RULES.hipaa30.cite
    });

    list.sort(function (a, b) {
      if (a.date === null && b.date === null) return 0;
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    return list.map(function (x) {
      var r = DEADLINE_RULES[x.id] || {};
      return {
        id: x.id, date: x.date, daysLeft: x.daysLeft,
        en: x.en, ko: x.ko, cite: x.cite || r.cite || ""
      };
    });
  }

  /* ---------- evidence checklist ---------- */

  var EVIDENCE = [
    ["The fully itemized bill, with every line, code, unit and charge", "모든 줄·코드·수량·청구액이 적힌 항목별 청구서(itemized bill)"],
    ["The Explanation of Benefits (EOB) or Medicare Summary Notice", "보험 설명서(EOB) 또는 메디케어 요약 통지(MSN)"],
    ["The first summary bill or statement, with the date it was issued", "처음 받은 요약 청구서와 발급 날짜"],
    ["Discharge papers, visit summary or after-visit summary", "퇴원 서류, 진료 요약, 방문 후 요약"],
    ["Any Good Faith Estimate (uninsured or self-pay patients)", "사전 견적서(good faith estimate)(무보험·자비 부담 환자)"],
    ["Insurance card, member ID and the summary of benefits", "보험증, 회원 번호, 보장 요약"],
    ["The claim number and the date the claim was processed", "청구 번호와 보험 심사 처리 날짜"],
    ["Medical records for the visit: notes, orders, test results", "진료기록: 경과 기록, 처방·오더, 검사 결과"],
    ["Your own dated note or photos of the care you actually received", "실제로 받은 진료에 대한 날짜가 적힌 메모나 사진"],
    ["A written call log: date, time, name, extension, what was said", "통화 기록: 날짜, 시각, 담당자 이름, 내선, 한 말"],
    ["Any financial assistance application, notice or charity care letter", "의료비 지원 신청서, 통지, 자선진료 안내문"],
    ["The deadline calendar: bill date, EOB date and every due date you calculated", "마감 달력: 청구서 날짜, EOB 날짜, 계산한 모든 기한"]
  ];

  function evidence(lang) {
    var ko = lang === "ko";
    return EVIDENCE.map(function (p, i) { return { no: i + 1, text: ko ? p[1] : p[0] }; });
  }

  /* ---------- questions for the billing office ---------- */

  var QUESTIONS = [
    ["Please send a fully itemized statement with the CPT, HCPCS or revenue code, units and unit charge for every line.", "모든 줄의 CPT·HCPCS·수익 코드, 수량, 단가가 적힌 항목별 청구서를 보내 주세요."],
    ["Which of these lines were denied by my insurer, on what date, and for what reason code?", "이 줄들 중 어느 것이 보험에서 부인됐고, 날짜와 사유 코드는 무엇인가요?"],
    ["Code [ ] appears twice for the same date of service. Is that a duplicate charge?", "[ ] 코드가 같은 날짜에 두 번 나옵니다. 중복 청구인가요?"],
    ["I did not receive [ ]. Can you send the documentation that supports this charge?", "[ ]는 받지 않았습니다. 이 청구를 뒷받침하는 기록을 보내 주실 수 있나요?"],
    ["One procedure here is split into several lines. Should these be billed together?", "한 시술이 여러 줄로 나뉘어 있습니다. 함께 묶어 청구해야 하는 것 아닌가요?"],
    ["What is the self-pay or cash price for this service, and what does my plan's contracted rate allow?", "이 진료의 자비 부담 가격은 얼마이며, 제 보험의 계약 요율은 얼마인가요?"],
    ["Is this a nonprofit hospital with a financial assistance policy? Please send the application and the plain-language summary.", "이 병원은 의료비 지원 정책이 있는 비영리 병원인가요? 신청서와 쉬운 요약본을 보내 주세요."],
    ["Please place the account on hold while this bill is being reviewed.", "청구를 검토하는 동안 계정을 보류해 주세요."],
    ["Which office handles billing disputes, and what is the mailing address, fax and email?", "청구 이의는 어느 부서에서 처리하며, 우편 주소·팩스·이메일은 무엇인가요?"],
    ["Please confirm in writing that no collection action or credit reporting will continue while this dispute is open.", "이의가 진행되는 동안 추심이나 신용보고가 계속되지 않는다는 점을 서면으로 확인해 주세요."]
  ];

  function questions(lang) {
    var ko = lang === "ko";
    return QUESTIONS.map(function (p, i) { return { no: i + 1, text: ko ? p[1] : p[0] }; });
  }

  /* ---------- letters ---------- */

  function refLine(lang) { return lang === "ko" ? "- 참조: " : "- Reference: "; }

  function flaggedLines(res) {
    return res.lines.filter(function (r) { return r.disputed > 0.005; });
  }

  function lineLines(res, lang) {
    var ko = lang === "ko";
    var cur = res.currency;
    var out = [];
    flaggedLines(res).forEach(function (r) {
      var f = flagById(r.issue === "eob" ? "none" : r.issue);
      var why = r.issue === "eob"
        ? (ko ? "EOB상 환자 부담보다 많이 청구됨" : "billed above the patient responsibility shown on the EOB")
        : (ko ? f.koNote : f.enNote);
      out.push("- " + (r.code ? "[" + r.code + "] " : "") + (r.desc || (ko ? "항목 " : "line ") + r.no) +
        ": " + fmtMoney(r.charge, cur) + (ko ? " 청구, " : " billed, ") + fmtMoney(r.disputed, cur) +
        (ko ? " 이의. " : " disputed. ") + why);
    });
    return out;
  }

  function dateSpan(res, details, lang) {
    var ko = lang === "ko";
    var dos = details && isISO(details.dos) ? fmtDate(details.dos, lang) : null;
    if (dos) return dos;
    return ko ? "진료일" : "the date of service";
  }

  function subjectOf(kind, details, res, lang) {
    var ko = lang === "ko";
    var provider = (details.provider || "").trim() || (ko ? "[병원명]" : "[Provider]");
    var account = (details.account || "").trim();
    var dos = dateSpan(res, details, lang);
    var tag = account ? (ko ? " (계정 " + account + ")" : " (account " + account + ")") : "";
    if (kind === "dispute") {
      return ko ? "청구 이의 및 정정 요청: " + provider + ", " + dos + tag
        : "Billing dispute and request for correction: " + provider + ", " + dos + tag;
    }
    if (kind === "surprise") {
      return ko ? "No Surprises Act: 비네트워크 잔액 청구 재처리 요청, " + provider + ", " + dos + tag
        : "No Surprises Act: request to reprocess and stop balance billing, " + provider + ", " + dos + tag;
    }
    if (kind === "appeal") {
      return ko ? "보험 내부 이의 제기: " + (details.plan || (ko ? "[보험사]" : "[Health plan]")) + ", " + dos
        : "Internal appeal of adverse benefit determination: " + (details.plan || "[Health plan]") + ", " + dos;
    }
    if (kind === "external") {
      return ko ? "외부 검토 요청: " + (details.plan || (ko ? "[보험사]" : "[Health plan]")) + ", " + dos
        : "Request for external review: " + (details.plan || "[Health plan]") + ", " + dos;
    }
    if (kind === "financial") {
      return ko ? "의료비 지원 신청: " + provider + ", " + dos + tag
        : "Application for financial assistance: " + provider + ", " + dos + tag;
    }
    return ko ? "항목별 청구서 요청: " + provider + ", " + dos + tag
      : "Request for a fully itemized statement: " + provider + ", " + dos + tag;
  }

  function letterSubject(kind, details, res, lang) {
    return subjectOf(kind || "itemized", details || {}, res, lang === "ko" ? "ko" : "en");
  }

  function letter(kind, details, res, lang) {
    details = details || {};
    lang = lang === "ko" ? "ko" : "en";
    var ko = lang === "ko";
    var cur = res.currency;
    var money = function (n) { return fmtMoney(n, cur); };
    var name = (details.name || "").trim() || (ko ? "[이름]" : "[Your name]");
    var provider = (details.provider || "").trim() || (ko ? "[병원명]" : "[Provider]");
    var account = (details.account || "").trim() || (ko ? "[계정 번호]" : "[account number]");
    var dos = dateSpan(res, details, lang);
    var plan = (details.plan || "").trim() || (ko ? "[보험사]" : "[Health plan]");
    var memberId = (details.memberId || "").trim();
    var today = res.today;
    var replyBy = addDays(today, 14);
    var t = res.totals;
    var flagged = flaggedLines(res);
    var L = [];

    if (ko) {
      var toWho = kind === "appeal" || kind === "external" ? plan + " 이의·항소 부서" : provider + " 청구 부서";
      L.push("수신: " + toWho);
      L.push("제목: " + subjectOf(kind, details, res, lang));
      L.push("날짜: " + fmtDate(today, "ko"));
      L.push("");
      L.push("안녕하세요. 저는 " + dos + "에 " + provider + "에서 진료를 받은 " + name + "입니다." +
        (account ? " 계정 번호는 " + account + "입니다." : "") +
        (memberId ? " 보험 회원 번호는 " + memberId + "입니다." : ""));
      L.push("");

      if (kind === "itemized") {
        L.push("위 진료에 대한 항목별 청구서(itemized statement)를 요청드립니다. 각 줄마다 진료 날짜, 청구 코드(CPT·HCPCS·수익 코드·DRG), 항목 설명, 수량, 단가, 총액, 보험 적용 여부가 적혀 있어야 합니다.");
        L.push("보험사에 제출한 청구서 사본과, 각 줄을 뒷받침하는 진료기록(오더·검사 결과·투약 기록)도 함께 보내 주시기 바랍니다. 청구서를 제 EOB와 줄 단위로 대조한 뒤 지급 여부를 결정할 예정입니다.");
        L.push("");
        L.push("진료기록 사본은 45 CFR 164.524에 따라 요청하며, 해당 규정은 30일 안에 응하도록 정하고 있습니다. 청구서는 " + fmtDate(replyBy, "ko") + "까지 보내 주시기 바랍니다.");
        L.push("이 편지는 진료 내용의 변경을 요청하는 것이 아니라 청구 내역 확인을 위한 요청입니다. 문의는 아래 연락처로 주세요.");
      } else if (kind === "dispute") {
        L.push("아래 청구 항목에 이의를 제기하며 정정을 요청드립니다. 제가 확인한 이의 항목은 다음과 같습니다.");
        L.push("");
        lineLines(res, "ko").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("이의 금액 합계는 " + money(t.disputed) + ", 청구 총액은 " + money(t.charge) + "입니다. 정정 후 예상 청구액은 " + money(t.correctedTotal) + "입니다.");
        L.push("");
        L.push("요청 사항: (1) 위 항목을 삭제하거나 정정한 항목별 청구서를 " + fmtDate(replyBy, "ko") + "까지 보내 주세요. (2) 이의가 검토되는 동안 계정을 보류하고 추심·신용보고를 진행하지 마세요. (3) 1차 자료인 진료기록과 청구 코드 근거를 함께 보내 주세요.");
        L.push("보험 청구와 관련된 항목이라면 보험사에도 같은 내용을 접수하겠습니다. 회신에는 각 항목의 정정 여부와 정정 금액을 서면으로 적어 주시기 바랍니다.");
      } else if (kind === "surprise") {
        L.push("이 청구에는 제가 미리 알지 못한 비네트워크(out-of-network) 잔액 청구가 포함되어 있습니다. No Surprises Act(PHS Act §§ 2799A-1, 2799A-2 및 45 CFR part 149 subpart G)에 따라 응급 진료, 네트워크 내 시설에서 받는 일부 진료, 항공 앰뷸런스에 대해서는 환자에게 잔액을 청구할 수 없고, 본인 부담은 네트워크 내 기준을 넘을 수 없습니다.");
        L.push("");
        L.push("청구 내역:");
        lineLines(res, "ko").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("허용 금액을 초과해 청구된 금액은 합계 " + money(t.disputed) + "입니다. 청구를 네트워크 내 본인 부담 기준으로 다시 처리하고, 초과 청구 부분을 삭제해 주시기 바랍니다.");
        if (res.coverage === "uninsured" && res.gfe !== null) {
          L.push("저는 보험을 사용하지 않는 자비 부담 환자이며, 사전 견적서(good faith estimate)는 " + money(res.gfe) + "이었습니다. 청구 총액 " + money(t.charge) + "은 견적보다 " + money(res.gfeOver) + " 많아 45 CFR 149.620의 기준($400 이상)을 넘습니다. 정정이 없으면 첫 청구서를 받은 날부터 120일 안에 환자-의료기관 분쟁조정(PPDR)을 신청하겠습니다.");
        }
        L.push("");
        L.push("Notice and consent 예외를 적용한다고 보신다면 서명된 고지·동의서 사본을 보내 주시기 바랍니다. 회신은 " + fmtDate(replyBy, "ko") + "까지 서면으로 주세요.");
      } else if (kind === "appeal") {
        L.push((details.eobDate && isISO(details.eobDate) ? fmtDate(details.eobDate, "ko") + " 자" : "부인 통지") + "로 받은 보험 부인(adverse benefit determination)에 대해 내부 이의를 제기합니다.");
        L.push("");
        L.push("이의 항목:");
        lineLines(res, "ko").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("계약상 본인 부담 합계는 " + money(t.eobPatient) + ", 청구된 본인 부담은 " + money(t.patientResp) + "입니다. 이의 금액은 " + money(t.disputed) + "입니다.");
        L.push("");
        L.push("요청 사항: (1) 이 이의는 부인 통지를 받은 날부터 180일 안에 제출하며, 개인보험·ERISA 계획의 청구 절차 규정(29 CFR 2560.503-1(h)(3)(i))이 그 기한을 정합니다. (2) 청구 파일과 결정에 사용한 모든 문서, 검토한 의료 전문가의 이름과 자격을 무료로 제공해 주세요. (3) 최초 결정에 관여하지 않은 사람이 검토하도록 해 주세요. (4) 결정은 " + fmtDate(addDays(today, 30), "ko") + "까지 서면으로 알려 주시고, 최종 내부 결정 뒤 외부 검토(45 CFR 147.136)를 요청할 권리와 절차를 함께 안내해 주세요.");
        L.push("이 편지와 함께 부인 통지, EOB, 항목별 청구서, 진료기록 사본을 첨부합니다.");
      } else if (kind === "external") {
        L.push("45 CFR 147.136에 따라 " + (details.eobDate && isISO(details.eobDate) ? fmtDate(details.eobDate, "ko") + "자 " : "") + "보험 부인 결정에 대한 외부 검토(external review)를 요청합니다.");
        L.push("저는 내부 이의 절차를 마쳤거나, 내부 절차가 정해진 기간 안에 결정되지 않았습니다. 요청은 부인 통지 또는 최종 내부 부인을 받은 날부터 4개월 안에 제출하며, 그 기한은 45 CFR 147.136(d)(2)(i)에 정해져 있습니다.");
        L.push("");
        L.push("다툼의 대상:");
        lineLines(res, "ko").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("첨부: 부인 통지 사본, 최종 내부 부인 결정 사본, 청구서와 EOB 사본, 진료기록 중 관련 부분.");
        L.push("외부 검토 수수료가 있으면 그 금액과 납부 방법을 알려 주시고, 외부 검토 기관에 제출할 서류와 연락처를 안내해 주세요. 검토가 끝날 때까지 같은 사유로 다시 부인하거나 추심하지 않기를 요청합니다.");
      } else if (kind === "financial") {
        L.push("위 진료에 대해 병원의 의료비 지원 정책(financial assistance policy, FAP)에 따른 지원을 신청합니다. 저는 이 병원이 미국 내국세법 제501(r)조가 적용되는 비영리 병원으로서 FAP를 운영하고 있다고 이해하고 있습니다.");
        L.push("");
        L.push("요청 사항: (1) FAP 원문, 쉬운 요약본(plain language summary), 신청서 양식과 필요 서류 목록을 보내 주세요. (2) 제가 제출해야 하는 소득·가구·보험 증빙을 알려 주세요. (3) 자격이 인정되면 응급 및 의료상 필요한 진료에 대해 일반적으로 보험사에 청구되는 금액(amounts generally billed, AGB)을 넘지 않도록 해 주세요.");
        L.push("");
        L.push("이 신청은 퇴원 후 첫 청구서를 받은 날부터 240일의 신청 기간 안에 제출합니다(26 CFR 1.501(r)-1, 1.501(r)-6). 신청이 검토되는 동안 계정을 보류하고, 신용기관 보고·채권 매각·소송·압류 같은 강제 추심 행위(extraordinary collection actions)를 멈춰 주시기 바랍니다. 병원은 첫 청구서를 받은 날부터 120일 동안 이러한 행위를 하지 않아야 하며, 추심 전 30일 전에 서면으로 통지해야 한다는 점도 확인합니다.");
        L.push("청구 금액 " + money(t.charge) + " 중 이의 항목은 " + money(t.disputed) + "입니다. 지원 신청과 별개로 청구 이의 검토도 함께 요청드립니다.");
      }
      L.push("");
      L.push("감사합니다.");
      L.push(name);
      L.push("연락처: [전화·이메일]");
      L.push("첨부: [항목별 청구서·EOB·진료기록·신청서]");
    } else {
      var toWhoEn = kind === "appeal" || kind === "external" ? (plan + " Appeals Department") : (provider + " Billing Department");
      L.push("To: " + toWhoEn);
      L.push("Subject: " + subjectOf(kind, details, res, lang));
      L.push("Date: " + fmtDate(today, "en"));
      L.push("");
      L.push("Dear " + (kind === "appeal" || kind === "external" ? "Appeals Department" : "Billing Department") + ",");
      L.push("");
      L.push("I am " + name + ", and I received care on " + dos + " at " + provider + "." +
        (account ? " My account number is " + account + "." : "") +
        (memberId ? " My member ID is " + memberId + "." : ""));
      L.push("");

      if (kind === "itemized") {
        L.push("I am writing to request a fully itemized statement for this care. For each line, please include the date of service, the billing code (CPT, HCPCS, revenue code or DRG), the description, the number of units, the unit charge, the total charge, and whether the item was covered by my plan.");
        L.push("Please also send a copy of the claim submitted to my insurer and the medical record entries that support each line, such as orders, test results and medication records. I will compare the itemized statement with my Explanation of Benefits before paying.");
        L.push("");
        L.push("I am requesting the medical record copy under 45 CFR 164.524, which requires a response within 30 days. Please send the itemized statement by " + fmtDate(replyBy, "en") + ".");
        L.push("This letter asks for billing information only. It does not ask for any change in my care. Please reply using the contact details below.");
      } else if (kind === "dispute") {
        L.push("I dispute the following charges on this bill and ask you to correct them:");
        L.push("");
        lineLines(res, "en").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("Total disputed: " + money(t.disputed) + ". Total billed: " + money(t.charge) + ". Corrected total expected: " + money(t.correctedTotal) + ".");
        L.push("");
        L.push("I am asking you to: (1) remove or correct the lines above and send a revised itemized statement by " + fmtDate(replyBy, "en") + "; (2) place the account on hold and stop collection activity and credit reporting while the dispute is open; (3) send the supporting records and the code documentation for each line.");
        L.push("If these lines are also in dispute with my insurer, I am raising the same items with the plan. Please reply in writing with each line's correction and the amount changed.");
      } else if (kind === "surprise") {
        L.push("This bill includes out-of-network balance charges I did not expect. Under the No Surprises Act (PHS Act sections 2799A-1 and 2799A-2 and 45 CFR part 149 subpart G), a patient cannot be balance billed and cannot be charged more than in-network cost sharing for emergency services, certain services at an in-network facility, and air ambulance services.");
        L.push("");
        L.push("Lines in dispute:");
        lineLines(res, "en").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("The total above the allowed amount is " + money(t.disputed) + ". Please reprocess the claim at the in-network cost-sharing level and remove the excess charges.");
        if (res.coverage === "uninsured" && res.gfe !== null) {
          L.push("I am an uninsured or self-pay patient. My good faith estimate was " + money(res.gfe) + ". The total billed charge of " + money(t.charge) + " is " + money(res.gfeOver) + " above the estimate, more than the $400 threshold in 45 CFR 149.620. If the bill is not corrected, I will initiate patient-provider dispute resolution within 120 calendar days of the initial bill.");
        }
        L.push("");
        L.push("If you rely on the notice and consent exception, please send a copy of the signed notice and consent. Please reply in writing by " + fmtDate(replyBy, "en") + ".");
      } else if (kind === "appeal") {
        L.push("I am appealing the adverse benefit determination" + (details.eobDate && isISO(details.eobDate) ? " dated " + fmtDate(details.eobDate, "en") : "") + " for the claim above.");
        L.push("");
        L.push("Lines at issue:");
        lineLines(res, "en").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("Total patient responsibility under the EOB: " + money(t.eobPatient) + ". Patient responsibility on the bill: " + money(t.patientResp) + ". Amount in dispute: " + money(t.disputed) + ".");
        L.push("");
        L.push("I am asking you to: (1) accept this appeal, which is filed within 180 days of the notice as required by 29 CFR 2560.503-1(h)(3)(i); (2) provide the complete claim file and all documents relied on, free of charge, and identify any medical or vocational expert consulted; (3) have the review conducted by a named fiduciary who was not involved in the initial decision; (4) send a written decision by " + fmtDate(addDays(today, 30), "en") + " and explain how to request external review under 45 CFR 147.136 after the final internal determination.");
        L.push("I have attached the denial notice, the EOB, the itemized bill and relevant medical records.");
      } else if (kind === "external") {
        L.push("I request an external review under 45 CFR 147.136 of the adverse benefit determination" + (details.eobDate && isISO(details.eobDate) ? " dated " + fmtDate(details.eobDate, "en") : "") + ".");
        L.push("I have completed the plan's internal appeal process, or the plan did not decide within the required time. This request is filed within four months of the notice of the adverse benefit determination or final internal adverse benefit determination, as 45 CFR 147.136(d)(2)(i) provides.");
        L.push("");
        L.push("Items in dispute:");
        lineLines(res, "en").forEach(function (s) { L.push(s); });
        L.push("");
        L.push("Enclosed: the denial notice, the final internal adverse benefit determination, the bill, the EOB and the relevant medical records.");
        L.push("Please tell me any fee, the payment method, the documents the external reviewer needs and the reviewer's contact details. I ask that the plan not reclassify the claim on the same basis or pursue collection while the external review is pending.");
      } else if (kind === "financial") {
        L.push("I am applying for financial assistance under your hospital's financial assistance policy (FAP) for the care above. I understand that this nonprofit hospital is subject to section 501(r) of the Internal Revenue Code.");
        L.push("");
        L.push("I am asking for: (1) the FAP itself, the plain-language summary, the application form and the list of documents required; (2) the income, household and insurance documents you need from me; (3) if I qualify, a determination that I will not be charged more than amounts generally billed (AGB) for emergency or other medically necessary care.");
        L.push("");
        L.push("This application is submitted within the 240-day application period that begins with the first post-discharge billing statement (26 CFR 1.501(r)-1 and 1.501(r)-6). Please place the account on hold while the application is reviewed and do not report the debt to credit agencies, sell the debt, sue or garnish, or take other extraordinary collection actions. I understand the hospital must refrain from those actions for 120 days from the first post-discharge billing statement and give 30 days' written notice before starting them.");
        L.push("Of the " + money(t.charge) + " billed, I also dispute " + money(t.disputed) + " on the lines described above and ask that the dispute be reviewed with the application.");
      }
      L.push("");
      L.push("Yours sincerely,");
      L.push(name);
      L.push("Contact: [phone / email]");
      L.push("Enclosures: itemized bill, EOB, medical records, application form");
    }
    return L.join("\n");
  }

  /* ---------- calendar (.ics) ---------- */

  function icsEscape(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  function utf8Len(str) {
    var n = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.codePointAt(i);
      if (c > 0xFFFF) i++;
      n += c <= 0x7F ? 1 : c <= 0x7FF ? 2 : c <= 0xFFFF ? 3 : 4;
    }
    return n;
  }

  function foldLine(line) {
    var out = [], cur = "", curBytes = 0, limit = 73;
    for (var i = 0; i < line.length; i++) {
      var cp = line.codePointAt(i);
      var ch = String.fromCodePoint(cp);
      if (cp > 0xFFFF) i++;
      var b = cp <= 0x7F ? 1 : cp <= 0x7FF ? 2 : cp <= 0xFFFF ? 3 : 4;
      if (curBytes + b > limit) {
        out.push(cur);
        cur = " " + ch;
        curBytes = 1 + b;
      } else {
        cur += ch;
        curBytes += b;
      }
    }
    out.push(cur);
    return out.join("\r\n");
  }

  function compactDate(iso) { return iso.replace(/-/g, ""); }

  function ics(res, details, opts) {
    opts = opts || {};
    details = details || {};
    var lang = opts.lang === "ko" ? "ko" : "en";
    var L = function (en, ko) { return lang === "ko" ? ko : en; };
    var today = isISO(res.today) ? res.today : todayISO();
    var stamp = opts.now || (todayISO().replace(/-/g, "") + "T000000Z");
    var provider = (details.provider || "").trim() || L("billing office", "청구 부서");
    var dls = deadlines({ today: res.today, currency: res.currency, coverage: res.coverage,
      details: details, gfe: res.gfe, lines: [] }, res);
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "PRODID:-//Itemize//Hospital bill audit desk//" + lang.toUpperCase(),
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(L("Itemize bill deadlines", "Itemize 청구 마감일")),
      "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD",
      "DTSTART:19700101T000000", "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900",
      "TZNAME:KST", "END:STANDARD", "END:VTIMEZONE"
    ];
    var seen = {};
    dls.forEach(function (d) {
      if (!d.date || seen[d.date + "|" + d.id]) return;
      seen[d.date + "|" + d.id] = true;
      var end = addDays(d.date, 1);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:itemize-" + d.id + "-" + compactDate(d.date) + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + compactDate(d.date));
      lines.push("DTEND;VALUE=DATE:" + compactDate(end));
      lines.push("SUMMARY:" + icsEscape((lang === "ko" ? d.ko : d.en) + (provider ? " (" + provider + ")" : "")));
      lines.push("DESCRIPTION:" + icsEscape((lang === "ko" ? d.ko : d.en) + (d.cite ? "\n" + d.cite : "") +
        "\n" + L("Disputed on the Itemize ledger: ", "Itemize 장부상 이의 금액: ") + fmtMoney(res.totals.disputed, res.currency)));
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  /* ---------- CSV ---------- */

  function csvCell(v) {
    var s = (v === null || v === undefined) ? "" : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csv(res, lang) {
    var ko = lang === "ko";
    var cur = res.currency;
    var rows = [[
      ko ? "번호" : "no",
      ko ? "진료 항목" : "description",
      ko ? "코드" : "code",
      ko ? "수량" : "units",
      ko ? "청구액" : "charge",
      ko ? "허용액" : "allowed",
      ko ? "보험 지급" : "plan paid",
      ko ? "환자 부담" : "patient responsibility",
      ko ? "참고 금액" : "reference",
      ko ? "표시" : "flag",
      ko ? "판정" : "issue",
      ko ? "이의 금액" : "disputed",
      ko ? "메모" : "note"
    ]];
    res.lines.forEach(function (r) {
      rows.push([r.no, r.desc, r.code, r.units, r.charge,
        r.allowed === null ? "" : r.allowed, r.planPaid === null ? "" : r.planPaid,
        r.patientResp === null ? "" : r.patientResp, r.ref === null ? "" : r.ref,
        r.flag, r.issue, r.disputed, r.note]);
    });
    rows.push([ko ? "합계" : "total", "", "", "", res.totals.charge, res.totals.allowed, res.totals.planPaid,
      res.totals.patientResp, "", "", "", res.totals.disputed, ""]);
    rows.push([ko ? "이의 금액" : "amount in dispute", "", "", "", "", "", "", "", "", "", "", res.totals.disputed, ""]);
    rows.push([ko ? "정정 후 청구액" : "corrected total", "", "", "", res.totals.correctedTotal, "", "", "", "", "", "", "", ""]);
    rows.push([ko ? "청구액 대비 비율" : "share of the bill", "", "", "", round4(res.share), "", "", "", "", "", "", "", ""]);
    rows.push([ko ? "통화" : "currency", cur, "", "", "", "", "", "", "", "", "", "", ""]);
    return "\ufeff" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  /* ---------- JSON export / import ---------- */

  function exportCase(state) {
    var payload = {
      app: "itemize",
      version: VERSION,
      exportedAt: todayISO(),
      data: state
    };
    return JSON.stringify(payload, null, 2);
  }

  function importCase(text) {
    try {
      var obj = JSON.parse(text);
      if (!obj || typeof obj !== "object") return null;
      var data = obj.app === "itemize" && obj.data ? obj.data : (obj.data && obj.data.lines ? obj.data : obj);
      if (!data || typeof data !== "object" || !Array.isArray(data.lines)) return null;
      var out = {
        lang: data.lang === "ko" ? "ko" : "en",
        currency: currencyById(data.currency).code,
        coverage: coverageById(data.coverage).id,
        gfe: (data.gfe === null || data.gfe === undefined) ? "" : String(data.gfe),
        details: {},
        lines: [],
        evidence: [],
        letterKind: (typeof data.letterKind === "string" && data.letterKind) ? data.letterKind : "itemized"
      };
      var dk = ["name", "provider", "account", "dos", "billDate", "eobDate", "plan", "memberId", "state", "phone"];
      dk.forEach(function (k) {
        out.details[k] = (data.details && typeof data.details[k] === "string") ? data.details[k].slice(0, 200) : "";
      });
      out.lines = data.lines.slice(0, 60).map(function (r) {
        r = r || {};
        var f = (typeof r.flag === "string" && FLAG_BY_ID[r.flag]) ? r.flag : "none";
        return {
          desc: String(r.desc === undefined || r.desc === null ? "" : r.desc).slice(0, 200),
          code: String(r.code === undefined || r.code === null ? "" : r.code).slice(0, 40),
          units: r.units === undefined || r.units === null ? "" : String(r.units),
          charge: r.charge === undefined || r.charge === null ? "" : String(r.charge),
          allowed: r.allowed === undefined || r.allowed === null ? "" : String(r.allowed),
          planPaid: r.planPaid === undefined || r.planPaid === null ? "" : String(r.planPaid),
          patientResp: r.patientResp === undefined || r.patientResp === null ? "" : String(r.patientResp),
          ref: r.ref === undefined || r.ref === null ? "" : String(r.ref),
          flag: f,
          note: String(r.note === undefined || r.note === null ? "" : r.note).slice(0, 200)
        };
      });
      if (Array.isArray(data.evidence)) {
        out.evidence = data.evidence.filter(function (x) { return typeof x === "number" && x >= 1 && x <= 12; });
      }
      return out;
    } catch (e) { return null; }
  }

  /* ---------- worked examples ---------- */

  var EXAMPLE_DEFS = [
    {
      id: "er",
      name: { en: "ER visit, three hours", ko: "응급실 3시간" },
      note: { en: "$6,232 billed, $3,576 disputed: upcode, duplicate X-ray, a trauma room never used", ko: "청구 $6,232, 이의 $3,576: 상향 코딩, 중복 엑스레이, 쓰지 않은 외상실" },
      input: {
        currency: "USD", coverage: "commercial", gfe: null,
        details: { name: "", provider: "Saint Meridian Hospital", account: "ER-20418", dos: "2026-11-18",
          billDate: "2026-12-02", eobDate: "2026-12-09", plan: "Northlane Health PPO", memberId: "", state: "", phone: "" },
        lines: [
          { desc: "Emergency department visit, level 5", code: "99285", units: 1, charge: 3850, allowed: 1900, planPaid: 1520, patientResp: 380, ref: 1900, flag: "upcoded", note: "Note says level 3" },
          { desc: "Chest X-ray, two views", code: "71046", units: 1, charge: 486, allowed: 0, planPaid: 0, patientResp: 486, ref: null, flag: "duplicate", note: "Billed twice" },
          { desc: "Trauma room fee", code: "TR-1", units: 1, charge: 1140, allowed: 0, planPaid: 0, patientResp: 1140, ref: null, flag: "notreceived", note: "Treated in hallway" },
          { desc: "IV push, single", code: "96374", units: 1, charge: 312, allowed: 250, planPaid: 200, patientResp: 50, ref: null, flag: "none", note: "" },
          { desc: "Comprehensive metabolic panel", code: "80053", units: 1, charge: 248, allowed: 130, planPaid: 104, patientResp: 26, ref: null, flag: "none", note: "" },
          { desc: "Electrocardiogram, interpretation", code: "93010", units: 1, charge: 196, allowed: 90, planPaid: 72, patientResp: 18, ref: null, flag: "none", note: "" }
        ]
      }
    },
    {
      id: "surgery",
      name: { en: "Outpatient surgery", ko: "외래 수술" },
      note: { en: "$12,690 billed, an $890 surgical tray that should be in the facility fee", ko: "청구 $12,690, 시설료에 포함돼야 할 수술 트레이 $890" },
      input: {
        currency: "USD", coverage: "commercial", gfe: null,
        details: { name: "", provider: "Ridgeway Surgical Center", account: "SC-7781", dos: "2026-11-05",
          billDate: "2026-11-21", eobDate: "2026-11-28", plan: "Northlane Health PPO", memberId: "", state: "", phone: "" },
        lines: [
          { desc: "Laparoscopic appendectomy", code: "44970", units: 1, charge: 3900, allowed: 2600, planPaid: 2080, patientResp: 520, ref: null, flag: "none", note: "" },
          { desc: "Anesthesia, general", code: "00840", units: 1, charge: 1100, allowed: 780, planPaid: 624, patientResp: 156, ref: null, flag: "none", note: "" },
          { desc: "Facility fee, outpatient surgery", code: "RC-0360", units: 1, charge: 4500, allowed: 3000, planPaid: 2400, patientResp: 600, ref: null, flag: "none", note: "" },
          { desc: "Surgical tray and supplies", code: "SUP-1", units: 1, charge: 890, allowed: null, planPaid: null, patientResp: 890, ref: null, flag: "unbundled", note: "Included in facility fee" },
          { desc: "Pathology, tissue exam", code: "88305", units: 1, charge: 640, allowed: 360, planPaid: 288, patientResp: 72, ref: null, flag: "none", note: "" },
          { desc: "Pre-operative labs", code: "80053", units: 1, charge: 420, allowed: 220, planPaid: 176, patientResp: 44, ref: null, flag: "none", note: "" },
          { desc: "Recovery room, 2 hours", code: "RC-0250", units: 1, charge: 1240, allowed: 720, planPaid: 576, patientResp: 144, ref: null, flag: "none", note: "" }
        ]
      }
    },
    {
      id: "surprise",
      name: { en: "Out-of-network ER doctors", ko: "응급실 비네트워크 의사" },
      note: { en: "$10,280 billed, $2,190 in balance bills above the allowed amount", ko: "청구 $10,280, 허용액을 넘는 잔액 청구 $2,190" },
      input: {
        currency: "USD", coverage: "commercial", gfe: null,
        details: { name: "", provider: "Saint Meridian Hospital", account: "ER-22103", dos: "2026-11-29",
          billDate: "2026-12-08", eobDate: "2026-12-14", plan: "Northlane Health PPO", memberId: "", state: "", phone: "" },
        lines: [
          { desc: "Emergency physician services, level 4", code: "99284", units: 1, charge: 2400, allowed: 1200, planPaid: 960, patientResp: 240, ref: null, flag: "surprise", note: "Out-of-network group" },
          { desc: "Emergency department facility, level 4", code: "99284", units: 1, charge: 5600, allowed: 4100, planPaid: 3280, patientResp: 820, ref: null, flag: "none", note: "In-network facility" },
          { desc: "Radiology interpretation, CT head", code: "70450", units: 1, charge: 780, allowed: 390, planPaid: 312, patientResp: 78, ref: null, flag: "surprise", note: "Out-of-network group" },
          { desc: "Anesthesia, emergency", code: "00400", units: 1, charge: 1500, allowed: 900, planPaid: 720, patientResp: 180, ref: null, flag: "surprise", note: "Out-of-network group" }
        ]
      }
    },
    {
      id: "selfpay",
      name: { en: "Uninsured, above the estimate", ko: "무보험, 사전 견적 초과" },
      note: { en: "$14,300 billed against a $9,800 good faith estimate: $4,500 over, PPDR eligible", ko: "사전 견적 $9,800에 청구 $14,300: $4,500 초과, PPDR 가능" },
      input: {
        currency: "USD", coverage: "uninsured", gfe: 9800,
        details: { name: "", provider: "Clearwater Surgical Hospital", account: "SP-4410", dos: "2026-11-02",
          billDate: "2026-11-20", eobDate: "", plan: "", memberId: "", state: "", phone: "" },
        lines: [
          { desc: "Outpatient facility fee", code: "RC-0360", units: 1, charge: 8400, allowed: null, planPaid: null, patientResp: null, ref: 5900, flag: "gfe", note: "Estimate: 5,900" },
          { desc: "Surgeon fee", code: "44970", units: 1, charge: 2900, allowed: null, planPaid: null, patientResp: null, ref: 2400, flag: "gfe", note: "Estimate: 2,400" },
          { desc: "Anesthesia", code: "00840", units: 1, charge: 1600, allowed: null, planPaid: null, patientResp: null, ref: 1000, flag: "gfe", note: "Estimate: 1,000" },
          { desc: "Imaging, ultrasound", code: "76700", units: 1, charge: 1400, allowed: null, planPaid: null, patientResp: null, ref: 500, flag: "gfe", note: "Estimate: 500" }
        ]
      }
    },
    {
      id: "clean",
      name: { en: "An office visit that matches", ko: "EOB와 맞는 외래 진료" },
      note: { en: "$315 billed, $40 patient share, nothing flagged", ko: "청구 $315, 본인 부담 $40, 걸리는 항목 없음" },
      input: {
        currency: "USD", coverage: "commercial", gfe: null,
        details: { name: "", provider: "Bayview Family Medicine", account: "OF-3190", dos: "2026-12-01",
          billDate: "2026-12-10", eobDate: "2026-12-15", plan: "Northlane Health PPO", memberId: "", state: "", phone: "" },
        lines: [
          { desc: "Office visit, established patient, level 3", code: "99213", units: 1, charge: 220, allowed: 140, planPaid: 112, patientResp: 28, ref: null, flag: "none", note: "" },
          { desc: "Basic metabolic panel", code: "80048", units: 1, charge: 95, allowed: 60, planPaid: 48, patientResp: 12, ref: null, flag: "none", note: "" }
        ]
      }
    }
  ];

  function examples(lang, today) {
    lang = lang === "ko" ? "ko" : "en";
    var day = today || todayISO();
    return EXAMPLE_DEFS.map(function (ex) {
      var inp = JSON.parse(JSON.stringify(ex.input));
      inp.lang = lang;
      inp.today = day;
      return { id: ex.id, name: ex.name[lang], note: ex.note[lang], input: inp };
    });
  }

  return {
    VERSION: VERSION,
    CURRENCIES: CURRENCIES,
    DEFAULTS: DEFAULTS,
    COVERAGES: COVERAGES,
    FLAGS: FLAGS,
    TIERS: TIERS,
    currencyById: currencyById,
    coverageById: coverageById,
    flagById: flagById,
    tierById: tierById,
    lineCalc: lineCalc,
    assess: assess,
    deadlines: deadlines,
    evidence: evidence,
    questions: questions,
    letter: letter,
    letterSubject: letterSubject,
    ics: ics,
    icsEscape: icsEscape,
    utf8Len: utf8Len,
    foldLine: foldLine,
    csv: csv,
    csvCell: csvCell,
    exportCase: exportCase,
    importCase: importCase,
    examples: examples,
    fmtMoney: fmtMoney,
    fmtPct: fmtPct,
    fmtDate: fmtDate,
    isoToUTC: isoToUTC,
    addDays: addDays,
    addMonths: addMonths,
    addFourMonths: addFourMonths,
    daysBetween: daysBetween,
    isISO: isISO,
    todayISO: todayISO,
    num: num,
    round2: round2,
    round4: round4
  };
});
