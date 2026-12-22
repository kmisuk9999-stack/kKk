/* ------------------------------------------------------------------
   Bureau: core engine (original, dependency-free, no network).

   One credit report error can sit on Equifax, Experian and TransUnion
   at the same time. Bureau is a credit report error desk: it takes the
   items from your own credit report, works out when each one reaches
   the end of its reporting period under the Fair Credit Reporting Act
   (7 years from the first delinquency, with 180 days added for a
   collection or charge-off; 10 years for a bankruptcy), sets what is
   in dispute and across which bureaus, and drafts the letters and the
   deadline calendar.

   It does not pull a credit report, does not read one, does not decide
   whether an item is accurate, and does not give legal advice. Every
   figure is arithmetic on the dates and amounts the user enters;
   nothing leaves the tab.

   Exported as `BureauCore` in the browser and as a CommonJS module
   for a test runner.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BureauCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var VERSION = "1.0.0";

  /* ---------- the three nationwide bureaus ---------- */

  var REPORTS = [
    { id: "eq", name: "Equifax", ko: "에퀴팩스", addr: ["Equifax Information Services LLC", "P.O. Box 740256, Atlanta, GA 30374-0256"] },
    { id: "ex", name: "Experian", ko: "엑스페리안", addr: ["Experian", "P.O. Box 4500, Allen, TX 75013"] },
    { id: "tu", name: "TransUnion", ko: "트랜스유니언", addr: ["TransUnion Consumer Solutions", "P.O. Box 2000, Chester, PA 19016"] }
  ];
  var REPORT_BY_ID = {};
  REPORTS.forEach(function (r) { REPORT_BY_ID[r.id] = r; });
  function reportById(id) { return REPORT_BY_ID[id] || null; }

  /* ---------- account types ---------- */

  var TYPES = [
    { id: "credit_card", en: "Credit card", ko: "신용카드" },
    { id: "auto_loan", en: "Auto loan", ko: "자동차 할부" },
    { id: "mortgage", en: "Mortgage", ko: "주택담보대출" },
    { id: "student_loan", en: "Student loan", ko: "학자금 대출" },
    { id: "personal_loan", en: "Personal loan", ko: "개인 신용대출" },
    { id: "collection", en: "Collection", ko: "추심 채권" },
    { id: "medical", en: "Medical bill", ko: "의료비" },
    { id: "utility", en: "Utility or phone", ko: "공과금·통신" },
    { id: "public_record", en: "Public record", ko: "공적 기록" },
    { id: "inquiry", en: "Hard inquiry", ko: "하드 조회" }
  ];
  var TYPE_BY_ID = {};
  TYPES.forEach(function (t) { TYPE_BY_ID[t.id] = t; });
  function typeById(id) { return TYPE_BY_ID[id] || TYPES[0]; }

  /* ---------- what the report shows ---------- */

  var STATUSES = [
    { id: "late30", en: "30 days late", ko: "30일 연체", rule: "late7" },
    { id: "late60", en: "60 days late", ko: "60일 연체", rule: "late7" },
    { id: "late90", en: "90 days late", ko: "90일 연체", rule: "late7" },
    { id: "late120", en: "120+ days late", ko: "120일 이상 연체", rule: "late7" },
    { id: "chargeoff", en: "Charged off", ko: "대손 처리(charge-off)", rule: "delinq180" },
    { id: "collection", en: "Collection", ko: "추심", rule: "delinq180" },
    { id: "bankruptcy", en: "Bankruptcy", ko: "파산", rule: "bk10" },
    { id: "judgment", en: "Judgment", ko: "판결", rule: "judg7" },
    { id: "taxlien", en: "Paid tax lien", ko: "납부한 세금 유치권", rule: "lien7" },
    { id: "repo", en: "Repossession", ko: "차량 회수", rule: "event7" },
    { id: "foreclosure", en: "Foreclosure", ko: "주택 압류", rule: "event7" },
    { id: "current", en: "Current", ko: "정상", rule: null }
  ];
  var STATUS_BY_ID = {};
  STATUSES.forEach(function (s) { STATUS_BY_ID[s.id] = s; });
  function statusById(id) { return STATUS_BY_ID[id] || STATUSES[STATUSES.length - 1]; }

  /* ---------- what you say is wrong ---------- */

  var CLAIMS = [
    { id: "none", en: "No claim marked", ko: "표시한 문제 없음" },
    { id: "notmine", en: "Not my account", ko: "내 계정이 아님" },
    { id: "idtheft", en: "Identity theft (opened by someone else)", ko: "명의 도용(다른 사람이 개설)" },
    { id: "paid", en: "Paid or settled, still showing a balance", ko: "완납·합의했는데 잔액이 남음" },
    { id: "neverlate", en: "Never late (payment history wrong)", ko: "연체한 적 없음(상환 이력 오류)" },
    { id: "wrongbalance", en: "Balance is wrong", ko: "잔액이 틀림" },
    { id: "duplicate", en: "Reported twice (duplicate)", ko: "두 번 보고됨(중복)" },
    { id: "obsolete", en: "Too old (past the reporting period)", ko: "기한 지남(보고 기간 종료)" },
    { id: "closedbyme", en: "Closed by me, still shown open", ko: "내가 해지했는데 열려 있음" },
    { id: "bankruptcy", en: "Included in bankruptcy or discharged", ko: "파산에 포함·면책됨" },
    { id: "wrongdate", en: "Wrong dates (opened, first delinquency, last payment)", ko: "날짜 오류(개설일·첫 연체일·최종 납부일)" },
    { id: "reaged", en: "Re-aged (first delinquency moved forward)", ko: "연체일 재설정(첫 연체일이 뒤로 밀림)" },
    { id: "inquiry", en: "Unauthorized hard inquiry", ko: "동의 없는 하드 조회" }
  ];
  var CLAIM_BY_ID = {};
  CLAIMS.forEach(function (c) { CLAIM_BY_ID[c.id] = c; });
  function claimById(id) { return CLAIM_BY_ID[id] || CLAIMS[0]; }

  var PRIOR = [
    { id: "no", en: "No prior dispute", ko: "이전 다툼 없음" },
    { id: "verified", en: "Yes: verified", ko: "예: 확인됨" },
    { id: "pending", en: "Yes: pending", ko: "예: 결과 대기" },
    { id: "changed", en: "Yes: corrected", ko: "예: 일부 수정" },
    { id: "deleted", en: "Yes: deleted", ko: "예: 삭제됨" }
  ];
  var PRIOR_BY_ID = {};
  PRIOR.forEach(function (p) { PRIOR_BY_ID[p.id] = p; });
  function priorById(id) { return PRIOR_BY_ID[id] || PRIOR[0]; }

  var ACTIONS = [
    { id: "none", en: "Record only", ko: "기록만" },
    { id: "dispute", en: "Dispute", ko: "이의 제기" },
    { id: "obsolete", en: "Past the period: delete", ko: "기한 지남: 삭제 대상" },
    { id: "block", en: "Identity theft block", ko: "명의 도용 차단" }
  ];
  var ACTION_BY_ID = {};
  ACTIONS.forEach(function (a) { ACTION_BY_ID[a.id] = a; });
  function actionById(id) { return ACTION_BY_ID[id] || ACTIONS[0]; }

  /* ---------- tiers ---------- */

  var TIERS = [
    { id: "clean", en: "Nothing flagged", ko: "걸리는 항목 없음" },
    { id: "check", en: "A date is missing", ko: "날짜가 비어 있음" },
    { id: "dispute", en: "Dispute ready", ko: "이의 준비됨" },
    { id: "strong", en: "A multi-item case", ko: "여러 항목 이의" },
    { id: "urgent", en: "Delete now", ko: "지금 삭제 대상" }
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

  function fmtMoney(n, code) {
    code = code || "USD";
    if (n === null || n === undefined || !isFinite(n)) return "";
    var sym = code === "USD" ? "$" : (code === "GBP" ? "£" : (code === "EUR" ? "€" : code + " "));
    var frac = Math.abs(n - Math.round(n)) < 0.0001 ? 0 : 2;
    var r = Math.abs(n).toFixed(frac).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (n < 0 ? "-" : "") + sym + r;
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

  function isISO(s) { return typeof s === "string" && isoToUTC(s) !== null; }

  function addDays(iso, n) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    return utcToISO(t + n * 86400000);
  }

  /* Calendar years, clamped to the last day of the month: 29 February
     plus one year lands on 28 February (a Sunday in 2027, but the
     reporting period is a date, not a court filing). */
  function addYears(iso, years) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    var d = new Date(t);
    var y = d.getUTCFullYear() + years, m = d.getUTCMonth(), day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return utcToISO(Date.UTC(y, m, Math.min(day, last)));
  }

  function addMonths(iso, months) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    var d = new Date(t);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + months, day = d.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return utcToISO(Date.UTC(y, m, Math.min(day, last)));
  }

  /* Weekdays only: Saturday and Sunday are skipped, federal holidays
     are not modelled. The FCRA's 5-business-day and 4-business-day
     periods run this way in practice when a holiday falls inside. */
  function addBusinessDays(iso, n) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    var left = Math.max(0, Math.floor(n));
    var guard = 0;
    while (left > 0 && guard < 400) {
      t += 86400000;
      var wd = new Date(t).getUTCDay();
      if (wd !== 0 && wd !== 6) left -= 1;
      guard += 1;
    }
    return utcToISO(t);
  }

  function isWeekend(iso) {
    var t = isoToUTC(iso);
    if (t === null) return false;
    var wd = new Date(t).getUTCDay();
    return wd === 0 || wd === 6;
  }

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

  function fmtMonthYear(iso, lang) {
    if (!isISO(iso)) return iso || "";
    var d = new Date(isoToUTC(iso));
    if (lang === "ko") return d.getUTCFullYear() + "년 " + (d.getUTCMonth() + 1) + "월";
    return MONTHS_EN[d.getUTCMonth()].slice(0, 3) + " " + d.getUTCFullYear();
  }

  /* ---------- the reporting period (15 U.S.C. 1681c) ---------- */

  var RULE_TEXT = {
    delinq180: {
      en: "7 years from the first delinquency, and the 7 years begins 180 days after it",
      ko: "첫 연체일부터 7년. 7년 기간은 그 첫 연체일에서 180일이 지난 날부터 시작",
      cite: "15 U.S.C. 1681c(a)(4), (c)(1)"
    },
    late7: {
      en: "7 years from the late payment",
      ko: "연체가 기록된 날부터 7년",
      cite: "15 U.S.C. 1681c(a)(5)"
    },
    bk10: {
      en: "10 years from the order for relief or adjudication",
      ko: "면책·파산 개시 결정일부터 10년",
      cite: "15 U.S.C. 1681c(a)(1)"
    },
    judg7: {
      en: "7 years from the date of entry, or until the governing statute of limitations expires if that is longer",
      ko: "기록된 날부터 7년. 해당 소멸시효가 더 길면 그때까지",
      cite: "15 U.S.C. 1681c(a)(2)"
    },
    lien7: {
      en: "7 years from the date the tax lien was paid",
      ko: "세금 유치권을 납부한 날부터 7년",
      cite: "15 U.S.C. 1681c(a)(3)"
    },
    event7: {
      en: "7 years from the event (repossession or foreclosure)",
      ko: "사건 발생일(차량 회수·주택 압류)부터 7년",
      cite: "15 U.S.C. 1681c(a)(5)"
    }
  };

  function reportingPeriod(item) {
    var st = statusById(item && item.status).id;
    var rule = statusById(st).rule;
    if (!rule) return null;
    var base = null;
    if (rule === "delinq180" || rule === "late7") base = isISO(item.dofd) ? item.dofd : null;
    else base = isISO(item.eventDate) ? item.eventDate : null;
    if (!base) return null;
    var text = RULE_TEXT[rule];
    if (rule === "delinq180") {
      var start = addDays(base, 180);
      return { rule: rule, base: base, start: start, years: 7, end: addYears(start, 7), en: text.en, ko: text.ko, cite: text.cite };
    }
    if (rule === "bk10") return { rule: rule, base: base, start: base, years: 10, end: addYears(base, 10), en: text.en, ko: text.ko, cite: text.cite };
    return { rule: rule, base: base, start: base, years: 7, end: addYears(base, 7), en: text.en, ko: text.ko, cite: text.cite };
  }

  /* ---------- one item ---------- */

  function itemCalc(item, ctx) {
    item = item || {};
    ctx = ctx || {};
    var today = isISO(ctx.today) ? ctx.today : todayISO();
    var status = statusById(item.status);
    var type = typeById(item.type);
    var claim = claimById(item.claim);

    var balance = num(item.balance);
    if (balance === null || balance < 0) balance = 0;
    balance = round2(balance);

    var bureaus = [];
    (Array.isArray(item.bureaus) ? item.bureaus : []).forEach(function (b) {
      if (reportById(b) && bureaus.indexOf(b) === -1) bureaus.push(b);
    });

    var period = reportingPeriod({ status: status.id, dofd: item.dofd, eventDate: item.eventDate });
    var end = period ? period.end : null;
    var daysToEnd = end ? daysBetween(today, end) : null;
    var obsoleteNow = daysToEnd !== null && daysToEnd < 0;
    var nearEnd = daysToEnd !== null && daysToEnd >= 0 && daysToEnd <= 180;

    var priorRaw = typeof item.disputedBefore === "string" ? item.disputedBefore : "no";
    var disputedBefore = PRIOR_BY_ID[priorRaw] ? priorRaw : "no";
    var disputedDate = isISO(item.disputedDate) ? item.disputedDate : null;

    var action;
    if (claim.id === "idtheft") action = "block";
    else if (obsoleteNow) action = "obsolete";
    else if (claim.id !== "none") action = "dispute";
    else action = "none";

    var missing = [];
    var needsPeriod = claim.id === "obsolete" || claim.id === "reaged" || claim.id === "wrongdate";
    if (action !== "block" && claim.id !== "none" && needsPeriod && !period) missing.push("date");
    if (action !== "none" && bureaus.length === 0) missing.push("bureau");

    var disputed = (action === "dispute" || action === "obsolete" || action === "block") ? balance : 0;

    return {
      no: 0,
      creditor: String(item.creditor || "").trim(),
      account: String(item.account || "").trim(),
      type: type.id,
      typeName: type,
      status: status.id,
      statusName: status,
      balance: balance,
      dofd: isISO(item.dofd) ? item.dofd : null,
      eventDate: isISO(item.eventDate) ? item.eventDate : null,
      opened: isISO(item.opened) ? item.opened : null,
      bureaus: bureaus,
      claim: claim.id,
      claimName: claim,
      disputedBefore: disputedBefore,
      disputedDate: disputedDate,
      note: String(item.note || "").trim(),
      period: period,
      endDate: end,
      daysToEnd: daysToEnd,
      obsoleteNow: obsoleteNow,
      nearEnd: nearEnd,
      action: action,
      actionName: actionById(action),
      disputed: round2(disputed),
      missing: missing
    };
  }

  /* ---------- assessment ---------- */

  function assess(input) {
    input = input || {};
    var today = isISO(input.today) ? input.today : todayISO();
    var details = input.details || {};
    var freeReport = details.freeReport === "yes";

    var items = (input.items || []).map(function (r, i) {
      var c = itemCalc(r, { today: today });
      c.no = i + 1;
      return c;
    });

    var t = {
      balance: 0, disputed: 0,
      block: 0, obsolete: 0, dispute: 0, none: 0,
      blockAmount: 0, obsoleteAmount: 0, disputeAmount: 0,
      missing: 0, missingDate: 0, nearEnd: 0, verifiedBefore: 0, priorAny: 0,
      bureausHit: 0
    };
    items.forEach(function (r) {
      t.balance += r.balance;
      t.disputed += r.disputed;
      t[r.action] += 1;
      if (r.action === "block") t.blockAmount += r.disputed;
      if (r.action === "obsolete") t.obsoleteAmount += r.disputed;
      if (r.action === "dispute") t.disputeAmount += r.disputed;
      if (r.missing.length) t.missing += 1;
      if (r.missing.indexOf("date") !== -1) t.missingDate += 1;
      if (r.nearEnd) t.nearEnd += 1;
      if (r.action !== "none" && r.disputedBefore === "verified") t.verifiedBefore += 1;
      if (r.action !== "none" && r.disputedBefore !== "no") t.priorAny += 1;
    });
    ["balance", "disputed", "blockAmount", "obsoleteAmount", "disputeAmount"].forEach(function (k) { t[k] = round2(t[k]); });

    var disputedCount = t.block + t.obsolete + t.dispute;

    var bureauStats = {};
    REPORTS.forEach(function (b) {
      var s = { id: b.id, count: 0, amount: 0, items: [] };
      items.forEach(function (r) {
        if (r.action !== "none" && r.bureaus.indexOf(b.id) !== -1) {
          s.count += 1; s.amount += r.disputed; s.items.push(r.no);
        }
      });
      s.amount = round2(s.amount);
      bureauStats[b.id] = s;
    });
    t.bureausHit = REPORTS.filter(function (b) { return bureauStats[b.id].count > 0; }).length;

    var furnishers = [];
    items.forEach(function (r) {
      if (r.action === "none") return;
      var name = r.creditor || ("Item " + r.no);
      if (furnishers.indexOf(name) === -1) furnishers.push(name);
    });

    var sendNow = [];
    REPORTS.forEach(function (b) {
      if (bureauStats[b.id].count > 0) {
        sendNow.push({ kind: "bureau", key: "bureau:" + b.id, bureau: b.id, title: b.name + " dispute letter", titleKo: b.ko + " 이의 편지" });
      }
    });
    furnishers.forEach(function (f) {
      sendNow.push({ kind: "furnisher", key: "furnisher:" + f, creditor: f, title: "Direct dispute: " + f, titleKo: "직접 이의: " + f });
    });
    if (t.block > 0) sendNow.push({ kind: "block", key: "block", title: "Identity theft block request", titleKo: "명의 도용 차단 요청" });

    var escalation = [];
    if (t.verifiedBefore > 0) {
      escalation.push({ kind: "moved", key: "moved", title: "Procedure description request", titleKo: "검증 절차 설명 요청" });
      escalation.push({ kind: "cfpb", key: "cfpb", title: "CFPB complaint", titleKo: "CFPB 민원" });
    }
    escalation.push({ kind: "followup", key: "followup", title: "Follow-up after a verified result", titleKo: "확인 결과 후 재요청" });

    var count = items.length;
    var tier;
    if (count === 0) tier = "clean";
    else if (t.block > 0 || t.obsolete > 0) tier = "urgent";
    else if (disputedCount === 0 && t.missing > 0) tier = "check";
    else if (disputedCount === 0) tier = "clean";
    else if (t.missingDate >= disputedCount) tier = "check";
    else if (disputedCount >= 3 || t.disputed >= 2500) tier = "strong";
    else tier = "dispute";

    return {
      version: VERSION,
      today: today,
      freeReport: freeReport,
      items: items,
      itemCount: count,
      disputedCount: disputedCount,
      totals: t,
      bureauStats: bureauStats,
      furnishers: furnishers,
      sendNow: sendNow,
      escalation: escalation,
      tier: tier,
      tierName: tierById(tier)
    };
  }

  /* ---------- deadlines ---------- */

  var DEADLINE_RULES = {
    send: { en: "Mail the bureau disputes by certified mail, return receipt requested. Keep the receipt and a copy of every page.", ko: "이의 편지를 내용증명(증명 우편, 수신 확인)으로 보내세요. 영수증과 모든 페이지 사본을 보관하세요.", cite: "" },
    followup: { en: "Follow up if no acknowledgement has arrived.", ko: "접수 확인이 오지 않으면 후속 연락하세요.", cite: "" },
    bureau30: { en: "Bureau reinvestigation: 30 days from receiving your dispute (counted here from the mailing date, so it is the earliest possible day)", ko: "신용국 재조사: 이의를 받은 날부터 30일(여기서는 발송일부터 세므로 가장 이른 날짜입니다)", cite: "15 U.S.C. 1681i(a)(1)(A)" },
    bureau45free: { en: "If the dispute is based on your free annual report: 45 days from receipt", ko: "무료 연례 보고서를 보고 다툰 경우: 받은 날부터 45일", cite: "15 U.S.C. 1681j(a)(3)" },
    extension: { en: "Outer limit if you send more information during the 30-day period: 15 more days", ko: "30일 기간 중 추가 정보를 보내면 15일 더: 최대 45일", cite: "15 U.S.C. 1681i(a)(1)(B)" },
    noticeFurnisher: { en: "The bureau must notify the furnisher of the dispute within 5 business days of receiving it", ko: "신용국은 이의를 받은 뒤 영업일 5일 안에 정보 제공자에게 통지해야 합니다", cite: "15 U.S.C. 1681i(a)(2)(A)" },
    results: { en: "Written results and a copy of the revised report: within 5 business days after the reinvestigation is completed", ko: "조사 결과와 수정된 보고서 사본: 재조사 완료 뒤 영업일 5일 안", cite: "15 U.S.C. 1681i(a)(6)(A)" },
    moved: { en: "If an item comes back verified: the bureau must give a description of the procedure within 15 days of your request", ko: "항목이 '확인됨'으로 돌아오면: 요청을 받은 날부터 15일 안에 검증 절차 설명을 줘야 합니다", cite: "15 U.S.C. 1681i(a)(7), (a)(6)(B)(iii)" },
    block: { en: "Identity theft block: the bureau must block the item within 4 business days of receiving proof of identity, the identity theft report and your statement", ko: "명의 도용 차단: 신분 증빙, 명의 도용 보고서, 진술서를 받은 뒤 영업일 4일 안에 차단해야 합니다", cite: "15 U.S.C. 1681c-2(a)" },
    direct: { en: "Direct dispute to the furnisher: investigation and reply within 30 days (45 if you send more information during the period)", ko: "정보 제공자에게 직접 이의: 30일 안에 조사·회신(기간 중 정보를 더 보내면 45일)", cite: "12 CFR 1022.43(e)(3); 15 U.S.C. 1681i(a)(1)" },
    cfpb: { en: "CFPB complaint: companies generally respond in 15 days, and a final response comes within 60 days", ko: "CFPB 민원: 회사는 보통 15일 안에 답하고, 최종 답변은 60일 안에 옵니다", cite: "CFPB complaint process (consumerfinance.gov/complaint)" },
    reinsert: { en: "If a deleted item is reinserted, the bureau must tell you within 5 business days and give the furnisher's name, address and phone", ko: "삭제된 항목이 다시 들어오면 신용국은 영업일 5일 안에 알리고 정보 제공자의 이름·주소·전화를 줘야 합니다", cite: "15 U.S.C. 1681i(a)(5)(B)(ii)" },
    claim: { en: "An FCRA claim must be brought within 2 years of discovering the violation or 5 years of the violation, whichever is earlier", ko: "FCRA 소송은 위반을 알게 된 날부터 2년, 또는 위반이 일어난 날부터 5년 중 이른 때까지 제기해야 합니다", cite: "15 U.S.C. 1681p" }
  };

  function deadlines(input, res) {
    input = input || {};
    res = res || assess(input);
    var d = input.details || {};
    var today = res.today;
    var mail = isISO(d.disputeDate) ? d.disputeDate : today;
    var free = res.freeReport;
    var list = [];
    function add(id, date) {
      if (!date) return;
      var r = DEADLINE_RULES[id] || { en: id, ko: id, cite: "" };
      list.push({ id: id, date: date, daysLeft: daysBetween(today, date), en: r.en, ko: r.ko, cite: r.cite });
    }
    function info(id, date) {
      var r = DEADLINE_RULES[id] || { en: id, ko: id, cite: "" };
      list.push({ id: id, date: date || null, daysLeft: date ? daysBetween(today, date) : null, en: r.en, ko: r.ko, cite: r.cite, info: true });
    }

    add("send", mail);
    add("followup", addDays(mail, 14));
    if (free) add("bureau45free", addDays(mail, 45));
    else add("bureau30", addDays(mail, 30));
    add("extension", addDays(mail, 45));
    add("noticeFurnisher", addBusinessDays(mail, 5));
    add("results", addBusinessDays(addDays(mail, free ? 45 : 30), 5));
    if (res.totals.block > 0) add("block", addBusinessDays(mail, 4));
    if (res.furnishers.length > 0) add("direct", addDays(mail, 30));
    if (res.totals.verifiedBefore > 0) {
      add("moved", addDays(mail, 15));
      add("cfpb", addDays(mail, 15));
    }
    info("reinsert", null);
    info("claim", null);

    list.sort(function (a, b) {
      if (a.date === null && b.date === null) return 0;
      if (a.date === null) return 1;
      if (b.date === null) return -1;
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    return list;
  }

  /* ---------- evidence checklist ---------- */

  var EVIDENCE = [
    ["A copy of the credit report page, with each disputed item circled, and the report date and confirmation number", "신용보고서 사본(해당 항목에 동그라미), 보고서 날짜와 확인 번호"],
    ["Government-issued photo ID (copy, not the original)", "정부 발행 사진 신분증(원본이 아닌 사본)"],
    ["A recent bill or bank statement showing your current address", "현재 주소가 적힌 최근 청구서나 은행 거래명세서"],
    ["Account statements showing the payments you made, with dates", "납부한 날짜가 보이는 계좌·카드 명세서"],
    ["A paid-in-full letter, settlement letter or payoff confirmation", "완납 확인서, 합의서, 상환 완료 확인"],
    ["Bankruptcy discharge order and the schedule that lists the debt", "파산 면책 결정문과 그 채무가 적힌 목록"],
    ["An FTC Identity Theft Report from IdentityTheft.gov and any police report", "IdentityTheft.gov의 FTC 명의 도용 보고서와 경찰 신고서(있으면)"],
    ["For an identity theft block: proof of identity, the identity theft report, the marked report page and a signed statement", "명의 도용 차단용: 신분 증빙, 명의 도용 보고서, 표시한 보고서 페이지, 서명한 진술서"],
    ["Court records for a judgment or lien, including a satisfaction or release", "판결·유치권 관련 법원 기록(변제·말소 증명 포함)"],
    ["Your earlier dispute letter, the certified mail receipt and the bureau's result letter", "이전 이의 편지, 증명 우편 영수증, 신용국의 결과 통지"],
    ["A dated call log: date, time, name, reference number, what was said", "통화 기록: 날짜, 시각, 담당자, 참조 번호, 한 말"],
    ["The deadline calendar: mailing date, 30 or 45 days, 5 business days, 4 business days, 15 days", "마감 달력: 발송일, 30일 또는 45일, 영업일 5일, 영업일 4일, 15일"]
  ];

  function evidence(lang) {
    var ko = lang === "ko";
    return EVIDENCE.map(function (p, i) { return { no: i + 1, text: ko ? p[1] : p[0] }; });
  }

  /* ---------- questions ---------- */

  var QUESTIONS = [
    ["Which bureau address or portal should this dispute go to, and is certified mail accepted for it?", "이 이의는 어느 신용국 주소나 포털로 보내야 하며, 증명 우편을 받아 주나요?"],
    ["Is this item being reported from the original creditor or from a collector, and on whose date of first delinquency?", "이 항목은 원 채권자 것인지 추심사 것인지, 어느 쪽 첫 연체일을 쓰는지 알려 주세요."],
    ["What is the exact date of first delinquency you have on file for this account?", "이 계정에 대해 기록된 첫 연체일이 정확히 언제인지 알려 주세요."],
    ["When was this item last updated, and which furnisher reported the current status?", "이 항목은 마지막으로 언제 갱신됐고, 현재 상태는 어느 정보 제공자가 보고했나요?"],
    ["Please send a description of the procedure used to verify this item, including the furnisher name, address and phone.", "이 항목을 검증한 절차 설명을 정보 제공자의 이름·주소·전화와 함께 보내 주세요."],
    ["Did the furnisher respond to your notice, on what date, and what documents did it provide?", "정보 제공자가 통지에 답했는지, 날짜와 제출한 자료가 무엇인지 확인해 주세요."],
    ["Is this account a duplicate or a transferred balance that is already reported by another creditor?", "이 계정이 중복인지, 다른 채권자가 이미 보고한 이전 잔액인지 확인해 주세요."],
    ["Why is a paid or settled account still showing a balance, and can you show the payment that closed it?", "완납·합의한 계정에 왜 잔액이 남아 있는지, 종결된 납부 내역을 보여 주실 수 있나요?"],
    ["What is your policy for adding a statement of dispute to my file, and how long does it stay?", "제 파일에 이의 진술문을 넣는 절차와 그 진술이 얼마나 유지되는지 알려 주세요."],
    ["Please confirm in writing that the item is marked as disputed while this investigation is open.", "이 조사가 진행되는 동안 항목에 '이의 중' 표시가 된다는 점을 서면으로 확인해 주세요."]
  ];

  function questions(lang) {
    var ko = lang === "ko";
    return QUESTIONS.map(function (p, i) { return { no: i + 1, text: ko ? p[1] : p[0] }; });
  }

  /* ---------- letters ---------- */

  function refLine(lang) { return lang === "ko" ? "- 참조: " : "- Reference: "; }

  function money(n, cur) { return fmtMoney(n, cur || "USD"); }

  function bureauName(id, lang) {
    var b = reportById(id) || REPORTS[0];
    return lang === "ko" ? (b.name + "(" + b.ko + ")") : b.name;
  }

  function itemsFor(res, kind, bureauId) {
    return res.items.filter(function (r) {
      if (r.action === "none") return false;
      if (kind === "bureau" && bureauId && r.bureaus.indexOf(bureauId) === -1) return false;
      return true;
    });
  }

  function reasonLine(r, lang) {
    var ko = lang === "ko";
    var bal = money(r.balance, "USD");
    var p = r.period;
    var endTxt = p ? fmtDate(p.end, lang) : "";
    switch (r.claim) {
      case "notmine": return ko ? "이 계정은 제 것이 아닙니다. 개설하거나 사용한 적이 없습니다." : "This account is not mine. I have never opened or used it.";
      case "idtheft": return ko ? "이 항목은 명의 도용으로 생겼습니다. 명의 도용 보고서와 신분 증빙을 첨부합니다." : "This item resulted from identity theft. An identity theft report and proof of identity are attached.";
      case "paid": return ko ? "이 계정은 완납 또는 합의했는데 보고서에는 잔액 " + bal + "이 남아 있습니다." : "This account was paid or settled, and the report still shows a balance of " + bal + ".";
      case "neverlate": return ko ? "상환 이력이 틀렸습니다. 이 계정에서 연체한 적이 없습니다." : "The payment history is wrong. I was never late on this account.";
      case "wrongbalance": return ko ? "보고된 잔액 " + bal + "이 틀렸습니다." : "The reported balance of " + bal + " is incorrect.";
      case "duplicate": return ko ? "같은 채무가 이 계정 외에 한 번 더 보고되어 있습니다." : "The same debt is also reported a second time.";
      case "obsolete": return ko ? "이 항목은 15 U.S.C. 1681c의 보고 기간이 지났습니다." + (p ? " 보고 기간은 " + endTxt + "에 끝났습니다." : "") : "This item is past its reporting period under 15 U.S.C. 1681c." + (p ? " The period ended on " + endTxt + "." : "");
      case "closedbyme": return ko ? "이 계정은 제가 해지했는데도 아직 열려 있는 것으로 보고됩니다." : "I closed this account, and it is still reported as open.";
      case "bankruptcy": return ko ? "이 채무는 파산 사건에 포함되어 면책되었거나 파산 절차에서 처리되었습니다." : "This debt was discharged in bankruptcy or included in my bankruptcy case.";
      case "wrongdate": return ko ? "개설일, 첫 연체일 또는 최종 납부일이 틀렸습니다." : "The dates on this account (opened, first delinquency or last payment) are wrong.";
      case "reaged": return ko ? "이 계정은 연체일이 재설정되었습니다." + (p ? " 실제 첫 연체일 기준 15 U.S.C. 1681c의 보고 기간은 " + endTxt + "에 끝났습니다." : "") : "This account has been re-aged." + (p ? " On the actual first delinquency, the reporting period under 15 U.S.C. 1681c ended on " + endTxt + "." : "");
      case "inquiry": return ko ? "이 조회는 제가 요청하지 않았습니다. 이 회사에 신청한 적이 없습니다." : "This inquiry was not authorized. I did not apply for credit with this company.";
      default: return ko ? "이 항목은 부정확하거나 불완전하거나 검증할 수 없습니다." : "This item is inaccurate, incomplete or cannot be verified.";
    }
  }

  function itemBullets(res, lang, kind, bureauId) {
    var ko = lang === "ko";
    var out = [];
    itemsFor(res, kind, bureauId).forEach(function (r) {
      var label = (r.creditor || (ko ? "항목 " : "Item ") + r.no) +
        (r.account ? (ko ? " (끝자리 " + r.account + ")" : " (account ending " + r.account + ")") : "");
      var st = ko ? r.statusName.ko : r.statusName.en;
      var ty = ko ? r.typeName.ko : r.typeName.en;
      out.push("- " + label + ": " + (ty === st ? st : ty + ", " + st) + ", " + (ko ? "보고 잔액 " : "balance reported ") + money(r.balance) + ". " + reasonLine(r, lang));
    });
    return out;
  }

  function askedOn(r, lang) {
    if (r.disputedDate) return fmtDate(r.disputedDate, lang);
    return lang === "ko" ? "[이의 날짜]" : "[date of the earlier dispute]";
  }

  function letterSubject(kind, details, res, lang, opts) {
    opts = opts || {};
    var ko = lang === "ko";
    var name = (details.name || "").trim() || (ko ? "[이름]" : "[Your name]");
    var bid = opts.bureau || "eq";
    if (kind === "bureau") return ko ? "부정확한 정보 이의 제기: " + name + ", " + bureauName(bid, "ko") + " 보고서" : "Dispute of inaccurate information: " + name + ", " + bureauName(bid, "en") + " report";
    if (kind === "furnisher") return ko ? "계정 정보 직접 이의: " + name : "Direct dispute of account information: " + name;
    if (kind === "block") return ko ? "명의 도용: 정보 차단 요청 (15 U.S.C. 1681c-2): " + name : "Identity theft: request to block information under 15 U.S.C. 1681c-2: " + name;
    if (kind === "moved") return ko ? "검증 절차 설명 요청 (15 U.S.C. 1681i(a)(7)): " + name : "Request for the description of the verification procedure (15 U.S.C. 1681i(a)(7)): " + name;
    if (kind === "cfpb") return ko ? "CFPB 민원: 신용보고서 오류와 조사 결과: " + name : "CFPB complaint: credit report error and reinvestigation result: " + name;
    return ko ? "재조사 재요청: '확인됨' 결과에 대한 이의: " + name : "Request to reopen the reinvestigation: item reported as verified: " + name;
  }

  function letter(kind, details, res, lang, opts) {
    details = details || {};
    opts = opts || {};
    lang = lang === "ko" ? "ko" : "en";
    var ko = lang === "ko";
    var cur = res.currency || "USD";
    var name = (details.name || "").trim() || (ko ? "[이름]" : "[Your name]");
    var addr = [details.address, [details.city, details.state, details.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") || (ko ? "[주소]" : "[mailing address]");
    var today = res.today;
    var replyBy = addDays(today, 14);
    var bid = reportById(opts.bureau) ? opts.bureau : "eq";
    var b = reportById(bid);
    var items = itemsFor(res, kind, bid);
    var t = res.totals;
    var L = [];
    var idLine = ko ? "생년월일·사회보장번호 끝 네 자리·전화·이메일: [기재]" : "Date of birth: [ ]  Social Security number: [last four or full]  Phone: [ ]  Email: [ ]";
    var before30 = addDays(today, 30);

    if (kind === "bureau") {
      var ba = b.addr;
      if (ko) {
        L.push("수신: " + ba[0] + ", " + ba[1]);
        L.push("제목: " + letterSubject("bureau", details, res, "ko", opts));
        L.push("날짜: " + fmtDate(today, "ko"));
        L.push("");
        L.push("안녕하세요. 저는 " + name + "입니다. 주소는 " + addr + "입니다.");
        L.push("아래 항목들이 제 " + b.ko + " 신용보고서에 부정확하거나 불완전하거나 검증할 수 없는 상태로 기재되어 있어 연방신용보고법(Fair Credit Reporting Act, 15 U.S.C. 1681i)에 따라 이의를 제기합니다.");
        L.push("");
        itemBullets(res, "ko", "bureau", bid).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("이의 금액 합계는 " + money(t.disputed) + "입니다.");
        L.push("");
        L.push("요청 사항: (1) 무료로 합리적인 재조사를 해 주세요. 기한은 이 편지를 받은 날부터 30일이며, 무료 연례 보고서를 보고 제기한 이의라면 45일입니다(15 U.S.C. 1681i(a)(1), 1681j(a)(3)). (2) 조사를 마친 뒤 영업일 5일 안에 결과와 수정된 보고서 사본을 보내 주세요(1681i(a)(6)(A)). (3) 부정확·불완전하거나 검증할 수 없는 항목은 삭제하거나 수정해 주세요(1681i(a)(5)(A)). (4) 항목을 유지한다면 검증 방법과 절차 설명을 요청 시 보내 주세요(1681i(a)(6)(B)(iii), 1681i(a)(7)).");
        L.push("");
        L.push("첨부: 신분증 사본, 현재 주소 증빙, 해당 항목에 표시한 신용보고서 사본, 관련 납부·합의·법원 서류 사본.");
        L.push("");
        L.push("감사합니다.");
        L.push(name);
        L.push(addr);
        L.push(idLine);
      } else {
        L.push("To: " + ba[0] + ", " + ba[1]);
        L.push("Subject: " + letterSubject("bureau", details, res, "en", opts));
        L.push("Date: " + fmtDate(today, "en"));
        L.push("");
        L.push("I am " + name + ", of " + addr + ".");
        L.push("I dispute the items below on my " + b.name + " credit report. I believe they are inaccurate, incomplete or cannot be verified, and I ask for a reinvestigation under the Fair Credit Reporting Act, 15 U.S.C. 1681i.");
        L.push("");
        itemBullets(res, "en", "bureau", bid).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("Total amount in dispute on this report: " + money(t.disputed) + ".");
        L.push("");
        L.push("I ask you to: (1) conduct a reasonable reinvestigation free of charge, before the end of 30 days after receiving this letter (45 days if the dispute is based on my free annual report, 15 U.S.C. 1681i(a)(1)(A), 1681j(a)(3)); (2) send me written results and a copy of the revised report within 5 business days after the reinvestigation is completed (15 U.S.C. 1681i(a)(6)(A)); (3) delete or modify any item that is inaccurate, incomplete or cannot be verified (15 U.S.C. 1681i(a)(5)(A)); and (4) if any item stays, tell me how it was verified and send a description of the procedure on request (15 U.S.C. 1681i(a)(6)(B)(iii) and 1681i(a)(7)).");
        L.push("");
        L.push("Enclosed: a copy of my photo ID, a current address document, the page of my credit report with the disputed items circled, and copies of the supporting payment, settlement or court records.");
        L.push("");
        L.push("Sincerely,");
        L.push(name);
        L.push(addr);
        L.push(idLine);
      }
    } else if (kind === "furnisher") {
      if (ko) {
        L.push("수신: " + ((res.furnishers[0] || "[정보 제공자]")) + " (사본: Equifax, Experian, TransUnion 이의 부서)");
        L.push("제목: " + letterSubject("furnisher", details, res, "ko", opts));
        L.push("날짜: " + fmtDate(today, "ko"));
        L.push("");
        L.push("안녕하세요. 저는 " + name + "입니다. 귀사가 신용보고서에 보고한 아래 계정 정보에 대해 15 U.S.C. 1681s-2(a)(8)과 12 CFR 1022.43에 따라 직접 이의를 제기합니다.");
        L.push("");
        itemBullets(res, "ko", "furnisher", null).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("요청 사항: (1) 이 계정에 대한 합리적인 조사를 해 주세요. 기한은 이 편지를 받은 날부터 30일이며, 기간 중 정보를 더 보내면 45일까지 연장됩니다(12 CFR 1022.43(e)(3), 15 U.S.C. 1681i(a)(1)). (2) 조사 결과를 서면으로 알려 주세요. (3) 귀사가 부정확한 정보를 보고했다면 모든 신용국에 정정 내용을 알려 주세요(12 CFR 1022.43(e)(4)). (4) 조사가 진행되는 동안 이 항목에 '이의 중'이라고 표시해 주세요(15 U.S.C. 1681s-2(a)(3)).");
        L.push("");
        L.push("첨부: 계좌·납부·합의 관련 서류 사본과 해당 신용보고서 페이지.");
        L.push("");
        L.push("감사합니다.");
        L.push(name);
        L.push(addr);
        L.push(idLine);
      } else {
        L.push("To: " + (res.furnishers[0] || "[Furnisher]") + " (copy: Equifax, Experian and TransUnion dispute departments)");
        L.push("Subject: " + letterSubject("furnisher", details, res, "en", opts));
        L.push("Date: " + fmtDate(today, "en"));
        L.push("");
        L.push("I am " + name + ". I dispute the information you furnished about the account or accounts below. Under 15 U.S.C. 1681s-2(a)(8) and 12 CFR 1022.43, I ask you to conduct a reasonable investigation of this direct dispute.");
        L.push("");
        itemBullets(res, "en", "furnisher", null).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("I ask you to: (1) investigate this account, before the end of 30 days after receiving this letter (45 days if I send more relevant information during that period), as 12 CFR 1022.43(e)(3) and 15 U.S.C. 1681i(a)(1) provide; (2) report the results to me in writing; (3) if you find the information was inaccurate, notify every credit bureau to which you reported it and send the correction (12 CFR 1022.43(e)(4)); and (4) mark this item as disputed while the investigation is open (15 U.S.C. 1681s-2(a)(3)).");
        L.push("");
        L.push("Enclosed: copies of the account, payment or settlement records and the page of my credit report.");
        L.push("");
        L.push("Sincerely,");
        L.push(name);
        L.push(addr);
        L.push(idLine);
      }
    } else if (kind === "block") {
      if (ko) {
        L.push("수신: " + b.addr[0] + ", " + b.addr[1]);
        L.push("제목: " + letterSubject("block", details, res, "ko", opts));
        L.push("날짜: " + fmtDate(today, "ko"));
        L.push("");
        L.push("안녕하세요. 저는 " + name + "입니다. 저는 명의 도용 피해자이며, 아래 정보는 제가 한 어떤 거래로도 생기지 않았습니다. 15 U.S.C. 1681c-2(a)에 따라 이 요청을 받은 날부터 영업일 4일 안에 이 정보를 차단해 주시기를 요청합니다.");
        L.push("");
        itemBullets(res, "ko", "block", null).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("첨부: (1) 신분 증빙 사본, (2) 신분 도용 보고서 사본(FTC IdentityTheft.gov 보고서 번호 [번호], 경찰 신고서 [번호]), (3) 해당 항목에 표시한 신용보고서 사본, (4) 아래 정보가 제가 한 어떤 거래와도 관련이 없다는 저의 진술.");
        L.push("");
        L.push("또한 15 U.S.C. 1681c-1(b)에 따른 확장 사기 경고(7년)와, 1681c-2(b)에 따라 정보 제공자에게 이 사실을 알려 주시기를 함께 요청합니다.");
        L.push("");
        L.push("감사합니다.");
        L.push(name);
        L.push(addr);
        L.push(idLine);
      } else {
        L.push("To: " + b.addr[0] + ", " + b.addr[1]);
        L.push("Subject: " + letterSubject("block", details, res, "en", opts));
        L.push("Date: " + fmtDate(today, "en"));
        L.push("");
        L.push("I am " + name + ", a victim of identity theft. The information below on my credit report did not result from any transaction by me. I ask you to block it within 4 business days of receiving this request, as 15 U.S.C. 1681c-2(a) requires.");
        L.push("");
        itemBullets(res, "en", "block", null).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("Enclosed: (1) proof of my identity; (2) a copy of my identity theft report (FTC IdentityTheft.gov report number [number], police report [number]); (3) the page of my credit report identifying the information; and (4) my statement that the information is not information relating to any transaction by me.");
        L.push("");
        L.push("I also request an extended fraud alert under 15 U.S.C. 1681c-1(b), which lasts 7 years when an identity theft report is provided, and that you notify the furnishers as 15 U.S.C. 1681c-2(b) requires.");
        L.push("");
        L.push("Sincerely,");
        L.push(name);
        L.push(addr);
        L.push(idLine);
      }
    } else if (kind === "moved") {
      var verified = res.items.filter(function (r) { return r.action !== "none" && r.disputedBefore === "verified"; });
      if (ko) {
        L.push("수신: " + b.addr[0] + ", " + b.addr[1]);
        L.push("제목: " + letterSubject("moved", details, res, "ko", opts));
        L.push("날짜: " + fmtDate(today, "ko"));
        L.push("");
        L.push("안녕하세요. 저는 " + name + "입니다. " + (verified[0] ? askedOn(verified[0], "ko") : "[이의 날짜]") + "에 제기한 이의에 대해 귀사는 해당 항목이 '확인됨(verified)'이라고 답했습니다.");
        L.push("");
        verified.forEach(function (r) {
          L.push("- " + (r.creditor || "항목") + (r.account ? " (끝자리 " + r.account + ")" : "") + ": " + reasonLine(r, "ko"));
        });
        L.push("");
        L.push("15 U.S.C. 1681i(a)(6)(B)(iii)과 (a)(7)에 따라, 이 요청을 받은 날부터 15일 안에 정확성과 완전성을 판단한 절차의 설명을 보내 주세요. 설명에는 귀사가 연락한 정보 제공자의 상호·주소와 가능하면 전화번호, 정보 제공자가 답한 날짜, 확인에 사용한 문서, 재조사 담당자, 그리고 계정이 실제 서류와 대조되었는지 아니면 일치하는 다른 파일과 비교되었는지를 포함해 주세요.");
        L.push("");
        L.push("또한 이 항목에 대해 같은 내용으로 이의를 유지한다면 15 U.S.C. 1681i(b)에 따라 제 파일에 이의 진술문을 기록해 주세요.");
        L.push("");
        L.push("감사합니다.");
        L.push(name);
        L.push(addr);
      } else {
        L.push("To: " + b.addr[0] + ", " + b.addr[1]);
        L.push("Subject: " + letterSubject("moved", details, res, "en", opts));
        L.push("Date: " + fmtDate(today, "en"));
        L.push("");
        L.push("I am " + name + ". You replied to my dispute of " + (verified[0] ? askedOn(verified[0], "en") : "[date of the earlier dispute]") + " by saying that the item or items below were verified as accurate.");
        L.push("");
        verified.forEach(function (r) {
          L.push("- " + (r.creditor || "Item") + (r.account ? " (account ending " + r.account + ")" : "") + ": " + reasonLine(r, "en"));
        });
        L.push("");
        L.push("Under 15 U.S.C. 1681i(a)(6)(B)(iii) and (a)(7), please provide within 15 days of receiving this request a description of the procedure used to determine the accuracy and completeness of the information. Please include the business name, address and, if reasonably available, telephone number of each furnisher contacted, the date the furnisher responded, the documents it provided, the name of the person who handled the reinvestigation, and whether the account was compared with actual records or only with a matching file.");
        L.push("");
        L.push("If you keep this item, please add a brief statement of dispute to my file under 15 U.S.C. 1681i(b).");
        L.push("");
        L.push("Sincerely,");
        L.push(name);
        L.push(addr);
      }
    } else if (kind === "cfpb") {
      var v2 = res.items.filter(function (r) { return r.action !== "none" && r.disputedBefore === "verified"; });
      if (ko) {
        L.push("수신: Consumer Financial Protection Bureau (consumerfinance.gov/complaint, 1-855-411-2372)");
        L.push("대상 회사: " + b.ko + " / " + b.name);
        L.push("제품: 신용 보고서 (Credit reporting)");
        L.push("제목: " + letterSubject("cfpb", details, res, "ko", opts));
        L.push("날짜: " + fmtDate(today, "ko"));
        L.push("");
        L.push("저는 " + name + "입니다. 아래 항목을 " + b.ko + "에 15 U.S.C. 1681i에 따라 이의 제기했고, " + (v2[0] ? askedOn(v2[0], "ko") : "[날짜]") + "에 " + b.ko + "은(는) 항목이 '확인됨'이라고 답했습니다. 검증 절차에 대한 설명 요청에도 답을 받지 못했습니다.");
        L.push("");
        v2.forEach(function (r) {
          L.push("- " + (r.creditor || "항목") + (r.account ? " (끝자리 " + r.account + ")" : "") + ": " + reasonLine(r, "ko"));
        });
        L.push("");
        L.push("원하는 해결: 부정확한 정보를 삭제하거나 정정하고, 15 U.S.C. 1681i(a)(6)(B)(iii)과 (a)(7)에 따른 검증 절차 설명을 서면으로 보내 주세요.");
        L.push("첨부: 이의 편지, 증명 우편 영수증, 신용국의 결과 통지, 납부·합의·법원 서류, 신용보고서 사본.");
        L.push("");
        L.push("감사합니다.");
        L.push(name);
        L.push(addr);
      } else {
        L.push("To: Consumer Financial Protection Bureau (consumerfinance.gov/complaint, 1-855-411-2372)");
        L.push("Company: " + b.name);
        L.push("Product: Credit reporting");
        L.push("Subject: " + letterSubject("cfpb", details, res, "en", opts));
        L.push("Date: " + fmtDate(today, "en"));
        L.push("");
        L.push("I am " + name + ". I disputed the items below with " + b.name + " under 15 U.S.C. 1681i on " + (v2[0] ? askedOn(v2[0], "en") : "[date]") + ". " + b.name + " replied that the item or items were verified as accurate. I asked for a description of the verification procedure and have not received it.");
        L.push("");
        v2.forEach(function (r) {
          L.push("- " + (r.creditor || "Item") + (r.account ? " (account ending " + r.account + ")" : "") + ": " + reasonLine(r, "en"));
        });
        L.push("");
        L.push("Resolution I want: delete or correct the inaccurate information and send me the description of the verification procedure required by 15 U.S.C. 1681i(a)(6)(B)(iii) and (a)(7).");
        L.push("Attached: my dispute letter, the certified mail receipt, the bureau's result letter, the payment, settlement or court records, and the credit report pages.");
        L.push("");
        L.push("Sincerely,");
        L.push(name);
        L.push(addr);
      }
    } else if (kind === "followup") {
      if (ko) {
        L.push("수신: " + b.addr[0] + ", " + b.addr[1]);
        L.push("제목: " + letterSubject("followup", details, res, "ko", opts));
        L.push("날짜: " + fmtDate(today, "ko"));
        L.push("");
        L.push("안녕하세요. 저는 " + name + "입니다. " + (details.reportDate ? fmtDate(details.reportDate, "ko") + "자 " : "") + "보고서의 이의에 대한 귀사의 통지를 받았습니다. 항목이 그대로 남아 있어 새 증빙을 첨부하며 재조사를 다시 요청합니다.");
        L.push("");
        itemBullets(res, "ko", "followup", null).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("15 U.S.C. 1681i(a)(1)에 따라 재조사를 다시 해 주시고, 검증할 수 없는 정보는 1681i(a)(5)(A)에 따라 삭제하거나 수정해 주세요. 새로 첨부한 서류를 조사에 반영해 주세요. 1681i(a)(6)(B)(iii)과 (a)(7)에 따른 검증 절차 설명도 다시 요청합니다. 이 항목이 그대로 남고 절차 설명도 받지 못하면 Consumer Financial Protection Bureau에 민원을 제기하고 15 U.S.C. 1681n과 1681o에 정한 구제 절차를 검토하겠습니다.");
        L.push("");
        L.push("첨부: 새 증빙 사본, 이전 이의 편지와 결과 통지 사본.");
        L.push("");
        L.push("감사합니다.");
        L.push(name);
        L.push(addr);
      } else {
        L.push("To: " + b.addr[0] + ", " + b.addr[1]);
        L.push("Subject: " + letterSubject("followup", details, res, "en", opts));
        L.push("Date: " + fmtDate(today, "en"));
        L.push("");
        L.push("I am " + name + ". I received your notice about my dispute of the report" + (details.reportDate ? " dated " + fmtDate(details.reportDate, "en") : "") + ". The item is still on my report, so I enclose new evidence and ask you to reopen the reinvestigation.");
        L.push("");
        itemBullets(res, "en", "followup", null).forEach(function (s) { L.push(s); });
        L.push("");
        L.push("Under 15 U.S.C. 1681i(a)(1), please reinvestigate. Information that cannot be verified must be deleted or modified under 1681i(a)(5)(A). Please consider the new documents attached. I repeat my request for the description of the procedure under 15 U.S.C. 1681i(a)(6)(B)(iii) and (a)(7). If the item stays and no description is provided, I will file a complaint with the Consumer Financial Protection Bureau and consider the remedies in 15 U.S.C. 1681n and 1681o.");
        L.push("");
        L.push("Enclosed: copies of the new evidence and of my earlier dispute letter and result notice.");
        L.push("");
        L.push("Sincerely,");
        L.push(name);
        L.push(addr);
      }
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
    var dls = deadlines({ today: res.today, details: details, items: [] }, res);
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      "PRODID:-//Bureau//Credit report error desk//" + lang.toUpperCase(),
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(L("Bureau dispute deadlines", "Bureau 이의 마감일")),
      "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD",
      "DTSTART:19700101T000000", "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900",
      "TZNAME:KST", "END:STANDARD", "END:VTIMEZONE"
    ];
    var seen = {};
    dls.forEach(function (d) {
      if (!d.date || d.info || seen[d.date + "|" + d.id]) return;
      seen[d.date + "|" + d.id] = true;
      var end = addDays(d.date, 1);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:bureau-" + d.id + "-" + compactDate(d.date) + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + compactDate(d.date));
      lines.push("DTEND;VALUE=DATE:" + compactDate(end));
      lines.push("SUMMARY:" + icsEscape((lang === "ko" ? d.ko : d.en)));
      lines.push("DESCRIPTION:" + icsEscape((d.cite ? d.cite + "\n" : "") +
        L("Amount in dispute on the Bureau ledger: ", "Bureau 장부상 이의 금액: ") + fmtMoney(res.totals.disputed, "USD")));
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
    var rows = [[
      ko ? "번호" : "no",
      ko ? "채권자·정보 제공자" : "creditor",
      ko ? "계정 끝자리" : "account",
      ko ? "유형" : "type",
      ko ? "보고 상태" : "status",
      ko ? "신용국" : "bureaus",
      ko ? "잔액" : "balance",
      ko ? "첫 연체일" : "first delinquency",
      ko ? "보고 기간 종료" : "period ends",
      ko ? "남은 일수" : "days left",
      ko ? "주장" : "claim",
      ko ? "조치" : "action",
      ko ? "이의 금액" : "disputed",
      ko ? "메모" : "note"
    ]];
    res.items.forEach(function (r) {
      rows.push([
        r.no, r.creditor, r.account, r.typeName.en, r.statusName.en,
        r.bureaus.map(function (b) { return reportById(b).name; }).join(" + "),
        r.balance, r.dofd || r.eventDate || "", r.endDate || "",
        r.daysToEnd === null ? "" : r.daysToEnd,
        r.claimName.en, r.action, r.disputed, r.note
      ]);
    });
    rows.push([ko ? "합계" : "total", "", "", "", "", "", res.totals.balance, "", "", "", "", "", res.totals.disputed, ""]);
    rows.push([ko ? "이의 금액" : "amount in dispute", "", "", "", "", "", "", "", "", "", "", "", res.totals.disputed, ""]);
    rows.push([ko ? "지금 삭제 대상" : "past the period", "", "", "", "", "", "", "", "", "", "", res.totals.obsoleteAmount, ""]);
    rows.push([ko ? "명의 도용 차단" : "identity theft block", "", "", "", "", "", "", "", "", "", "", res.totals.blockAmount, ""]);
    rows.push([ko ? "통화" : "currency", "USD", "", "", "", "", "", "", "", "", "", "", "", ""]);
    return "\ufeff" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  /* ---------- JSON export / import ---------- */

  function exportCase(state) {
    var payload = {
      app: "bureau",
      version: VERSION,
      exportedAt: todayISO(),
      data: state
    };
    return JSON.stringify(payload, null, 2);
  }

  function sanitizeBureaus(arr) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (b) { if (reportById(b) && out.indexOf(b) === -1) out.push(b); });
    return out;
  }

  function importCase(text) {
    try {
      var obj = JSON.parse(text);
      if (!obj || typeof obj !== "object") return null;
      var data = obj.app === "bureau" && obj.data ? obj.data : obj;
      if (!data || typeof data !== "object" || !Array.isArray(data.items)) return null;
      var out = {
        lang: data.lang === "ko" ? "ko" : "en",
        details: {},
        items: [],
        evidence: [],
        letterKind: (typeof data.letterKind === "string" && data.letterKind) ? data.letterKind : "bureau",
        letterBureau: reportById(data.letterBureau) ? data.letterBureau : "eq"
      };
      var dk = ["name", "address", "city", "state", "zip", "reportDate", "disputeDate", "freeReport"];
      dk.forEach(function (k) {
        out.details[k] = (data.details && typeof data.details[k] === "string") ? data.details[k].slice(0, 200) : "";
      });
      if (out.details.freeReport !== "yes") out.details.freeReport = "no";
      ["reportDate", "disputeDate"].forEach(function (k) { if (!isISO(out.details[k])) out.details[k] = ""; });
      out.items = data.items.slice(0, 40).map(function (r) {
        r = r || {};
        var claim = (typeof r.claim === "string" && CLAIM_BY_ID[r.claim]) ? r.claim : "none";
        var status = (typeof r.status === "string" && STATUS_BY_ID[r.status]) ? r.status : "collection";
        var type = (typeof r.type === "string" && TYPE_BY_ID[r.type]) ? r.type : "collection";
        var prior = (typeof r.disputedBefore === "string" && PRIOR_BY_ID[r.disputedBefore]) ? r.disputedBefore : "no";
        function s(v, n) { return (v === undefined || v === null) ? "" : String(v).slice(0, n || 120); }
        return {
          creditor: s(r.creditor, 120), account: s(r.account, 24), type: type, status: status,
          balance: s(r.balance, 24), dofd: isISO(r.dofd) ? r.dofd : "", eventDate: isISO(r.eventDate) ? r.eventDate : "",
          opened: isISO(r.opened) ? r.opened : "",
          bureaus: sanitizeBureaus(r.bureaus), claim: claim, disputedBefore: prior,
          disputedDate: isISO(r.disputedDate) ? r.disputedDate : "", note: s(r.note, 200)
        };
      });
      if (Array.isArray(data.evidence)) {
        out.evidence = data.evidence.filter(function (x) { return typeof x === "number" && x >= 1 && x <= 12; });
      }
      return out;
    } catch (e) { return null; }
  }

  /* ---------- worked examples ---------- */

  var ALL3 = ["eq", "ex", "tu"];

  function baseItem(over) {
    var it = { creditor: "", account: "", type: "collection", status: "collection", balance: "", dofd: "", eventDate: "", opened: "", bureaus: ALL3.slice(), claim: "none", disputedBefore: "no", disputedDate: "", note: "" };
    Object.keys(over || {}).forEach(function (k) { it[k] = over[k]; });
    return it;
  }

  var EXAMPLE_DEFS = [
    {
      id: "paid",
      name: { en: "Paid collection, still open", ko: "완납한 추심, 아직 열려 있음" },
      note: { en: "$1,148 paid in 2021, still reported as a collection on all three bureaus", ko: "2021년에 갚은 $1,148이 세 신용국 모두에 추심으로 남아 있음" },
      input: {
        details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "2026-12-10", disputeDate: "2026-12-23", freeReport: "no" },
        items: [
          baseItem({ creditor: "Midland Credit Management", account: "4417", type: "collection", status: "collection", balance: 1148, dofd: "2021-03-15", claim: "paid", note: "Paid in full on 2 Nov 2021; settlement letter on file" })
        ]
      }
    },
    {
      id: "reaged",
      name: { en: "Re-aged collection", ko: "연체일 재설정 추심" },
      note: { en: "$2,340 collection first delinquent in 2017: the period ended 7 Dec 2024", ko: "2017년 첫 연체된 $2,340 추심: 보고 기간이 2024년 12월 7일에 끝남" },
      input: {
        details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "2026-12-10", disputeDate: "2026-12-23", freeReport: "no" },
        items: [
          baseItem({ creditor: "Jefferson Capital Systems", account: "8820", type: "collection", status: "collection", balance: 2340, dofd: "2017-06-10", opened: "2022-01-15", claim: "reaged", note: "Opened date on the collection is 2022; the debt went delinquent in 2017" })
        ]
      }
    },
    {
      id: "theft",
      name: { en: "Identity theft", ko: "명의 도용" },
      note: { en: "$16,220 opened in someone else's name: two items, block in 4 business days", ko: "다른 사람 명의로 열린 $16,220: 두 항목, 영업일 4일 안에 차단" },
      input: {
        details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "2026-12-10", disputeDate: "2026-12-23", freeReport: "no" },
        items: [
          baseItem({ creditor: "Porchlight Auto Finance", account: "7731", type: "auto_loan", status: "collection", balance: 14320, dofd: "2025-10-01", opened: "2025-09-02", claim: "idtheft", note: "FTC report filed; never had an auto loan with this lender" }),
          baseItem({ creditor: "Crestline Recovery Group", account: "1194", type: "collection", status: "collection", balance: 1900, dofd: "2025-11-01", opened: "2025-10-20", claim: "idtheft", note: "Same identity theft; collection for the same loan" })
        ]
      }
    },
    {
      id: "mixed",
      name: { en: "Three errors, one letter", ko: "세 가지 오류, 한 통의 편지" },
      note: { en: "$4,550 across three items: a late payment never made, a wrong balance, a duplicate", ko: "세 항목 $4,550: 한 적 없는 연체, 틀린 잔액, 중복 보고" },
      input: {
        details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "2026-12-10", disputeDate: "2026-12-23", freeReport: "yes" },
        items: [
          baseItem({ creditor: "Chase", account: "2009", type: "credit_card", status: "late30", balance: 2310, dofd: "2024-02-14", claim: "neverlate", bureaus: ["ex"], note: "Paid on time every month; bank statements attached" }),
          baseItem({ creditor: "Portfolio Recovery Associates", account: "5510", type: "collection", status: "collection", balance: 1480, dofd: "2022-05-03", claim: "wrongbalance", bureaus: ["eq", "tu"], note: "Balance includes a payment made in 2023" }),
          baseItem({ creditor: "Capital One", account: "3306", type: "credit_card", status: "chargeoff", balance: 760, dofd: "2023-08-21", claim: "duplicate", bureaus: ["eq"], note: "Same account reported twice by two entities" })
        ]
      }
    },
    {
      id: "verified",
      name: { en: "Verified once, still wrong", ko: "한 번 확인됐지만 여전히 틀림" },
      note: { en: "$2,310 late payment marked verified in October: ask for the procedure, then the CFPB", ko: "10월에 확인됨으로 답한 $2,310 연체: 절차 설명 요청, 그다음 CFPB" },
      input: {
        details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "2026-12-10", disputeDate: "2026-12-23", freeReport: "no" },
        items: [
          baseItem({ creditor: "Chase", account: "2009", type: "credit_card", status: "late30", balance: 2310, dofd: "2024-02-14", claim: "neverlate", bureaus: ["ex", "tu"], disputedBefore: "verified", disputedDate: "2026-10-01", note: "First dispute came back verified; bank statements show on-time payments" })
        ]
      }
    },
    {
      id: "clean",
      name: { en: "A report that matches", ko: "보고서와 맞는 계정" },
      note: { en: "$640 current balance, nothing to dispute", ko: "$640 정상 잔액, 다툴 항목 없음" },
      input: {
        details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "2026-12-10", disputeDate: "2026-12-23", freeReport: "no" },
        items: [
          baseItem({ creditor: "Discover", account: "6642", type: "credit_card", status: "current", balance: 640, claim: "none", note: "" })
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
      if (lang === "ko") {
        inp.details = inp.details || {};
        inp.details.lang = "ko";
      }
      return { id: ex.id, name: ex.name[lang], note: ex.note[lang], input: inp };
    });
  }

  return {
    VERSION: VERSION,
    REPORTS: REPORTS,
    TYPES: TYPES,
    STATUSES: STATUSES,
    CLAIMS: CLAIMS,
    PRIOR: PRIOR,
    ACTIONS: ACTIONS,
    TIERS: TIERS,
    reportById: reportById,
    typeById: typeById,
    statusById: statusById,
    claimById: claimById,
    priorById: priorById,
    actionById: actionById,
    tierById: tierById,
    reportingPeriod: reportingPeriod,
    itemCalc: itemCalc,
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
    fmtMonthYear: fmtMonthYear,
    isoToUTC: isoToUTC,
    addDays: addDays,
    addMonths: addMonths,
    addYears: addYears,
    addBusinessDays: addBusinessDays,
    isWeekend: isWeekend,
    daysBetween: daysBetween,
    isISO: isISO,
    todayISO: todayISO,
    num: num,
    round2: round2,
    round4: round4
  };
});
