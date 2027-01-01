/* ------------------------------------------------------------------
   Vested Interest: the pension contribution desk. Core engine.
   Pure functions only: no DOM, no network, no storage. Everything the
   page shows is produced from the numbers the person enters: scheme
   rules, payslips, statements, letters, CSV, .ics and backup checks.
   ------------------------------------------------------------------ */
(function (root) {
  "use strict";

  var VERSION = 1;

  var CURRENCIES = [
    { code: "GBP", symbol: "£", dp: 2, name: "British pound" },
    { code: "USD", symbol: "$", dp: 2, name: "US dollar" },
    { code: "EUR", symbol: "€", dp: 2, name: "Euro" },
    { code: "AUD", symbol: "A$", dp: 2, name: "Australian dollar" },
    { code: "CAD", symbol: "C$", dp: 2, name: "Canadian dollar" },
    { code: "KRW", symbol: "₩", dp: 0, name: "Korean won" },
    { code: "JPY", symbol: "¥", dp: 0, name: "Japanese yen" }
  ];

  var FREQS = [
    { id: "monthly", n: 12 },
    { id: "fourweekly", n: 13 },
    { id: "fortnightly", n: 26 },
    { id: "weekly", n: 52 }
  ];
  var FREQ_LABEL = {
    monthly: ["monthly", "월급"],
    fourweekly: ["every 4 weeks", "4주마다"],
    fortnightly: ["every 2 weeks", "2주마다"],
    weekly: ["weekly", "매주"]
  };

  var BASIS_LABEL = {
    salary: ["whole gross pay", "세전 급여 전액"],
    band: ["a pay band (lower and upper limit a year)", "연간 하한·상한 구간"],
    fixed: ["a fixed amount each pay period", "매 급여기간 고정 금액"]
  };

  var ER_MODE_LABEL = {
    percent: ["a percentage of your pay", "급여의 일정 비율"],
    match: ["a match of what you pay, up to a cap", "본인 부담금의 일정 비율(상한 있음)"],
    none: ["nothing", "없음"]
  };

  var VEST_LABEL = {
    immediate: ["vested immediately", "즉시 귀속"],
    cliff: ["cliff: all or nothing after some years", "절벽형: 일정 연수 후 전부"],
    graded: ["graded: a share each year", "단계형: 해마다 일정 비율"]
  };

  var MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  /* ---------- dates ---------- */

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function validDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split("-");
    var y = +p[0], m = +p[1], d = +p[2];
    if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1) return false;
    var dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return d <= dim;
  }

  function toUTC(iso) {
    var p = iso.split("-");
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  }

  function fromUTC(dt) {
    return dt.getUTCFullYear() + "-" + pad2(dt.getUTCMonth() + 1) + "-" + pad2(dt.getUTCDate());
  }

  function addDays(iso, n) {
    var dt = toUTC(iso);
    dt.setUTCDate(dt.getUTCDate() + n);
    return fromUTC(dt);
  }

  function addMonths(iso, n) {
    var p = iso.split("-");
    var y = +p[0], m = +p[1], d = +p[2];
    var total = (y * 12 + (m - 1)) + n;
    var ny = Math.floor(total / 12);
    var nm = total - ny * 12 + 1;
    var dim = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return ny + "-" + pad2(nm) + "-" + pad2(Math.min(d, dim));
  }

  function addYears(iso, n) { return addMonths(iso, n * 12); }

  function daysBetween(a, b) {
    return Math.round((toUTC(b) - toUTC(a)) / 86400000);
  }

  function completedYears(startIso, todayIso) {
    if (!validDate(startIso) || !validDate(todayIso)) return 0;
    if (todayIso < startIso) return 0;
    var sy = +startIso.slice(0, 4), ty = +todayIso.slice(0, 4);
    var y = ty - sy;
    if (addYears(startIso, y) > todayIso) y -= 1;
    return Math.max(0, y);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function fmtDate(iso, lang) {
    if (!validDate(iso)) return "-";
    var p = iso.split("-");
    if (lang === "ko") return (+p[0]) + "년 " + (+p[1]) + "월 " + (+p[2]) + "일";
    return (+p[2]) + " " + MONTHS_EN[+p[1] - 1] + " " + (+p[0]);
  }

  function fmtDateShort(iso) {
    if (!validDate(iso)) return "-";
    return iso.replace(/-/g, ".");
  }

  /* ---------- numbers and money ---------- */

  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    if (v === null || v === undefined) return NaN;
    var s = String(v).trim();
    if (!s) return NaN;
    s = s.replace(/,/g, "").replace(/\s+/g, "");
    s = s.replace(/[^0-9.\-]/g, "");
    if (s === "" || s === "-" || s === "." || s === "-.") return NaN;
    if ((s.match(/-/g) || []).length > 1 || s.indexOf("-") > 0) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function round2(x) {
    if (!isFinite(x)) return 0;
    var sign = x < 0 ? -1 : 1;
    return sign * Math.round((Math.abs(x) + 1e-9) * 100) / 100;
  }

  function fmtNumber(n, dp) {
    if (n === null || n === undefined || !isFinite(n)) return "-";
    var places = dp === undefined || dp === null ? 2 : dp;
    var sign = n < 0 ? "-" : "";
    var abs = Math.abs(n);
    var fixed = abs.toFixed(places);
    var parts = fixed.split(".");
    var whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + whole + (parts.length > 1 ? "." + parts[1] : "");
  }

  function currencyMeta(code) {
    for (var i = 0; i < CURRENCIES.length; i++) if (CURRENCIES[i].code === code) return CURRENCIES[i];
    return CURRENCIES[0];
  }

  function fmtMoney(n, code, opts) {
    var m = currencyMeta(code);
    if (n === null || n === undefined || !isFinite(n)) return "-";
    opts = opts || {};
    var v = opts.abs ? Math.abs(n) : n;
    var body = fmtNumber(Math.abs(v), m.dp);
    var sign = v < 0 ? "-" : (opts.sign && v > 0 ? "+" : "");
    return sign + m.symbol + body;
  }

  function fmtPct(n, dp) {
    if (n === null || n === undefined || !isFinite(n)) return "-";
    return fmtNumber(n, dp === undefined ? 2 : dp) + "%";
  }

  /* ---------- labels ---------- */

  function labelFrom(map, key, lang) {
    var row = map[key];
    if (!row) return String(key);
    return lang === "ko" ? row[1] : row[0];
  }
  function freqLabel(f, lang) { return labelFrom(FREQ_LABEL, f, lang); }
  function basisLabel(b, lang) { return labelFrom(BASIS_LABEL, b, lang); }
  function erModeLabel(m, lang) { return labelFrom(ER_MODE_LABEL, m, lang); }
  function vestLabel(v, lang) { return labelFrom(VEST_LABEL, v, lang); }

  function periodsPerYear(freq) {
    for (var i = 0; i < FREQS.length; i++) if (FREQS[i].id === freq) return FREQS[i].n;
    return 12;
  }

  function freqStep(iso, freq) {
    if (freq === "weekly") return addDays(iso, 7);
    if (freq === "fortnightly") return addDays(iso, 14);
    if (freq === "fourweekly") return addDays(iso, 28);
    return addMonths(iso, 1);
  }

  /* ---------- state shape ---------- */

  function newPayslip(id) {
    return { id: id || "", date: "", gross: 0, emp: null, er: null, note: "" };
  }
  function newStatement(id) {
    return { id: id || "", from: "", to: "", empReceived: null, erReceived: null, closingBalance: null, fees: null, note: "" };
  }

  function newScheme(id) {
    return {
      id: id || "",
      name: "",
      employer: "",
      provider: "",
      currency: "GBP",
      basis: "salary",
      bandLower: 6240,
      bandUpper: 50270,
      empRate: 5,
      empFixed: 0,
      erMode: "percent",
      erRate: 3,
      erMatchCap: 4,
      erMatchRate: 100,
      minTotal: 0,
      freq: "monthly",
      startDate: "",
      returnPct: 5,
      feeTargetPct: 0.3,
      inflationPct: 2.5,
      age: 32,
      retireAge: 68,
      marginalTaxPct: 20,
      vestMode: "immediate",
      vestCliffYears: 3,
      vestGradedYears: 6,
      serviceStart: "",
      payslips: [],
      statements: []
    };
  }

  function emptyState() {
    return { v: VERSION, lang: "en", currency: "GBP", profile: { name: "", memberNo: "" }, schemes: [] };
  }

  /* ---------- contributions ---------- */

  function pensionablePay(gross, scheme) {
    var g = num(gross);
    if (isNaN(g) || g <= 0) return 0;
    if (!scheme || scheme.basis !== "band") return g;
    var per = periodsPerYear(scheme.freq);
    var lo = num(scheme.bandLower) / per;
    var hi = num(scheme.bandUpper) / per;
    if (isNaN(lo) || isNaN(hi) || hi <= lo) return 0;
    if (g <= lo) return 0;
    return Math.min(g, hi) - lo;
  }

  function expectedEmployee(gross, scheme) {
    if (!scheme) return 0;
    if (scheme.basis === "fixed") return round2(num(scheme.empFixed) || 0);
    return round2(pensionablePay(gross, scheme) * (num(scheme.empRate) || 0) / 100);
  }

  function expectedEmployer(gross, scheme, empActual) {
    if (!scheme || scheme.erMode === "none") return 0;
    var g = num(gross);
    if (isNaN(g) || g <= 0) return 0;
    var base = scheme.basis === "band" ? pensionablePay(g, scheme) : g;
    if (base <= 0) return 0;
    if (scheme.erMode === "percent") {
      return round2(base * (num(scheme.erRate) || 0) / 100);
    }
    var empUse = (empActual === null || empActual === undefined || isNaN(num(empActual)))
      ? expectedEmployee(g, scheme) : num(empActual);
    var cap = base * (num(scheme.erMatchCap) || 0) / 100;
    var rate = num(scheme.erMatchRate);
    if (isNaN(rate)) rate = 100;
    return round2(Math.min(Math.max(empUse, 0), cap) * rate / 100);
  }

  function checkPayslip(scheme, p) {
    p = p || {};
    var gross = num(p.gross);
    if (isNaN(gross) || gross < 0) gross = 0;
    var pensionable = scheme.basis === "fixed" ? null : round2(pensionablePay(gross, scheme));
    var empExpected = expectedEmployee(gross, scheme);
    var empRaw = num(p.emp);
    var empActual = isNaN(empRaw) ? null : empRaw;
    var empDiff = empActual === null ? null : round2(empActual - empExpected);
    var empStatus = empActual === null ? "nodata"
      : Math.abs(empDiff) <= 0.01 ? "ok" : (empDiff < 0 ? "short" : "over");
    var erExpected = expectedEmployer(gross, scheme, empActual === null ? undefined : empActual);
    var erRaw = num(p.er);
    var erShown = isNaN(erRaw) ? null : erRaw;
    var erDiff = erShown === null ? null : round2(erShown - erExpected);
    var erStatus = erShown === null ? "notshown"
      : Math.abs(erDiff) <= 0.01 ? "ok" : (erDiff < 0 ? "short" : "over");
    return {
      date: p.date,
      gross: round2(gross),
      pensionable: pensionable,
      empExpected: empExpected,
      empActual: empActual,
      empDiff: empDiff,
      empStatus: empStatus,
      erExpected: erExpected,
      erShown: erShown,
      erDiff: erDiff,
      erStatus: erStatus
    };
  }

  function sortedPayslips(scheme) {
    var list = (scheme && scheme.payslips ? scheme.payslips : []).filter(function (p) { return validDate(p.date); });
    return list.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function sortedStatements(scheme) {
    var list = (scheme && scheme.statements ? scheme.statements : []).filter(function (s) { return validDate(s.from) && validDate(s.to) && s.from <= s.to; });
    return list.slice().sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
  }

  function toleranceFor(n) {
    return round2(0.01 * Math.max(0, n) + 0.01);
  }

  function reconcileStatement(scheme, stmt) {
    var from = stmt.from, to = stmt.to;
    var pays = sortedPayslips(scheme).filter(function (p) { return p.date >= from && p.date <= to; });
    var empToFund = 0, erToFund = 0;
    pays.forEach(function (p) {
      var c = checkPayslip(scheme, p);
      empToFund += c.empActual === null ? c.empExpected : c.empActual;
      erToFund += c.erShown === null ? c.erExpected : c.erShown;
    });
    empToFund = round2(empToFund);
    erToFund = round2(erToFund);
    var empRecRaw = num(stmt.empReceived);
    var erRecRaw = num(stmt.erReceived);
    var empRec = isNaN(empRecRaw) ? null : empRecRaw;
    var erRec = isNaN(erRecRaw) ? null : erRecRaw;
    var tol = toleranceFor(pays.length);

    var empDiff = empRec === null ? null : round2(empRec - empToFund);
    var erDiff = erRec === null ? null : round2(erRec - erToFund);
    var empStatus = empRec === null ? "nodata" : Math.abs(empDiff) <= tol ? "ok" : (empDiff < 0 ? "short" : "over");
    var erStatus = erRec === null ? "nodata" : Math.abs(erDiff) <= tol ? "ok" : (erDiff < 0 ? "short" : "over");

    var status;
    if (!pays.length) status = "nopayslips";
    else if (empRec === null && erRec === null) status = "nodata";
    else if (empStatus === "short" || erStatus === "short") status = "short";
    else if (empStatus === "over" || erStatus === "over") status = "over";
    else status = "ok";

    var shortTotal = 0, overTotal = 0;
    if (pays.length) {
      if (empDiff !== null) { if (empDiff < -tol) shortTotal += -empDiff; if (empDiff > tol) overTotal += empDiff; }
      if (erDiff !== null) { if (erDiff < -tol) shortTotal += -erDiff; if (erDiff > tol) overTotal += erDiff; }
    }
    return {
      id: stmt.id, from: from, to: to, n: pays.length, tolerance: tol,
      empToFund: empToFund, erToFund: erToFund,
      empReceived: empRec, erReceived: erRec,
      empDiff: empDiff, erDiff: erDiff,
      empStatus: empStatus, erStatus: erStatus,
      status: status,
      shortTotal: round2(shortTotal), overTotal: round2(overTotal)
    };
  }

  function schemeSummary(scheme, today) {
    today = validDate(today) ? today : todayISO();
    var pays = sortedPayslips(scheme);
    var stmts = sortedStatements(scheme);
    var checks = pays.map(function (p) { return checkPayslip(scheme, p); });
    var recs = stmts.map(function (s) { return reconcileStatement(scheme, s); });

    var out = {
      payslipCount: pays.length,
      statementCount: stmts.length,
      totalGross: 0,
      totalEmpExpected: 0,
      totalEmpActual: 0,
      totalEmpShort: 0,
      totalEmpOver: 0,
      totalErExpected: 0,
      totalErShown: 0,
      totalErShort: 0,
      totalErOver: 0,
      payslipIssues: 0,
      statementIssues: 0,
      statementShort: 0,
      statementOver: 0,
      gapToday: 0,
      overToday: 0,
      latestBalance: null,
      latestFees: null,
      latestStatementTo: null,
      latestStatementFrom: null,
      latestPayslipDate: null,
      lastGross: 0,
      lastPensionable: 0,
      lastEmpExpected: 0,
      lastErExpected: 0,
      feePct: null,
      annualGross: 0,
      annualPensionable: 0,
      unclaimedMatchYear: 0,
      minRule: null,
      vesting: null,
      checks: checks,
      statements: recs
    };

    checks.forEach(function (c) {
      out.totalGross += c.gross;
      out.totalEmpExpected += c.empExpected;
      out.totalErExpected += c.erExpected;
      if (c.empActual !== null) out.totalEmpActual += c.empActual;
      if (c.empStatus === "short") out.totalEmpShort += -c.empDiff;
      if (c.empStatus === "over") out.totalEmpOver += c.empDiff;
      if (c.erShown !== null) out.totalErShown += c.erShown;
      if (c.erStatus === "short") out.totalErShort += -c.erDiff;
      if (c.erStatus === "over") out.totalErOver += c.erDiff;
      if (c.empStatus === "short" || c.empStatus === "over" || c.erStatus === "short" || c.erStatus === "over") out.payslipIssues += 1;
    });

    recs.forEach(function (r) {
      out.statementShort += r.shortTotal;
      out.statementOver += r.overTotal;
      if (r.status === "short" || r.status === "over") out.statementIssues += 1;
    });

    out.totalGross = round2(out.totalGross);
    out.totalEmpExpected = round2(out.totalEmpExpected);
    out.totalEmpActual = round2(out.totalEmpActual);
    out.totalEmpShort = round2(out.totalEmpShort);
    out.totalEmpOver = round2(out.totalEmpOver);
    out.totalErExpected = round2(out.totalErExpected);
    out.totalErShown = round2(out.totalErShown);
    out.totalErShort = round2(out.totalErShort);
    out.totalErOver = round2(out.totalErOver);
    out.statementShort = round2(out.statementShort);
    out.statementOver = round2(out.statementOver);
    out.gapToday = round2(out.totalEmpShort + out.totalErShort + out.statementShort);
    out.overToday = round2(out.totalEmpOver + out.totalErOver + out.statementOver);

    if (pays.length) {
      var last = pays[pays.length - 1];
      var lc = checks[checks.length - 1];
      out.latestPayslipDate = last.date;
      out.lastGross = lc.gross;
      out.lastPensionable = lc.pensionable === null ? lc.gross : lc.pensionable;
      out.lastEmpExpected = lc.empExpected;
      out.lastErExpected = lc.erExpected;
      var per = periodsPerYear(scheme.freq);
      out.annualGross = round2(lc.gross * per);
      out.annualPensionable = round2((lc.pensionable === null ? lc.gross : lc.pensionable) * per);
      var basePer = scheme.basis === "band" ? lc.pensionable : lc.gross;
      if (basePer === null) basePer = lc.gross;

      if (scheme.erMode === "match") {
        var maxEmp = basePer * (num(scheme.erMatchCap) || 0) / 100;
        var rate = num(scheme.erMatchRate);
        if (isNaN(rate)) rate = 100;
        var maxMatch = round2(Math.min(Math.max(maxEmp, 0), basePer) * rate / 100);
        var currentMatch = lc.erExpected;
        out.unclaimedMatchYear = round2(Math.max(0, maxMatch - currentMatch) * per);
      } else {
        out.unclaimedMatchYear = 0;
      }

      if (num(scheme.minTotal) > 0 && basePer > 0) {
        var actual = (lc.empExpected + lc.erExpected) / basePer * 100;
        out.minRule = { required: num(scheme.minTotal), actual: round2(actual), meets: actual + 1e-9 >= num(scheme.minTotal) };
      }
    }

    if (stmts.length) {
      var lastStmt = stmts[stmts.length - 1];
      out.latestStatementFrom = lastStmt.from;
      out.latestStatementTo = lastStmt.to;
      var balRaw = num(lastStmt.closingBalance);
      var feeRaw = num(lastStmt.fees);
      if (!isNaN(balRaw) && balRaw > 0) {
        out.latestBalance = balRaw;
        if (!isNaN(feeRaw) && feeRaw >= 0) {
          out.latestFees = feeRaw;
          out.feePct = Math.round((feeRaw / balRaw * 100 + 1e-9) * 100) / 100;
        }
      } else if (!isNaN(feeRaw)) {
        out.latestFees = feeRaw;
      }
    }

    /* vesting of employer contributions */
    var employerTotal = out.totalErExpected;
    var years = scheme.serviceStart && validDate(scheme.serviceStart) ? completedYears(scheme.serviceStart, today) : 0;
    var pct;
    if (scheme.vestMode === "cliff") pct = years >= (num(scheme.vestCliffYears) || 0) ? 100 : 0;
    else if (scheme.vestMode === "graded") {
      var gy = num(scheme.vestGradedYears);
      pct = gy > 0 ? Math.min(100, 100 * years / gy) : 100;
    } else pct = 100;
    var vestedAmount = round2(employerTotal * pct / 100);
    out.vesting = {
      mode: scheme.vestMode,
      years: years,
      pct: Math.round((pct + 1e-9) * 100) / 100,
      employerTotal: round2(employerTotal),
      vestedAmount: vestedAmount,
      unvestedAmount: round2(employerTotal - vestedAmount)
    };

    return out;
  }

  function fvMonthly(start, monthly, annualReturnPct, annualFeePct, months) {
    var r = (annualReturnPct - annualFeePct) / 100 / 12;
    var bal = start;
    for (var i = 0; i < months; i++) bal = bal * (1 + r) + monthly;
    return bal;
  }

  function projection(scheme, summary) {
    var per = periodsPerYear(scheme.freq);
    var balance = summary.latestBalance === null ? 0 : summary.latestBalance;
    var monthlyEmp = summary.lastEmpExpected * per / 12;
    var monthlyEr = summary.lastErExpected * per / 12;
    var monthly = monthlyEmp + monthlyEr;
    var age = num(scheme.age);
    var retire = num(scheme.retireAge);
    if (isNaN(age)) age = 32;
    if (isNaN(retire)) retire = 68;
    var years = Math.max(0, retire - age);
    var months = Math.round(years * 12);
    var ret = num(scheme.returnPct);
    if (isNaN(ret)) ret = 5;
    var infl = num(scheme.inflationPct);
    if (isNaN(infl)) infl = 2.5;
    var feeTarget = num(scheme.feeTargetPct);
    if (isNaN(feeTarget)) feeTarget = 0.3;
    var feeActual = summary.feePct === null || summary.feePct === undefined ? feeTarget : summary.feePct;

    var projected = round2(fvMonthly(balance, monthly, ret, feeActual, months));
    var projectedAtTarget = round2(fvMonthly(balance, monthly, ret, feeTarget, months));
    var totalPaid = round2(balance + monthly * months);
    var growth = round2(projected - totalPaid);
    var real = round2(projected / Math.pow(1 + infl / 100, years));

    var annualBase = summary.annualPensionable || 0;
    var extraMonthly = annualBase * 0.01 / 12;
    var extraPot = round2(fvMonthly(balance, monthly + extraMonthly, ret, feeActual, months)
      - fvMonthly(balance, monthly, ret, feeActual, months));
    var tax = num(scheme.marginalTaxPct);
    if (isNaN(tax)) tax = 0;
    var netMonthlyCost = round2(extraMonthly * (1 - tax / 100));
    var contribTotal = (monthlyEmp + monthlyEr) * months;
    var employerSharePct = contribTotal > 0 ? round2(monthlyEr * months / contribTotal * 100) : 0;

    return {
      years: years,
      months: months,
      balance: round2(balance),
      monthlyEmp: round2(monthlyEmp),
      monthlyEr: round2(monthlyEr),
      monthlyTotal: round2(monthly),
      projected: projected,
      projectedAtTarget: projectedAtTarget,
      totalPaid: totalPaid,
      growth: growth,
      real: real,
      inflationPct: infl,
      returnPct: round2(ret),
      feeActual: round2(feeActual),
      feeTarget: round2(feeTarget),
      feeDrag: round2(projectedAtTarget - projected),
      extraMonthlyPct: 1,
      extraMonthly: round2(extraMonthly),
      extraPot: extraPot,
      netMonthlyCost: netMonthlyCost,
      marginalTaxPct: round2(tax),
      employerSharePct: employerSharePct,
      netReturnPct: round2(ret - feeActual)
    };
  }

  function gapGrowth(scheme, summary, proj) {
    if (summary.gapToday <= 0) return 0;
    var r = (proj.returnPct - proj.feeActual) / 100;
    return round2(summary.gapToday * Math.pow(1 + r, proj.years));
  }

  /* ---------- text helpers ---------- */

  function cleanStr(s, max) {
    var t = String(s === null || s === undefined ? "" : s);
    t = t.replace(/[\u2012-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim();
    if (max && t.length > max) t = t.slice(0, max);
    return t;
  }

  function ruleText(scheme, lang) {
    var ko = lang === "ko";
    var basisTxt = scheme.basis === "band"
      ? (ko ? "연간 " + fmtNumber(scheme.bandLower, 0) + "에서 " + fmtNumber(scheme.bandUpper, 0) + " 사이 구간의 급여" : "pay between " + fmtNumber(scheme.bandLower, 0) + " and " + fmtNumber(scheme.bandUpper, 0) + " a year")
      : scheme.basis === "fixed"
        ? (ko ? "매 급여기간 고정 " + fmtNumber(scheme.empFixed, 2) : "a fixed " + fmtNumber(scheme.empFixed, 2) + " each pay period")
        : (ko ? "세전 급여 전액" : "whole gross pay");
    var empTxt = scheme.basis === "fixed"
      ? (ko ? "근로자 부담금은 매 급여기간 고정 " + fmtNumber(scheme.empFixed, 2) : "the employee pays a fixed " + fmtNumber(scheme.empFixed, 2) + " each pay period")
      : (ko ? "근로자 부담금은 " + fmtNumber(scheme.empRate, 2) + "%(" + basisTxt + ")" : "the employee pays " + fmtNumber(scheme.empRate, 2) + "% of " + basisTxt);
    var erTxt;
    if (scheme.erMode === "percent") {
      erTxt = ko ? "사용자 부담금은 급여의 " + fmtNumber(scheme.erRate, 2) + "%" : "the employer adds " + fmtNumber(scheme.erRate, 2) + "% of pay";
    } else if (scheme.erMode === "match") {
      erTxt = ko
        ? "사용자 부담금은 근로자 부담금의 " + fmtNumber(scheme.erMatchRate, 0) + "%, 급여의 " + fmtNumber(scheme.erMatchCap, 2) + "%까지"
        : "the employer matches " + fmtNumber(scheme.erMatchRate, 0) + "% of the employee contribution up to " + fmtNumber(scheme.erMatchCap, 2) + "% of pay";
    } else {
      erTxt = ko ? "사용자 부담금 없음" : "the employer adds nothing";
    }
    var freqTxt = ko ? freqLabel(scheme.freq, "ko") + " 지급" : "paid " + freqLabel(scheme.freq, "en");
    var minTxt = num(scheme.minTotal) > 0
      ? (ko ? ", 합계 최소 " + fmtNumber(scheme.minTotal, 2) + "%" : ", minimum total " + fmtNumber(scheme.minTotal, 2) + "%")
      : "";
    return (ko ? empTxt + ", " + erTxt + ", " + freqTxt + minTxt : empTxt + ", " + erTxt + ", " + freqTxt + minTxt) + ".";
  }

  function issueRows(scheme, summary, lang) {
    var ko = lang === "ko";
    var rows = [];
    summary.checks.forEach(function (c, i) {
      if (c.empStatus === "short" || c.empStatus === "over") {
        rows.push({
          date: c.date,
          text: ko
            ? fmtDate(c.date, "ko") + ": 근로자 부담금 " + fmtNumber(c.empExpected, 2) + "이어야 하나 " + fmtNumber(c.empActual, 2) + " 공제됨, 차이 " + (c.empDiff > 0 ? "+" : "") + fmtNumber(c.empDiff, 2)
            : fmtDate(c.date, "en") + ": employee contribution expected " + fmtNumber(c.empExpected, 2) + ", deducted " + fmtNumber(c.empActual, 2) + ", difference " + (c.empDiff > 0 ? "+" : "") + fmtNumber(c.empDiff, 2)
        });
      }
      if (c.erStatus === "short" || c.erStatus === "over") {
        rows.push({
          date: c.date,
          text: ko
            ? fmtDate(c.date, "ko") + ": 사용자 부담금 " + fmtNumber(c.erExpected, 2) + "이어야 하나 " + fmtNumber(c.erShown, 2) + " 표시됨, 차이 " + (c.erDiff > 0 ? "+" : "") + fmtNumber(c.erDiff, 2)
            : fmtDate(c.date, "en") + ": employer contribution expected " + fmtNumber(c.erExpected, 2) + ", shown " + fmtNumber(c.erShown, 2) + ", difference " + (c.erDiff > 0 ? "+" : "") + fmtNumber(c.erDiff, 2)
        });
      }
    });
    return rows;
  }

  function statementRows(scheme, summary, lang) {
    var ko = lang === "ko";
    var rows = [];
    summary.statements.forEach(function (r) {
      if (r.status === "short" || r.status === "over") {
        var parts = [];
        if (r.empStatus === "short" || r.empStatus === "over") {
          parts.push(ko
            ? "근로자 부담금 입금 " + fmtNumber(r.empReceived, 2) + ", 급여명세서 기준 " + fmtNumber(r.empToFund, 2) + ", 차이 " + (r.empDiff > 0 ? "+" : "") + fmtNumber(r.empDiff, 2)
            : "employee contributions received " + fmtNumber(r.empReceived, 2) + " against " + fmtNumber(r.empToFund, 2) + " on payslips, difference " + (r.empDiff > 0 ? "+" : "") + fmtNumber(r.empDiff, 2));
        }
        if (r.erStatus === "short" || r.erStatus === "over") {
          parts.push(ko
            ? "사용자 부담금 입금 " + fmtNumber(r.erReceived, 2) + ", 급여명세서 기준 " + fmtNumber(r.erToFund, 2) + ", 차이 " + (r.erDiff > 0 ? "+" : "") + fmtNumber(r.erDiff, 2)
            : "employer contributions received " + fmtNumber(r.erReceived, 2) + " against " + fmtNumber(r.erToFund, 2) + " on payslips, difference " + (r.erDiff > 0 ? "+" : "") + fmtNumber(r.erDiff, 2));
        }
        rows.push({
          from: r.from, to: r.to,
          text: (ko ? fmtDate(r.from, "ko") + "부터 " + fmtDate(r.to, "ko") + "까지: " : fmtDate(r.from, "en") + " to " + fmtDate(r.to, "en") + ": ") + parts.join(ko ? "; " : "; ") + (ko ? ", 부족 합계 " : ", short total ") + fmtNumber(r.shortTotal + r.overTotal, 2)
        });
      }
    });
    return rows;
  }

  /* ---------- letters ---------- */

  function person(state, lang) {
    var ko = lang === "ko";
    var name = state && state.profile && cleanStr(state.profile.name, 80);
    var member = state && state.profile && cleanStr(state.profile.memberNo, 40);
    return {
      name: name || (ko ? "[이름]" : "[Your name]"),
      member: member || (ko ? "[가입자 번호]" : "[Member number]")
    };
  }

  function buildLetter(kind, state, scheme, summary, lang, opts) {
    opts = opts || {};
    var ko = lang === "ko";
    var today = validDate(opts.today) ? opts.today : todayISO();
    var reply = addDays(today, 14);
    var who = person(state, ko ? "ko" : "en");
    var schemeName = cleanStr(scheme.name, 60) || (ko ? "[연금 제도 이름]" : "[Scheme name]");
    var employer = cleanStr(scheme.employer, 60) || (ko ? "[회사명]" : "[Employer]");
    var provider = cleanStr(scheme.provider, 60) || (ko ? "[연금 기관]" : "[Pension provider]");
    var dateLine = fmtDate(today, ko ? "ko" : "en");
    var replyLine = fmtDate(reply, ko ? "ko" : "en");
    var L = [];

    if (kind === "escalation") {
      var total = summary.gapToday;
      if (ko) {
        L.push(who.name);
        L.push("가입자 번호 " + who.member);
        L.push("");
        L.push(dateLine);
        L.push("");
        L.push("[연금 감독기관 이름과 주소]");
        L.push("");
        L.push("제목: 연금 부담금에 관한 민원 (" + schemeName + ")");
        L.push("");
        L.push("담당자님께,");
        L.push("");
        L.push("저는 " + employer + "의 " + schemeName + "(" + provider + ")에서 제 급여명세서와 연금 명세서가 맞지 않아 회사와 연금 기관에 정정을 요청했습니다. 아직 해결되지 않아 연금 적립 기록을 확인해 주시기 바랍니다.");
        L.push("");
        L.push("확인한 날짜: " + dateLine);
        L.push("급여명세서 차이: " + fmtNumber(summary.totalEmpShort + summary.totalErShort, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("연금 명세서 차이: " + fmtNumber(summary.statementShort, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("합계: " + fmtNumber(total, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("");
        L.push("제가 확인한 제도 규칙: " + ruleText(scheme, "ko"));
        L.push("");
        L.push("회사와 연금 기관에 " + replyLine + "까지 서면 답변을 요청했습니다. 부담금이 실제로 적립되었는지 확인하고, 부족한 금액이 있으면 언제 어떻게 정정되는지 서면으로 알려 주시기 바랍니다.");
        L.push("");
        L.push("감사합니다.");
        L.push(who.name);
      } else {
        L.push(who.name);
        L.push("Member number " + who.member);
        L.push("");
        L.push(dateLine);
        L.push("");
        L.push("[Regulator name and address]");
        L.push("");
        L.push("Re: Complaint about pension contributions (" + schemeName + ")");
        L.push("");
        L.push("Dear Sir or Madam,");
        L.push("");
        L.push("I am writing after asking " + employer + " and the pension provider, " + provider + ", to correct contributions that do not match my payslips for " + schemeName + ". The difference has not been resolved.");
        L.push("");
        L.push("Checked on: " + dateLine);
        L.push("Payslip differences: " + fmtNumber(summary.totalEmpShort + summary.totalErShort, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("Statement differences: " + fmtNumber(summary.statementShort, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("Total: " + fmtNumber(total, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("");
        L.push("The scheme rule I checked against: " + ruleText(scheme, "en"));
        L.push("");
        L.push("I asked my employer and the provider for a written reply by " + replyLine + ". Please check that the contributions were credited to the scheme and tell me in writing what will be corrected and when.");
        L.push("");
        L.push("Yours faithfully,");
        L.push(who.name);
      }
      return L.join("\n");
    }

    if (kind === "provider") {
      var srows = statementRows(scheme, summary, ko ? "ko" : "en");
      var firstS = summary.statements.length ? summary.statements[0].from : null;
      var lastS = summary.statements.length ? summary.statements[summary.statements.length - 1].to : null;
      if (ko) {
        L.push(who.name);
        L.push("가입자 번호 " + who.member);
        L.push("");
        L.push(dateLine);
        L.push("");
        L.push(provider);
        L.push(schemeName + " 담당자님");
        L.push("");
        L.push("제목: 연금 명세서에 반영되지 않은 부담금 확인 요청");
        L.push("");
        L.push("담당자님께,");
        L.push("");
        if (srows.length) {
          L.push("제 연금 명세서(" + fmtDate(firstS, "ko") + "부터 " + fmtDate(lastS, "ko") + "까지)가 같은 기간 급여명세서의 공제액 및 사용자 부담금과 맞지 않습니다.");
          L.push("");
          L.push("확인된 차이:");
          srows.forEach(function (r) { L.push("- " + r.text); });
          L.push("");
          L.push("부족 합계: " + fmtNumber(summary.statementShort, 2) + " " + currencyMeta(scheme.currency).code);
          L.push("");
          L.push("부족한 금액을 하나씩 추적해 언제 입금되었는지(또는 입금될 예정인지) 알려 주시고, 연금 명세서를 정정해 주시기 바랍니다.");
        } else {
          L.push("제 연금 명세서(" + fmtDate(firstS, "ko") + "부터 " + fmtDate(lastS, "ko") + "까지)와 급여명세서를 대조한 결과, 제가 넣은 규칙과 차이를 찾지 못했습니다.");
          L.push("");
          L.push("같은 기간에 근로자 부담금 " + fmtNumber(summary.totalEmpActual, 2) + ", 사용자 부담금 " + fmtNumber(summary.totalErShown, 2) + "이 실제로 적립되었는지 서면으로 확인해 주시기 바랍니다.");
        }
        L.push("");
        L.push("제가 확인한 제도 규칙: " + ruleText(scheme, "ko"));
        L.push("");
        L.push(replyLine + "까지 서면으로 답변해 주시기 바랍니다.");
        L.push("");
        L.push("감사합니다.");
        L.push(who.name);
      } else {
        L.push(who.name);
        L.push("Member number " + who.member);
        L.push("");
        L.push(dateLine);
        L.push("");
        L.push(provider);
        L.push("Re: " + schemeName);
        L.push("");
        L.push("Dear Sir or Madam,");
        L.push("");
        if (srows.length) {
          L.push("My pension statement for " + fmtDate(firstS, "en") + " to " + fmtDate(lastS, "en") + " does not match the contributions deducted and shown on my payslips for the same periods.");
          L.push("");
          L.push("Differences found:");
          srows.forEach(function (r) { L.push("- " + r.text); });
          L.push("");
          L.push("Short in the statement: " + fmtNumber(summary.statementShort, 2) + " " + currencyMeta(scheme.currency).code);
          L.push("");
          L.push("Please trace each missing amount, confirm when it was or will be credited, and correct the statement.");
        } else {
          L.push("I have compared my pension statement for " + fmtDate(firstS, "en") + " to " + fmtDate(lastS, "en") + " with my payslips and found no difference against the rules I entered.");
          L.push("");
          L.push("Please confirm in writing that employee contributions of " + fmtNumber(summary.totalEmpActual, 2) + " and employer contributions of " + fmtNumber(summary.totalErShown, 2) + " were received for the same periods.");
        }
        L.push("");
        L.push("Scheme rule I checked against: " + ruleText(scheme, "en"));
        L.push("");
        L.push("Please reply in writing by " + replyLine + ".");
        L.push("");
        L.push("Yours faithfully,");
        L.push(who.name);
      }
      return L.join("\n");
    }

    /* payroll letter (default) */
    var rows = issueRows(scheme, summary, ko ? "ko" : "en");
    var firstP = summary.checks.length ? summary.checks[0].date : null;
    var lastP = summary.checks.length ? summary.checks[summary.checks.length - 1].date : null;
    var payShort = round2(summary.totalEmpShort + summary.totalErShort);
    if (ko) {
      L.push(who.name);
      L.push("가입자 번호 " + who.member);
      L.push("");
      L.push(dateLine);
      L.push("");
      L.push("인사·급여팀");
      L.push(employer);
      L.push("");
      L.push("제목: 제도 규칙과 맞지 않는 연금 부담금 (" + schemeName + ")");
      L.push("");
      L.push("담당자님께,");
      L.push("");
      if (rows.length) {
        L.push(fmtDate(firstP, "ko") + "부터 " + fmtDate(lastP, "ko") + "까지 제 급여명세서의 연금 공제액과 사용자 부담금을 " + schemeName + "의 규칙과 대조했습니다.");
        L.push("확인한 규칙: " + ruleText(scheme, "ko"));
        L.push("");
        L.push("맞지 않는 기간:");
        rows.forEach(function (r) { L.push("- " + r.text); });
        L.push("");
        L.push("급여명세서 부족 합계: " + fmtNumber(payShort, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("");
        L.push("이 항목을 급여 기록과 대조해 공제액과 사용자 부담금을 정정하고, " + replyLine + "까지 서면으로 확인해 주시기 바랍니다. 다른 날짜에 입금된 것이라면 부담금 명세를 보내 주시면 급여명세서와 맞춰 보겠습니다.");
      } else {
        L.push(fmtDate(firstP, "ko") + "부터 " + fmtDate(lastP, "ko") + "까지 제 급여명세서의 연금 공제액과 사용자 부담금을 제도 규칙과 대조한 결과 차이를 찾지 못했습니다.");
        L.push("확인한 규칙: " + ruleText(scheme, "ko"));
        L.push("");
        L.push("같은 기간에 급여명세서에 표시된 근로자·사용자 부담금이 연금 제도로 실제 송금되었는지 " + replyLine + "까지 서면으로 확인해 주시기 바랍니다.");
      }
      L.push("");
      L.push("이 숫자는 제 급여명세서와 제가 입력한 제도 규칙으로 계산한 것입니다. 법률 자문을 구하는 것이 아니라 기록을 바로잡아 달라는 요청입니다.");
      L.push("");
      L.push("감사합니다.");
      L.push(who.name);
    } else {
      L.push(who.name);
      L.push("Member number " + who.member);
      L.push("");
      L.push(dateLine);
      L.push("");
      L.push("Payroll team");
      L.push(employer);
      L.push("");
      L.push("Re: Pension contributions that do not match the scheme rules (" + schemeName + ")");
      L.push("");
      L.push("Dear Payroll team,");
      L.push("");
      if (rows.length) {
        L.push("I have checked the pension deductions and employer contributions on my payslips from " + fmtDate(firstP, "en") + " to " + fmtDate(lastP, "en") + " against the rules of " + schemeName + ".");
        L.push("Rule checked: " + ruleText(scheme, "en"));
        L.push("");
        L.push("The payslips do not agree in these periods:");
        rows.forEach(function (r) { L.push("- " + r.text); });
        L.push("");
        L.push("Total short on the payslips: " + fmtNumber(payShort, 2) + " " + currencyMeta(scheme.currency).code);
        L.push("");
        L.push("Please check these entries against my payroll record, correct the deductions and the employer contributions, and confirm in writing by " + replyLine + ". If a difference was posted under a different date, please send the contribution schedule so I can match it to these payslips.");
      } else {
        L.push("I have checked the pension deductions and employer contributions on my payslips from " + fmtDate(firstP, "en") + " to " + fmtDate(lastP, "en") + " against the scheme rules and found no differences.");
        L.push("Rule checked: " + ruleText(scheme, "en"));
        L.push("");
        L.push("Please confirm in writing by " + replyLine + " that the employee and employer contributions shown on those payslips were sent to the scheme.");
      }
      L.push("");
      L.push("These figures come from my payslips and the scheme rules I entered. This is a request to correct the record, not a request for legal advice.");
      L.push("");
      L.push("Yours faithfully,");
      L.push(who.name);
    }
    return L.join("\n");
  }

  /* ---------- summary, CSV, .ics ---------- */

  function summaryLines(state, scheme, summary, lang) {
    var ko = lang === "ko";
    var cur = scheme.currency;
    var proj = projection(scheme, summary);
    var lines = [];
    if (ko) {
      lines.push("Vested Interest: " + (cleanStr(scheme.name, 60) || "[연금 제도]"));
      lines.push("급여명세서 " + summary.payslipCount + "장, 연금 명세서 " + summary.statementCount + "장");
      lines.push("지금 빠진 금액: " + fmtMoney(summary.gapToday, cur));
      lines.push("- 근로자 공제 부족: " + fmtMoney(summary.totalEmpShort, cur));
      lines.push("- 사용자 부담금 부족: " + fmtMoney(summary.totalErShort, cur));
      lines.push("- 명세서에 안 들어온 금액: " + fmtMoney(summary.statementShort, cur));
      lines.push("68세 예상 적립액: " + fmtMoney(proj.projected, cur) + " (오늘 돈으로 " + fmtMoney(proj.real, cur) + ")");
      lines.push("수수료: " + (summary.feePct === null ? "-" : fmtPct(summary.feePct, 2)) + " (기준 " + fmtPct(proj.feeTarget, 2) + ")");
      lines.push("받지 못한 사용자 매칭: 연 " + fmtMoney(summary.unclaimedMatchYear, cur));
    } else {
      lines.push("Vested Interest: " + (cleanStr(scheme.name, 60) || "[Scheme]"));
      lines.push(summary.payslipCount + " payslips, " + summary.statementCount + " statements");
      lines.push("Missing today: " + fmtMoney(summary.gapToday, cur));
      lines.push("- Employee deductions short: " + fmtMoney(summary.totalEmpShort, cur));
      lines.push("- Employer contributions short: " + fmtMoney(summary.totalErShort, cur));
      lines.push("- Not received in the statement: " + fmtMoney(summary.statementShort, cur));
      lines.push("Projected pot at " + scheme.retireAge + ": " + fmtMoney(proj.projected, cur) + " (" + fmtMoney(proj.real, cur) + " in today's money)");
      lines.push("Fees: " + (summary.feePct === null ? "-" : fmtPct(summary.feePct, 2)) + " (target " + fmtPct(proj.feeTarget, 2) + ")");
      lines.push("Unclaimed employer match: " + fmtMoney(summary.unclaimedMatchYear, cur) + " a year");
    }
    return lines.join("\n");
  }

  function csvCell(v) {
    var s = v === null || v === undefined ? "" : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csvPayslips(scheme) {
    var rows = ["date,gross,pensionable,employee_expected,employee_deducted,employee_diff,employer_expected,employer_shown,employer_diff,note"];
    sortedPayslips(scheme).forEach(function (p) {
      var c = checkPayslip(scheme, p);
      rows.push([
        p.date,
        c.gross.toFixed(2),
        c.pensionable === null ? "" : c.pensionable.toFixed(2),
        c.empExpected.toFixed(2),
        c.empActual === null ? "" : c.empActual.toFixed(2),
        c.empDiff === null ? "" : c.empDiff.toFixed(2),
        c.erExpected.toFixed(2),
        c.erShown === null ? "" : c.erShown.toFixed(2),
        c.erDiff === null ? "" : c.erDiff.toFixed(2),
        csvCell(cleanStr(p.note, 160))
      ].join(","));
    });
    return "\ufeff" + rows.join("\r\n") + "\r\n";
  }

  function byteLen(s) {
    return encodeURIComponent(s).replace(/%[0-9A-F]{2}/g, "x").length;
  }

  function foldIcs(line) {
    var out = [], cur = "";
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      var next = cur + ch;
      if (byteLen(next) > 75) { out.push(cur); cur = " " + ch; }
      else cur = next;
    }
    out.push(cur);
    return out.join("\r\n");
  }

  function escIcs(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  function compact(iso) { return iso.replace(/-/g, ""); }

  function schemeIcsEvents(scheme, today) {
    var events = [];
    if (!scheme) return events;
    today = validDate(today) ? today : todayISO();
    var pays = sortedPayslips(scheme);
    var stmts = sortedStatements(scheme);
    if (!pays.length && !stmts.length) return events;
    var ko = false;

    if (pays.length) {
      var anchor = pays[pays.length - 1].date;
      var gapDays = Math.abs(daysBetween(anchor, today));
      if (gapDays <= 120) {
        var d = anchor;
        var guard = 0;
        while (d <= today && guard < 600) { d = freqStep(d, scheme.freq); guard += 1; }
        for (var i = 0; i < 12; i++) {
          events.push({ date: d, kind: "pay", id: "pay" });
          d = freqStep(d, scheme.freq);
        }
      }
    }
    if (stmts.length) {
      var lastTo = stmts[stmts.length - 1].to;
      if (Math.abs(daysBetween(lastTo, today)) <= 400) {
        var r = addMonths(lastTo, 12);
        var g2 = 0;
        while (r <= today && g2 < 50) { r = addMonths(r, 12); g2 += 1; }
        events.push({ date: r, kind: "review", id: "review" });
      }
    }
    events.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind < b.kind ? -1 : 1); });
    return events;
  }

  function icsEventsBlock(state, scheme, today, lang) {
    var ko = lang === "ko";
    var events = schemeIcsEvents(scheme, today);
    var schemeTxt = cleanStr(scheme.name, 60) || (ko ? "연금 제도" : "Pension scheme");
    var blocks = [];
    events.forEach(function (ev) {
      var next = addDays(ev.date, 1);
      var summary, desc;
      if (ev.kind === "pay") {
        summary = ko ? "급여명세서 연금 공제 확인: " + schemeTxt : "Check the pension deduction on this payslip: " + schemeTxt;
        desc = ko ? "급여명세서의 근로자 공제액과 사용자 부담금을 제도 규칙과 맞춰 보세요." : "Compare the employee deduction and employer contribution on this payslip with the scheme rules.";
      } else {
        summary = ko ? "연금 명세서 대조: " + schemeTxt : "Reconcile the annual pension statement: " + schemeTxt;
        desc = ko ? "연금 명세서의 입금액을 급여명세서 원장과 대조하세요." : "Check the contributions received on the statement against the payslip ledger.";
      }
      var uid = scheme.id + "-" + ev.kind + "-" + compact(ev.date) + "@vested-interest";
      blocks.push([
        "BEGIN:VEVENT",
        "UID:" + uid,
        "DTSTAMP:" + compact(today) + "T000000Z",
        "DTSTART;VALUE=DATE:" + compact(ev.date),
        "DTEND;VALUE=DATE:" + compact(next),
        "SUMMARY:" + escIcs(summary),
        "DESCRIPTION:" + escIcs(desc),
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:" + escIcs(summary),
        "TRIGGER:-P1D",
        "END:VALARM",
        "END:VEVENT"
      ].join("\r\n"));
    });
    return blocks;
  }

  function wrapCalendar(blocks, lang) {
    if (!blocks.length) return "";
    var ko = lang === "ko";
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Vested Interest//Pension contribution desk//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:" + escIcs(ko ? "Vested Interest 연금 확인" : "Vested Interest pension checks")
    ];
    var body = blocks.join("\r\n");
    var text = lines.join("\r\n") + "\r\n" + body + "\r\nEND:VCALENDAR\r\n";
    return text.split("\r\n").map(foldIcs).join("\r\n");
  }

  function buildIcs(scheme, today, lang) {
    return wrapCalendar(icsEventsBlock({ profile: {} }, scheme, today, lang || "en"), lang || "en");
  }

  function buildIcsAll(state, today, lang) {
    var blocks = [];
    (state.schemes || []).forEach(function (s) {
      blocks = blocks.concat(icsEventsBlock(state, s, today, lang || "en"));
    });
    blocks.sort(function (a, b) {
      var da = a.match(/DTSTART;VALUE=DATE:(\d{8})/), db = b.match(/DTSTART;VALUE=DATE:(\d{8})/);
      var sa = da ? da[1] : "99999999", sb = db ? db[1] : "99999999";
      return sa < sb ? -1 : sa > sb ? 1 : 0;
    });
    return wrapCalendar(blocks, lang || "en");
  }

  /* ---------- sanitise and import ---------- */

  function clampNum(v, def, lo, hi) {
    var n = num(v);
    if (isNaN(n)) n = def;
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return n;
  }

  function numOrNull(v, lo, hi) {
    if (v === null || v === undefined || v === "") return null;
    var n = num(v);
    if (isNaN(n)) return null;
    if (n < lo) n = lo;
    if (n > hi) n = hi;
    return Math.round(n * 100) / 100;
  }

  function pickId(id, used, prefix) {
    var base = cleanStr(id, 40) || prefix;
    var out = base, n = 0;
    while (used[out]) { n += 1; out = base + "x"; if (n > 1) out = base + "x" + n; }
    used[out] = true;
    return out;
  }

  function sanitizePayslip(raw, used, idx) {
    if (!raw || typeof raw !== "object") return null;
    if (!validDate(raw.date)) return null;
    var gross = clampNum(raw.gross, 0, 0, 10000000);
    gross = Math.round(gross * 100) / 100;
    return {
      id: pickId(raw.id, used, "p" + idx),
      date: raw.date,
      gross: gross,
      emp: numOrNull(raw.emp, 0, 1000000),
      er: numOrNull(raw.er, 0, 1000000),
      note: cleanStr(raw.note, 160)
    };
  }

  function sanitizeStatement(raw, used, idx) {
    if (!raw || typeof raw !== "object") return null;
    if (!validDate(raw.from) || !validDate(raw.to) || raw.from > raw.to) return null;
    return {
      id: pickId(raw.id, used, "t" + idx),
      from: raw.from,
      to: raw.to,
      empReceived: numOrNull(raw.empReceived, 0, 1000000000),
      erReceived: numOrNull(raw.erReceived, 0, 1000000000),
      closingBalance: numOrNull(raw.closingBalance, 0, 1000000000),
      fees: numOrNull(raw.fees, 0, 1000000000),
      note: cleanStr(raw.note, 160)
    };
  }

  function sanitizeScheme(raw, stateCurrency, used) {
    if (!raw || typeof raw !== "object") return null;
    var s = newScheme(pickId(raw.id, used, "s"));
    s.name = cleanStr(raw.name, 60);
    s.employer = cleanStr(raw.employer, 60);
    s.provider = cleanStr(raw.provider, 60);
    s.currency = currencyMeta(sanitizeCurrency(raw.currency, "")).code;
    if (!sanitizeCurrency(raw.currency, "")) s.currency = stateCurrency;
    s.basis = BASIS_LABEL[raw.basis] ? raw.basis : "salary";
    s.bandLower = clampNum(raw.bandLower, 0, 0, 10000000);
    s.bandUpper = clampNum(raw.bandUpper, 50270, 0, 10000000);
    if (s.bandUpper < s.bandLower) s.bandUpper = s.bandLower;
    s.empRate = clampNum(raw.empRate, 5, 0, 100);
    s.empFixed = clampNum(raw.empFixed, 0, 0, 1000000);
    s.erMode = ER_MODE_LABEL[raw.erMode] ? raw.erMode : "percent";
    s.erRate = clampNum(raw.erRate, 3, 0, 100);
    s.erMatchCap = clampNum(raw.erMatchCap, 4, 0, 100);
    s.erMatchRate = clampNum(raw.erMatchRate, 100, 0, 200);
    s.minTotal = clampNum(raw.minTotal, 0, 0, 100);
    s.freq = FREQ_LABEL[raw.freq] ? raw.freq : "monthly";
    s.startDate = validDate(raw.startDate) ? raw.startDate : "";
    s.returnPct = clampNum(raw.returnPct, 5, -10, 20);
    s.feeTargetPct = clampNum(raw.feeTargetPct, 0.3, 0, 5);
    s.inflationPct = clampNum(raw.inflationPct, 2.5, 0, 20);
    s.age = clampNum(raw.age, 32, 16, 90);
    s.retireAge = clampNum(raw.retireAge, 68, 40, 100);
    s.marginalTaxPct = clampNum(raw.marginalTaxPct, 20, 0, 80);
    s.vestMode = VEST_LABEL[raw.vestMode] ? raw.vestMode : "immediate";
    s.vestCliffYears = Math.round(clampNum(raw.vestCliffYears, 3, 1, 10));
    s.vestGradedYears = Math.round(clampNum(raw.vestGradedYears, 6, 1, 10));
    s.serviceStart = validDate(raw.serviceStart) ? raw.serviceStart : "";

    var pUsed = {};
    var plist = Array.isArray(raw.payslips) ? raw.payslips : [];
    for (var i = 0; i < plist.length && s.payslips.length < 400; i++) {
      var p = sanitizePayslip(plist[i], pUsed, s.payslips.length + 1);
      if (p) s.payslips.push(p);
    }
    s.payslips.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    var tUsed = {};
    var slist = Array.isArray(raw.statements) ? raw.statements : [];
    for (var j = 0; j < slist.length && s.statements.length < 40; j++) {
      var t = sanitizeStatement(slist[j], tUsed, s.statements.length + 1);
      if (t) s.statements.push(t);
    }
    s.statements.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
    return s;
  }

  function sanitizeCurrency(c, fallback) {
    if (typeof c === "string") {
      for (var i = 0; i < CURRENCIES.length; i++) if (CURRENCIES[i].code === c) return c;
    }
    return fallback;
  }

  function sanitizeState(raw) {
    if (!raw || typeof raw !== "object") return emptyState();
    var lang = raw.lang === "ko" ? "ko" : "en";
    var currency = sanitizeCurrency(raw.currency, "GBP") || "GBP";
    var profile = raw.profile && typeof raw.profile === "object" ? raw.profile : {};
    var out = {
      v: VERSION,
      lang: lang,
      currency: currency,
      profile: {
        name: cleanStr(profile.name, 80),
        memberNo: cleanStr(profile.memberNo, 40)
      },
      schemes: []
    };
    var used = {};
    var list = Array.isArray(raw.schemes) ? raw.schemes : [];
    for (var i = 0; i < list.length && out.schemes.length < 10; i++) {
      var s = sanitizeScheme(list[i], currency, used);
      if (s) out.schemes.push(s);
    }
    return out;
  }

  function importState(text) {
    var parsed;
    try { parsed = JSON.parse(String(text)); } catch (e) { return { ok: false, error: "json" }; }
    if (!parsed || typeof parsed !== "object" || parsed.v !== VERSION || !Array.isArray(parsed.schemes)) return { ok: false, error: "shape" };
    return { ok: true, state: sanitizeState(parsed) };
  }

  /* ---------- sample ---------- */

  function sampleState() {
    var s1 = newScheme("s1");
    s1.name = "Northwind Ltd Retirement Plan";
    s1.employer = "Northwind Ltd";
    s1.provider = "Aviva (sample)";
    s1.currency = "GBP";
    s1.basis = "band";
    s1.bandLower = 6240;
    s1.bandUpper = 50270;
    s1.empRate = 3;
    s1.empFixed = 0;
    s1.erMode = "match";
    s1.erRate = 3;
    s1.erMatchCap = 4;
    s1.erMatchRate = 100;
    s1.minTotal = 8;
    s1.freq = "monthly";
    s1.startDate = "2026-04-06";
    s1.returnPct = 5;
    s1.feeTargetPct = 0.3;
    s1.inflationPct = 2.5;
    s1.age = 32;
    s1.retireAge = 68;
    s1.marginalTaxPct = 20;
    s1.vestMode = "graded";
    s1.vestCliffYears = 3;
    s1.vestGradedYears = 6;
    s1.serviceStart = "2022-03-01";
    s1.payslips = [
      { id: "p1", date: "2026-04-25", gross: 3750, emp: 96.9, er: 96.9, note: "" },
      { id: "p2", date: "2026-05-25", gross: 3750, emp: 96.9, er: 96.9, note: "" },
      { id: "p3", date: "2026-06-25", gross: 3750, emp: 96.9, er: 96.9, note: "" },
      { id: "p4", date: "2026-07-25", gross: 3750, emp: 96.9, er: 96.9, note: "" },
      { id: "p5", date: "2026-08-25", gross: 3750, emp: 96.9, er: 96.9, note: "" },
      { id: "p6", date: "2026-09-25", gross: 3750, emp: 96.9, er: 0, note: "Employer line shows 0" },
      { id: "p7", date: "2026-10-25", gross: 3750, emp: 96.9, er: 96.9, note: "" },
      { id: "p8", date: "2026-11-25", gross: 3750, emp: 77.52, er: 77.52, note: "Deduction was 2.4%" },
      { id: "p9", date: "2026-12-25", gross: 3750, emp: 96.9, er: 96.9, note: "" }
    ];
    s1.statements = [
      { id: "t1", from: "2026-04-06", to: "2026-12-31", empReceived: 755.82, erReceived: 658.92, closingBalance: 9180.4, fees: 58.2, note: "Statement to 31 December 2026" }
    ];

    var s2 = newScheme("s2");
    s2.name = "Larkspur Books (old job)";
    s2.employer = "Larkspur Books Ltd";
    s2.provider = "Nest (sample)";
    s2.currency = "GBP";
    s2.basis = "salary";
    s2.bandLower = 6240;
    s2.bandUpper = 50270;
    s2.empRate = 5;
    s2.empFixed = 0;
    s2.erMode = "percent";
    s2.erRate = 3;
    s2.erMatchCap = 4;
    s2.erMatchRate = 100;
    s2.minTotal = 0;
    s2.freq = "monthly";
    s2.startDate = "2024-01-01";
    s2.returnPct = 4;
    s2.feeTargetPct = 0.3;
    s2.inflationPct = 2.5;
    s2.age = 32;
    s2.retireAge = 68;
    s2.marginalTaxPct = 20;
    s2.vestMode = "immediate";
    s2.vestCliffYears = 3;
    s2.vestGradedYears = 6;
    s2.serviceStart = "2024-01-01";
    s2.payslips = [
      { id: "q1", date: "2024-01-25", gross: 2400, emp: 120, er: 72, note: "" },
      { id: "q2", date: "2024-02-25", gross: 2400, emp: 120, er: 72, note: "" },
      { id: "q3", date: "2024-03-25", gross: 2400, emp: 120, er: 72, note: "" },
      { id: "q4", date: "2024-04-25", gross: 2400, emp: 120, er: 72, note: "" }
    ];
    s2.statements = [
      { id: "u1", from: "2024-01-01", to: "2024-12-31", empReceived: 480, erReceived: 288, closingBalance: 812.4, fees: 1.2, note: "Final statement" }
    ];

    return {
      v: VERSION,
      lang: "en",
      currency: "GBP",
      profile: { name: "Sam Rivera", memberNo: "NW-4417-08" },
      schemes: [s1, s2]
    };
  }

  /* ---------- export ---------- */

  root.VestedCore = {
    VERSION: VERSION,
    CURRENCIES: CURRENCIES,
    FREQS: FREQS,
    validDate: validDate,
    addDays: addDays,
    addMonths: addMonths,
    addYears: addYears,
    daysBetween: daysBetween,
    completedYears: completedYears,
    todayISO: todayISO,
    fmtDate: fmtDate,
    fmtDateShort: fmtDateShort,
    num: num,
    round2: round2,
    fmtNumber: fmtNumber,
    fmtMoney: fmtMoney,
    fmtPct: fmtPct,
    currencyMeta: currencyMeta,
    freqLabel: freqLabel,
    basisLabel: basisLabel,
    erModeLabel: erModeLabel,
    vestLabel: vestLabel,
    periodsPerYear: periodsPerYear,
    freqStep: freqStep,
    newScheme: newScheme,
    newPayslip: newPayslip,
    newStatement: newStatement,
    emptyState: emptyState,
    pensionablePay: pensionablePay,
    expectedEmployee: expectedEmployee,
    expectedEmployer: expectedEmployer,
    checkPayslip: checkPayslip,
    toleranceFor: toleranceFor,
    reconcileStatement: reconcileStatement,
    schemeSummary: schemeSummary,
    projection: projection,
    gapGrowth: gapGrowth,
    ruleText: ruleText,
    buildLetter: buildLetter,
    summaryLines: summaryLines,
    csvPayslips: csvPayslips,
    schemeIcsEvents: schemeIcsEvents,
    buildIcs: buildIcs,
    buildIcsAll: buildIcsAll,
    sanitizeState: sanitizeState,
    importState: importState,
    sampleState: sampleState
  };
})(typeof window !== "undefined" ? window : this);
