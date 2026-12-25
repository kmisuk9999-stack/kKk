/* ------------------------------------------------------------------
   Chargeback: core engine (original, dependency-free, no network).

   A card dispute desk on one purchase: the reason maps to the card
   network's dispute code, the clock runs 120 days from the right date
   (transaction, expected delivery, receipt or the date a refund was due)
   with a 540-day cap, and the national rules sit alongside:
   15 U.S.C. 1666 / 12 CFR 1026.13 (US), section 75 of the Consumer
   Credit Act 1974 and the 8-week FOS route (UK), Directive 2011/83/EU
   (EU/EEA), AFCA (AU), OBSI (CA).

   The engine does not read a statement, does not contact a bank or a
   merchant and does not promise a refund. It is a rule desk on the
   facts that are typed in. Nothing leaves the tab.

   Exported as `ChargebackCore` in the browser and as a CommonJS module
   for the test runner.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ChargebackCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DAY = 86400000;
  var WINDOW_DAYS = 120;
  var CAP_DAYS = 540;
  var PAYPAL_DAYS = 180;
  var FCBA_DAYS = 60;
  var UK_S75_MIN = 100;
  var UK_S75_MAX = 30000;
  var ARRAY_CAP = 40;
  var RULES_CHECKED = "December 2026";

  var CURRENCIES = {
    USD: { symbol: "$", en: "US dollar", ko: "미국 달러" },
    EUR: { symbol: "€", en: "euro", ko: "유로" },
    GBP: { symbol: "£", en: "pound sterling", ko: "영국 파운드" },
    AUD: { symbol: "A$", en: "Australian dollar", ko: "호주 달러" },
    CAD: { symbol: "C$", en: "Canadian dollar", ko: "캐나다 달러" },
    CHF: { symbol: "CHF ", en: "Swiss franc", ko: "스위스 프랑" },
    KRW: { symbol: "₩", en: "Korean won", ko: "대한민국 원" },
    JPY: { symbol: "¥", en: "Japanese yen", ko: "일본 엔" },
    SGD: { symbol: "S$", en: "Singapore dollar", ko: "싱가포르 달러" },
    INR: { symbol: "₹", en: "Indian rupee", ko: "인도 루피" }
  };

  var NETWORKS = [
    { id: "visa", en: "Visa", ko: "Visa", windowDays: 120, capDays: 540 },
    { id: "mastercard", en: "Mastercard", ko: "Mastercard", windowDays: 120, capDays: 540 },
    { id: "amex", en: "American Express", ko: "American Express", windowDays: 120, capDays: 540 },
    { id: "discover", en: "Discover", ko: "Discover", windowDays: 120, capDays: 540 },
    { id: "paypal", en: "PayPal", ko: "PayPal", windowDays: 180, capDays: 180 },
    { id: "other", en: "Another card network", ko: "기타 카드망", windowDays: 120, capDays: 540 }
  ];

  var KINDS = [
    { id: "credit", en: "Credit card", ko: "신용카드" },
    { id: "debit", en: "Debit card", ko: "체크카드" },
    { id: "prepaid", en: "Prepaid card", ko: "선불카드" }
  ];

  var REGIMES = [
    { id: "US", en: "United States", ko: "미국 (US)" },
    { id: "UK", en: "United Kingdom", ko: "영국 (UK)" },
    { id: "EU", en: "EU / EEA", ko: "EU·EEA" },
    { id: "CA", en: "Canada", ko: "캐나다" },
    { id: "AU", en: "Australia", ko: "호주" },
    { id: "OTHER", en: "Somewhere else", ko: "그 밖의 국가" }
  ];

  /* Each reason carries the Visa dispute condition and the Mastercard
     message reason code that banks file it under, and the date the
     120-day clock runs from. */
  var REASONS = [
    {
      id: "not_received",
      visa: "13.1", visaName: "Merchandise/Services Not Received",
      mc: "4853", mcName: "Goods or services not provided",
      anchor: "expected",
      en: "Goods or service never arrived",
      ko: "물건이나 서비스를 받지 못했다"
    },
    {
      id: "not_as_described",
      visa: "13.3", visaName: "Not as Described or Defective",
      mc: "4853", mcName: "Goods or services not as described",
      anchor: "received",
      en: "Not as described",
      ko: "설명과 다른 물건이나 서비스다"
    },
    {
      id: "defective",
      visa: "13.3", visaName: "Not as Described or Defective",
      mc: "4853", mcName: "Goods or services defective",
      anchor: "received",
      en: "Defective or broken",
      ko: "불량이거나 고장 났다"
    },
    {
      id: "cancelled_recurring",
      visa: "13.2", visaName: "Cancelled Recurring Transaction",
      mc: "4853", mcName: "Cancelled recurring transaction",
      anchor: "transaction",
      en: "Charged after I cancelled a subscription",
      ko: "구독을 해지했는데 다시 결제됐다"
    },
    {
      id: "refund_not_received",
      visa: "13.6", visaName: "Credit Not Processed",
      mc: "4853", mcName: "Credit not processed",
      anchor: "refundDue",
      en: "Refund promised but never paid",
      ko: "환불을 약속받았는데 돈이 들어오지 않았다"
    },
    {
      id: "duplicate",
      visa: "12.6", visaName: "Duplicate Processing / Paid by Other Means",
      mc: "4834", mcName: "Debited more than once",
      anchor: "transaction",
      en: "Charged twice for one purchase",
      ko: "한 결제가 두 번 청구됐다"
    },
    {
      id: "wrong_amount",
      visa: "12.5", visaName: "Incorrect Amount",
      mc: "4834", mcName: "Amount differs from what I approved",
      anchor: "transaction",
      en: "The amount is different from the price I agreed",
      ko: "동의한 금액과 다르게 청구됐다"
    },
    {
      id: "unauthorized",
      visa: "10.4", visaName: "Other Fraud, Card-Absent Environment",
      mc: "4837", mcName: "No cardholder authorization",
      anchor: "transaction",
      en: "I did not make this charge",
      ko: "내가 한 결제가 아니다"
    },
    {
      id: "counterfeit",
      visa: "13.4", visaName: "Counterfeit Merchandise",
      mc: "4853", mcName: "Counterfeit merchandise",
      anchor: "received",
      en: "The item is counterfeit",
      ko: "가짜 물건이다"
    },
    {
      id: "misrepresentation",
      visa: "13.5", visaName: "Misrepresentation",
      mc: "4853", mcName: "Misrepresentation",
      anchor: "received",
      en: "The offer was misrepresented",
      ko: "판매 설명이 사실과 달랐다"
    },
    {
      id: "cancelled_service",
      visa: "13.7", visaName: "Cancelled Merchandise/Services",
      mc: "4853", mcName: "Cancelled merchandise or services",
      anchor: "expected",
      en: "The service or event was cancelled",
      ko: "서비스나 행사가 취소됐다"
    },
    {
      id: "other",
      visa: "13.3", visaName: "Consumer Dispute",
      mc: "4853", mcName: "Cardholder dispute",
      anchor: "transaction",
      en: "Something else went wrong",
      ko: "그 밖의 문제가 있다"
    }
  ];

  /* Twelve pieces of evidence a card dispute is decided on. */
  var EVIDENCE = [
    { id: "receipt", en: "Order confirmation or receipt with the merchant name", ko: "가맹점 이름이 있는 주문 확인서나 영수증" },
    { id: "statement", en: "Card statement showing the charge", ko: "그 결제가 찍힌 카드 명세서" },
    { id: "promised", en: "Screenshot of the delivery or service date promised at checkout", ko: "결제 화면에서 약속한 배송일·이용일 캡처" },
    { id: "messages", en: "Your written messages with the merchant and their replies", ko: "가맹점과 주고받은 서면 메시지와 답변" },
    { id: "policy", en: "The merchant's refund or cancellation policy at the time you bought", ko: "구매 당시 가맹점의 환불·취소 규정" },
    { id: "photos", en: "Photos or a report showing the item is damaged or different", ko: "물건이 파손됐거나 다른 점을 보여 주는 사진·점검서" },
    { id: "tracking", en: "Delivery tracking showing nothing arrived", ko: "배송되지 않았음을 보여 주는 배송 조회 기록" },
    { id: "cancellation", en: "The cancellation email and the date you sent it", ko: "해지 메일과 보낸 날짜" },
    { id: "trial", en: "Proof you cancelled the trial before the renewal", ko: "갱신 전에 체험을 해지했다는 증거" },
    { id: "report", en: "Police or bank report if the card was lost or used without you", ko: "카드를 잃어버렸거나 무단 사용됐을 때의 신고·은행 기록" },
    { id: "ref", en: "The issuer's dispute reference once the case is open", ko: "이의 접수가 끝나면 받는 카드사 사건 번호" },
    { id: "notice", en: "A dated copy of the written billing error notice (US FCBA)", ko: "서면 청구 오류 통지서의 날짜가 찍힌 사본 (미국 FCBA)" }
  ];

  var CORE_EVIDENCE = {
    not_received: ["receipt", "statement", "promised", "messages", "tracking"],
    not_as_described: ["receipt", "statement", "promised", "messages", "policy", "photos"],
    defective: ["receipt", "statement", "messages", "photos", "policy"],
    cancelled_recurring: ["receipt", "statement", "trial", "cancellation", "messages"],
    refund_not_received: ["receipt", "statement", "cancellation", "messages", "promised"],
    duplicate: ["receipt", "statement", "messages"],
    wrong_amount: ["receipt", "statement", "messages"],
    unauthorized: ["statement", "report", "receipt"],
    counterfeit: ["receipt", "statement", "photos", "messages", "policy"],
    misrepresentation: ["receipt", "statement", "promised", "policy", "messages"],
    cancelled_service: ["receipt", "statement", "cancellation", "messages", "promised"],
    other: ["receipt", "statement", "messages", "promised"]
  };

  /* ---------- dates ---------- */

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function isoToUTC(iso) {
    if (typeof iso !== "string") return NaN;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return NaN;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return NaN;
    return t;
  }
  function validDate(iso) { return !isNaN(isoToUTC(iso)); }
  function toISO(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  }
  function addDays(iso, n) {
    var t = isoToUTC(iso);
    if (isNaN(t)) return "";
    return toISO(t + n * DAY);
  }
  function addYears(iso, n) {
    var t = isoToUTC(iso);
    if (isNaN(t)) return "";
    var d = new Date(t);
    var y = d.getUTCFullYear() + n, mo = d.getUTCMonth(), day = d.getUTCDate();
    var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    if (day > last) day = last;
    return toISO(Date.UTC(y, mo, day));
  }
  function daysBetween(a, b) {
    var ta = isoToUTC(a), tb = isoToUTC(b);
    if (isNaN(ta) || isNaN(tb)) return null;
    return Math.round((tb - ta) / DAY);
  }
  function daysUntil(iso, today) {
    return daysBetween(today, iso);
  }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  /* ---------- numbers ---------- */

  function num(v) {
    if (typeof v === "number") return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
    var s = String(v === null || v === undefined ? "" : v).replace(/[^0-9.,-]/g, "");
    if (!s) return 0;
    /* "1,240.50" or "1.240,50" -> 1240.50 */
    if (s.lastIndexOf(",") > s.lastIndexOf(".") && s.indexOf(",") !== -1 && s.split(",").pop().length === 2) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      s = s.replace(/,/g, "");
    }
    var n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100) / 100;
  }
  function round2(n) { return Math.round(n * 100) / 100; }
  function fmtNumber(n) {
    var neg = n < 0;
    var s = Math.abs(n).toFixed(2);
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var out = parts[1] === "00" ? parts[0] : parts[0] + "." + parts[1];
    return (neg ? "-" : "") + out;
  }
  function money(n, cur) {
    var c = CURRENCIES[cur] || { symbol: String(cur || "") + " " };
    if (cur === "KRW" || cur === "JPY") return c.symbol + fmtNumber(Math.round(n));
    return c.symbol + fmtNumber(n);
  }

  function reasonById(id) {
    for (var i = 0; i < REASONS.length; i++) if (REASONS[i].id === id) return REASONS[i];
    return REASONS[REASONS.length - 1];
  }
  function networkById(id) {
    for (var i = 0; i < NETWORKS.length; i++) if (NETWORKS[i].id === id) return NETWORKS[i];
    return NETWORKS[NETWORKS.length - 1];
  }
  function regimeById(id) {
    for (var i = 0; i < REGIMES.length; i++) if (REGIMES[i].id === id) return REGIMES[i];
    return REGIMES[REGIMES.length - 1];
  }
  function evidenceById(id) {
    for (var i = 0; i < EVIDENCE.length; i++) if (EVIDENCE[i].id === id) return EVIDENCE[i];
    return null;
  }

  /* ---------- input ---------- */

  function emptyInput() {
    var ev = {};
    for (var i = 0; i < EVIDENCE.length; i++) ev[EVIDENCE[i].id] = false;
    return {
      lang: "en",
      buyer: { name: "", contact: "" },
      merchant: { name: "", orderRef: "" },
      card: { network: "visa", kind: "credit", last4: "", issuer: "" },
      country: "US",
      currency: "USD",
      amount: "",
      transactionDate: "",
      statementDate: "",
      expectedDate: "",
      receivedDate: "",
      refundPromisedDate: "",
      merchantContacted: "",
      merchantContactDate: "",
      reason: "not_received",
      details: "",
      evidence: ev
    };
  }

  function capArray(v) { return Array.isArray(v) ? v.slice(0, ARRAY_CAP) : []; }

  /* ---------- code mapping ---------- */

  function codeFor(reason, networkId) {
    var r = reasonById(reason);
    var n = networkById(networkId);
    if (n.id === "visa") {
      return { scheme: "Visa", code: r.visa, name: r.visaName, label: "Visa " + r.visa, kind: "condition", en: "Visa dispute condition " + r.visa + " (" + r.visaName + ")", ko: "Visa 이의 사유 " + r.visa + " (" + r.visaName + ")" };
    }
    if (n.id === "mastercard") {
      return { scheme: "Mastercard", code: r.mc, name: r.mcName, label: "Mastercard " + r.mc, kind: "reason code", en: "Mastercard chargeback " + r.mc + " (" + r.mcName + ")", ko: "Mastercard 차지백 " + r.mc + " (" + r.mcName + ")" };
    }
    if (n.id === "amex") {
      return { scheme: "American Express", code: r.visa, name: r.visaName, label: "Amex " + r.visa, kind: "dispute reason", en: "American Express dispute reason (" + r.visaName + ")", ko: "American Express 이의 사유 (" + r.visaName + ")" };
    }
    if (n.id === "discover") {
      return { scheme: "Discover", code: r.mc, name: r.mcName, label: "Discover " + r.mc, kind: "dispute reason", en: "Discover dispute reason (" + r.mcName + ")", ko: "Discover 이의 사유 (" + r.mcName + ")" };
    }
    if (n.id === "paypal") {
      return { scheme: "PayPal", code: "Buyer Protection", name: r.visaName, label: "PayPal Buyer Protection", kind: "claim", en: "PayPal Buyer Protection claim (goods or services not received or not as described)", ko: "PayPal 구매자 보호 청구 (미수령·설명 불일치)" };
    }
    return { scheme: "card network", code: r.visa, name: r.visaName, label: "Consumer dispute " + r.visa, kind: "dispute condition", en: "card network consumer dispute (" + r.visaName + ")", ko: "카드망 소비자 이의 (" + r.visaName + ")" };
  }

  /* ---------- evaluation ---------- */

  function evaluate(raw, today) {
    var input = raw || {};
    var todayIso = validDate(today) ? today : todayISO();
    var reason = reasonById(input.reason);
    var network = networkById(input.card && input.card.network);
    var regime = regimeById(input.country);
    var currency = CURRENCIES[input.currency] ? input.currency : "USD";
    var amount = num(input.amount);
    var merchant = String((input.merchant && input.merchant.name) || "").trim();
    var tx = validDate(input.transactionDate) ? input.transactionDate : "";
    var statement = validDate(input.statementDate) ? input.statementDate : "";
    var expected = validDate(input.expectedDate) ? input.expectedDate : "";
    var received = validDate(input.receivedDate) ? input.receivedDate : "";
    var refundDue = validDate(input.refundPromisedDate) ? input.refundPromisedDate : "";
    var cardKind = (input.card && input.card.kind) || "credit";
    var code = codeFor(reason.id, network.id);

    var out = {
      ok: false,
      today: todayIso,
      amount: amount,
      amountText: money(amount, currency),
      currency: currency,
      merchant: merchant,
      reason: reason,
      network: network,
      regime: regime,
      code: code,
      anchorKind: reason.anchor,
      anchorDate: "",
      anchorLabel: "",
      capDate: "",
      windowDays: network.id === "paypal" ? PAYPAL_DAYS : WINDOW_DAYS,
      windowEnd: "",
      daysLeft: null,
      status: "incomplete",
      fcba: null,
      s75: null,
      altOpen: false,
      altNote: null,
      reasons: [],
      notes: [],
      coreEvidence: CORE_EVIDENCE[reason.id] || [],
      followUp: null
    };

    if (!tx || !amount) {
      out.reasons.push({
        key: "incomplete",
        en: "Enter the amount and the date you paid. Until then the deadline cannot be counted.",
        ko: "결제 금액과 결제 날짜를 넣어야 마감일을 셉니다."
      });
      return out;
    }
    out.ok = true;

    /* the anchor date the 120-day clock runs from */
    var anchor = tx, anchorLabelEn = "the date you paid", anchorLabelKo = "결제한 날";
    if (network.id === "paypal") {
      anchor = tx;
      anchorLabelEn = "the date you paid (PayPal counts 180 days from the payment)";
      anchorLabelKo = "결제한 날 (PayPal은 결제일부터 180일을 셉니다)";
    } else if (reason.anchor === "expected") {
      if (expected) { anchor = expected; anchorLabelEn = "the last date you expected delivery or service"; anchorLabelKo = "배송·이용을 기대할 수 있었던 마지막 날"; }
      else { anchorLabelEn = "the date you paid (no expected date was given)"; anchorLabelKo = "결제한 날 (예정일을 넣지 않음)"; }
    } else if (reason.anchor === "received") {
      if (received) { anchor = received; anchorLabelEn = "the day you received the goods"; anchorLabelKo = "물건을 받은 날"; }
      else { anchorLabelEn = "the date you paid (no delivery date was given)"; anchorLabelKo = "결제한 날 (수령일을 넣지 않음)"; }
    } else if (reason.anchor === "refundDue") {
      if (refundDue) { anchor = refundDue; anchorLabelEn = "the date the refund was due"; anchorLabelKo = "환불을 받기로 한 날"; }
      else { anchorLabelEn = "the date you paid (no refund date was given)"; anchorLabelKo = "결제한 날 (환불 예정일을 넣지 않음)"; }
    }

    out.anchorDate = anchor;
    out.anchorLabel = anchorLabelEn;
    out.anchorLabelKo = anchorLabelKo;

    var windowEnd = addDays(anchor, out.windowDays);
    var cap = addDays(tx, CAP_DAYS);
    out.capDate = cap;
    if (network.id !== "paypal" && windowEnd > cap) windowEnd = cap;
    out.windowEnd = windowEnd;

    var left = daysUntil(windowEnd, todayIso);
    out.daysLeft = left;

    /* US Fair Credit Billing Act clock */
    if (regime.id === "US" && statement) {
      var fcbaEnd = addDays(statement, FCBA_DAYS);
      out.fcba = {
        applies: true,
        statementDate: statement,
        deadline: fcbaEnd,
        daysLeft: daysUntil(fcbaEnd, todayIso),
        open: daysUntil(fcbaEnd, todayIso) >= 0
      };
    } else if (regime.id === "US") {
      out.fcba = { applies: true, statementDate: "", deadline: "", daysLeft: null, open: null, needsStatement: true };
    }

    /* UK section 75 */
    if (regime.id === "UK") {
      var eligible = cardKind === "credit" && amount >= UK_S75_MIN && amount <= UK_S75_MAX;
      var why = "";
      if (cardKind !== "credit") why = "debit";
      else if (amount < UK_S75_MIN) why = "under";
      else if (amount > UK_S75_MAX) why = "over";
      out.s75 = {
        eligible: eligible,
        why: why,
        deadline: eligible ? addYears(tx, 6) : "",
        daysLeft: eligible ? daysUntil(addYears(tx, 6), todayIso) : null
      };
    }

    /* status */
    if (left < 0) {
      out.status = "closed";
      out.altOpen = !!(out.s75 && out.s75.eligible && out.s75.daysLeft >= 0) || !!(out.fcba && out.fcba.open === true);
      if (out.altOpen) out.status = "alt";
    } else if (left <= 14) {
      out.status = "urgent";
    } else {
      out.status = "open";
    }

    /* follow-up dates: issuer acknowledgment and resolution clocks */
    var ackDays = regime.id === "US" ? 30 : (regime.id === "UK" ? 56 : 30);
    var resolveDays = regime.id === "US" ? 90 : (regime.id === "UK" ? 56 : 45);
    out.followUp = {
      ackDays: ackDays,
      resolveDays: resolveDays,
      ackDate: addDays(todayIso, ackDays),
      resolveDate: addDays(todayIso, resolveDays)
    };

    /* ---------- reasons (citations, in order) ---------- */

    var rs = [];
    var schemeEn, schemeKo;

    if (network.id === "visa") {
      schemeEn = "Visa dispute condition " + reason.visa + " (" + reason.visaName + "). The issuer files within 120 days of the transaction date or the relevant delivery, receipt or refund date, and no later than 540 days after the transaction (Visa rules, 24 October 2026).";
      schemeKo = "Visa 이의 사유 " + reason.visa + " (" + reason.visaName + "). 카드사는 거래일 또는 배송·수령·환불 기준일부터 120일 안에, 그리고 거래일부터 540일을 넘기지 않고 접수합니다 (Visa 규정, 2026-10-24).";
    } else if (network.id === "mastercard") {
      schemeEn = "Mastercard chargeback " + reason.mc + " (" + reason.mcName + "). The issuer files within 120 days of the central settlement date or the delivery or cancellation date, capped at 540 days (Mastercard Chargeback Guide).";
      schemeKo = "Mastercard 차지백 " + reason.mc + " (" + reason.mcName + "). 카드사는 중앙 정산일 또는 배송·취소일부터 120일 안에, 거래일부터 540일을 넘기지 않고 접수합니다 (Mastercard Chargeback Guide).";
    } else if (network.id === "paypal") {
      schemeEn = "PayPal Buyer Protection: open the dispute in the Resolution Centre within 180 days of the payment (PayPal rules). If the payment was funded by card, the card chargeback window is 120 days from the transaction date.";
      schemeKo = "PayPal 구매자 보호: 결제일부터 180일 안에 해결 센터에서 분쟁을 접수합니다 (PayPal 규정). 카드로 결제했다면 카드 차지백 기한은 거래일부터 120일입니다.";
    } else if (network.id === "amex") {
      schemeEn = "American Express dispute reason " + reason.visaName + ": open the dispute within 120 days of the transaction date or the date the goods or service were due (scheme rules; call the number on the back of the card to confirm the exact window for your account).";
      schemeKo = "American Express 이의 사유 " + reason.visaName + ": 거래일 또는 배송·용역 예정일부터 120일 안에 이의를 접수합니다 (카드 규정. 정확한 기한은 카드 뒷면 번호로 확인).";
    } else {
      schemeEn = "Card network consumer dispute " + reason.visa + " (" + reason.visaName + "): the issuer normally has 120 days from the transaction date or the date the goods or service were due. Confirm the window with your issuer.";
      schemeKo = "카드망 소비자 이의 " + reason.visa + " (" + reason.visaName + "): 카드사는 보통 거래일 또는 배송·용역 예정일부터 120일을 셉니다. 정확한 기간은 카드사에 확인하세요.";
    }
    rs.push({ key: "scheme", en: schemeEn, ko: schemeKo });

    rs.push({
      key: "anchor",
      en: "The clock runs from " + anchorLabelEn + ": " + anchor + ". " + out.windowDays + " days later is " + windowEnd + ". The 540-day cap from the transaction date is " + cap + ".",
      ko: "기한은 " + anchorLabelKo + "인 " + anchor + "부터 셉니다. " + out.windowDays + "일 뒤는 " + windowEnd + "입니다. 거래일부터 540일 상한은 " + cap + "입니다."
    });

    if (network.id !== "paypal" && addDays(anchor, out.windowDays) > cap) {
      out.notes.push({
        key: "cap",
        en: "The expected date falls so far out that the 540-day cap from the transaction date applies. The issuer must file by " + cap + ".",
        ko: "예정일이 너무 늦어 거래일부터 540일 상한이 적용됩니다. 카드사는 " + cap + "까지 접수해야 합니다."
      });
    }

    if (regime.id === "US") {
      if (out.fcba && out.fcba.deadline) {
        rs.push({
          key: "fcba",
          en: "Fair Credit Billing Act, 15 U.S.C. 1666 and 12 CFR 1026.13: your written billing error notice must reach the issuer within 60 days after the statement that first showed the charge. Here that is " + out.fcba.deadline + ". The issuer must acknowledge within 30 days and resolve within two complete billing cycles (no later than 90 days). You may withhold the disputed amount, and the issuer may not report it as delinquent or try to collect it while it investigates.",
          ko: "미국 Fair Credit Billing Act(15 U.S.C. 1666, 12 CFR 1026.13): 그 결제가 처음 찍힌 명세서가 발송된 날부터 60일 안에 서면 청구 오류 통지서가 카드사에 도착해야 합니다. 이 사안은 " + out.fcba.deadline + "입니다. 카드사는 30일 안에 접수를 알리고 두 번의 결제 주기(최대 90일) 안에 결과를 내야 합니다. 조사가 진행되는 동안 이의 금액을 내지 않아도 되고, 연체로 보고하거나 추심할 수 없습니다."
        });
      } else {
        rs.push({
          key: "fcba",
          en: "Fair Credit Billing Act, 15 U.S.C. 1666 and 12 CFR 1026.13: written notice must reach the issuer within 60 days after the statement that first showed the charge. Add the statement date to get your exact date. The issuer must acknowledge within 30 days and resolve within two complete billing cycles (no later than 90 days).",
          ko: "미국 Fair Credit Billing Act(15 U.S.C. 1666, 12 CFR 1026.13): 그 결제가 처음 찍힌 명세서가 발송된 날부터 60일 안에 서면 통지가 카드사에 도착해야 합니다. 명세서 날짜를 넣으면 정확한 날짜가 나옵니다. 카드사는 30일 안에 접수를 알리고 두 번의 결제 주기(최대 90일) 안에 결과를 내야 합니다."
        });
      }
    }

    if (regime.id === "UK") {
      if (out.s75 && out.s75.eligible) {
        rs.push({
          key: "s75",
          en: "Section 75 of the Consumer Credit Act 1974: the credit card issuer is jointly liable with the supplier for a purchase of £100 to £30,000. The claim can be brought within 6 years of the purchase, here until " + out.s75.deadline + ". Banks must give a final response to a complaint within 8 weeks; after that the Financial Ombudsman Service is free and you have 6 months from the final response.",
          ko: "영국 Consumer Credit Act 1974 제75조: 신용카드로 £100에서 £30,000 사이를 결제했다면 카드사가 공급자와 함께 책임집니다. 구매일부터 6년까지 청구할 수 있어 이 사안은 " + out.s75.deadline + "까지입니다. 은행은 불만에 8주 안에 최종 답변을 해야 하고, 그 뒤 Financial Ombudsman Service를 무료로 이용할 수 있습니다. 최종 답변을 받은 날부터 6개월 안입니다."
        });
      } else {
        var whyEn = "", whyKo = "";
        if (out.s75 && out.s75.why === "debit") { whyEn = "Section 75 does not apply to a debit card; the route is the card scheme chargeback."; whyKo = "제75조는 체크카드에 적용되지 않습니다. 카드망 차지백이 경로입니다."; }
        else if (out.s75 && out.s75.why === "under") { whyEn = "Section 75 does not apply below £100; the route is the card scheme chargeback."; whyKo = "£100 미만에는 제75조가 적용되지 않습니다. 카드망 차지백이 경로입니다."; }
        else if (out.s75 && out.s75.why === "over") { whyEn = "Section 75 does not cover amounts above £30,000; the route is the card scheme chargeback."; whyKo = "£30,000을 넘는 금액에는 제75조가 적용되지 않습니다. 카드망 차지백이 경로입니다."; }
        rs.push({
          key: "s75",
          en: "UK: chargeback under the card scheme rules runs 120 days from the expected delivery date (or the purchase date for a service). The bank must give a final answer within 8 weeks; then the Financial Ombudsman Service (free) within 6 months of that answer. " + whyEn,
          ko: "영국: 카드망 차지백은 배송 예정일(서비스는 구매일)부터 120일입니다. 은행은 8주 안에 최종 답변을 해야 하고, 그 뒤 6개월 안에 Financial Ombudsman Service(무료)에 갈 수 있습니다. " + whyKo
        });
      }
    }
    if (regime.id === "EU") {
      rs.push({
        key: "eu",
        en: "EU Consumer Rights Directive 2011/83/EU: for a distance purchase you can withdraw within 14 days of delivery (or of the contract, for a service) without giving a reason, and the trader must refund within 14 days. Card chargeback itself follows the card scheme rules above.",
        ko: "EU 소비자 권리 지침 2011/83/EU: 통신판매는 상품을 받은 날(서비스는 계약일)부터 14일 안에 이유 없이 철회할 수 있고, 판매자는 14일 안에 환불해야 합니다. 카드 차지백 자체는 위의 카드망 규정을 따릅니다."
      });
    }
    if (regime.id === "CA") {
      rs.push({
        key: "ca",
        en: "Canada: card disputes run under the card scheme rules; there is no federal chargeback statute. Ask the bank for a chargeback in writing, and if the bank's final answer is unfair, the Ombudsman for Banking Services and Investments (OBSI) is free.",
        ko: "캐나다: 카드 분쟁은 카드망 규정을 따르며 연방 차지백 법률은 없습니다. 은행에 서면으로 차지백을 요청하고, 최종 답변이 불공정하면 Ombudsman for Banking Services and Investments(OBSI)를 무료로 이용할 수 있습니다."
      });
    }
    if (regime.id === "AU") {
      rs.push({
        key: "au",
        en: "Australia: banks process chargebacks under the card scheme rules. If the bank does not fix the problem, the Australian Financial Complaints Authority (AFCA) is free and independent.",
        ko: "호주: 은행은 카드망 규정에 따라 차지백을 처리합니다. 은행이 해결하지 않으면 Australian Financial Complaints Authority(AFCA)를 무료로 이용할 수 있습니다."
      });
    }
    if (regime.id === "OTHER") {
      rs.push({
        key: "other",
        en: "Outside the listed countries the card scheme rules apply. Ask your issuer how long its dispute window is and whether national law adds a statutory claim.",
        ko: "목록에 없는 국가에서는 카드망 규정이 적용됩니다. 카드사에 이의 기한과 국가 법령상 청구권이 따로 있는지 확인하세요."
      });
    }

    if (reason.id === "unauthorized") {
      rs.push({
        key: "unauth",
        en: "Unauthorized use: report it the same day and freeze the card. US liability on a credit card is capped at $50 (15 U.S.C. 1643); debit cards carry a $50 cap if reported within 2 business days and up to $500 later. UK banks must refund an unauthorized payment immediately (Payment Services Regulations 2017, reg. 76). EU PSD2 Art. 73 caps it at €50 before you report it. Most card issuers also operate a zero-liability policy.",
        ko: "무단 사용: 바로 같은 날 신고하고 카드를 정지하세요. 미국 신용카드 책임은 $50 상한(15 U.S.C. 1643)이고, 체크카드는 2영업일 안에 신고하면 $50, 늦으면 최대 $500입니다. 영국 은행은 무단 결제를 즉시 환급해야 합니다(Payment Services Regulations 2017 reg. 76). EU PSD2 제73조는 신고 전 금액을 €50으로 제한합니다. 대부분 카드사는 무책임 정책을 운영합니다."
      });
    }

    if (network.id === "paypal") {
      rs.push({
        key: "paypal2",
        en: "PayPal and a card together: if you paid through PayPal with a card, claim in PayPal's Resolution Centre within 180 days; if that fails, you may still have up to 120 days from the transaction date for a card chargeback. Section 75 does not usually cover PayPal.",
        ko: "PayPal과 카드: PayPal을 카드로 결제했다면 PayPal 해결 센터에 180일 안에 청구하고, 안 되면 거래일부터 120일 안에 카드 차지백을 할 수 있습니다. 제75조는 보통 PayPal 결제에 적용되지 않습니다."
      });
    }

    if (regime.id === "US" && out.fcba && out.fcba.open === true && out.fcba.deadline && left >= 0 && out.fcba.deadline < windowEnd) {
      out.notes.push({
        key: "earliest",
        en: "Send the written billing error notice by " + out.fcba.deadline + ", which is earlier than the card network deadline of " + windowEnd + ". That notice protects your statutory right; the issuer can still open the chargeback later.",
        ko: "서면 청구 오류 통지는 " + out.fcba.deadline + "까지 보내야 합니다. 카드망 기한 " + windowEnd + "보다 빠릅니다. 이 통지가 법정 권리를 지켜 주며, 카드사는 이후 차지백을 접수할 수 있습니다."
      });
    }

    if (left >= 0 && left <= 14) {
      out.notes.push({
        key: "soon",
        en: "Only " + left + " day" + (left === 1 ? "" : "s") + " left in the card network window. Call the number on the back of the card today and send the written dispute the same day.",
        ko: "카드망 기한이 " + left + "일 남았습니다. 오늘 카드 뒷면 번호로 전화하고, 같은 날 서면 이의를 보내세요."
      });
    }
    if (left < 0) {
      out.notes.push({
        key: "closed",
        en: "The card network window closed on " + windowEnd + " (" + Math.abs(left) + " days ago). The issuer can no longer file this chargeback. " + (out.altOpen ? "Another route is still open; see below." : "Ask the issuer about section 75, a goodwill claim or small claims court."),
        ko: "카드망 기한이 " + windowEnd + "에 끝났습니다 (" + Math.abs(left) + "일 지남). 카드사는 이제 이 차지백을 접수할 수 없습니다. " + (out.altOpen ? "아직 열린 다른 경로가 있습니다. 아래를 보세요." : "카드사에 제75조, 자발적 보상, 소액재판 같은 다른 경로를 문의하세요.")
      });
    }

    out.reasons = rs;
    out.rulesChecked = RULES_CHECKED;
    return out;
  }

  /* ---------- letters ---------- */

  function displayDate(iso, lang) {
    if (!iso) return "";
    var t = isoToUTC(iso);
    if (isNaN(t)) return iso;
    var d = new Date(t);
    var monthsEn = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    if (lang === "ko") return d.getUTCFullYear() + "년 " + (d.getUTCMonth() + 1) + "월 " + d.getUTCDate() + "일";
    return d.getUTCDate() + " " + monthsEn[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }

  function checkedEvidence(input) {
    var out = [];
    for (var i = 0; i < EVIDENCE.length; i++) {
      var e = EVIDENCE[i];
      if (input.evidence && input.evidence[e.id]) out.push(e);
    }
    return out;
  }

  function lawLine(input, lang) {
    var c = regimeById(input.country).id;
    if (lang === "ko") {
      if (c === "US") return "미국 Fair Credit Billing Act(15 U.S.C. 1666, 12 CFR 1026.13)에 따른 서면 청구 오류 통지서입니다.";
      if (c === "UK") return "영국 Consumer Credit Act 1974 제75조에 따른 청구입니다 (신용카드 £100에서 £30,000).";
      if (c === "EU") return "EU 소비자 권리 지침 2011/83/EU와 카드망 규정에 따른 요청입니다.";
      if (c === "CA") return "캐나다 소비자 보호 법령과 카드망 규정에 따른 요청입니다.";
      if (c === "AU") return "호주 Australian Consumer Law와 카드망 규정에 따른 요청입니다.";
      return "카드망 차지백 규정에 따른 요청입니다.";
    }
    if (c === "US") return "This is my written billing error notice under the Fair Credit Billing Act, 15 U.S.C. 1666 and 12 CFR 1026.13.";
    if (c === "UK") return "This is a claim under section 75 of the Consumer Credit Act 1974 (credit card, GBP 100 to GBP 30,000) and a formal complaint.";
    if (c === "EU") return "This is a request under the EU Consumer Rights Directive 2011/83/EU and the card network rules.";
    if (c === "CA") return "This is a request under the applicable Canadian consumer protection law and the card network rules.";
    if (c === "AU") return "This is a request under the Australian Consumer Law and the card network rules.";
    return "This is a request under the card network dispute rules.";
  }

  function evidenceLines(input, lang) {
    var list = checkedEvidence(input);
    var core = CORE_EVIDENCE[(input.reason || "other")] || [];
    var lines = [];
    for (var i = 0; i < list.length; i++) lines.push("- " + (lang === "ko" ? list[i].ko : list[i].en));
    if (!lines.length) {
      for (var j = 0; j < core.length; j++) {
        var e = evidenceById(core[j]);
        if (e) lines.push("- (" + (lang === "ko" ? "준비 중" : "to attach") + ") " + (lang === "ko" ? e.ko : e.en));
      }
    }
    return lines;
  }

  function letters(input, ev, lang) {
    lang = lang === "ko" ? "ko" : "en";
    var L = lang === "ko";
    var reason = reasonById(input.reason);
    var network = networkById(input.card && input.card.network);
    var regime = regimeById(input.country);
    var name = (input.buyer && input.buyer.name) || (L ? "성명" : "Your name");
    var contact = (input.buyer && input.buyer.contact) || (L ? "연락처" : "your email and phone");
    var merchant = (input.merchant && input.merchant.name) || (L ? "가맹점 이름" : "Merchant name");
    var orderRef = (input.merchant && input.merchant.orderRef) || "";
    var last4 = (input.card && input.card.last4) || "";
    var issuer = (input.card && input.card.issuer) || (L ? "카드 발급사" : "card issuer");
    var amountText = money(num(input.amount), CURRENCIES[input.currency] ? input.currency : "USD");
    var today = ev && ev.today ? ev.today : todayISO();
    var windowEnd = ev && ev.windowEnd ? ev.windowEnd : "";
    var txDate = input.transactionDate || "";
    var code = codeFor(reason.id, network.id);
    var details = String(input.details || "").trim();
    var contacted = String(input.merchantContacted || "");
    var contactDate = input.merchantContactDate || "";

    var reasonEn = reason.en;
    var reasonKo = reason.ko;

    /* ----- 1. merchant ----- */
    var m = [];
    if (L) {
      m.push(name + "\n" + contact + "\n\n" + displayDate(today, "ko"));
      m.push(merchant + " 고객센터 앞");
      m.push("제목: " + displayDate(txDate, "ko") + " 결제 " + amountText + " 환불 요청" + (orderRef ? " (주문 " + orderRef + ")" : ""));
      m.push("안녕하세요.\n" + displayDate(txDate, "ko") + " " + merchant + "에 " + amountText + "을 " + (last4 ? "끝자리 " + last4 + " " : "") + "카드로 결제했습니다.");
      m.push("문제: " + reasonKo + "." + (details ? "\n" + details : ""));
      m.push("같은 금액을 결제한 카드로 돌려주시길 요청합니다. " + lawLine(input, "ko"));
      var by = addDays(today, 10);
      m.push(displayDate(by, "ko") + "까지 서면으로 답변해 주세요. 그때까지 답이 없거나 환불이 거절되면 카드사에 차지백을 요청하겠습니다 (" + code.en + ", 카드사 접수 기한 " + displayDate(windowEnd, "ko") + ").");
      m.push("이 편지와 주고받은 내용은 증거로 보관하겠습니다.\n\n감사합니다.\n" + name);
    } else {
      m.push(name + "\n" + contact + "\n\n" + displayDate(today, "en"));
      m.push("To: " + merchant + ", customer service and refunds");
      m.push("Re: Refund request for " + amountText + " paid on " + displayDate(txDate, "en") + (orderRef ? " (order " + orderRef + ")" : ""));
      m.push("Dear " + merchant + " team,\n\nOn " + displayDate(txDate, "en") + " I paid " + amountText + " to " + merchant + " by " + network.en + (last4 ? " ending " + last4 : "") + ".");
      m.push("What went wrong: " + reasonEn + "." + (details ? "\n" + details : ""));
      m.push("I am asking you to refund " + amountText + " to the card used for the purchase. " + lawLine(input, "en"));
      var byEn = addDays(today, 10);
      m.push("Please reply in writing by " + displayDate(byEn, "en") + ". If I do not hear from you by then, or if the refund is refused, I will ask my card issuer to open a chargeback (" + code.en + "; the issuer must file by " + displayDate(windowEnd, "en") + ").");
      m.push("I am keeping this letter and our correspondence as evidence.\n\nYours faithfully,\n" + name);
    }

    /* ----- 2. issuer ----- */
    var iLines = [];
    var evLines = evidenceLines(input, lang);
    if (L) {
      iLines.push(name + "\n" + contact + "\n\n" + displayDate(today, "ko"));
      iLines.push(issuer + " 카드 분쟁 담당자 앞");
      iLines.push("제목: 카드 결제 이의 신청, " + merchant + ", " + amountText + ", " + displayDate(txDate, "ko"));
      iLines.push("아래 결제에 대해 차지백을 접수해 주시길 요청합니다.\n- 가맹점: " + merchant + "\n- 거래일: " + displayDate(txDate, "ko") + "\n- 금액: " + amountText + "\n- 카드: " + network.en + (last4 ? " 끝자리 " + last4 : "") + (input.card && input.card.kind === "debit" ? " (체크카드)" : input.card && input.card.kind === "prepaid" ? " (선불카드)" : " (신용카드)") + "\n- 사유: " + code.ko + (orderRef ? "\n- 주문 번호: " + orderRef : ""));
      iLines.push("무슨 일이 있었는지: " + reasonKo + "." + (details ? "\n" + details : ""));
      if (contacted === "yes") {
        iLines.push("가맹점에는 " + (contactDate ? displayDate(contactDate, "ko") + " " : "") + "서면으로 연락해 환불을 요청했습니다. 답변은 받지 못했거나 거절당했습니다.");
      } else {
        iLines.push("가맹점에는 아직 서면 요청을 보내지 못했습니다. 이 편지와 같은 내용으로 오늘 전송할 예정입니다.");
      }
      iLines.push("첨부 자료:\n" + evLines.join("\n"));
      if (regime.id === "US") {
        iLines.push(lawLine(input, "ko") + " 접수 후 30일 안에 서면으로 알려 주시고, 두 번의 결제 주기(최대 90일) 안에 결과를 알려 주세요. 조사가 끝날 때까지 이의 금액은 추심하거나 연체로 보고하지 않는다는 점을 확인합니다.");
      } else if (regime.id === "UK") {
        iLines.push(lawLine(input, "ko") + " 불만에 대해 8주 안에 최종 답변을 주셔야 하며, 그 뒤에는 Financial Ombudsman Service에 갈 수 있습니다.");
      } else {
        iLines.push(lawLine(input, "ko") + " 접수 후 30일 안에 서면으로 알려 주시고, 카드사가 정한 기한 안에 결과를 알려 주세요.");
      }
      iLines.push("이 결제의 카드망 접수 기한은 " + displayDate(windowEnd, "ko") + "입니다. 기한 전에 접수해 주시길 요청합니다.");
      iLines.push("감사합니다.\n" + name);
    } else {
      iLines.push(name + "\n" + contact + "\n\n" + displayDate(today, "en"));
      iLines.push("To: " + issuer + ", card disputes and billing errors");
      iLines.push("Re: Dispute of a card charge, " + merchant + ", " + amountText + ", " + displayDate(txDate, "en"));
      iLines.push("Please open a chargeback for the transaction below.\n- Merchant: " + merchant + "\n- Transaction date: " + displayDate(txDate, "en") + "\n- Amount: " + amountText + "\n- Card: " + network.en + (last4 ? " ending " + last4 : "") + " (" + (input.card && input.card.kind === "debit" ? "debit" : input.card && input.card.kind === "prepaid" ? "prepaid" : "credit") + ")\n- Reason: " + code.en + (orderRef ? "\n- Order reference: " + orderRef : ""));
      iLines.push("What happened: " + reasonEn + "." + (details ? "\n" + details : ""));
      if (contacted === "yes") {
        iLines.push("I contacted the merchant in writing" + (contactDate ? " on " + displayDate(contactDate, "en") : "") + " and asked for a refund. I received no answer or the refund was refused.");
      } else {
        iLines.push("I have not yet sent the written request to the merchant. I am sending it today with the same details.");
      }
      iLines.push("Documents attached:\n" + evLines.join("\n"));
      if (regime.id === "US") {
        iLines.push("This letter is my written billing error notice under the Fair Credit Billing Act, 15 U.S.C. 1666 and 12 CFR 1026.13. Please acknowledge it in writing within 30 days and resolve it within two complete billing cycles (no later than 90 days). While the investigation runs, I understand that the disputed amount may not be collected and may not be reported as delinquent.");
      } else if (regime.id === "UK") {
        iLines.push("Please treat this as a formal complaint. I expect your final response within 8 weeks; after that I will refer the matter to the Financial Ombudsman Service." + (ev && ev.s75 && ev.s75.eligible ? " This is also a claim under section 75 of the Consumer Credit Act 1974." : ""));
      } else {
        iLines.push(lawLine(input, "en"));
        iLines.push("Please acknowledge the dispute in writing and tell me your reference number. I understand that the card network rules give the issuer 120 days to file the chargeback and that the disputed amount should not be collected while the case is open.");
      }
      iLines.push("The card network window for this dispute closes on " + displayDate(windowEnd, "en") + ". Please file before that date.");
      iLines.push("Yours faithfully,\n" + name);
    }

    /* ----- 3. escalation ----- */
    var e = [];
    var ackDate = ev && ev.followUp ? ev.followUp.ackDate : addDays(today, 30);
    var resolveDate = ev && ev.followUp ? ev.followUp.resolveDate : addDays(today, 90);
    var body = "";
    if (L) {
      if (regime.id === "UK") body = "Financial Ombudsman Service (www.financial-ombudsman.org.uk)\n\n금융회사의 최종 답변을 받은 날부터 6개월 안에 무료로 분쟁을 신청할 수 있습니다.";
      else if (regime.id === "US") body = "Consumer Financial Protection Bureau (consumerfinance.gov/complaint)\n\n카드사가 30일 안에 접수를 알리지 않거나 두 번의 결제 주기(최대 90일) 안에 결과를 내지 않았거나, 조사 결과에 동의하지 않을 때입니다.";
      else if (regime.id === "EU") body = "European Consumer Centre (ECC-Net) 또는 해당 국가 소비자 당국";
      else if (regime.id === "CA") body = "Ombudsman for Banking Services and Investments (OBSI)";
      else if (regime.id === "AU") body = "Australian Financial Complaints Authority (AFCA)";
      else body = "카드사 민원 담당과 해당 국가 소비자 당국";
      e.push(name + "\n" + contact + "\n\n" + displayDate(today, "ko"));
      e.push(body);
      e.push("제목: 카드 분쟁 미해결 신고, " + merchant + ", " + amountText + " (" + displayDate(txDate, "ko") + " 결제)");
      e.push("안녕하세요.\n" + displayDate(today, "ko") + " " + issuer + "에 " + merchant + "의 " + amountText + " 결제(" + displayDate(txDate, "ko") + ")에 대해 차지백을 요청했습니다. 사유는 " + code.ko + "입니다.");
      e.push("요청한 접수 알림은 " + displayDate(ackDate, "ko") + "까지, 결과는 " + displayDate(resolveDate, "ko") + "까지 받아야 합니다. 그때까지 해결되지 않았거나 거절되었습니다.");
      e.push("요청: 이 분쟁을 조사하고, " + merchant + "에 대한 " + amountText + "의 환급을 카드사에 지시해 주세요. 첨부 자료와 이전 서신을 함께 보냅니다.\n- 카드사 사건 번호: (접수 후 기재)\n- 가맹점: " + merchant + "\n- 금액: " + amountText + "\n- 거래일: " + displayDate(txDate, "ko"));
      e.push("감사합니다.\n" + name);
    } else {
      if (regime.id === "UK") body = "Financial Ombudsman Service (www.financial-ombudsman.org.uk)\n\nFree. You can refer the complaint within 6 months of the firm's final response.";
      else if (regime.id === "US") body = "Consumer Financial Protection Bureau (consumerfinance.gov/complaint)\n\nUse this when the issuer did not acknowledge within 30 days, did not resolve within two complete billing cycles (no later than 90 days), or you disagree with the result.";
      else if (regime.id === "EU") body = "European Consumer Centre (ECC-Net) or the national consumer authority";
      else if (regime.id === "CA") body = "Ombudsman for Banking Services and Investments (OBSI)";
      else if (regime.id === "AU") body = "Australian Financial Complaints Authority (AFCA)";
      else body = "the card issuer's complaints team and the national consumer authority";
      e.push(name + "\n" + contact + "\n\n" + displayDate(today, "en"));
      e.push("To: " + body);
      e.push("Re: Unresolved card dispute, " + merchant + ", " + amountText + " (paid " + displayDate(txDate, "en") + ")");
      e.push("On " + displayDate(today, "en") + " I asked " + issuer + " to open a chargeback for a " + amountText + " payment to " + merchant + " on " + displayDate(txDate, "en") + ". The reason is " + code.en + ".");
      e.push("The issuer was due to acknowledge by " + displayDate(ackDate, "en") + " and resolve by " + displayDate(resolveDate, "en") + ". It has not been resolved, or the dispute was refused.");
      e.push("I am asking you to look into this dispute and to direct the card issuer to refund " + amountText + ".\n- Issuer reference: (fill in once opened)\n- Merchant: " + merchant + "\n- Amount: " + amountText + "\n- Transaction date: " + displayDate(txDate, "en"));
      e.push("Yours faithfully,\n" + name);
    }

    return [
      { id: "merchant", title: L ? "가맹점에 보내는 환불 요청서" : "Refund request to the merchant", text: m.join("\n\n") },
      { id: "issuer", title: L ? "카드사에 내는 차지백 신청서" : "Chargeback request to the card issuer", text: iLines.join("\n\n") },
      { id: "escalate", title: L ? "미해결 시 제기하는 불만·신고서" : "Escalation if the issuer does not resolve it", text: e.join("\n\n") }
    ];
  }

  /* ---------- calendar (.ics) ---------- */

  function icsEscape(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }
  function utf8Len(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }
  function foldLine(line) {
    var out = [];
    var cur = "";
    var curLen = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      var chLen = utf8Len(ch);
      var limit = out.length === 0 ? 75 : 74;
      if (curLen + chLen > limit) {
        out.push(cur);
        cur = " " + ch;
        curLen = 1 + chLen;
      } else {
        cur += ch;
        curLen += chLen;
      }
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function ics(input, ev) {
    var today = ev && ev.today ? ev.today : todayISO();
    var stamp = today.replace(/-/g, "") + "T090000Z";
    var merchant = (input.merchant && input.merchant.name) || "merchant";
    var amountText = money(num(input.amount), CURRENCIES[input.currency] ? input.currency : "USD");
    var L = [];
    L.push("BEGIN:VCALENDAR");
    L.push("VERSION:2.0");
    L.push("PRODID:-//Chen//Chargeback desk//EN");
    L.push("CALSCALE:GREGORIAN");
    L.push("METHOD:PUBLISH");
    function evt(uid, date, summary, desc, alarmDays) {
      L.push("BEGIN:VEVENT");
      L.push("UID:" + uid + "@chargeback.kKk");
      L.push("DTSTAMP:" + stamp);
      L.push("DTSTART;VALUE=DATE:" + date.replace(/-/g, ""));
      L.push("DTEND;VALUE=DATE:" + addDays(date, 1).replace(/-/g, ""));
      L.push("SUMMARY:" + icsEscape(summary));
      L.push("DESCRIPTION:" + icsEscape(desc));
      L.push("BEGIN:VALARM");
      L.push("ACTION:DISPLAY");
      L.push("TRIGGER:-P" + alarmDays + "D");
      L.push("DESCRIPTION:" + icsEscape(summary));
      L.push("END:VALARM");
      L.push("END:VEVENT");
    }
    if (ev && ev.windowEnd) {
      evt("deadline", ev.windowEnd, "Chargeback deadline: " + merchant + " " + amountText,
        "The card network window closes today. Issuer must file by this date. " + (ev.code ? ev.code.label : ""), 7);
    }
    if (ev && ev.followUp && ev.followUp.ackDate) {
      evt("followup", ev.followUp.ackDate, "Chase the card issuer: " + merchant + " " + amountText,
        "If the issuer has not acknowledged the dispute (US 30 days, UK 8 weeks), call and write again. Resolution due by " + (ev.followUp.resolveDate || ev.followUp.ackDate) + ".", 1);
    }
    if (ev && ev.fcba && ev.fcba.deadline && ev.fcba.deadline !== ev.windowEnd) {
      evt("fcba", ev.fcba.deadline, "US written billing error notice due: " + merchant,
        "Fair Credit Billing Act: written notice must reach the issuer by this date (60 days after the statement).", 3);
    }
    L.push("END:VCALENDAR");
    var text = L.join("\r\n") + "\r\n";
    var folded = text.split("\r\n").map(foldLine).join("\r\n");
    return folded;
  }

  /* ---------- examples ---------- */

  function mkEvidence(ids) {
    var ev = {};
    for (var i = 0; i < EVIDENCE.length; i++) ev[EVIDENCE[i].id] = ids.indexOf(EVIDENCE[i].id) !== -1;
    return ev;
  }

  function examples(lang, today) {
    var t = validDate(today) ? today : todayISO();
    /* dates are relative to today so the examples stay live whenever they are opened */
    var base = {
      lang: lang === "ko" ? "ko" : "en",
      buyer: { name: lang === "ko" ? "김서연" : "Maya Chen", contact: lang === "ko" ? "maya@example.com" : "maya@example.com" },
      card: { network: "visa", kind: "credit", last4: "4821", issuer: lang === "ko" ? "국민카드" : "Northbank" },
      merchant: { name: "", orderRef: "" },
      country: "US", currency: "USD", amount: "",
      transactionDate: "", statementDate: "", expectedDate: "", receivedDate: "", refundPromisedDate: "",
      merchantContacted: "yes", merchantContactDate: "",
      reason: "not_received", details: "",
      evidence: mkEvidence([])
    };
    function clone(o) { return JSON.parse(JSON.stringify(o)); }
    var list = [];

    var a = clone(base);
    a.merchant = { name: lang === "ko" ? "노스라인 가구" : "Northline Furniture", orderRef: "NL-20418" };
    a.amount = "1240"; a.currency = "USD"; a.country = "US";
    a.transactionDate = addDays(t, -104);
    a.statementDate = addDays(t, -96);
    a.expectedDate = addDays(t, -72);
    a.merchantContactDate = addDays(t, -68);
    a.reason = "not_received";
    a.details = lang === "ko"
      ? "소파를 주문하고 결제했는데 배송 예정일이 열흘 넘게 지나도 오지 않았습니다. 세 번 문의했고 매번 다음 주라고만 합니다."
      : "I ordered a sofa and paid in full. It is more than ten days past the delivery date and has not arrived. I have asked three times and each reply only says next week.";
    a.evidence = mkEvidence(["receipt", "statement", "promised", "messages"]);
    list.push({ id: "couch", name: lang === "ko" ? "오지 않은 소파 ($1,240)" : "The sofa that never came ($1,240)", input: a });

    var b = clone(base);
    b.buyer.name = lang === "ko" ? "안나 뮐러" : "Anna Müller";
    b.merchant = { name: "Streamly", orderRef: "ST-88213" };
    b.card = { network: "visa", kind: "credit", last4: "1190", issuer: "EuroCard" };
    b.country = "EU"; b.currency = "EUR"; b.amount = "59.90";
    b.transactionDate = addDays(t, -28);
    b.reason = "cancelled_recurring";
    b.details = lang === "ko"
      ? "무료 체험을 갱신 전에 해지했는데 11월에 59.90유로가 다시 결제됐습니다. 해지 확인 메일도 있습니다."
      : "I cancelled the free trial before it renewed, and the 59.90 euro charge appeared anyway. I still have the cancellation email.";
    b.evidence = mkEvidence(["receipt", "statement", "trial", "cancellation"]);
    list.push({ id: "trial", name: lang === "ko" ? "해지 뒤 갱신된 구독 (€59.90)" : "Renewed after cancellation (€59.90)", input: b });

    var c = clone(base);
    c.buyer.name = lang === "ko" ? "제임스 홀" : "James Hall";
    c.merchant = { name: "Wembley Live", orderRef: "WL-5510" };
    c.card = { network: "mastercard", kind: "credit", last4: "7743", issuer: "Barclays" };
    c.country = "UK"; c.currency = "GBP"; c.amount = "480";
    c.transactionDate = addDays(t, -199);
    c.refundPromisedDate = addDays(t, -147);
    c.reason = "refund_not_received";
    c.details = lang === "ko"
      ? "공연이 취소돼 환불을 약속받았는데 다섯 달이 지나도 들어오지 않았습니다."
      : "The concert was cancelled and the promoter promised a refund. Five months later it has not arrived.";
    c.evidence = mkEvidence(["receipt", "statement", "cancellation", "messages"]);
    list.push({ id: "tickets", name: lang === "ko" ? "환불되지 않은 공연권 (£480)" : "Concert refund never paid (£480)", input: c });

    var d = clone(base);
    d.merchant = { name: lang === "ko" ? "올리브 하우스 레스토랑" : "Olive House Bistro", orderRef: "" };
    d.amount = "89.50"; d.currency = "USD"; d.country = "US";
    d.transactionDate = addDays(t, -21);
    d.statementDate = addDays(t, -18);
    d.merchantContacted = "no"; d.merchantContactDate = "";
    d.reason = "duplicate";
    d.details = lang === "ko"
      ? "저녁 식사 한 번을 결제했는데 같은 금액이 두 번 찍혔습니다."
      : "One dinner was charged twice on the same card for the same amount.";
    d.evidence = mkEvidence(["receipt", "statement"]);
    list.push({ id: "duplicate", name: lang === "ko" ? "두 번 결제된 저녁 ($89.50)" : "Charged twice for dinner ($89.50)", input: d });

    var e = clone(base);
    e.merchant = { name: "QuickCart", orderRef: "QC-90417" };
    e.amount = "312.40"; e.currency = "USD"; e.country = "US";
    e.transactionDate = addDays(t, -6);
    e.statementDate = addDays(t, -3);
    e.merchantContacted = "no"; e.merchantContactDate = "";
    e.reason = "unauthorized";
    e.details = lang === "ko"
      ? "카드를 쓰지 않았는데 새벽에 312.40달러가 결제됐습니다. 카드는 아직 갖고 있습니다."
      : "I did not make this purchase. A 312.40 dollar charge appeared overnight and the card is still in my wallet.";
    e.evidence = mkEvidence(["statement", "report"]);
    list.push({ id: "unauthorized", name: lang === "ko" ? "쓰지 않은 결제 ($312.40)" : "A charge I did not make ($312.40)", input: e });

    var f = clone(base);
    f.buyer.name = lang === "ko" ? "루시 그레이" : "Lucy Gray";
    f.merchant = { name: "Aurora Home", orderRef: "AH-3371" };
    f.card = { network: "visa", kind: "debit", last4: "2210", issuer: "Monzo" };
    f.country = "UK"; f.currency = "GBP"; f.amount = "260";
    f.transactionDate = addDays(t, -112);
    f.expectedDate = addDays(t, -110);
    f.reason = "not_received";
    f.details = lang === "ko"
      ? "주문한 램프가 오지 않아 체크카드로 결제한 금액을 돌려받으려 합니다."
      : "A lamp I paid for never arrived. It was a debit card payment, so there is no section 75 claim.";
    f.evidence = mkEvidence(["receipt", "statement", "promised"]);
    list.push({ id: "urgent", name: lang === "ko" ? "기한 임박 체크카드 (£260)" : "Debit card, days left (£260)", input: f });

    return list;
  }

  /* ---------- export ---------- */

  return {
    WINDOW_DAYS: WINDOW_DAYS,
    CAP_DAYS: CAP_DAYS,
    PAYPAL_DAYS: PAYPAL_DAYS,
    FCBA_DAYS: FCBA_DAYS,
    UK_S75_MIN: UK_S75_MIN,
    UK_S75_MAX: UK_S75_MAX,
    ARRAY_CAP: ARRAY_CAP,
    RULES_CHECKED: RULES_CHECKED,
    CURRENCIES: CURRENCIES,
    NETWORKS: NETWORKS,
    KINDS: KINDS,
    REGIMES: REGIMES,
    REASONS: REASONS,
    EVIDENCE: EVIDENCE,
    CORE_EVIDENCE: CORE_EVIDENCE,
    isoToUTC: isoToUTC,
    validDate: validDate,
    addDays: addDays,
    addYears: addYears,
    daysBetween: daysBetween,
    daysUntil: daysUntil,
    todayISO: todayISO,
    num: num,
    round2: round2,
    fmtNumber: fmtNumber,
    money: money,
    reasonById: reasonById,
    networkById: networkById,
    regimeById: regimeById,
    evidenceById: evidenceById,
    codeFor: codeFor,
    emptyInput: emptyInput,
    evaluate: evaluate,
    letters: letters,
    icsEscape: icsEscape,
    utf8Len: utf8Len,
    foldLine: foldLine,
    ics: ics,
    examples: examples,
    capArray: capArray
  };
});
