/* ------------------------------------------------------------------
   Owed: core engine (original, dependency-free, no network).

   The rota says 45 hours. The payslip pays 40. Owed is a pay-check
   desk: it takes the terms from your own contract or pay statement
   (regular rate, the hours after which overtime starts, the overtime
   multiplier) and the hours from your own week, then works out week
   by week what the terms pay, what the payslip actually paid, and the
   difference.

   It does not read a contract, does not decide whether a role is
   exempt from overtime, and does not give legal advice. Every figure
   is arithmetic on the numbers the user enters; nothing leaves the
   tab.

   Exported as `OwedCore` in the browser and as a CommonJS module for
   the test runner in node.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OwedCore = factory();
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
    payType: "hourly",
    rate: 18,
    salary: 52000,
    salaryPeriod: "annual",
    weeklyHours: 40,
    bonusYear: 0,
    threshold: 40,
    multiplier: 1.5,
    lookbackMonths: 24
  };

  var CUR_BY_CODE = {};
  CURRENCIES.forEach(function (c) { CUR_BY_CODE[c.code] = c; });

  function currencyById(code) { return CUR_BY_CODE[code] || CUR_BY_CODE.USD; }

  /* ---------- numbers ---------- */

  function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "string") {
      v = v.trim();
      if (v === "") return null;
      if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, "");
      else if (/^-?\d+(,\d+)$/.test(v)) v = v.replace(",", ".");
      else v = v.replace(/,/g, "");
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

  function fmtHours(n, lang) {
    if (n === null || n === undefined || !isFinite(n)) return "";
    var r = Math.round(n * 100) / 100;
    var s = (Math.abs(r - Math.round(r)) < 0.0001) ? String(Math.round(r)) : r.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
    return lang === "ko" ? s + "시간" : s + " h";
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

  function isISO(s) { return typeof s === "string" && isoToUTC(s) !== null; }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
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

  /* ---------- the regular rate ---------- */

  /* Hourly equivalent before any overtime premium. A salary is divided
     across the contract hours, not 2,080 by default, because that is
     how a shortened week changes the rate. A yearly bonus promised in
     advance is spread across the same hours. */
  function hourlyRate(input) {
    input = input || {};
    var weekly = num(input.weeklyHours);
    if (weekly === null || weekly <= 0) weekly = DEFAULTS.weeklyHours;
    var weeklyHoursYear = weekly * 52;
    var base;
    if (input.payType === "salary") {
      var sal = num(input.salary);
      if (sal === null || sal < 0) sal = 0;
      if (input.salaryPeriod === "monthly") sal = sal * 12;
      base = sal / weeklyHoursYear;
    } else {
      base = num(input.rate);
      if (base === null || base < 0) base = 0;
    }
    var bonus = num(input.bonusYear);
    if (bonus === null || bonus < 0) bonus = 0;
    return base + bonus / weeklyHoursYear;
  }

  function thresholdOf(input) {
    var t = num((input || {}).threshold);
    if (t === null || t < 0) t = DEFAULTS.threshold;
    return t;
  }

  function multiplierOf(input) {
    var m = num((input || {}).multiplier);
    if (m === null || m < 1) m = DEFAULTS.multiplier;
    return m;
  }

  /* ---------- one week ---------- */

  function rowCalc(row, input) {
    var rate = hourlyRate(input);
    var threshold = thresholdOf(input);
    var mult = multiplierOf(input);
    row = row || {};
    var worked = num(row.worked); if (worked === null || worked < 0) worked = 0;
    var paidNormal = num(row.paidNormal); if (paidNormal === null || paidNormal < 0) paidNormal = 0;
    var paidOT = num(row.paidOT); if (paidOT === null || paidOT < 0) paidOT = 0;
    var extra = Math.max(0, worked - threshold);
    var base = worked - extra;
    var expected = base * rate + extra * rate * mult;
    var paid = paidNormal * rate + paidOT * rate * mult;
    var diff = expected - paid;
    return {
      worked: worked, paidNormal: paidNormal, paidOT: paidOT,
      extra: extra, base: base,
      expected: round2(expected), paid: round2(paid), diff: round2(diff),
      shortfall: round2(Math.max(0, diff)), over: round2(Math.max(0, -diff))
    };
  }

  /* ---------- tiers ---------- */

  var TIERS = [
    { id: "settled", en: "Settled", ko: "맞음", enRange: "the payslip matches the terms", koRange: "급여명세서와 조건이 일치" },
    { id: "rounding", en: "Rounding", ko: "반올림 수준", enRange: "under 0.5% of expected pay", koRange: "받아야 할 금액의 0.5% 미만" },
    { id: "small", en: "A small leak", ko: "작은 새는 돈", enRange: "0.5% to 5% of expected pay", koRange: "받아야 할 금액의 0.5~5%" },
    { id: "owed", en: "Unpaid overtime", ko: "미지급 연장수당", enRange: "5% to 12% of expected pay", koRange: "받아야 할 금액의 5~12%" },
    { id: "large", en: "A second wage", ko: "두 번째 월급만큼", enRange: "12% or more of expected pay", koRange: "받아야 할 금액의 12% 이상" }
  ];

  function tierById(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i];
    return TIERS[0];
  }

  function tierIdFor(share, shortfall) {
    if (shortfall <= 0.005) return "settled";
    if (share < 0.005) return "rounding";
    if (share < 0.05) return "small";
    if (share < 0.12) return "owed";
    return "large";
  }

  /* ---------- assessment ---------- */

  function assess(input) {
    input = input || {};
    var rate = hourlyRate(input);
    var threshold = thresholdOf(input);
    var mult = multiplierOf(input);
    var currency = currencyById(input.currency).code;
    var today = isISO(input.today) ? input.today : todayISO();
    var lookback = num(input.lookbackMonths);
    if (lookback === null || lookback < 0) lookback = DEFAULTS.lookbackMonths;
    lookback = Math.round(lookback);
    var cutoff = lookback > 0 ? addMonths(today, -lookback) : null;

    var rows = (input.rows || []).map(function (r, i) {
      var c = rowCalc(r, input);
      var week = (r && typeof r.week === "string") ? r.week.trim() : "";
      var inWindow = true;
      if (cutoff && isISO(week)) inWindow = week >= cutoff;
      return {
        no: i + 1,
        week: week,
        note: (r && r.note) ? String(r.note).trim() : "",
        inWindow: inWindow,
        worked: c.worked, paidNormal: c.paidNormal, paidOT: c.paidOT,
        extra: c.extra, base: c.base,
        expected: c.expected, paid: c.paid, diff: c.diff,
        shortfall: c.shortfall, over: c.over
      };
    });
    rows.sort(function (a, b) {
      if (isISO(a.week) && isISO(b.week)) return a.week < b.week ? -1 : a.week > b.week ? 1 : 0;
      return a.no - b.no;
    });
    rows.forEach(function (r, i) { r.no = i + 1; });

    var total = {
      worked: 0, paidNormal: 0, paidOT: 0, extra: 0, expected: 0, paid: 0,
      shortfall: 0, over: 0, diff: 0,
      inWindowShortfall: 0, excludedShortfall: 0, inWindowWeeks: 0, extraValue: 0
    };
    rows.forEach(function (r) {
      total.worked += r.worked;
      total.paidNormal += r.paidNormal;
      total.paidOT += r.paidOT;
      total.extra += r.extra;
      total.expected += r.expected;
      total.paid += r.paid;
      total.diff += r.diff;
      total.shortfall += r.shortfall;
      total.over += r.over;
      if (r.inWindow) {
        total.inWindowShortfall += r.shortfall;
        total.inWindowWeeks += 1;
      } else {
        total.excludedShortfall += r.shortfall;
      }
      total.extraValue += r.extra * rate * mult;
    });
    ["worked", "paidNormal", "paidOT", "extra", "expected", "paid", "diff",
      "shortfall", "over", "inWindowShortfall", "excludedShortfall", "extraValue"].forEach(function (k) {
      total[k] = round2(total[k]);
    });

    var weeks = rows.length;
    var avgWorked = weeks ? total.worked / weeks : 0;
    var avgExtra = weeks ? total.extra / weeks : 0;
    var avgShortfall = weeks ? total.shortfall / weeks : 0;
    var annualisedShortfall = weeks ? avgShortfall * 52 : 0;
    var effectiveRate = total.worked > 0 ? total.paid / total.worked : 0;
    var expectedRate = total.worked > 0 ? total.expected / total.worked : 0;
    var share = total.expected > 0 ? total.shortfall / total.expected : 0;
    var net = total.expected - total.paid;

    var verdict;
    var tierId;
    if (weeks === 0) { verdict = "empty"; tierId = "settled"; }
    else if (total.shortfall <= 0.005) {
      verdict = (total.over > 0.005) ? "over" : "settled";
      tierId = "settled";
    } else { verdict = "owed"; tierId = tierIdFor(share, total.shortfall); }

    return {
      version: VERSION,
      currency: currency,
      today: today,
      rate: round4(rate),
      threshold: threshold,
      multiplier: mult,
      lookbackMonths: lookback,
      cutoff: cutoff,
      rows: rows,
      weeks: weeks,
      totals: total,
      avgWorked: round2(avgWorked),
      avgExtra: round2(avgExtra),
      avgShortfall: round2(avgShortfall),
      annualisedShortfall: round2(annualisedShortfall),
      effectiveRate: round4(effectiveRate),
      expectedRate: round4(expectedRate),
      share: share,
      net: round2(net),
      verdict: verdict,
      tier: tierId,
      tierName: tierById(tierId)
    };
  }

  /* ---------- evidence checklist ---------- */

  var EVIDENCE = [
    ["Your written contract or written statement of particulars (hours, rate, overtime terms)", "서면 근로계약서 또는 근로조건 서면(근무 시간, 시급, 연장근로 조건)"],
    ["Your payslips for the weeks in the ledger, showing the hours and rates on each line", "장부에 적은 주들의 급여명세서(각 줄의 시간과 단가가 보이는 것)"],
    ["Rotas, schedules and timesheets for the same weeks", "같은 주들의 근무표, 스케줄, 근무시간표"],
    ["Clock-in and clock-out records, or the app, door log or till report you use", "출퇴근 기록 또는 쓰는 앱·출입 기록·포스 기록"],
    ["Your own dated note of the hours you worked each day, written the same day", "매일 그날 적어 둔 근무 시간 메모(날짜 포함)"],
    ["Messages or emails that agreed the extra hours or asked you to stay", "추가 근무를 합의했거나 남아 달라고 한 문자·메신저·메일"],
    ["Anything showing work through a break or an early start", "휴게시간에 일했거나 일찍 시작한 것을 보여 주는 자료"],
    ["The overtime, time off in lieu or TOIL policy, or the staff handbook page", "연장근로·대체휴무(TOIL) 규정 또는 직원 안내서 해당 쪽"],
    ["Payroll's record of the overtime it paid, with dates", "급여팀이 지급한 연장수당 기록(날짜 포함)"],
    ["Bank statements showing the net pay you received", "실제 받은 실수령액이 보이는 은행 거래 내역"],
    ["Notes of what a manager said about the hours, with the date and their name", "근무 시간에 대해 관리자가 한 말 메모(날짜와 이름)"],
    ["Union representative notes, or the section of the handbook on overtime", "노조 대표 메모 또는 연장근로 관련 규정 부분"]
  ];

  function evidence(lang) {
    var ko = lang === "ko";
    return EVIDENCE.map(function (p, i) { return { no: i + 1, text: ko ? p[1] : p[0] }; });
  }

  /* ---------- questions for payroll ---------- */

  var QUESTIONS = [
    ["Which hours on my payslip were paid at the normal rate, and which at the overtime rate?", "제 급여명세서에서 어느 시간이 통상 시급이고 어느 시간이 연장 시급인가요?"],
    ["How do you define the overtime threshold for my role: per day, per week or per pay period?", "제 직무의 연장근로 기준 시간은 일 단위, 주 단위, 급여 기간 단위 중 어떻게 정하나요?"],
    ["Is my hourly rate calculated from base pay alone, or does it include my bonus and allowances?", "제 시급은 기본급만으로 계산하나요, 아니면 상여·수당도 포함하나요?"],
    ["Which multiplier was applied to the extra hours in the weeks I listed?", "제가 적은 주들의 추가 근무에는 어떤 배율이 적용됐나요?"],
    ["Please send me the rota, timesheet and clock records for those weeks.", "그 주들의 근무표, 근무시간표, 출퇴근 기록을 보내 주세요."],
    ["What is the process for a back payment, and how long does it take?", "소급 지급 절차는 어떻게 되고 얼마나 걸리나요?"],
    ["Was any of this time recorded as time off in lieu, and what is the balance?", "이 시간 중 대체휴무로 적힌 것이 있나요? 남은 잔액은 얼마인가요?"],
    ["If my role is treated as exempt from overtime, what is the basis in writing?", "제 직무가 연장수당 대상이 아니라고 본다면 그 근거를 서면으로 알려 주세요."],
    ["Will raising this change my hours, shifts or schedule?", "이 문제를 제기하면 근무 시간이나 교대, 스케줄이 바뀌나요?"],
    ["Please reply in writing with the figures and how you calculated them.", "금액과 계산 방법을 서면으로 회신해 주세요."]
  ];

  function questions(lang) {
    var ko = lang === "ko";
    return QUESTIONS.map(function (p, i) { return { no: i + 1, text: ko ? p[1] : p[0] }; });
  }

  /* ---------- letters ---------- */

  function dateSpan(res, lang) {
    var dated = res.rows.filter(function (r) { return isISO(r.week); });
    if (!dated.length) return lang === "ko" ? "기간" : "the period in the ledger";
    var first = dated[0].week;
    var last = dated[dated.length - 1].week;
    return fmtDate(first, lang) + " " + (lang === "ko" ? "부터 " : "to ") + fmtDate(last, lang);
  }

  function subjectOf(kind, details, res, lang) {
    var ko = lang === "ko";
    var span = dateSpan(res, lang);
    if (kind === "claim") {
      return ko ? "연장수당 미지급분 지급 청구: " + span
        : "Formal claim for unpaid overtime and premium pay: " + span;
    }
    if (kind === "escalation") {
      return ko ? "임금 미지급 신고 요약: " + span
        : "Summary for a pay complaint: unpaid overtime, " + span;
    }
    return ko ? "급여 확인 요청: 근무 시간과 연장수당, " + span
      : "Query about my pay: hours worked and overtime, " + span;
  }

  function lineTable(res, lang) {
    var ko = lang === "ko";
    var cur = res.currency;
    var out = [];
    res.rows.forEach(function (r) {
      var w = isISO(r.week) ? fmtDate(r.week, lang) : (r.week || (ko ? "주 " : "week ") + r.no);
      if (ko) {
        out.push("- " + w + ": 근무 " + fmtHours(r.worked, "ko") + ", 통상 " + fmtHours(r.paidNormal, "ko") +
          ", 연장 " + fmtHours(r.paidOT, "ko") + ", 차액 " + fmtMoney(r.diff, cur));
      } else {
        out.push("- " + w + ": worked " + fmtHours(r.worked, "en") + ", paid at normal rate " + fmtHours(r.paidNormal, "en") +
          ", at overtime rate " + fmtHours(r.paidOT, "en") + ", difference " + fmtMoney(r.diff, cur));
      }
    });
    return out;
  }

  function letter(kind, details, res, lang) {
    details = details || {};
    lang = lang === "ko" ? "ko" : "en";
    var ko = lang === "ko";
    var cur = res.currency;
    var money = function (n) { return fmtMoney(n, cur); };
    var name = (details.name || "").trim() || (ko ? "[이름]" : "[Your name]");
    var employer = (details.employer || "").trim() || (ko ? "[회사명]" : "[Employer]");
    var role = (details.role || "").trim();
    var payroll = (details.payroll || "").trim() || (ko ? "급여팀" : "Payroll");
    var ref = (details.ref || "").trim();
    var today = res.today;
    var replyBy = addDays(today, 14);
    var escBy = addDays(today, 28);
    var span = dateSpan(res, lang);
    var t = res.totals;
    var L = [];

    if (ko) {
      L.push("수신: " + payroll + " (" + employer + ")");
      L.push("제목: " + subjectOf(kind, details, res, lang));
      L.push("날짜: " + fmtDate(today, "ko"));
      L.push("");
      L.push("안녕하세요. 저는 " + employer + "에서 " + (role || "[직무]") + "(으)로 일하는 " + name + "입니다." +
        (ref ? " 사번은 " + ref + "입니다." : ""));
      L.push("");
      if (kind === "query") {
        L.push("제 급여명세서의 시간을 확인해 주셨으면 합니다. 제 계약은 주 " + thresholdOfText(res) +
          "시간에 시간당 " + money(res.rate) + ", 연장근로는 통상 시급의 " + res.multiplier + "배입니다.");
        L.push(span + " 기준 " + res.weeks + "주 동안 저는 모두 " + fmtHours(t.worked, "ko") + "를 일했습니다. 급여명세서는 통상 시급 기준 " +
          fmtHours(t.paidNormal, "ko") + ", 연장 시급 기준 " + fmtHours(t.paidOT, "ko") + "를 지급했습니다.");
        L.push("");
        L.push("제 계산으로는 연장근로가 모두 " + fmtHours(t.extra, "ko") + "이고, 계약 조건대로라면 " + money(t.expected) +
          "을 받아야 하지만 실제 지급액은 " + money(t.paid) + "입니다. 차액은 " + money(t.shortfall) + "입니다.");
      } else if (kind === "claim") {
        L.push("제 급여명세서와 근무 기록을 대조한 결과, 계약 조건에 따른 금액과 실제 지급액 사이에 차액이 있어 지급을 청구드립니다.");
        L.push("제 계약은 주 " + thresholdOfText(res) + "시간에 시간당 " + money(res.rate) + ", 연장근로는 통상 시급의 " +
          res.multiplier + "배입니다. " + span + " 기준 " + res.weeks + "주 동안 저는 " + fmtHours(t.worked, "ko") +
          "를 일했습니다. 조건대로라면 " + money(t.expected) + "이지만 실제 지급액은 " + money(t.paid) + "입니다.");
        L.push("");
        L.push("따라서 미지급 차액 " + money(t.shortfall) + "의 지급을 요청드립니다. " + fmtDate(replyBy, "ko") +
          "까지 서면으로 회신해 주시고, 다음 급여일에 함께 정산해 주시기 바랍니다.");
        L.push("회신이 없으면 회사 내 고충 처리 절차, 노조 또는 관할 노동기관을 통해 확인하겠습니다.");
      } else {
        L.push("제 근무 시간과 급여 지급 내역에 대한 요약입니다. 계약 조건에 따른 금액과 실제 지급액의 차이를 확인해 주시기 바랍니다.");
        L.push("계약 조건: 주 " + thresholdOfText(res) + "시간, 시간당 " + money(res.rate) + ", 연장근로 배율 " + res.multiplier + "배.");
        L.push("기간: " + span + " (" + res.weeks + "주). 근무 " + fmtHours(t.worked, "ko") + ", 조건상 지급액 " +
          money(t.expected) + ", 실제 지급액 " + money(t.paid) + ", 차액 " + money(t.shortfall) + ".");
        L.push("");
        L.push("지금까지의 진행: " + fmtDate(today, "ko") + " 임금 내역 확인 요청을 보냈고, 서면 회신을 기다리고 있습니다.");
        L.push("요청 사항: 회사의 급여 기록, 근무표, 출퇴근 기록을 확인해 주시고, 미지급 차액 " + money(t.shortfall) +
          "의 지급 여부와 지급 시기를 서면으로 알려 주시기 바랍니다.");
      }
      L.push("");
      L.push("주별 내역:");
      lineTable(res, ko ? "ko" : "en").forEach(function (s) { L.push(s); });
      L.push("");
      L.push("합계: 조건상 지급액 " + money(t.expected) + " · 실제 지급액 " + money(t.paid) + " · 차액 " + money(t.shortfall) +
        " · 연장근로 " + fmtHours(t.extra, "ko"));
      L.push("");
      L.push("첨부: 급여명세서, 근무표·출퇴근 기록, 근무 시간 메모.");
      L.push("");
      L.push("감사합니다.");
      L.push(name);
      L.push("연락처: [전화·이메일]");
    } else {
      L.push("To: " + payroll + ", " + employer);
      L.push("Subject: " + subjectOf(kind, details, res, lang));
      L.push("Date: " + fmtDate(today, "en"));
      L.push("");
      L.push("Dear " + payroll + ",");
      L.push("");
      L.push("I work at " + employer + " as " + (role || "[role]") + ". My name is " + name + "." +
        (ref ? " My employee reference is " + ref + "." : ""));
      L.push("");
      if (kind === "query") {
        L.push("I am writing to ask you to check the hours on my payslips. My terms pay " + money(res.rate) +
          " an hour for " + thresholdOfText(res) + " hours a week, with overtime paid at " + res.multiplier + " times the regular rate.");
        L.push("In the " + res.weeks + " weeks from " + span + " I worked " + fmtHours(t.worked, "en") +
          ". My payslips paid " + fmtHours(t.paidNormal, "en") + " at the normal rate and " + fmtHours(t.paidOT, "en") + " at the overtime rate.");
        L.push("");
        L.push("On my arithmetic the overtime hours come to " + fmtHours(t.extra, "en") + ". The terms pay " + money(t.expected) +
          " and the payslips paid " + money(t.paid) + ", a difference of " + money(t.shortfall) + ".");
      } else if (kind === "claim") {
        L.push("I have checked my payslips against the hours I worked, and the terms of my contract pay more than I received. I am writing to claim the difference.");
        L.push("My terms pay " + money(res.rate) + " an hour for " + thresholdOfText(res) + " hours a week, with overtime at " +
          res.multiplier + " times the regular rate. In the " + res.weeks + " weeks from " + span + " I worked " +
          fmtHours(t.worked, "en") + ". The terms pay " + money(t.expected) + " and the payslips paid " + money(t.paid) + ".");
        L.push("");
        L.push("I am asking for the unpaid difference of " + money(t.shortfall) + " to be paid with my next pay. Please reply in writing by " +
          fmtDate(replyBy, "en") + " with your calculation and the date of payment.");
        L.push("If I have no written reply by then, I will raise the matter through the company grievance procedure, a union representative or the labour authority for my area.");
      } else {
        L.push("This is a summary of a pay query about my hours and what my payslips paid. I am asking for the difference to be checked and paid.");
        L.push("Terms: " + thresholdOfText(res) + " hours a week at " + money(res.rate) + " an hour, overtime at " + res.multiplier + " times the regular rate.");
        L.push("Period: " + span + " (" + res.weeks + " weeks). Hours worked " + fmtHours(t.worked, "en") + ". Pay under the terms " +
          money(t.expected) + ". Paid " + money(t.paid) + ". Difference " + money(t.shortfall) + ".");
        L.push("");
        L.push("Steps taken so far: I sent a written query to payroll on " + fmtDate(today, "en") + " and am waiting for a written reply.");
        L.push("What I am asking for: that the company's pay, rota and clock records for these weeks are checked, and that I am told in writing whether the unpaid difference of " +
          money(t.shortfall) + " will be paid and when.");
      }
      L.push("");
      L.push("Week by week:");
      lineTable(res, "en").forEach(function (s) { L.push(s); });
      L.push("");
      L.push("Total: pay under the terms " + money(t.expected) + " · paid " + money(t.paid) + " · difference " + money(t.shortfall) +
        " · overtime hours " + fmtHours(t.extra, "en"));
      L.push("");
      L.push("Attached: payslips, rota and clock records, and my own dated note of the hours.");
      L.push("");
      L.push("Yours sincerely,");
      L.push(name);
      L.push("Contact: [phone / email]");
    }
    return L.join("\n");
  }

  function thresholdOfText(res) {
    var t = res.threshold;
    return (Math.round(t) === t) ? String(t) : String(t);
  }

  function letterSubject(kind, details, res, lang) {
    return subjectOf(kind || "query", details || {}, res, lang === "ko" ? "ko" : "en");
  }

  /* ---------- calendar ---------- */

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
    var cur = res.currency;
    var money = function (n) { return fmtMoney(n, cur); };
    var employer = (details.employer || "").trim() || L("payroll", "급여팀");
    var amount = money(res.totals.shortfall);
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "PRODID:-//Owed//Pay-check desk//" + lang.toUpperCase(),
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(L("Owed pay dates", "Owed 급여 확인 일정")),
      "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD",
      "DTSTART:19700101T000000", "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900",
      "TZNAME:KST", "END:STANDARD", "END:VTIMEZONE"
    ];
    var events = [
      {
        id: "send", date: addDays(today, 1),
        summary: L("Send the pay query to " + employer, employer + "에 급여 확인 요청 보내기"),
        desc: L("Send the query letter with the week table and the payslips. Keep a copy and a note of the date.", "주별 표와 급여명세서를 첨부해 확인 요청서를 보내세요. 사본과 보낸 날짜를 남기세요.") +
          "\n" + L("Difference on the ledger: ", "장부상 차액: ") + amount
      },
      {
        id: "reply", date: addDays(today, 14),
        summary: L("Written reply due from " + employer, employer + " 서면 회신 기한"),
        desc: L("The date asked for in the letter. If no written reply has arrived, send the formal claim.", "편지에 적은 회신 기한입니다. 서면 회신이 없으면 정식 청구서를 보내세요.")
      },
      {
        id: "escalate", date: addDays(today, 28),
        summary: L("Escalate if still unpaid", "아직 지급되지 않았으면 다음 단계로"),
        desc: L("Send the complaint summary to a union representative, the company grievance stage or the labour authority for your area. Deadlines differ by country: check the limit that applies to you.", "노조 대표, 회사 고충 절차, 관할 노동기관에 신고 요약을 보내세요. 기한은 국가마다 다르므로 해당 지역의 제한 기간을 확인하세요.")
      }
    ];
    events.forEach(function (ev) {
      if (!ev.date) return;
      var end = addDays(ev.date, 1);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:owed-" + ev.id + "-" + compactDate(ev.date) + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + compactDate(ev.date));
      lines.push("DTEND;VALUE=DATE:" + compactDate(end));
      lines.push("SUMMARY:" + icsEscape(ev.summary));
      lines.push("DESCRIPTION:" + icsEscape(ev.desc));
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
      ko ? "주 시작일" : "week beginning",
      ko ? "근무 시간" : "hours worked",
      ko ? "기준 시간" : "overtime threshold",
      ko ? "연장 시간" : "overtime hours",
      ko ? "통상 시급 시간" : "paid at normal rate",
      ko ? "연장 시급 시간" : "paid at overtime rate",
      ko ? "조건상 지급액" : "pay under the terms",
      ko ? "실제 지급액" : "payslip paid",
      ko ? "차액" : "difference",
      ko ? "통화" : "currency",
      ko ? "메모" : "note"
    ]];
    res.rows.forEach(function (r) {
      rows.push([
        r.week, r.worked, res.threshold, r.extra, r.paidNormal, r.paidOT,
        r.expected, r.paid, r.diff, cur, r.note
      ]);
    });
    rows.push([ko ? "합계" : "total", res.totals.worked, "", res.totals.extra, res.totals.paidNormal, res.totals.paidOT,
      res.totals.expected, res.totals.paid, res.totals.shortfall, cur, ""]);
    rows.push([ko ? "미지급 차액" : "unpaid difference", "", "", "", "", "", "", "", res.totals.shortfall, cur, ""]);
    rows.push([ko ? "연간 환산" : "annualised at this pace", "", "", "", "", "", "", res.annualisedShortfall, cur, ""]);
    rows.push([ko ? "시급" : "regular rate", res.rate, "", "", "", "", "", "", "", cur, ""]);
    rows.push([ko ? "기준" : "terms", ko ? "주 " + res.threshold + "시간, 연장 " + res.multiplier + "배" : res.threshold + " h/week, overtime x" + res.multiplier, "", "", "", "", "", "", "", "", ""]);
    return "\ufeff" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  /* ---------- worked examples ---------- */

  function weeksBack(today, n) {
    var arr = [];
    for (var i = n - 1; i >= 0; i--) arr.push(addDays(today, -7 * (i + 1)));
    return arr;
  }

  var EXAMPLE_DEFS = [
    {
      id: "retail",
      name: { en: "Retail, 45 hours on an hourly wage", ko: "판매직, 시급제로 주 45시간" },
      note: { en: "Six weeks at 45 hours, paid for 40", ko: "6주 동안 45시간 근무, 40시간만 지급" },
      input: {
        currency: "USD", payType: "hourly", rate: 18, weeklyHours: 40,
        threshold: 40, multiplier: 1.5, lookbackMonths: 24,
        details: { name: "", employer: "Northside Retail", role: "Sales assistant", payroll: "Payroll", ref: "" },
        row: { worked: 45, paidNormal: 40, paidOT: 0, note: "Closed late" },
        count: 6
      }
    },
    {
      id: "salary",
      name: { en: "Salaried, 50 hours for ten weeks", ko: "월급제, 10주 동안 주 50시간" },
      note: { en: "$52,000 a year, no overtime paid", ko: "연봉 $52,000, 연장수당 없음" },
      input: {
        currency: "USD", payType: "salary", salary: 52000, salaryPeriod: "annual", weeklyHours: 40,
        threshold: 40, multiplier: 1.5, lookbackMonths: 24,
        details: { name: "", employer: "Harbor Logistics", role: "Coordinator", payroll: "Payroll", ref: "" },
        row: { worked: 50, paidNormal: 40, paidOT: 0, note: "Peak season" },
        count: 10
      }
    },
    {
      id: "plain",
      name: { en: "Overtime paid at the plain rate", ko: "연장근로를 통상 시급으로만 지급" },
      note: { en: "Extra hours paid, the half premium missing", ko: "추가 시간은 지급, 할증분만 빠짐" },
      input: {
        currency: "GBP", payType: "hourly", rate: 20, weeklyHours: 37.5,
        threshold: 37.5, multiplier: 1.5, lookbackMonths: 24,
        details: { name: "", employer: "Cedar Care", role: "Support worker", payroll: "Payroll", ref: "" },
        row: { worked: 42.5, paidNormal: 42.5, paidOT: 0, note: "Paid at plain rate" },
        count: 4
      }
    },
    {
      id: "partial",
      name: { en: "Half the overtime paid", ko: "연장근로 절반만 지급" },
      note: { en: "Eight extra hours, four paid at 1.25", ko: "연장 8시간 중 4시간만 1.25배 지급" },
      input: {
        currency: "EUR", payType: "hourly", rate: 22, weeklyHours: 38,
        threshold: 38, multiplier: 1.25, lookbackMonths: 24,
        details: { name: "", employer: "Rheinlager GmbH", role: "Warehouse operator", payroll: "Payroll", ref: "" },
        row: { worked: 46, paidNormal: 38, paidOT: 4, note: "One of two shifts paid" },
        count: 3
      }
    },
    {
      id: "clean",
      name: { en: "A payslip that matches", ko: "조건과 맞는 급여명세서" },
      note: { en: "42 hours under a 44-hour threshold", ko: "기준 44시간 아래 42시간 근무" },
      input: {
        currency: "CAD", payType: "hourly", rate: 28, weeklyHours: 44,
        threshold: 44, multiplier: 1.5, lookbackMonths: 24,
        details: { name: "", employer: "Maple Fab", role: "Fabricator", payroll: "Payroll", ref: "" },
        row: { worked: 42, paidNormal: 42, paidOT: 0, note: "" },
        count: 4
      }
    }
  ];

  function examples(lang, today) {
    lang = lang === "ko" ? "ko" : "en";
    var day = today || todayISO();
    return EXAMPLE_DEFS.map(function (ex) {
      var weeks = weeksBack(day, ex.input.count);
      var inp = JSON.parse(JSON.stringify(ex.input));
      inp.lang = lang;
      inp.today = day;
      inp.rows = weeks.map(function (w) {
        var r = JSON.parse(JSON.stringify(ex.input.row));
        r.week = w;
        r.note = "";
        return r;
      });
      return { id: ex.id, name: ex.name[lang], note: ex.note[lang], input: inp };
    });
  }

  return {
    VERSION: VERSION,
    CURRENCIES: CURRENCIES,
    DEFAULTS: DEFAULTS,
    TIERS: TIERS,
    currencyById: currencyById,
    tierById: tierById,
    hourlyRate: hourlyRate,
    rowCalc: rowCalc,
    assess: assess,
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
    examples: examples,
    fmtMoney: fmtMoney,
    fmtHours: fmtHours,
    fmtPct: fmtPct,
    fmtDate: fmtDate,
    isoToUTC: isoToUTC,
    addDays: addDays,
    addMonths: addMonths,
    isISO: isISO,
    todayISO: todayISO,
    num: num,
    round2: round2,
    round4: round4
  };
});
