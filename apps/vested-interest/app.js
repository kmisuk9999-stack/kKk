/* ------------------------------------------------------------------
   Vested Interest: page controller. Reads and writes localStorage for
   the ledger on this device only; no network requests, no analytics,
   no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.VestedCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "vested.v1";
  var TITLES = {
    en: "Vested Interest: your pension has to match your payslips.",
    ko: "Vested Interest: 연금 적립은 급여명세서와 맞아야 합니다."
  };

  /* ?today=YYYY-MM-DD pins the day used for defaults and reply dates (tests use it). */
  var qs = new URLSearchParams(location.search);
  var pinnedToday = C.validDate(qs.get("today")) ? qs.get("today") : "";
  function today() { return pinnedToday || C.todayISO(); }

  var state = C.emptyState();
  var activeId = null;
  var letterKind = "payroll";

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ---------- storage ---------- */

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }

  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    if (raw && typeof raw === "object") state = C.sanitizeState(raw);
    else state = C.emptyState();
    if (qs.get("lang") === "ko") state.lang = "ko";
    if (qs.get("sample") === "1" && !state.schemes.length) {
      var keepLang = state.lang;
      state = C.sampleState();
      state.lang = keepLang;
    }
    activeId = state.schemes.length ? state.schemes[0].id : null;
  }

  /* ---------- language ---------- */

  function applyLang() {
    document.documentElement.lang = state.lang === "ko" ? "ko" : "en";
    document.title = TITLES[state.lang] || TITLES.en;
    $$("[data-en]").forEach(function (el) {
      var val = state.lang === "ko" ? el.getAttribute("data-ko") : el.getAttribute("data-en");
      if (val !== null) el.textContent = val;
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
  }

  /* ---------- selects ---------- */

  function fillSelect(sel, items, value) {
    if (!sel) return;
    sel.innerHTML = "";
    items.forEach(function (it) {
      var o = document.createElement("option");
      o.value = it.value;
      o.textContent = it.label;
      sel.appendChild(o);
    });
    if (value !== undefined && value !== null) sel.value = value;
  }

  function renderSelects() {
    var ko = state.lang === "ko";
    var cur = activeScheme();
    var def = cur || C.newScheme("tmp");
    fillSelect($("#schemeCurrency"), C.CURRENCIES.map(function (c) {
      return { value: c.code, label: c.code + " (" + c.symbol + ")" };
    }), def.currency);
    fillSelect($("#schemeBasis"), [
      { value: "salary", label: L("Whole gross pay", "세전 급여 전액") },
      { value: "band", label: L("Pay band (lower and upper limit)", "급여 구간 (하한·상한)") },
      { value: "fixed", label: L("Fixed amount each pay period", "매 급여기간 고정 금액") }
    ], def.basis);
    fillSelect($("#schemeErMode"), [
      { value: "percent", label: L("A percentage of pay", "급여의 일정 비율") },
      { value: "match", label: L("A match of what you pay, up to a cap", "본인 부담금 매칭 (상한 있음)") },
      { value: "none", label: L("Nothing", "없음") }
    ], def.erMode);
    fillSelect($("#schemeFreq"), C.FREQS.map(function (f) {
      return { value: f.id, label: C.freqLabel(f.id, state.lang) };
    }), def.freq);
    fillSelect($("#schemeVestMode"), [
      { value: "immediate", label: L("Vested immediately", "즉시 귀속") },
      { value: "cliff", label: L("Cliff: all or nothing after some years", "절벽형: 일정 연수 후 전부") },
      { value: "graded", label: L("Graded: a share each year", "단계형: 해마다 일정 비율") }
    ], def.vestMode);
    void ko;
  }

  /* ---------- schemes ---------- */

  function activeScheme() {
    for (var i = 0; i < state.schemes.length; i++) if (state.schemes[i].id === activeId) return state.schemes[i];
    return state.schemes.length ? state.schemes[0] : null;
  }

  function schemeLabel(s, idx) {
    return s.name ? s.name : L("Scheme ", "제도 ") + (idx + 1);
  }

  function renderTabs() {
    var box = $("#schemeTabs");
    box.innerHTML = "";
    state.schemes.forEach(function (s, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "tab";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", s.id === activeId ? "true" : "false");
      b.setAttribute("data-id", s.id);
      b.textContent = schemeLabel(s, i);
      box.appendChild(b);
    });
  }

  function setVal(id, v) {
    var el = $(id);
    if (el) el.value = v === null || v === undefined ? "" : String(v);
  }
  function val(id) { var el = $(id); return el ? el.value.trim() : ""; }

  function renderSettings() {
    var s = activeScheme() || C.newScheme("tmp");
    if ($("#schemeBox")) $("#schemeBox").hidden = false;
    setVal("#schemeName", s.name);
    setVal("#schemeEmployer", s.employer);
    setVal("#schemeProvider", s.provider);
    setVal("#schemeCurrency", s.currency);
    setVal("#schemeBasis", s.basis);
    setVal("#schemeFreq", s.freq);
    setVal("#schemeStart", s.startDate);
    setVal("#schemeBandLower", s.bandLower);
    setVal("#schemeBandUpper", s.bandUpper);
    setVal("#schemeEmpRate", s.empRate);
    setVal("#schemeEmpFixed", s.empFixed);
    setVal("#schemeErMode", s.erMode);
    setVal("#schemeErRate", s.erRate);
    setVal("#schemeErMatchCap", s.erMatchCap);
    setVal("#schemeErMatchRate", s.erMatchRate);
    setVal("#schemeMinTotal", s.minTotal);
    setVal("#schemeReturn", s.returnPct);
    setVal("#schemeFeeTarget", s.feeTargetPct);
    setVal("#schemeInflation", s.inflationPct);
    setVal("#schemeAge", s.age);
    setVal("#schemeRetireAge", s.retireAge);
    setVal("#schemeMarginalTax", s.marginalTaxPct);
    setVal("#schemeVestMode", s.vestMode);
    setVal("#schemeVestCliff", s.vestCliffYears);
    setVal("#schemeVestGraded", s.vestGradedYears);
    setVal("#schemeServiceStart", s.serviceStart);
    renderRuleHint();
  }

  function renderRuleHint() {
    var s = activeScheme();
    var hint = $("#ruleHint");
    if (!hint) return;
    var txt;
    if (s) {
      txt = L("Rule in words: ", "글로 풀면: ") + C.ruleText(s, state.lang)
        + L(" The minimum total field is only the number you enter and is not legal advice.",
            " 합계 최소 부담금 칸은 직접 넣은 숫자일 뿐이며 법률 자문이 아닙니다.");
    } else {
      txt = L("No scheme yet. Add one, or load the sample member to see how the desk works.",
              "아직 제도가 없습니다. 제도를 추가하거나 표본 가입자를 불러와 데스크를 확인해 보세요.");
    }
    hint.textContent = txt;
  }

  function numField(id, fallback) {
    var n = C.num(val(id));
    return isNaN(n) ? fallback : n;
  }

  function readSettings() {
    var s = activeScheme();
    if (!s) {
      s = C.newScheme("s" + (state.schemes.length + 1));
      state.schemes.push(s);
      activeId = s.id;
    }
    s.name = val("#schemeName").slice(0, 60);
    s.employer = val("#schemeEmployer").slice(0, 60);
    s.provider = val("#schemeProvider").slice(0, 60);
    s.currency = val("#schemeCurrency") || s.currency;
    s.basis = val("#schemeBasis") || s.basis;
    s.freq = val("#schemeFreq") || s.freq;
    s.startDate = C.validDate(val("#schemeStart")) ? val("#schemeStart") : "";
    s.bandLower = numField("#schemeBandLower", s.bandLower);
    s.bandUpper = numField("#schemeBandUpper", s.bandUpper);
    if (s.bandUpper < s.bandLower) s.bandUpper = s.bandLower;
    s.empRate = numField("#schemeEmpRate", s.empRate);
    s.empFixed = numField("#schemeEmpFixed", s.empFixed);
    s.erMode = val("#schemeErMode") || s.erMode;
    s.erRate = numField("#schemeErRate", s.erRate);
    s.erMatchCap = numField("#schemeErMatchCap", s.erMatchCap);
    s.erMatchRate = numField("#schemeErMatchRate", s.erMatchRate);
    s.minTotal = numField("#schemeMinTotal", s.minTotal);
    s.returnPct = numField("#schemeReturn", s.returnPct);
    s.feeTargetPct = numField("#schemeFeeTarget", s.feeTargetPct);
    s.inflationPct = numField("#schemeInflation", s.inflationPct);
    s.age = numField("#schemeAge", s.age);
    s.retireAge = numField("#schemeRetireAge", s.retireAge);
    s.marginalTaxPct = numField("#schemeMarginalTax", s.marginalTaxPct);
    s.vestMode = val("#schemeVestMode") || s.vestMode;
    s.vestCliffYears = numField("#schemeVestCliff", s.vestCliffYears);
    s.vestGradedYears = numField("#schemeVestGraded", s.vestGradedYears);
    s.serviceStart = C.validDate(val("#schemeServiceStart")) ? val("#schemeServiceStart") : "";
    return s;
  }

  /* ---------- payslips and statements ---------- */

  function statusWord(st) {
    if (st === "short") return L("SHORT", "부족");
    if (st === "over") return L("OVER", "초과");
    if (st === "ok") return L("OK", "일치");
    if (st === "notshown") return L("NOT SHOWN", "표시 없음");
    if (st === "nodata") return L("NO DATA", "자료 없음");
    if (st === "nopayslips") return L("NO PAYSLIPS", "급여명세서 없음");
    return String(st).toUpperCase();
  }

  function signedMoney(v, cur) {
    if (v === null || v === undefined) return "-";
    return (v > 0 ? "+" : "") + C.fmtMoney(v, cur);
  }

  function diffSpan(v, st, cur) {
    if (v === null || v === undefined) return '<span class="dim">-</span>';
    var cls = st === "short" ? "short" : st === "over" ? "over" : "okv";
    return '<span class="' + cls + '">' + esc(signedMoney(v, cur)) + "</span>";
  }

  function renderPayslips() {
    var s = activeScheme();
    var body = $("#payRows");
    body.innerHTML = "";
    if (!s) {
      $("#payEmpty").hidden = false;
      return;
    }
    var list = s.payslips.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      var c = C.checkPayslip(s, p);
      var tr = document.createElement("tr");
      var issue = c.empStatus === "short" || c.empStatus === "over" || c.erStatus === "short" || c.erStatus === "over";
      var over = c.empStatus === "over" || c.erStatus === "over";
      if (issue) tr.className = over && c.empStatus !== "short" && c.erStatus !== "short" ? "is-over" : "is-short";
      var cells = [];
      cells.push('<td class="mono">' + esc(C.fmtDateShort(p.date)) + "</td>");
      cells.push('<td class="num opt">' + esc(C.fmtMoney(c.gross, s.currency)) + "</td>");
      cells.push('<td class="num opt">' + (c.pensionable === null ? '<span class="dim">-</span>' : esc(C.fmtMoney(c.pensionable, s.currency))) + "</td>");
      cells.push('<td class="num opt">' + esc(C.fmtMoney(c.empExpected, s.currency)) + "</td>");
      cells.push('<td class="num">' + (c.empActual === null ? '<span class="dim">-</span>' : esc(C.fmtMoney(c.empActual, s.currency))) + "</td>");
      cells.push('<td class="num">' + diffSpan(c.empDiff, c.empStatus, s.currency) + "</td>");
      cells.push('<td class="num opt">' + esc(C.fmtMoney(c.erExpected, s.currency)) + "</td>");
      cells.push('<td class="num opt">' + (c.erShown === null ? '<span class="dim">-</span>' : esc(C.fmtMoney(c.erShown, s.currency))) + "</td>");
      cells.push('<td class="num">' + diffSpan(c.erDiff, c.erStatus, s.currency) + "</td>");
      cells.push('<td><button type="button" class="del" data-del-pay="' + esc(p.id) + '" aria-label="' + esc(L("Remove", "삭제")) + '">×</button></td>');
      tr.innerHTML = cells.join("");
      body.appendChild(tr);
    }
    $("#payEmpty").hidden = list.length > 0;
  }

  function renderStatements() {
    var s = activeScheme();
    var body = $("#stmtRows");
    body.innerHTML = "";
    if (!s) {
      $("#stmtEmpty").hidden = false;
      return;
    }
    var sum = C.schemeSummary(s, today());
    var recs = sum.statements.slice().reverse();
    recs.forEach(function (r) {
      var tr = document.createElement("tr");
      if (r.status === "short") tr.className = "is-short";
      if (r.status === "over") tr.className = "is-over";
      var empCell = (r.empReceived === null ? '<span class="dim">-</span>' : esc(C.fmtMoney(r.empReceived, s.currency)))
        + ' <span class="dim">/ ' + esc(C.fmtMoney(r.empToFund, s.currency)) + "</span> "
        + diffSpan(r.empDiff, r.empStatus, s.currency);
      var erCell = (r.erReceived === null ? '<span class="dim">-</span>' : esc(C.fmtMoney(r.erReceived, s.currency)))
        + ' <span class="dim">/ ' + esc(C.fmtMoney(r.erToFund, s.currency)) + "</span> "
        + diffSpan(r.erDiff, r.erStatus, s.currency);
      tr.innerHTML =
        '<td><span class="mono">' + esc(C.fmtDateShort(r.from)) + " " + esc(L("to", "부터")) + " " + esc(C.fmtDateShort(r.to)) + "</span>"
        + (r.n ? ' <span class="dim">· ' + r.n + esc(state.lang === "ko" ? "장" : (r.n === 1 ? " payslip" : " payslips")) + "</span>" : "") + "</td>"
        + '<td class="num">' + empCell + "</td>"
        + '<td class="num">' + erCell + "</td>"
        + '<td><span class="bpill ' + esc(r.status) + '">' + esc(statusWord(r.status)) + "</span></td>"
        + '<td><button type="button" class="del" data-del-stmt="' + esc(r.id) + '" aria-label="' + esc(L("Remove", "삭제")) + '">×</button></td>';
      body.appendChild(tr);
    });
    $("#stmtEmpty").hidden = recs.length > 0;
  }

  function msg(id, text, kind) {
    var el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.className = "msg" + (kind ? " " + kind : "");
  }

  /* ---------- KPIs, side, projection ---------- */

  function renderKpis() {
    var pays = 0, stmts = 0;
    state.schemes.forEach(function (s) { pays += s.payslips.length; stmts += s.statements.length; });
    $("#kpiSchemes").textContent = String(state.schemes.length);
    $("#kpiPayslips").textContent = String(pays);
    $("#kpiStatements").textContent = String(stmts);
    var s = activeScheme();
    var cur = s ? s.currency : state.currency;
    var gap = s ? C.schemeSummary(s, today()).gapToday : 0;
    $("#kpiMissing").textContent = C.fmtMoney(gap, cur);
  }

  function renderSide() {
    var s = activeScheme();
    var big = $("#sideBig"), sub = $("#sideSub"), list = $("#sideChecks");
    list.innerHTML = "";
    if (!s) {
      big.textContent = "-";
      big.setAttribute("data-status", "none");
      sub.textContent = L("Load the sample member or add a scheme to begin.", "표본 가입자를 불러오거나 제도를 추가해 시작하세요.");
      return;
    }
    var cur = s.currency;
    var sum = C.schemeSummary(s, today());
    var proj = C.projection(s, sum);
    var gapFuture = C.gapGrowth(s, sum, proj);
    big.textContent = C.fmtMoney(sum.gapToday, cur);
    big.setAttribute("data-status", sum.gapToday > 0 ? "short" : "ok");
    function enPl(n, one, many) { return n + " " + (n === 1 ? one : many); }
    var stmtsEn = enPl(sum.statementCount, "statement", "statements");
    var paysEn = enPl(sum.payslipCount, "payslip", "payslips");
    sub.textContent = sum.gapToday > 0
      ? L("Missing across " + paysEn + " and " + stmtsEn + " for " + (s.name || "this scheme") + ".",
          (s.name || "이 제도") + "의 급여명세서 " + sum.payslipCount + "장, 명세서 " + sum.statementCount + "장에서 빠진 돈입니다.")
      : L("No difference found against the rules you entered for " + (s.name || "this scheme") + ".",
          (s.name || "이 제도") + "에서 입력한 규칙과 맞지 않는 차이를 찾지 못했습니다.");

    function li(text, cls) {
      var el = document.createElement("li");
      if (cls) el.className = cls;
      el.innerHTML = text;
      list.appendChild(el);
    }
    li(state.lang === "ko"
      ? "<b>" + sum.payslipCount + "</b>장 급여명세서, <b>" + sum.statementCount + "</b>장 연금 명세서 원장"
      : "<b>" + sum.payslipCount + "</b> " + (sum.payslipCount === 1 ? "payslip" : "payslips") + " and <b>" + sum.statementCount + "</b> " + (sum.statementCount === 1 ? "statement" : "statements") + " in the ledger");
    li(L("Employee deductions short: ", "근로자 공제 부족: ") + "<b>" + esc(C.fmtMoney(sum.totalEmpShort, cur)) + "</b>", sum.totalEmpShort > 0 ? "bad" : "good");
    li(L("Employer contributions short: ", "사용자 부담금 부족: ") + "<b>" + esc(C.fmtMoney(sum.totalErShort, cur)) + "</b>", sum.totalErShort > 0 ? "bad" : "good");
    li(L("Not received in the statement: ", "명세서에 안 들어온 금액: ") + "<b>" + esc(C.fmtMoney(sum.statementShort, cur)) + "</b>", sum.statementShort > 0 ? "bad" : "good");
    if (sum.gapToday > 0) {
      li(state.lang === "ko"
        ? "걸린 곳: 급여명세서 <b>" + sum.payslipIssues + "장</b>, 명세서 <b>" + sum.statementIssues + "장</b>"
        : "Concentrated in <b>" + sum.payslipIssues + " " + (sum.payslipIssues === 1 ? "payslip" : "payslips") + "</b> and <b>" + sum.statementIssues + " " + (sum.statementIssues === 1 ? "statement" : "statements") + "</b>", "warn");
      li(L("Grown at " + C.fmtPct(proj.netReturnPct, 2) + " a year to 68: ", "연 " + C.fmtPct(proj.netReturnPct, 2) + "로 68세까지 불리면: ") + "<b>" + esc(C.fmtMoney(gapFuture, cur)) + "</b>");
    }
    if (s.erMode === "match") {
      li(L("Unclaimed employer match: ", "받지 못한 사용자 매칭: ") + "<b>" + esc(C.fmtMoney(sum.unclaimedMatchYear, cur)) + L(" a year", " / 년") + "</b>", sum.unclaimedMatchYear > 0 ? "warn" : "good");
    }
    if (sum.minRule) {
      li(L("Minimum total ", "합계 최소 ") + C.fmtPct(sum.minRule.required, 2) + L(": the last payslip adds up to ", ": 최근 급여명세서 합계 ") + "<b>" + C.fmtPct(sum.minRule.actual, 2) + "</b>", sum.minRule.meets ? "good" : "warn");
    }
    if (sum.feePct !== null) {
      li(L("Fee ", "수수료 ") + "<b>" + C.fmtPct(sum.feePct, 2) + "</b>" + L(" of the closing balance (target ", " (기말 잔액 대비, 목표 ") + C.fmtPct(proj.feeTarget, 2) + ")", sum.feePct > proj.feeTarget ? "warn" : "good");
    }
    var v = sum.vesting;
    var vestTxt = v.mode === "immediate"
      ? L("Employer money is vested immediately. ", "사용자 부담금은 즉시 귀속됩니다. ")
      : L("Vesting: " + v.years + " completed years, " + C.fmtPct(v.pct, 2) + " vested. ", "귀속률: " + v.years + "년 완료, " + C.fmtPct(v.pct, 2) + " 귀속. ");
    li(vestTxt + L("You keep ", "지금 나가면 지키는 금액 ") + "<b>" + esc(C.fmtMoney(v.vestedAmount, cur)) + "</b>" + L(" of ", " / ") + esc(C.fmtMoney(v.employerTotal, cur)), v.unvestedAmount > 0 ? "warn" : "good");
    li(L("Projected pot at ", "은퇴(") + s.retireAge + L(": ", "세) 예상 적립액: ") + "<b>" + esc(C.fmtMoney(proj.projected, cur)) + "</b>" + L(" (", " (오늘 돈 ") + esc(C.fmtMoney(proj.real, cur)) + ")");
  }

  function renderProjection() {
    var s = activeScheme();
    var big = $("#projBig"), sub = $("#projSub"), list = $("#projLines");
    list.innerHTML = "";
    if (!s) {
      big.textContent = "-";
      sub.textContent = "";
      return;
    }
    var cur = s.currency;
    var sum = C.schemeSummary(s, today());
    var p = C.projection(s, sum);
    var g = C.gapGrowth(s, sum, p);
    big.textContent = C.fmtMoney(p.projected, cur);
    sub.textContent = L("Projected pot at " + s.retireAge + ", " + C.fmtMoney(p.real, cur) + " in today's money at " + C.fmtPct(p.inflationPct, 1) + " inflation. Arithmetic with the return and fee you entered.",
      s.retireAge + "세 예상 적립액, 물가 " + C.fmtPct(p.inflationPct, 1) + " 반영 시 오늘 돈으로 " + C.fmtMoney(p.real, cur) + ". 직접 넣은 수익률과 수수료로 계산한 산수입니다.");

    function row(label, value, total) {
      var li = document.createElement("li");
      if (total) li.className = "total";
      li.innerHTML = "<span>" + esc(label) + "</span><span>" + esc(value) + "</span>";
      list.appendChild(li);
    }
    row(L("Latest statement balance", "최근 명세서 잔액"), C.fmtMoney(p.balance, cur));
    row(L("Years to retirement", "은퇴까지 남은 기간"), p.years + L(" years", "년"));
    row(L("This month's contributions (employee + employer)", "이번 달 부담금 (근로자 + 사용자)"), C.fmtMoney(p.monthlyEmp, cur) + " + " + C.fmtMoney(p.monthlyEr, cur));
    row(L("Total paid in over the years shown", "표시 기간 전체 납입액"), C.fmtMoney(p.totalPaid, cur));
    row(L("Investment growth", "운용 수익"), C.fmtMoney(p.growth, cur));
    row(L("Net return after fee", "수수료 차감 후 순수익률"), C.fmtPct(p.netReturnPct, 2));
    row(L("Fee", "수수료"), C.fmtPct(p.feeActual, 2) + " / " + L("target ", "목표 ") + C.fmtPct(p.feeTarget, 2));
    row(L("Fee drag against target over the years shown", "표시 기간 목표 대비 수수료 부담"), (p.feeDrag > 0 ? "" : p.feeDrag < 0 ? L("saves ", "절약 ") : "") + C.fmtMoney(Math.abs(p.feeDrag), cur));
    row(L("1% more of pensionable pay each month", "매달 연금 대상 급여의 1% 더 넣기"), "+" + C.fmtMoney(p.extraMonthly, cur) + L(" a month", " / 월"));
    row(L("Pot gain from that 1%", "그 1%로 늘어나는 적립액"), "+" + C.fmtMoney(p.extraPot, cur));
    row(L("Your net cost a month after tax", "세후 실부담 (월)"), C.fmtMoney(p.netMonthlyCost, cur));
    row(L("Employer share of contributions", "부담금 중 사용자 몫"), C.fmtPct(p.employerSharePct, 1));
    if (g > 0) row(L("Missing today, grown to retirement", "지금 빠진 돈의 은퇴 시점 가치"), C.fmtMoney(g, cur), true);
  }

  /* ---------- letters ---------- */

  function currentLetter() {
    var s = activeScheme();
    var blank = s || C.newScheme("none");
    var sum = s ? C.schemeSummary(s, today()) : C.schemeSummary(blank, today());
    return C.buildLetter(letterKind, state, blank, sum, state.lang, { today: today() });
  }

  function renderLetters() {
    $("#letterText").textContent = currentLetter();
    [["#letterPayroll", "payroll"], ["#letterProvider", "provider"], ["#letterEscalation", "escalation"]].forEach(function (pair) {
      var el = $(pair[0]);
      if (el) el.setAttribute("aria-pressed", letterKind === pair[1] ? "true" : "false");
    });
    if ($("#profName")) $("#profName").value = state.profile.name;
    if ($("#profMember")) $("#profMember").value = state.profile.memberNo;
  }

  /* ---------- print sheet ---------- */

  function renderPrintSheet() {
    var lang = state.lang;
    var en = lang !== "ko";
    var t = today();
    var h = [];
    h.push('<div class="ps">');
    h.push("<h1>" + esc(en ? "Pension contribution audit" : "연금 부담금 감사표") + "</h1>");
    h.push('<p class="ps__meta">' + esc(en ? "Vested Interest" : "Vested Interest") + " · " + esc(C.fmtDate(t, lang))
      + " · " + esc(en ? "Member: " : "가입자: ") + esc(state.profile.name || "-")
      + " · " + esc(en ? "Member number: " : "가입자 번호: ") + esc(state.profile.memberNo || "-") + "</p>");
    if (!state.schemes.length) {
      h.push("<p>" + esc(en ? "No scheme in the ledger." : "원장에 제도가 없습니다.") + "</p>");
    }
    state.schemes.forEach(function (s) {
      var sum = C.schemeSummary(s, t);
      var p = C.projection(s, sum);
      var g = C.gapGrowth(s, sum, p);
      var cur = s.currency;
      h.push("<h2>" + esc(s.name || (en ? "Scheme" : "제도")) + "</h2>");
      h.push("<p>" + esc((en ? "Employer: " : "회사: ") + (s.employer || "-") + " · " + (en ? "Provider: " : "연금 기관: ") + (s.provider || "-") + " · " + (en ? "Currency: " : "통화: ") + cur) + "</p>");
      h.push("<p>" + esc(C.ruleText(s, lang)) + "</p>");
      h.push("<h3>" + esc(en ? "Payslips" : "급여명세서") + "</h3>");
      h.push("<table><thead><tr><th>" + esc(en ? "Pay date" : "급여일") + "</th><th class=\"r\">" + esc(en ? "Gross" : "세전") + "</th><th class=\"r\">" + esc(en ? "Pensionable" : "연금 대상") + "</th><th class=\"r\">" + esc(en ? "Employee due" : "근로자 기준") + "</th><th class=\"r\">" + esc(en ? "Deducted" : "공제") + "</th><th class=\"r\">" + esc(en ? "Diff" : "차이") + "</th><th class=\"r\">" + esc(en ? "Employer due" : "사용자 기준") + "</th><th class=\"r\">" + esc(en ? "Shown" : "표시") + "</th><th class=\"r\">" + esc(en ? "Diff" : "차이") + "</th></tr></thead><tbody>");
      sum.checks.forEach(function (c) {
        var badRow = c.empStatus === "short" || c.erStatus === "short" || c.empStatus === "over" || c.erStatus === "over";
        h.push('<tr' + (badRow ? ' class="sumrow"' : "") + "><td>" + esc(C.fmtDateShort(c.date)) + "</td>"
          + '<td class="r">' + esc(C.fmtMoney(c.gross, cur)) + "</td>"
          + '<td class="r">' + (c.pensionable === null ? "-" : esc(C.fmtMoney(c.pensionable, cur))) + "</td>"
          + '<td class="r">' + esc(C.fmtMoney(c.empExpected, cur)) + "</td>"
          + '<td class="r">' + (c.empActual === null ? "-" : esc(C.fmtMoney(c.empActual, cur))) + "</td>"
          + '<td class="r' + (c.empStatus === "short" || c.empStatus === "over" ? " bad" : "") + '">' + (c.empDiff === null ? "-" : esc(signedMoney(c.empDiff, cur))) + "</td>"
          + '<td class="r">' + esc(C.fmtMoney(c.erExpected, cur)) + "</td>"
          + '<td class="r">' + (c.erShown === null ? "-" : esc(C.fmtMoney(c.erShown, cur))) + "</td>"
          + '<td class="r' + (c.erStatus === "short" || c.erStatus === "over" ? " bad" : "") + '">' + (c.erDiff === null ? "-" : esc(signedMoney(c.erDiff, cur))) + "</td></tr>");
      });
      h.push("</tbody></table>");
      h.push("<h3>" + esc(en ? "Statements" : "연금 명세서") + "</h3>");
      if (!sum.statements.length) h.push("<p>" + esc(en ? "No statement yet." : "아직 명세서가 없습니다.") + "</p>");
      else {
        h.push("<table><thead><tr><th>" + esc(en ? "Period" : "기간") + "</th><th class=\"r\">" + esc(en ? "Employee received / due" : "근로자 입금 / 기준") + "</th><th class=\"r\">" + esc(en ? "Employer received / due" : "사용자 입금 / 기준") + "</th><th>" + esc(en ? "Verdict" : "판정") + "</th></tr></thead><tbody>");
        sum.statements.forEach(function (r) {
          h.push("<tr><td>" + esc(C.fmtDateShort(r.from) + (en ? " to " : " 부터 ") + C.fmtDateShort(r.to)) + " (" + r.n + ")</td>"
            + '<td class="r">' + (r.empReceived === null ? "-" : esc(C.fmtMoney(r.empReceived, cur))) + " / " + esc(C.fmtMoney(r.empToFund, cur)) + " (" + esc(r.empDiff === null ? "-" : signedMoney(r.empDiff, cur)) + ")</td>"
            + '<td class="r">' + (r.erReceived === null ? "-" : esc(C.fmtMoney(r.erReceived, cur))) + " / " + esc(C.fmtMoney(r.erToFund, cur)) + " (" + esc(r.erDiff === null ? "-" : signedMoney(r.erDiff, cur)) + ")</td>"
            + "<td>" + esc(statusWord(r.status)) + "</td></tr>");
        });
        h.push("</tbody></table>");
      }
      h.push("<h3>" + esc(en ? "Summary" : "요약") + "</h3>");
      h.push("<table><tbody>"
        + "<tr><th>" + esc(en ? "Missing today" : "지금 빠진 돈") + '</th><td class="r bad">' + esc(C.fmtMoney(sum.gapToday, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Employee deductions short" : "근로자 공제 부족") + '</th><td class="r">' + esc(C.fmtMoney(sum.totalEmpShort, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Employer contributions short" : "사용자 부담금 부족") + '</th><td class="r">' + esc(C.fmtMoney(sum.totalErShort, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Not received in the statement" : "명세서 미입금") + '</th><td class="r">' + esc(C.fmtMoney(sum.statementShort, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Missing today grown to retirement" : "은퇴 시점까지 불린 빠진 돈") + '</th><td class="r">' + esc(C.fmtMoney(g, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Projected pot at " : "예상 적립액 (") + s.retireAge + (en ? "" : "세") + '</th><td class="r">' + esc(C.fmtMoney(p.projected, cur)) + " (" + esc(C.fmtMoney(p.real, cur)) + ")</td></tr>"
        + "<tr><th>" + esc(en ? "Fee / target" : "수수료 / 목표") + '</th><td class="r">' + (sum.feePct === null ? "-" : esc(C.fmtPct(sum.feePct, 2))) + " / " + esc(C.fmtPct(p.feeTarget, 2)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Fee drag" : "수수료 부담") + '</th><td class="r">' + esc(C.fmtMoney(p.feeDrag, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Unclaimed employer match a year" : "받지 못한 사용자 매칭 (연)") + '</th><td class="r">' + esc(C.fmtMoney(sum.unclaimedMatchYear, cur)) + "</td></tr>"
        + "<tr><th>" + esc(en ? "Vested employer money" : "귀속된 사용자 부담금") + '</th><td class="r">' + esc(C.fmtMoney(sum.vesting.vestedAmount, cur)) + " / " + esc(C.fmtMoney(sum.vesting.employerTotal, cur)) + " (" + esc(C.fmtPct(sum.vesting.pct, 2)) + ")</td></tr>"
        + "</tbody></table>");
    });
    h.push('<p class="ps__note">' + esc(en
      ? "Numbers are the ones entered from payslips, statements and scheme rules. This sheet is arithmetic, not financial, tax or legal advice. Check every figure against your own papers before sending a letter."
      : "숫자는 급여명세서, 연금 명세서, 제도 규칙에서 직접 넣은 값입니다. 이 표는 산수이며 금융·세무·법률 자문이 아닙니다. 편지를 보내기 전에 본인 서류와 모든 숫자를 확인하세요.") + "</p>");
    h.push('<p class="ps__foot">' + esc(en ? "Vested Interest · free in the browser · nothing uploaded" : "Vested Interest · 브라우저에서 무료 · 업로드 없음") + "</p>");
    h.push("</div>");
    $("#printSheet").innerHTML = h.join("");
  }

  /* ---------- render all ---------- */

  function renderAll() {
    applyLang();
    renderSelects();
    renderTabs();
    renderSettings();
    renderPayslips();
    renderStatements();
    renderKpis();
    renderSide();
    renderProjection();
    renderLetters();
    renderPrintSheet();
  }

  /* ---------- files ---------- */

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    } catch (e) { /* download blocked */ }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function slug(s) {
    var t = String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return t || "scheme";
  }

  /* ---------- actions ---------- */

  function loadSample() {
    var keepLang = state.lang;
    state = C.sampleState();
    state.lang = keepLang;
    activeId = state.schemes[0].id;
    save();
    renderAll();
    msg("#payMsg", L("Sample member loaded: two schemes, 13 payslips, 2 statements.", "표본 가입자를 불러왔습니다: 제도 2개, 급여명세서 13장, 명세서 2장."), "ok");
  }

  function addScheme() {
    var s = C.newScheme("s" + (state.schemes.length + 1));
    var n = state.schemes.length + 1;
    while (state.schemes.some(function (x) { return x.id === s.id; })) { n += 1; s.id = "s" + n; }
    s.currency = state.currency;
    state.schemes.push(s);
    activeId = s.id;
    save();
    renderAll();
    msg("#payMsg", L("New scheme added. Fill in the rules and save.", "새 제도를 추가했습니다. 규칙을 적고 저장하세요."), "ok");
  }

  function saveSchemeNow() {
    var had = !!activeScheme();
    var s = readSettings();
    if (!had) {
      state.schemes.push(s);
      activeId = s.id;
    }
    state = C.sanitizeState(state);
    activeId = s.id;
    save();
    renderAll();
    msg("#payMsg", L("Scheme rules saved.", "제도 규칙을 저장했습니다."), "ok");
  }

  function deleteScheme() {
    var s = activeScheme();
    if (!s) return;
    state.schemes = state.schemes.filter(function (x) { return x.id !== s.id; });
    activeId = state.schemes.length ? state.schemes[0].id : null;
    save();
    renderAll();
  }

  function addPayslip() {
    var s = activeScheme();
    if (!s) { msg("#payMsg", L("Add a scheme first.", "먼저 제도를 추가하세요."), "err"); return; }
    var date = val("#payDate");
    if (!C.validDate(date)) { msg("#payMsg", L("Enter a real pay date first.", "먼저 실제 급여일을 넣으세요."), "err"); return; }
    var gross = C.num(val("#payGross"));
    if (isNaN(gross) || gross <= 0) { msg("#payMsg", L("Gross pay must be a number above zero.", "세전 급여는 0보다 큰 숫자여야 합니다."), "err"); return; }
    var emp = C.num(val("#payEmp"));
    if (isNaN(emp) || emp < 0) { msg("#payMsg", L("Employee deduction must be a number (0 or more).", "근로자 공제액은 0 이상의 숫자여야 합니다."), "err"); return; }
    var erRaw = val("#payEr");
    var er = null;
    if (erRaw !== "") {
      var e = C.num(erRaw);
      if (isNaN(e) || e < 0) { msg("#payMsg", L("Employer contribution must be a number, or left blank.", "사용자 부담금은 숫자이거나 비워 두어야 합니다."), "err"); return; }
      er = e;
    }
    if (s.payslips.some(function (p) { return p.date === date; })) {
      msg("#payMsg", L("A payslip for this date is already in the ledger.", "이 날짜의 급여명세서는 이미 원장에 있습니다."), "err");
      return;
    }
    var id = "p" + date;
    if (s.payslips.some(function (p) { return p.id === id; })) id = id + "x";
    s.payslips.push({ id: id, date: date, gross: C.round2(gross), emp: C.round2(emp), er: er === null ? null : C.round2(er), note: val("#payNote").slice(0, 160) });
    s.payslips.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    save();
    renderAll();
    setVal("#payGross", ""); setVal("#payEmp", ""); setVal("#payEr", ""); setVal("#payNote", "");
    msg("#payMsg", L("Added to the ledger.", "원장에 추가했습니다."), "ok");
  }

  function deletePayslip(id) {
    var s = activeScheme();
    if (!s) return;
    s.payslips = s.payslips.filter(function (p) { return p.id !== id; });
    save();
    renderAll();
  }

  function addStatement() {
    var s = activeScheme();
    if (!s) { msg("#stmtMsg", L("Add a scheme first.", "먼저 제도를 추가하세요."), "err"); return; }
    var from = val("#stmtFrom"), to = val("#stmtTo");
    if (!C.validDate(from) || !C.validDate(to)) { msg("#stmtMsg", L("Enter a real start and end date.", "실제 시작일과 종료일을 넣으세요."), "err"); return; }
    if (from > to) { msg("#stmtMsg", L("The start date must be on or before the end date.", "시작일은 종료일과 같거나 앞서야 합니다."), "err"); return; }
    var empRaw = val("#stmtEmp"), erRaw = val("#stmtEr");
    var emp = empRaw === "" ? null : C.num(empRaw);
    var er = erRaw === "" ? null : C.num(erRaw);
    if ((empRaw !== "" && (isNaN(emp) || emp < 0)) || (erRaw !== "" && (isNaN(er) || er < 0))) {
      msg("#stmtMsg", L("Amounts received must be numbers (0 or more), or left blank.", "입금액은 0 이상의 숫자이거나 비워 두어야 합니다."), "err");
      return;
    }
    if (emp === null && er === null) { msg("#stmtMsg", L("Enter at least the employee or the employer amount received.", "근로자 또는 사용자 입금액 중 하나는 넣으세요."), "err"); return; }
    var balRaw = val("#stmtBalance"), feeRaw = val("#stmtFees");
    var bal = balRaw === "" ? null : C.num(balRaw);
    var fee = feeRaw === "" ? null : C.num(feeRaw);
    if ((balRaw !== "" && (isNaN(bal) || bal < 0)) || (feeRaw !== "" && (isNaN(fee) || fee < 0))) {
      msg("#stmtMsg", L("Balance and fees must be numbers (0 or more), or left blank.", "잔액과 수수료는 0 이상의 숫자이거나 비워 두어야 합니다."), "err");
      return;
    }
    if (s.statements.some(function (t) { return t.from === from && t.to === to; })) {
      msg("#stmtMsg", L("A statement for this period is already in the ledger.", "이 기간의 명세서는 이미 원장에 있습니다."), "err");
      return;
    }
    var id = "t" + from;
    if (s.statements.some(function (t) { return t.id === id; })) id = id + "x";
    s.statements.push({ id: id, from: from, to: to, empReceived: emp === null ? null : C.round2(emp), erReceived: er === null ? null : C.round2(er), closingBalance: bal === null ? null : C.round2(bal), fees: fee === null ? null : C.round2(fee), note: val("#stmtNote").slice(0, 160) });
    s.statements.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
    save();
    renderAll();
    setVal("#stmtEmp", ""); setVal("#stmtEr", ""); setVal("#stmtBalance", ""); setVal("#stmtFees", ""); setVal("#stmtNote", "");
    msg("#stmtMsg", L("Statement added and compared with the payslips in its period.", "명세서를 추가하고 기간 안의 급여명세서와 대조했습니다."), "ok");
  }

  function deleteStatement(id) {
    var s = activeScheme();
    if (!s) return;
    s.statements = s.statements.filter(function (t) { return t.id !== id; });
    save();
    renderAll();
  }

  function downloadIcs() {
    var ics = C.buildIcsAll(state, today(), state.lang);
    if (!ics) { msg("#payMsg", L("Add a payslip first to get payday reminders.", "급여일 알림을 받으려면 먼저 급여명세서를 넣으세요."), "err"); return; }
    download("vested-reminders.ics", ics, "text/calendar;charset=utf-8");
  }

  function downloadCsv() {
    var s = activeScheme();
    if (!s || !s.payslips.length) { msg("#payMsg", L("Add a payslip first to export CSV.", "CSV를 내보내려면 먼저 급여명세서를 넣으세요."), "err"); return; }
    download("vested-" + slug(s.name) + "-payslips.csv", C.csvPayslips(s), "text/csv;charset=utf-8");
  }

  function downloadBackup() {
    download("vested-backup-" + today().replace(/-/g, "") + ".json", JSON.stringify(state, null, 2), "application/json");
  }

  function restoreBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { msg("#payMsg", L("That file could not be read.", "파일을 읽지 못했습니다."), "err"); };
    reader.onload = function () {
      var r = C.importState(String(reader.result || ""));
      if (!r.ok) { msg("#payMsg", L("That file is not a Vested Interest backup.", "Vested Interest 백업 파일이 아닙니다."), "err"); return; }
      state = r.state;
      activeId = state.schemes.length ? state.schemes[0].id : null;
      save();
      renderAll();
      msg("#payMsg", L("Backup restored: " + state.schemes.length + " schemes.", "백업을 복원했습니다: 제도 " + state.schemes.length + "개."), "ok");
    };
    reader.readAsText(file);
  }

  function clearAll() {
    var keepLang = state.lang;
    state = C.emptyState();
    state.lang = keepLang;
    activeId = null;
    save();
    renderAll();
    msg("#payMsg", L("Everything cleared from this device.", "이 기기의 내용을 모두 지웠습니다."), "ok");
  }

  function setLetterKind(kind) {
    letterKind = kind;
    renderLetters();
  }

  /* ---------- bind ---------- */

  function bind() {
    $("#sampleBtn").addEventListener("click", loadSample);
    $("#addSchemeBtn").addEventListener("click", addScheme);
    $("#saveScheme").addEventListener("click", saveSchemeNow);
    $("#deleteScheme").addEventListener("click", deleteScheme);
    $("#addPayslip").addEventListener("click", addPayslip);
    $("#addStatement").addEventListener("click", addStatement);
    $("#icsBtn").addEventListener("click", downloadIcs);
    $("#csvBtn").addEventListener("click", downloadCsv);
    $("#backupBtn").addEventListener("click", downloadBackup);
    $("#restoreInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      restoreBackup(f);
      e.target.value = "";
    });
    $("#printBtn").addEventListener("click", function () { renderPrintSheet(); window.print(); });
    $("#clearAll").addEventListener("click", clearAll);

    $("#schemeTabs").addEventListener("click", function (e) {
      var b = e.target.closest(".tab");
      if (!b) return;
      activeId = b.getAttribute("data-id");
      save();
      renderAll();
    });

    $("#payRows").addEventListener("click", function (e) {
      var b = e.target.closest("[data-del-pay]");
      if (b) deletePayslip(b.getAttribute("data-del-pay"));
    });
    $("#stmtRows").addEventListener("click", function (e) {
      var b = e.target.closest("[data-del-stmt]");
      if (b) deleteStatement(b.getAttribute("data-del-stmt"));
    });

    $("#letterPayroll").addEventListener("click", function () { setLetterKind("payroll"); });
    $("#letterProvider").addEventListener("click", function () { setLetterKind("provider"); });
    $("#letterEscalation").addEventListener("click", function () { setLetterKind("escalation"); });

    $("#copyLetterBtn").addEventListener("click", function () {
      copyText(currentLetter()).then(function (ok) {
        msg("#letterMsg", ok ? L("Letter copied.", "편지를 복사했습니다.") : L("Copy failed. Select the text instead.", "복사하지 못했습니다. 글자를 직접 선택하세요."), ok ? "ok" : "err");
      });
    });
    $("#dlLetterBtn").addEventListener("click", function () {
      var name = "vested-" + letterKind + "-letter-" + today() + ".txt";
      download(name, currentLetter(), "text/plain;charset=utf-8");
    });
    $("#copySummaryBtn").addEventListener("click", function () {
      var s = activeScheme();
      if (!s) { msg("#letterMsg", L("Add a scheme first.", "먼저 제도를 추가하세요."), "err"); return; }
      var text = C.summaryLines(state, s, C.schemeSummary(s, today()), state.lang);
      copyText(text).then(function (ok) {
        msg("#letterMsg", ok ? L("Summary copied.", "요약을 복사했습니다.") : L("Copy failed.", "복사하지 못했습니다."), ok ? "ok" : "err");
      });
    });

    function onProfile() {
      state.profile.name = ($("#profName").value || "").trim().slice(0, 80);
      state.profile.memberNo = ($("#profMember").value || "").trim().slice(0, 40);
      save();
      $("#letterText").textContent = currentLetter();
      renderPrintSheet();
    }
    $("#profName").addEventListener("input", onProfile);
    $("#profMember").addEventListener("input", onProfile);

    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.lang = b.getAttribute("data-lang") === "ko" ? "ko" : "en";
        save();
        renderAll();
      });
    });

    ["schemeBasis", "schemeErMode", "schemeCurrency", "schemeFreq", "schemeVestMode"].forEach(function (id) {
      var el = $("#" + id);
      if (el) el.addEventListener("change", function () { /* saved with the button */ });
    });
  }

  function boot() {
    load();
    bind();
    renderAll();
    if ("serviceWorker" in navigator) {
      try {
        navigator.serviceWorker.register("./sw.js").catch(function () { /* offline is optional */ });
      } catch (e) { /* ignore */ }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
