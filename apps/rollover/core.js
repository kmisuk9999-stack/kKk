/* ------------------------------------------------------------------
   Rollover: core engine (original, dependency-free, no network).

   The household meter ledger and bill audit. Readings are kept in the
   meter's own unit (kWh, m³, ft³, therm, litres, gallons); rollover at
   the top of the dial and a replaced meter are handled explicitly; a
   gas meter in m³ is turned into kWh with the volume correction factor
   and the calorific value; a two-block tariff adds the standing charge
   by the day and the tax on top; and a bill is checked line by line
   against the usage your own readings show.

   Everything here is arithmetic on numbers you type and dates you
   choose. Nothing is uploaded and no utility, landlord or authority
   is contacted.

   Exported as `RolloverCore` in the browser and CommonJS in tests.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.RolloverCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SCHEMA = 1;
  var TOL_ABS = 0.5;          /* a difference under half a currency unit is noise */
  var TOL_PCT = 0.01;         /* or one percent of the expected bill, whichever is larger */
  var UNIT_TOL = 0.5;         /* half a unit when no tariff is entered */
  var MAX_METERS = 12;
  var MAX_READINGS = 400;
  var MAX_BILLS = 400;
  var MAX_NAME = 40;
  var MAX_NOTE = 160;
  var GAS_FACTOR = 1.02264;   /* volume correction factor, metric gas */
  var GAS_CV = 39.5;          /* MJ per m³, a common calorific value */
  var FT3_TO_M3 = 0.0283168466;
  var THERM_KWH = 29.3071;
  var DECIMALS = 4;

  var KINDS = [
    { id: "electric", en: "Electricity", ko: "전기" },
    { id: "gas", en: "Gas", ko: "가스" },
    { id: "water", en: "Water", ko: "수도" },
    { id: "solar", en: "Solar export", ko: "태양광 보내기" },
    { id: "other", en: "Other", ko: "기타" }
  ];

  var UNITS = [
    { id: "kwh", en: "kWh", ko: "kWh" },
    { id: "m3", en: "m³", ko: "m³" },
    { id: "ft3", en: "ft³", ko: "ft³" },
    { id: "therm", en: "therm", ko: "therm" },
    { id: "l", en: "litres", ko: "L" },
    { id: "gal", en: "gallons", ko: "gal" },
    { id: "unit", en: "units", ko: "단위" }
  ];

  var CURRENCIES = [
    { code: "USD", symbol: "$", zero: false },
    { code: "EUR", symbol: "€", zero: false },
    { code: "GBP", symbol: "£", zero: false },
    { code: "KRW", symbol: "₩", zero: true },
    { code: "JPY", symbol: "¥", zero: true },
    { code: "CAD", symbol: "C$", zero: false },
    { code: "AUD", symbol: "A$", zero: false },
    { code: "NZD", symbol: "NZ$", zero: false },
    { code: "CHF", symbol: "CHF ", zero: false },
    { code: "SEK", symbol: "kr ", zero: false },
    { code: "NOK", symbol: "kr ", zero: false },
    { code: "DKK", symbol: "kr ", zero: false },
    { code: "PLN", symbol: "zł ", zero: false },
    { code: "CZK", symbol: "Kč ", zero: false },
    { code: "INR", symbol: "₹", zero: false },
    { code: "SGD", symbol: "S$", zero: false },
    { code: "HKD", symbol: "HK$", zero: false },
    { code: "TWD", symbol: "NT$", zero: false },
    { code: "CNY", symbol: "¥", zero: false },
    { code: "BRL", symbol: "R$", zero: false },
    { code: "MXN", symbol: "MX$", zero: false },
    { code: "ZAR", symbol: "R", zero: false },
    { code: "AED", symbol: "AED ", zero: false },
    { code: "THB", symbol: "฿", zero: false },
    { code: "MYR", symbol: "RM ", zero: false },
    { code: "IDR", symbol: "Rp ", zero: true },
    { code: "PHP", symbol: "₱", zero: false },
    { code: "VND", symbol: "₫", zero: true },
    { code: "TRY", symbol: "₺", zero: false },
    { code: "ILS", symbol: "₪", zero: false }
  ];

  /* ---------- small helpers ---------- */

  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[,\s]/g, "").replace(/[₩$€£¥]/g, "");
    if (s === "" || !/^-?\d*\.?\d+$/.test(s)) return NaN;
    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function roundTo(n, d) {
    var p = Math.pow(10, d);
    return Math.round((n + Number.EPSILON) * p) / p;
  }

  function fmtNumber(n, maxFrac) {
    if (n === null || n === undefined || !isFinite(n)) return "0";
    var d = maxFrac === undefined ? 1 : maxFrac;
    var neg = n < 0;
    var r = roundTo(Math.abs(n), d);
    var parts = r.toFixed(d).split(".");
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var frac = parts[1] ? parts[1].replace(/0+$/, "") : "";
    var out = whole + (frac ? "." + frac : "");
    if (out === "0") neg = false;
    return (neg ? "-" : "") + out;
  }

  function currencyByCode(code) {
    for (var i = 0; i < CURRENCIES.length; i++) if (CURRENCIES[i].code === code) return CURRENCIES[i];
    return null;
  }

  function currencyDecimals(code, amount) {
    var c = currencyByCode(code);
    if (c && c.zero) return 0;
    if (amount !== 0 && Math.abs(amount) < 1) return 2;
    return 2;
  }

  function fmtMoney(amount, code) {
    if (amount === null || amount === undefined || !isFinite(amount)) return "0";
    var c = currencyByCode(code) || currencyByCode("USD");
    var neg = amount < 0;
    var d = c.zero ? 0 : 2;
    var parts = roundTo(Math.abs(amount), d).toFixed(d).split(".");
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    var out = whole + (parts[1] ? "." + parts[1] : "");
    return (neg ? "-" : "") + c.symbol + out;
  }

  function unitLabel(id, lang) {
    for (var i = 0; i < UNITS.length; i++) if (UNITS[i].id === id) return lang === "ko" ? UNITS[i].ko : UNITS[i].en;
    return "units";
  }

  function kindLabel(id, lang) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return lang === "ko" ? KINDS[i].ko : KINDS[i].en;
    return lang === "ko" ? "기타" : "Other";
  }

  /* ---------- dates (all plain YYYY-MM-DD, no time zone surprises) ---------- */

  function validDate(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var p = iso.split("-");
    var y = +p[0], m = +p[1], d = +p[2];
    if (y < 1950 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function parseISO(iso) {
    var p = iso.split("-");
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  }

  function isoFromUTC(ms) {
    var dt = new Date(ms);
    var y = dt.getUTCFullYear();
    var m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    var d = String(dt.getUTCDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function addDays(iso, n) { return isoFromUTC(parseISO(iso) + n * 86400000); }

  function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 86400000); }

  function todayISO() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, "0");
    var d = String(now.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  var MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function fmtDate(iso, lang) {
    if (!validDate(iso)) return "-";
    var p = iso.split("-");
    if (lang === "ko") return p[0] + "년 " + (+p[1]) + "월 " + (+p[2]) + "일";
    return (+p[2]) + " " + MONTHS_EN[+p[1] - 1] + " " + p[0];
  }

  function fmtDateShort(iso) {
    if (!validDate(iso)) return "-";
    return iso.replace(/-/g, ".");
  }

  /* ---------- meter model ---------- */

  function kindById(id) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i];
    return KINDS[KINDS.length - 1];
  }

  function defaultUnit(kind) {
    if (kind === "gas") return "m3";
    if (kind === "water") return "m3";
    if (kind === "electric" || kind === "solar") return "kwh";
    return "unit";
  }

  function newMeter(id) {
    return {
      id: id,
      name: "",
      kind: "electric",
      unit: "kwh",
      digits: 5,
      convertGas: false,
      cv: GAS_CV,
      factor: GAS_FACTOR,
      rate: 0.3,
      rate2: 0.36,
      threshold: 0,
      standing: 0.4,
      tax: 5,
      readings: []
    };
  }

  function isGasConvertible(m) {
    return m.kind === "gas" && (m.unit === "m3" || m.unit === "ft3") && m.convertGas === true && m.cv > 0 && m.factor > 0;
  }

  /* The unit the bill is priced in. A gas meter read in m³ or ft³ is
     converted to kWh; every other meter is priced in its own unit. */
  function billUnit(m) {
    if (isGasConvertible(m)) return "kwh";
    return m.unit;
  }

  /* Convert an amount read on the dial into the unit the tariff is in. */
  function toBill(m, rawUnits) {
    if (rawUnits === null || rawUnits === undefined || !isFinite(rawUnits)) return { units: null, raw: null, converted: false };
    if (isGasConvertible(m)) {
      var m3 = m.unit === "ft3" ? rawUnits * FT3_TO_M3 : rawUnits;
      var kwh = (m3 * m.factor * m.cv) / 3.6;
      return { units: roundTo(kwh, 2), raw: roundTo(rawUnits, 3), converted: true };
    }
    return { units: roundTo(rawUnits, 4), raw: roundTo(rawUnits, 4), converted: false };
  }

  function modulus(digits) { return Math.pow(10, clamp(Math.round(digits), 3, 8)); }

  /* ---------- readings ---------- */

  function parseReading(v) {
    if (typeof v === "number") v = String(v);
    if (v === null || v === undefined) return NaN;
    var s = String(v).replace(/[\s,]/g, "");
    if (s === "" || !/^\d{1,8}(\.\d{1,4})?$/.test(s)) return NaN;
    return parseFloat(s);
  }

  /* One word a reading can produce about itself, used by the form and the ledger. */
  function readingIssue(m, entry, existing) {
    if (!entry || typeof entry !== "object") return "empty";
    if (!validDate(entry.date)) return "date";
    var v = parseReading(entry.value);
    if (!isFinite(v)) return "value";
    var top = modulus(m.digits);
    if (v >= top) return "range";
    var list = existing || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].date === entry.date && parseReading(list[i].value) === v) return "duplicate";
    }
    return "";
  }

  function sortedReadings(list) {
    var arr = (list || []).slice();
    arr.forEach(function (r, i) { r.__i = i; });
    arr.sort(function (a, b) {
      if (a.date < b.date) return -1;
      if (a.date > b.date) return 1;
      return a.__i - b.__i;
    });
    arr.forEach(function (r) { delete r.__i; });
    return arr;
  }

  /* The ledger: every reading with what changed since the one before.
     A lower number is either a rollover of the dial (add the full turn)
     or a replaced meter (the entry is flagged reset and starts again). */
  function buildLedger(m) {
    var sorted = sortedReadings(m.readings);
    var top = modulus(m.digits);
    var out = [];
    for (var i = 0; i < sorted.length; i++) {
      var r = sorted[i];
      var v = parseReading(r.value);
      var row = {
        id: r.id, date: r.date, value: r.value, numeric: v, note: r.note || "", photoId: r.photoId || null,
        index: i, reset: r.reset === true, rollover: false, implausible: false,
        raw: null, bill: null, days: null, perDay: null, sameDay: false, negative: false
      };
      if (i > 0 && !row.reset) {
        var p = sorted[i - 1];
        var pv = parseReading(p.value);
        var raw = v - pv;
        if (raw < 0) {
          var turned = v + top - pv;
          if (turned > 0 && turned < top) { raw = turned; row.rollover = true; }
          else { raw = null; row.negative = true; }
        }
        if (raw !== null) {
          if (raw > top * 0.9) row.implausible = true;
          var days = daysBetween(p.date, r.date);
          row.days = days;
          row.sameDay = days <= 0;
          row.raw = roundTo(raw, DECIMALS);
          var b = toBill(m, raw);
          row.bill = b.units;
          if (days > 0) row.perDay = roundTo(b.units / days, 3);
        }
      }
      out.push(row);
    }
    return out;
  }

  function latestReading(m) {
    var s = sortedReadings(m.readings);
    return s.length ? s[s.length - 1] : null;
  }

  /* Usage between two readings a and b (a before b), in bill units. */
  function usageBetween(m, a, b) {
    var top = modulus(m.digits);
    var av = parseReading(a.value), bv = parseReading(b.value);
    var raw = bv - av;
    var rollover = false;
    if (raw < 0) { raw = bv + top - av; rollover = true; }
    if (raw < 0 || raw > top) return { ok: false, raw: null, bill: null, rollover: false };
    var converted = toBill(m, raw);
    return { ok: true, raw: roundTo(raw, DECIMALS), bill: converted.units, rollover: rollover };
  }

  /* ---------- tariff ---------- */

  function costFor(units, days, tariff) {
    var rate = num(tariff.rate); if (!isFinite(rate) || rate < 0) rate = 0;
    var rate2 = num(tariff.rate2); if (!isFinite(rate2) || rate2 < 0) rate2 = rate;
    var threshold = num(tariff.threshold); if (!isFinite(threshold) || threshold < 0) threshold = 0;
    var standing = num(tariff.standing); if (!isFinite(standing) || standing < 0) standing = 0;
    var tax = num(tariff.tax); if (!isFinite(tax) || tax < 0) tax = 0;
    var u = isFinite(units) && units > 0 ? units : 0;
    var d = isFinite(days) && days > 0 ? days : 0;
    var first = threshold > 0 ? Math.min(u, threshold) : u;
    var second = threshold > 0 ? Math.max(0, u - threshold) : 0;
    var unitCost = round2(first * rate + second * rate2);
    var standingCost = round2(d * standing);
    var subtotal = round2(unitCost + standingCost);
    var taxCost = round2(subtotal * (tax / 100));
    var total = round2(subtotal + taxCost);
    return {
      rate: rate, rate2: rate2, threshold: threshold, standingRate: standing, taxPct: tax,
      units: roundTo(u, 4), days: d, firstUnits: roundTo(first, 4), secondUnits: roundTo(second, 4),
      unitCost: unitCost, standingCost: standingCost, subtotal: subtotal, taxCost: taxCost, total: total
    };
  }

  function hasTariff(m) {
    var rate = num(m.rate);
    return isFinite(rate) && rate > 0;
  }

  /* ---------- checking one bill ---------- */

  function checkBill(m, bill) {
    var res = {
      status: "invalid", reason: "",
      days: null, billUnit: billUnit(m), unitId: billUnit(m),
      expected: null, billed: null, gap: null, tolerance: null,
      boundary: null, interpolated: false, estimated: !!(bill && bill.estimated),
      messages: []
    };
    if (!bill || !validDate(bill.start) || !validDate(bill.end)) { res.reason = "dates"; return res; }
    var days = daysBetween(bill.start, bill.end);
    if (days <= 0) { res.reason = "span"; return res; }
    res.days = days;

    var billedUnits = num(bill.billed);
    var billedAmount = num(bill.amount);
    var hasUnits = isFinite(billedUnits) && billedUnits >= 0;
    var hasAmount = isFinite(billedAmount) && billedAmount >= 0;
    res.billed = { units: hasUnits ? roundTo(billedUnits, 4) : null, amount: hasAmount ? round2(billedAmount) : null };
    if (!hasUnits && !hasAmount) { res.reason = "empty"; return res; }

    var sorted = sortedReadings(m.readings);
    var r0 = null, r1 = null, resetBetween = false;
    for (var i = 0; i < sorted.length; i++) {
      if (sorted[i].date <= bill.start) r0 = sorted[i];
    }
    if (r0) {
      for (var j = 0; j < sorted.length; j++) {
        if (sorted[j].date >= bill.end) { r1 = sorted[j]; break; }
      }
      if (r1) {
        for (var k = 0; k < sorted.length; k++) {
          if (sorted[k] === r0) continue;
          if (sorted[k].date > r0.date && sorted[k].date <= r1.date && sorted[k].reset === true) resetBetween = true;
        }
      }
    }
    if (!r0 || !r1 || r0 === r1 || resetBetween) {
      res.status = "no-data";
      res.reason = !r0 ? "no-start" : (!r1 ? "no-end" : (resetBetween ? "reset" : "same"));
      res.messages.push(res.reason === "no-start" ? "noStart" : res.reason === "no-end" ? "noEnd" : res.reason === "reset" ? "resetBetween" : "oneReading");
      return res;
    }
    var span = daysBetween(r0.date, r1.date);
    var use = usageBetween(m, r0, r1);
    if (!use.ok || span <= 0) { res.status = "no-data"; res.reason = "span"; return res; }
    var exact = r0.date === bill.start && r1.date === bill.end;
    var frac = clamp(days / span, 0, 1);
    var rawEst = use.raw * frac;
    var conv = toBill(m, rawEst);
    var billUnitsEst = conv.units;
    res.interpolated = !exact;
    res.boundary = {
      start: { date: r0.date, value: r0.value, exact: r0.date === bill.start },
      end: { date: r1.date, value: r1.value, exact: r1.date === bill.end },
      spanDays: span, rollover: use.rollover
    };
    if (!exact) res.messages.push("interpolated");
    if (use.rollover) res.messages.push("rollover");

    var expected = { billUnits: billUnitsEst, rawUnits: roundTo(rawEst, DECIMALS) };
    var tariffOn = hasTariff(m);
    if (tariffOn) {
      var c = costFor(billUnitsEst, days, m);
      expected.cost = c.total;
      expected.lines = c;
    } else {
      res.messages.push("noTariff");
    }

    var gapUnits = hasUnits ? roundTo(billedUnits - billUnitsEst, 4) : null;
    var gapCost = (hasAmount && tariffOn) ? round2(billedAmount - expected.cost) : null;

    var status = "match";
    if (hasAmount && tariffOn) {
      var tol = Math.max(TOL_ABS, expected.cost * TOL_PCT);
      res.tolerance = round2(tol);
      if (gapCost > tol) status = "over";
      else if (gapCost < -tol) status = "under";
      if (hasUnits && Math.abs(gapUnits) > UNIT_TOL && (gapCost === null || gapCost <= tol)) {
        res.messages.push("unitsDiffer"); /* the money matches but the units printed do not */
      }
    } else if (hasUnits) {
      res.tolerance = UNIT_TOL;
      if (gapUnits > UNIT_TOL) status = "over";
      else if (gapUnits < -UNIT_TOL) status = "under";
    }
    if (res.estimated && gapUnits !== null && Math.abs(gapUnits) > UNIT_TOL) res.messages.push("estimatedGap");

    res.status = status;
    res.expected = expected;
    res.gap = { units: gapUnits, cost: gapCost };
    return res;
  }

  /* ---------- whole-household summary and projection ---------- */

  function meterSummary(m) {
    var led = buildLedger(m);
    var totalBill = 0, totalDays = 0, counted = 0;
    for (var i = 0; i < led.length; i++) {
      if (led[i].bill !== null && led[i].days !== null && led[i].days > 0) {
        totalBill += led[i].bill; totalDays += led[i].days; counted += 1;
      }
    }
    var last = led.length ? led[led.length - 1] : null;
    var prev = led.length ? led[led.length - 2] : null;
    return {
      count: led.length,
      firstDate: led.length ? led[0].date : null,
      lastDate: last ? last.date : null,
      lastValue: last ? last.value : null,
      lastDeltaBill: last && last.bill !== null ? last.bill : null,
      lastDeltaRaw: last && last.raw !== null ? last.raw : null,
      lastDays: last && last.days !== null ? last.days : null,
      lastPerDay: last && last.perDay !== null ? last.perDay : null,
      averagePerDay: totalDays > 0 ? roundTo(totalBill / totalDays, 3) : null,
      totalBillUnits: roundTo(totalBill, 3),
      totalDays: totalDays,
      stepped: counted,
      ledger: led
    };
  }

  function projection(m) {
    var sum = meterSummary(m);
    if (sum.averagePerDay === null || !hasTariff(m)) return null;
    var units30 = sum.averagePerDay * 30;
    var c = costFor(units30, 30, m);
    return { units: roundTo(units30, 2), cost: c.total, perDay: sum.averagePerDay, lines: c };
  }

  function auditSummary(state, today) {
    var out = { meters: 0, readings: 0, bills: 0, over: 0, under: 0, match: 0, open: 0, overTotal: 0, underTotal: 0 };
    var metersById = {};
    (state.meters || []).forEach(function (m) { metersById[m.id] = m; out.meters += 1; out.readings += (m.readings || []).length; });
    (state.bills || []).forEach(function (b) {
      var m = metersById[b.meterId];
      if (!m) return;
      out.bills += 1;
      var c = checkBill(m, b);
      if (c.status === "over") { out.over += 1; out.overTotal = round2(out.overTotal + (c.gap.cost !== null ? c.gap.cost : 0)); }
      else if (c.status === "under") { out.under += 1; out.underTotal = round2(out.underTotal + (c.gap.cost !== null ? -c.gap.cost : 0)); }
      else if (c.status === "match") out.match += 1;
      else out.open += 1;
    });
    return out;
  }

  /* ---------- letters and sheets ---------- */

  function pad2(n) { return String(n).padStart(2, "0"); }

  function letterRow(label, value, lang) {
    return (lang === "ko" ? label + ": " : label + ": ") + value;
  }

  function buildLetter(m, bill, res, lang, profile) {
    var L = lang === "ko" ? "ko" : "en";
    var p = profile || {};
    var name = (p.name || "").trim() || (L === "ko" ? "[이름]" : "[Your name]");
    var account = (p.account || "").trim() || (L === "ko" ? "[고객 번호]" : "[Account number]");
    var supplier = (bill && bill.supplier || "").trim() || (L === "ko" ? "[공급자/or사]" : "[Supplier]");
    var today = validDate(p.date) ? p.date : todayISO();
    var unit = unitLabel(billUnit(m), L);
    var lines = [];
    if (L === "ko") {
      lines.push(today);
      lines.push("");
      lines.push(supplier + " 귀중");
      lines.push("");
      lines.push("제목: " + fmtDate(bill.start, "ko") + " ~ " + fmtDate(bill.end, "ko") + " 청구서 정정 요청");
      lines.push("");
      lines.push("안녕하세요. " + (m.name || "[계량기]") + " 계량기 번호 " + account + "의 청구서를 확인해 달라고 요청드립니다.");
      lines.push("");
      lines.push("제가 기록한 계량기 값은 다음과 같습니다.");
      if (res.boundary) {
        lines.push("- " + fmtDate(res.boundary.start.date, "ko") + ": " + res.boundary.start.value + " " + unitLabel(m.unit, L) + (res.boundary.start.exact ? "" : " (청구 기간 시작일과 가장 가까운 기록)"));
        lines.push("- " + fmtDate(res.boundary.end.date, "ko") + ": " + res.boundary.end.value + " " + unitLabel(m.unit, L) + (res.boundary.end.exact ? "" : " (청구 기간 종료일과 가장 가까운 기록)"));
      }
      if (res.expected) {
        lines.push("");
        if (res.expected.lines) {
          var c = res.expected.lines;
          lines.push("이 기록으로 계산한 " + fmtDate(bill.start, "ko") + " ~ " + fmtDate(bill.end, "ko") + " (" + res.days + "일) 사용량은 " + fmtNumber(res.expected.billUnits, 2) + " " + unit + "입니다.");
          lines.push("- " + fmtNumber(c.firstUnits, 2) + " " + unit + " × " + fmtNumber(c.rate, 4) + " = " + fmtMoney(round2(c.firstUnits * c.rate), p.currency));
          if (c.secondUnits > 0) lines.push("- 추가 " + fmtNumber(c.secondUnits, 2) + " " + unit + " × " + fmtNumber(c.rate2, 4) + " = " + fmtMoney(round2(c.secondUnits * c.rate2), p.currency));
          lines.push("- 기본료 " + fmtNumber(c.days, 0) + "일 × " + fmtNumber(c.standingRate, 4) + " = " + fmtMoney(c.standingCost, p.currency));
          lines.push("- 세금 " + fmtNumber(c.taxPct, 2) + "% = " + fmtMoney(c.taxCost, p.currency));
          lines.push("- 합계 " + fmtMoney(c.total, p.currency));
        } else {
          lines.push("이 기록으로 계산한 사용량은 " + fmtNumber(res.expected.billUnits, 2) + " " + unit + "입니다.");
        }
        if (res.interpolated) lines.push("청구 기간의 시작일과 종료일에 정확히 찍은 기록이 없어, 위 두 기록 사이의 사용량을 일수 비율로 나눠 계산했습니다.");
        if (res.gap && res.gap.units !== null) lines.push("청구서에는 " + fmtNumber(res.billed.units, 2) + " " + unit + (res.billed.amount !== null ? ", " + fmtMoney(res.billed.amount, p.currency) : "") + "이 적혀 있습니다. 차이는 " + (res.gap.units > 0 ? "+" : "") + fmtNumber(res.gap.units, 2) + " " + unit + (res.gap.cost !== null ? " (" + (res.gap.cost > 0 ? "+" : "") + fmtMoney(res.gap.cost, p.currency) + ")" : "") + "입니다.");
        if (res.estimated) lines.push("이 청구서는 추정 검침으로 발행되었습니다.");
        lines.push("");
        lines.push("청구서의 검침 값과 계산을 다시 확인해 주시고, 차이가 있으면 수정된 청구서를 보내 주시거나 차액을 다음 청구서에서 정산해 주시기 바랍니다. 요청하시면 위 날짜에 찍은 계량기 사진을 보내드릴 수 있습니다.");
      } else {
        lines.push("");
        lines.push("청구서에 적힌 사용량을 확인해 주시고, 제 기록과 다른 부분이 있으면 알려 주시기 바랍니다.");
      }
      lines.push("");
      lines.push("회신 기한: " + fmtDate(addDays(today, 14), "ko"));
      lines.push("");
      lines.push("감사합니다.");
      lines.push(name);
    } else {
      lines.push(today);
      lines.push("");
      lines.push("To: " + supplier);
      lines.push("");
      lines.push("Subject: Request to check the bill for " + fmtDate(bill.start, "en") + " to " + fmtDate(bill.end, "en"));
      lines.push("");
      lines.push("Hello,");
      lines.push("");
      lines.push("I am writing to ask you to check the bill for the " + (m.name || "[meter]") + " meter, account " + account + ".");
      lines.push("");
      lines.push("These are the readings I recorded on the meter:");
      if (res.boundary) {
        lines.push("- " + fmtDate(res.boundary.start.date, "en") + ": " + res.boundary.start.value + " " + unitLabel(m.unit, L) + (res.boundary.start.exact ? "" : " (the closest reading to the start of the billing period)"));
        lines.push("- " + fmtDate(res.boundary.end.date, "en") + ": " + res.boundary.end.value + " " + unitLabel(m.unit, L) + (res.boundary.end.exact ? "" : " (the closest reading to the end of the billing period)"));
      }
      if (res.expected) {
        lines.push("");
        if (res.expected.lines) {
          var c2 = res.expected.lines;
          lines.push("From my readings, the usage for " + fmtDate(bill.start, "en") + " to " + fmtDate(bill.end, "en") + " (" + res.days + " days) is " + fmtNumber(res.expected.billUnits, 2) + " " + unit + ".");
          lines.push("- " + fmtNumber(c2.firstUnits, 2) + " " + unit + " at " + fmtNumber(c2.rate, 4) + " = " + fmtMoney(round2(c2.firstUnits * c2.rate), p.currency));
          if (c2.secondUnits > 0) lines.push("- Further " + fmtNumber(c2.secondUnits, 2) + " " + unit + " at " + fmtNumber(c2.rate2, 4) + " = " + fmtMoney(round2(c2.secondUnits * c2.rate2), p.currency));
          lines.push("- Standing charge " + fmtNumber(c2.days, 0) + " days at " + fmtNumber(c2.standingRate, 4) + " = " + fmtMoney(c2.standingCost, p.currency));
          lines.push("- Tax " + fmtNumber(c2.taxPct, 2) + "% = " + fmtMoney(c2.taxCost, p.currency));
          lines.push("- Total " + fmtMoney(c2.total, p.currency));
        } else {
          lines.push("From my readings, the usage is " + fmtNumber(res.expected.billUnits, 2) + " " + unit + ".");
        }
        if (res.interpolated) lines.push("I did not read the meter exactly on the first and last day of the period, so the usage is spread between my two readings by the number of days.");
        if (res.gap && res.gap.units !== null) lines.push("Your bill shows " + fmtNumber(res.billed.units, 2) + " " + unit + (res.billed.amount !== null ? " and " + fmtMoney(res.billed.amount, p.currency) : "") + ". The difference is " + (res.gap.units > 0 ? "+" : "") + fmtNumber(res.gap.units, 2) + " " + unit + (res.gap.cost !== null ? " (" + (res.gap.cost > 0 ? "+" : "") + fmtMoney(res.gap.cost, p.currency) + ")" : "") + ".");
        if (res.estimated) lines.push("The bill was issued on an estimated reading.");
        lines.push("");
        lines.push("Please check the reading and the calculation on the bill. If the bill is wrong, please send a corrected bill or put the difference on my next bill. I can send you the photos I took of the meter on those dates if you need them.");
      } else {
        lines.push("");
        lines.push("Please confirm the usage you billed and let me know if it differs from my reading.");
      }
      lines.push("");
      lines.push("Please reply by " + fmtDate(addDays(today, 14), "en") + ".");
      lines.push("");
      lines.push("Kind regards,");
      lines.push(name);
    }
    return lines.join("\n");
  }

  function summaryLines(state, lang) {
    var L = lang === "ko" ? "ko" : "en";
    var out = [];
    var meters = state.meters || [];
    var a = auditSummary(state, todayISO());
    if (L === "ko") {
      out.push("계량기 기록: " + a.readings + "개, 계량기 " + a.meters + "개, 청구서 점검 " + a.bills + "건");
      meters.forEach(function (m) {
        var s = meterSummary(m);
        out.push("- " + (m.name || kindLabel(m.kind, "ko")) + ": 마지막 기록 " + (s.lastDate ? fmtDate(s.lastDate, "ko") + " " + s.lastValue + " " + unitLabel(m.unit, "ko") : "없음") + (s.averagePerDay !== null ? ", 하루 평균 " + fmtNumber(s.averagePerDay, 2) + " " + unitLabel(billUnit(m), "ko") : ""));
      });
      if (a.overTotal > 0) out.push("청구서에서 더 나온 금액 합계: " + fmtMoney(a.overTotal, state.currency));
    } else {
      out.push("Meter ledger: " + a.readings + " readings, " + a.meters + " meters, " + a.bills + " bills checked");
      meters.forEach(function (m) {
        var s = meterSummary(m);
        out.push("- " + (m.name || kindLabel(m.kind, "en")) + ": last " + (s.lastDate ? fmtDate(s.lastDate, "en") + " " + s.lastValue + " " + unitLabel(m.unit, "en") : "none") + (s.averagePerDay !== null ? ", average " + fmtNumber(s.averagePerDay, 2) + " " + unitLabel(billUnit(m), "en") + " a day" : ""));
      });
      if (a.overTotal > 0) out.push("Billed above my readings: " + fmtMoney(a.overTotal, state.currency));
    }
    return out;
  }

  function csvEscape(s) {
    s = String(s === null || s === undefined ? "" : s);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csvReadings(m) {
    var led = buildLedger(m);
    var bu = unitLabel(billUnit(m), "en");
    var rows = ["date,reading,unit,used_raw,raw_unit,used_billed,billed_unit,days,per_day,rollover,reset,note"];
    led.forEach(function (r) {
      rows.push([
        r.date, r.value, csvEscape(unitLabel(m.unit, "en")),
        r.raw === null ? "" : r.raw, csvEscape(unitLabel(m.unit, "en")),
        r.bill === null ? "" : r.bill, csvEscape(bu),
        r.days === null ? "" : r.days,
        r.perDay === null ? "" : r.perDay,
        r.rollover ? "yes" : "", r.reset ? "yes" : "", csvEscape(r.note)
      ].join(","));
    });
    return "\ufeff" + rows.join("\r\n") + "\r\n";
  }

  /* ---------- calendar ---------- */

  function icsEscape(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  /* Fold a line at 75 UTF-8 bytes, never splitting a character. */
  function foldLine(line) {
    var enc = null;
    try { enc = new TextEncoder(); } catch (e) { enc = null; }
    if (!enc) return line;
    var bytes = enc.encode(line);
    if (bytes.length <= 75) return line;
    var out = [], cur = "", curLen = 0, limit = 75;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      var b = enc.encode(ch).length;
      if (curLen + b > limit) { out.push(cur); cur = " "; curLen = 1; }
      cur += ch; curLen += b;
    }
    if (cur) out.push(cur);
    return out.join("\r\n");
  }

  function buildIcs(state, todayISOArg, months) {
    var today = validDate(todayISOArg) ? todayISOArg : todayISO();
    var n = months || 12;
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Halftone Studio//Rollover//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    var stamp = today.replace(/-/g, "") + "T000000Z";
    var count = 0;
    (state.meters || []).forEach(function (m, mi) {
      var latest = latestReading(m);
      var anchor = latest ? +latest.date.split("-")[2] : +today.split("-")[2];
      var baseY = +today.slice(0, 4), baseM = +today.slice(5, 7);
      for (var i = 1; i <= n; i++) {
        var total = baseM - 1 + i;
        var y = baseY + Math.floor(total / 12);
        var mo = (total % 12) + 1;
        var dim = new Date(Date.UTC(y, mo, 0)).getUTCDate();
        var day = Math.min(anchor, dim);
        var date = y + "-" + pad2(mo) + "-" + pad2(day);
        var title = "Read the " + (m.name || kindLabel(m.kind, "en")) + " meter";
        var uid = "rollover-" + today.replace(/-/g, "") + "-" + (m.id || "m" + (mi + 1)) + "-" + date.replace(/-/g, "") + "@kmisuk9999-stack.github.io";
        lines.push("BEGIN:VEVENT");
        lines.push("UID:" + uid);
        lines.push("DTSTAMP:" + stamp);
        lines.push("DTSTART;VALUE=DATE:" + date.replace(/-/g, ""));
        lines.push("DTEND;VALUE=DATE:" + addDays(date, 1).replace(/-/g, ""));
        lines.push("SUMMARY:" + icsEscape(title));
        lines.push("DESCRIPTION:" + icsEscape("Write the number down and take a photo of the dial. Rollover keeps the ledger."));
        lines.push("BEGIN:VALARM");
        lines.push("ACTION:DISPLAY");
        lines.push("TRIGGER:-P1D");
        lines.push("DESCRIPTION:" + icsEscape(title));
        lines.push("END:VALARM");
        lines.push("END:VEVENT");
        count += 1;
      }
    });
    if (!count) return "";
    lines.push("END:VCALENDAR");
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  /* ---------- state: empty, sample, sanitise, import ---------- */

  function emptyState() {
    return { v: SCHEMA, lang: "en", currency: "USD", profile: { name: "", account: "" }, meters: [], bills: [] };
  }

  function meterSampleElectric() {
    var m = newMeter("m-electric");
    m.name = "Home electricity";
    m.kind = "electric"; m.unit = "kwh"; m.digits = 5;
    m.rate = 0.31; m.rate2 = 0.36; m.threshold = 300; m.standing = 0.42; m.tax = 5;
    var vals = [
      ["2026-01-02", "04102"], ["2026-02-01", "04508"], ["2026-03-02", "04902"],
      ["2026-04-01", "05240"], ["2026-05-01", "05516"], ["2026-06-01", "05790"],
      ["2026-07-01", "06208"], ["2026-08-01", "06695"], ["2026-09-01", "07074"],
      ["2026-10-01", "07380"], ["2026-11-01", "07648"], ["2026-12-01", "08084"],
      ["2027-01-01", "08566"]
    ];
    vals.forEach(function (v, i) {
      m.readings.push({ id: "r-e" + (i + 1), date: v[0], value: v[1], note: i === 0 ? "Move-in day" : "", photoId: null, reset: false });
    });
    return m;
  }

  function meterSampleGas() {
    var m = newMeter("m-gas");
    m.name = "Gas boiler";
    m.kind = "gas"; m.unit = "m3"; m.digits = 5; m.convertGas = true; m.cv = 39.5; m.factor = 1.02264;
    m.rate = 0.07; m.rate2 = 0.07; m.threshold = 0; m.standing = 0.28; m.tax = 5;
    var vals = [
      ["2026-01-02", "01204"], ["2026-02-01", "01361"], ["2026-03-02", "01508"],
      ["2026-04-01", "01624"], ["2026-05-01", "01706"], ["2026-06-01", "01751"],
      ["2026-07-01", "01773"], ["2026-08-01", "01784"], ["2026-09-01", "01795"],
      ["2026-10-01", "01813"], ["2026-11-01", "01849"], ["2026-12-01", "01904"],
      ["2027-01-01", "01976"]
    ];
    vals.forEach(function (v, i) {
      m.readings.push({ id: "r-g" + (i + 1), date: v[0], value: v[1], note: "", photoId: null, reset: false });
    });
    return m;
  }

  function sampleState() {
    var s = emptyState();
    s.profile = { name: "Sam Rivera", account: "4001-8823-19" };
    s.meters = [meterSampleElectric(), meterSampleGas()];
    s.bills = [
      { id: "b-1", meterId: "m-electric", supplier: "Northwind Energy", start: "2026-11-01", end: "2026-12-01", billed: "436", amount: "162.31", estimated: false, note: "Actual reading" },
      { id: "b-2", meterId: "m-electric", supplier: "Northwind Energy", start: "2026-12-01", end: "2027-01-01", billed: "524", amount: "195.99", estimated: true, note: "Estimated bill" },
      { id: "b-3", meterId: "m-gas", supplier: "Northwind Energy", start: "2026-12-01", end: "2027-01-01", billed: "808", amount: "68.51", estimated: false, note: "" }
    ];
    return s;
  }

  function cleanStr(v, max) {
    return String(v === null || v === undefined ? "" : v).replace(/[\u2012-\u2015\u2212]/g, "-").trim().slice(0, max);
  }

  function sanitizeMeter(raw, idx) {
    var m = newMeter("m" + (idx + 1));
    if (raw && typeof raw === "object") {
      m.id = cleanStr(raw.id || "m" + (idx + 1), 40) || ("m" + (idx + 1));
      m.name = cleanStr(raw.name, MAX_NAME);
      m.kind = kindById(raw.kind || "electric").id;
      var unitOk = false;
      for (var u = 0; u < UNITS.length; u++) if (UNITS[u].id === raw.unit) unitOk = true;
      m.unit = unitOk ? raw.unit : defaultUnit(m.kind);
      m.digits = clamp(Math.round(isFinite(num(raw.digits)) ? num(raw.digits) : 5), 3, 8);
      m.convertGas = raw.convertGas === true;
      m.cv = clamp(isFinite(num(raw.cv)) ? num(raw.cv) : GAS_CV, 1, 60);
      m.factor = clamp(isFinite(num(raw.factor)) ? num(raw.factor) : GAS_FACTOR, 0.01, 10);
      m.rate = clamp(isFinite(num(raw.rate)) ? num(raw.rate) : 0.3, 0, 10000);
      m.rate2 = clamp(isFinite(num(raw.rate2)) ? num(raw.rate2) : m.rate, 0, 10000);
      m.threshold = clamp(isFinite(num(raw.threshold)) ? num(raw.threshold) : 0, 0, 1000000);
      m.standing = clamp(isFinite(num(raw.standing)) ? num(raw.standing) : 0.4, 0, 100000);
      m.tax = clamp(isFinite(num(raw.tax)) ? num(raw.tax) : 5, 0, 100);
      var seen = {};
      var list = Array.isArray(raw.readings) ? raw.readings.slice(0, MAX_READINGS) : [];
      list.forEach(function (r, ri) {
        if (!r || typeof r !== "object") return;
        var date = validDate(r.date) ? r.date : null;
        var val = parseReading(r.value);
        if (!date || !isFinite(val) || val >= modulus(m.digits)) return;
        var key = date + "|" + val;
        if (seen[key]) return;
        seen[key] = true;
        m.readings.push({
          id: cleanStr(r.id || ("r" + (ri + 1)), 40) || ("r" + (ri + 1)),
          date: date,
          value: cleanStr(r.value, 16),
          note: cleanStr(r.note, MAX_NOTE),
          photoId: r.photoId ? cleanStr(r.photoId, 60) : null,
          reset: r.reset === true
        });
      });
    }
    return m;
  }

  function sanitizeState(raw) {
    var out = emptyState();
    if (!raw || typeof raw !== "object") return out;
    out.lang = raw.lang === "ko" ? "ko" : "en";
    out.currency = currencyByCode(raw.currency) ? raw.currency : "USD";
    if (raw.profile && typeof raw.profile === "object") {
      out.profile.name = cleanStr(raw.profile.name, 60);
      out.profile.account = cleanStr(raw.profile.account, 60);
    }
    var list = Array.isArray(raw.meters) ? raw.meters.slice(0, MAX_METERS) : [];
    var ids = {};
    list.forEach(function (rm, i) {
      var m = sanitizeMeter(rm, i);
      while (ids[m.id]) m.id = m.id + "x";
      ids[m.id] = true;
      out.meters.push(m);
    });
    var bills = Array.isArray(raw.bills) ? raw.bills.slice(0, MAX_BILLS) : [];
    var bseen = {};
    bills.forEach(function (b, i) {
      if (!b || typeof b !== "object") return;
      var meterId = cleanStr(b.meterId, 40);
      if (!ids[meterId]) return;
      if (!validDate(b.start) || !validDate(b.end)) return;
      var id = cleanStr(b.id || ("b" + (i + 1)), 40) || ("b" + (i + 1));
      while (bseen[id]) id = id + "x";
      bseen[id] = true;
      out.bills.push({
        id: id, meterId: meterId,
        supplier: cleanStr(b.supplier, MAX_NAME),
        start: b.start, end: b.end,
        billed: cleanStr(b.billed, 16),
        amount: cleanStr(b.amount, 16),
        estimated: b.estimated === true,
        note: cleanStr(b.note, MAX_NOTE)
      });
    });
    return out;
  }

  function importState(text) {
    var raw;
    try { raw = JSON.parse(String(text)); } catch (e) { return { ok: false, error: "json" }; }
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.meters)) return { ok: false, error: "shape" };
    return { ok: true, state: sanitizeState(raw) };
  }

  return {
    SCHEMA: SCHEMA, TOL_ABS: TOL_ABS, TOL_PCT: TOL_PCT, UNIT_TOL: UNIT_TOL,
    MAX_METERS: MAX_METERS, MAX_READINGS: MAX_READINGS, MAX_BILLS: MAX_BILLS,
    GAS_FACTOR: GAS_FACTOR, GAS_CV: GAS_CV, FT3_TO_M3: FT3_TO_M3, THERM_KWH: THERM_KWH,
    KINDS: KINDS, UNITS: UNITS, CURRENCIES: CURRENCIES,
    kindById: kindById, defaultUnit: defaultUnit, newMeter: newMeter,
    num: num, clamp: clamp, round2: round2, roundTo: roundTo,
    fmtNumber: fmtNumber, fmtMoney: fmtMoney, currencyByCode: currencyByCode,
    unitLabel: unitLabel, kindLabel: kindLabel,
    validDate: validDate, parseISO: parseISO, isoFromUTC: isoFromUTC, addDays: addDays, daysBetween: daysBetween, todayISO: todayISO,
    fmtDate: fmtDate, fmtDateShort: fmtDateShort,
    isGasConvertible: isGasConvertible, billUnit: billUnit, toBill: toBill, modulus: modulus,
    parseReading: parseReading, readingIssue: readingIssue, sortedReadings: sortedReadings,
    buildLedger: buildLedger, latestReading: latestReading, usageBetween: usageBetween,
    costFor: costFor, hasTariff: hasTariff, checkBill: checkBill,
    meterSummary: meterSummary, projection: projection, auditSummary: auditSummary,
    buildLetter: buildLetter, summaryLines: summaryLines,
    csvEscape: csvEscape, csvReadings: csvReadings,
    icsEscape: icsEscape, foldLine: foldLine, buildIcs: buildIcs,
    emptyState: emptyState, sampleState: sampleState, sanitizeState: sanitizeState, importState: importState
  };
});
