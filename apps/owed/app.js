/* ------------------------------------------------------------------
   Owed: page controller. Reads and writes localStorage only; no
   network request is ever made. The rule engine lives in core.js.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.OwedCore;
  var KEY = "owed.v1";
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };

  function todayISO() { return C.todayISO(); }

  function blankState() {
    return {
      lang: "en",
      currency: "USD",
      payType: "hourly",
      rate: 18,
      salary: 52000,
      salaryPeriod: "annual",
      weeklyHours: 40,
      bonusYear: 0,
      threshold: 40,
      multiplier: 1.5,
      lookbackMonths: 24,
      rows: [],
      details: { name: "", employer: "", role: "", payroll: "", ref: "" },
      letterKind: "query",
      letterEdits: {},
      evidence: []
    };
  }

  function blankRow(startHours) {
    return { week: "", worked: startHours, paidNormal: startHours, paidOT: 0, note: "" };
  }

  var state = blankState();

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function money(n, opts) { return C.fmtMoney(n, state.currency, opts); }
  function hours(n) { return C.fmtHours(n, state.lang); }
  function longDate(iso) { return C.fmtDate(iso, state.lang); }

  function save() {
    try {
      var copy = JSON.parse(JSON.stringify(state));
      localStorage.setItem(KEY, JSON.stringify(copy));
    } catch (e) { /* private mode or quota: the desk still works for this visit */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return;
      var base = blankState();
      Object.keys(base).forEach(function (k) {
        if (saved[k] === undefined || saved[k] === null) return;
        if (k === "details" && typeof saved.details === "object") {
          Object.keys(base.details).forEach(function (d) {
            if (typeof saved.details[d] === "string") base.details[d] = saved.details[d];
          });
        } else if (k === "rows" && Array.isArray(saved.rows)) {
          base.rows = saved.rows.map(function (r) {
            return {
              week: typeof r.week === "string" ? r.week : "",
              worked: r.worked === undefined || r.worked === null ? "" : r.worked,
              paidNormal: r.paidNormal === undefined || r.paidNormal === null ? "" : r.paidNormal,
              paidOT: r.paidOT === undefined || r.paidOT === null ? "" : r.paidOT,
              note: typeof r.note === "string" ? r.note : ""
            };
          });
        } else if (k === "evidence" && Array.isArray(saved.evidence)) {
          base.evidence = saved.evidence.filter(function (x) { return typeof x === "number"; });
        } else if (k === "letterEdits" && typeof saved.letterEdits === "object" && saved.letterEdits) {
          base.letterEdits = saved.letterEdits;
        } else {
          base[k] = saved[k];
        }
      });
      if (base.lang !== "ko") base.lang = "en";
      if (!base.rows) base.rows = [];
      state = base;
    } catch (e) { /* ignore a corrupt draft */ }
  }

  function applyLang() {
    document.documentElement.lang = state.lang;
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute(state.lang === "ko" ? "data-ko" : "data-en");
      if (v !== null) el.textContent = v;
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
  }

  function readForm() {
    state.currency = $("#currency").value;
    state.payType = $("#payType").value === "salary" ? "salary" : "hourly";
    state.rate = $("#rate").value;
    state.salary = $("#salary").value;
    state.salaryPeriod = $("#salaryPeriod").value === "monthly" ? "monthly" : "annual";
    state.weeklyHours = $("#weeklyHours").value;
    state.bonusYear = $("#bonusYear").value;
    state.threshold = $("#threshold").value;
    state.multiplier = $("#multiplier").value;
    state.lookbackMonths = $("#lookbackMonths").value;
    state.details = {
      name: $("#dName").value,
      employer: $("#dEmployer").value,
      role: $("#dRole").value,
      payroll: $("#dPayroll").value,
      ref: $("#dRef").value
    };
  }

  function writeForm() {
    $("#currency").value = state.currency;
    $("#payType").value = state.payType;
    $("#rate").value = state.rate;
    $("#salary").value = state.salary;
    $("#salaryPeriod").value = state.salaryPeriod;
    $("#weeklyHours").value = state.weeklyHours;
    $("#bonusYear").value = state.bonusYear;
    $("#threshold").value = state.threshold;
    $("#multiplier").value = state.multiplier;
    $("#lookbackMonths").value = state.lookbackMonths;
    $("#dName").value = state.details.name || "";
    $("#dEmployer").value = state.details.employer || "";
    $("#dRole").value = state.details.role || "";
    $("#dPayroll").value = state.details.payroll || "";
    $("#dRef").value = state.details.ref || "";
    updatePayFields();
    updateTabs();
  }

  function updatePayFields() {
    var salary = $("#payType").value === "salary";
    $("#rateField").hidden = salary;
    $("#salaryField").hidden = !salary;
  }

  function updateTabs() {
    $$(".tab").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-letter") === state.letterKind ? "true" : "false");
    });
  }

  /* ---------- the week rows editor ---------- */

  function renderRows() {
    var host = $("#rows");
    host.innerHTML = "";
    state.rows.forEach(function (row, i) {
      var wrap = document.createElement("div");
      wrap.className = "rowWeek";
      wrap.innerHTML =
        '<input class="wkDate" type="date" aria-label="' + esc(L("Week beginning", "주 시작일")) + '" />' +
        '<input class="wkWorked" type="text" inputmode="decimal" aria-label="' + esc(L("Hours worked", "근무 시간")) + '" />' +
        '<input class="wkNormal" type="text" inputmode="decimal" aria-label="' + esc(L("Hours paid at normal rate", "통상 시급 지급 시간")) + '" />' +
        '<input class="wkOT" type="text" inputmode="decimal" aria-label="' + esc(L("Hours paid at overtime rate", "연장 시급 지급 시간")) + '" />' +
        '<input class="wkNote" type="text" aria-label="' + esc(L("Note", "메모")) + '" />' +
        '<span class="wkDiff" aria-hidden="true"></span>' +
        '<button type="button" class="rowDel" aria-label="' + esc(L("Remove week", "주 삭제")) + '">×</button>';
      $(".wkDate", wrap).value = row.week || "";
      $(".wkWorked", wrap).value = row.worked;
      $(".wkNormal", wrap).value = row.paidNormal;
      $(".wkOT", wrap).value = row.paidOT;
      $(".wkNote", wrap).value = row.note || "";

      ["week", "worked", "paidNormal", "paidOT", "note"].forEach(function (field) {
        var sel = field === "week" ? ".wkDate" : field === "worked" ? ".wkWorked" : field === "paidNormal" ? ".wkNormal" : field === "paidOT" ? ".wkOT" : ".wkNote";
        $(sel, wrap).addEventListener("input", function () {
          state.rows[i][field] = this.value;
          save();
          render();
        });
      });
      $(".rowDel", wrap).addEventListener("click", function () {
        state.rows.splice(i, 1);
        save();
        renderRows();
        render();
      });
      host.appendChild(wrap);
    });
    $("#rowsEmpty").hidden = state.rows.length > 0;
  }

  /* ---------- examples ---------- */

  function loadExample(id) {
    var ex = C.examples(state.lang, todayISO()).filter(function (e) { return e.id === id; })[0];
    if (!ex) return;
    var inp = ex.input;
    state.currency = inp.currency;
    state.payType = inp.payType;
    state.rate = inp.rate !== undefined ? inp.rate : state.rate;
    state.salary = inp.salary !== undefined ? inp.salary : state.salary;
    state.salaryPeriod = inp.salaryPeriod || "annual";
    state.weeklyHours = inp.weeklyHours;
    state.bonusYear = inp.bonusYear || 0;
    state.threshold = inp.threshold;
    state.multiplier = inp.multiplier;
    state.lookbackMonths = inp.lookbackMonths;
    state.rows = inp.rows.map(function (r) { return { week: r.week, worked: r.worked, paidNormal: r.paidNormal, paidOT: r.paidOT, note: r.note || "" }; });
    state.details = {
      name: state.details.name, employer: "", role: "", payroll: "", ref: ""
    };
    state.letterEdits = {};
    writeForm();
    renderRows();
    save();
    render();
  }

  /* ---------- render ---------- */

  function inputFor() {
    return {
      lang: state.lang,
      currency: state.currency,
      payType: state.payType,
      rate: C.num(state.rate),
      salary: C.num(state.salary),
      salaryPeriod: state.salaryPeriod,
      weeklyHours: C.num(state.weeklyHours),
      bonusYear: C.num(state.bonusYear),
      threshold: C.num(state.threshold),
      multiplier: C.num(state.multiplier),
      lookbackMonths: C.num(state.lookbackMonths),
      today: todayISO(),
      rows: state.rows.map(function (r) { return { week: r.week, worked: r.worked, paidNormal: r.paidNormal, paidOT: r.paidOT, note: r.note }; })
    };
  }

  var TIER_LABEL = {
    settled: { en: "Settled", ko: "맞음" },
    rounding: { en: "Rounding", ko: "반올림 수준" },
    small: { en: "A small leak", ko: "작은 새는 돈" },
    owed: { en: "Unpaid overtime", ko: "미지급 연장수당" },
    large: { en: "A second wage", ko: "두 번째 월급만큼" }
  };

  function tierText(id) {
    var t = TIER_LABEL[id] || TIER_LABEL.settled;
    return state.lang === "ko" ? t.ko : t.en;
  }

  function verdictHeadline(res) {
    if (res.verdict === "over") return money(res.totals.over);
    return money(res.totals.shortfall);
  }

  function render() {
    var res = C.assess(inputFor());
    window.__OWED_RES__ = res;
    renderVerdict(res);
    renderLedger(res);
    renderPack(res);
    renderLetter(res);
  }

  function renderVerdict(res) {
    var empty = res.verdict === "empty";
    $("#verdictEmpty").hidden = !empty;
    $("#verdictBody").hidden = empty;
    if (empty) return;

    var tier = $("#verdictTier");
    tier.textContent = tierText(res.tier);
    tier.setAttribute("data-tier", res.verdict === "over" ? "settled" : res.tier);
    $("#verdictNumber").textContent = verdictHeadline(res);
    $("#verdictNumber").style.color = res.verdict === "owed" ? "var(--accent)" : "";

    var sub;
    if (res.verdict === "owed") {
      sub = L(
        "over " + res.weeks + (res.weeks === 1 ? " week" : " weeks") + " · " + hours(res.totals.extra) + " overtime · " + C.fmtPct(res.share) + " of what the terms pay",
        res.weeks + "주 · 연장 " + hours(res.totals.extra) + " · 조건상 지급액의 " + C.fmtPct(res.share)
      );
    } else if (res.verdict === "over") {
      sub = L("the payslip paid more than the terms ask over " + res.weeks + (res.weeks === 1 ? " week" : " weeks"),
        "급여명세서가 조건상 금액보다 " + res.weeks + "주 동안 더 지급했습니다");
    } else {
      sub = L("the payslip matches the terms over " + res.weeks + (res.weeks === 1 ? " week" : " weeks"),
        res.weeks + "주 동안 급여명세서가 조건과 일치합니다");
    }
    $("#verdictSub").textContent = sub;

    var say;
    if (res.verdict === "owed") {
      say = L(
        "That is " + money(res.avgShortfall) + " a week, or " + money(res.annualisedShortfall) + " a year at this pace. The payslip paid " + money(res.effectiveRate, { decimals: 2 }) + " an hour for the hours worked; the terms pay " + money(res.expectedRate, { decimals: 2 }) + ".",
        "일주일에 " + money(res.avgShortfall) + ", 이 속도면 1년에 " + money(res.annualisedShortfall) + "입니다. 일한 시간으로 나누면 급여명세서는 시간당 " + money(res.effectiveRate, { decimals: 2 }) + ", 조건은 " + money(res.expectedRate, { decimals: 2 }) + "입니다."
      );
      if (res.cutoff && res.totals.excludedShortfall > 0) {
        say += " " + L(
          "Of the total, " + money(res.totals.inWindowShortfall) + " falls inside the " + res.lookbackMonths + "-month window (cutoff " + longDate(res.cutoff) + "); " + money(res.totals.excludedShortfall) + " is older.",
          "합계 중 " + money(res.totals.inWindowShortfall) + "만 " + res.lookbackMonths + "개월 기간(" + longDate(res.cutoff) + " 이후) 안이고, " + money(res.totals.excludedShortfall) + "은 그보다 오래됐습니다."
        );
      }
    } else if (res.verdict === "over") {
      say = L("Do not raise this as a claim. Tell payroll, keep the record and do not spend it until they confirm.",
        "이 금액을 청구로 제기하지 마세요. 급여팀에 알리고 기록을 남긴 뒤, 확인을 받기 전에는 쓰지 마세요.");
    } else {
      say = L("Every week matches the terms you entered: " + money(res.totals.expected) + " expected and " + money(res.totals.paid) + " paid. Keep the ledger as your record.",
        "모든 주가 입력한 조건과 맞습니다. 조건상 " + money(res.totals.expected) + ", 지급 " + money(res.totals.paid) + "입니다. 장부를 기록으로 남기세요.");
    }
    $("#verdictSay").textContent = say;

    var kpi = $("#kpiRow");
    kpi.innerHTML =
      "<div><b>" + esc(money(res.effectiveRate, { decimals: 2 })) + "</b><span>" + esc(L("paid an hour", "실제 받은 시급")) + "</span></div>" +
      "<div><b>" + esc(money(res.expectedRate, { decimals: 2 })) + "</b><span>" + esc(L("terms pay an hour", "조건상 시급")) + "</span></div>" +
      "<div><b>" + esc(money(res.annualisedShortfall)) + "</b><span>" + esc(L("a year at this pace", "이 속도면 1년")) + "</span></div>";

    var kv = $("#verdictKv");
    var rows = [
      [L("Regular rate", "통상 시급"), money(res.rate, { decimals: res.rate % 1 ? 2 : 0 }) + L("/h", "/시간")],
      [L("Overtime after", "연장 기준"), hours(res.threshold)],
      [L("Multiplier", "배율"), "×" + res.multiplier],
      [L("Hours worked", "근무 시간"), hours(res.totals.worked)],
      [L("Overtime hours", "연장 시간"), hours(res.totals.extra)],
      [L("Pay under the terms", "조건상 지급액"), money(res.totals.expected)],
      [L("Payslip paid", "급여명세서 지급액"), money(res.totals.paid)],
      [L("Difference", "차액"), money(res.totals.shortfall)]
    ];
    kv.innerHTML = rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd><b>" + esc(r[1]) + "</b></dd>";
    }).join("");

    var reasons = [];
    if (res.payType === "salary" || state.payType === "salary") {
      reasons.push(L(
        "Regular rate: your salary runs across " + hours(res.threshold === 40 ? state.weeklyHours : state.weeklyHours) + " a week for 52 weeks, which is " + money(res.rate, { decimals: 2 }) + " an hour.",
        "통상 시급: 급여를 주 " + hours(C.num(state.weeklyHours) || 40) + " × 52주로 나눈 금액이 " + money(res.rate, { decimals: 2 }) + "입니다."
      ));
    } else {
      reasons.push(L("Regular rate: " + money(res.rate, { decimals: 2 }) + " an hour from your contract or payslip.",
        "통상 시급: 계약서나 급여명세서의 시간당 " + money(res.rate, { decimals: 2 }) + "입니다."));
    }
    reasons.push(L("Overtime: " + hours(res.avgExtra) + " a week beyond " + hours(res.threshold) + ", paid at " + res.multiplier + " times the regular rate.",
      "연장: 주 " + hours(res.threshold) + "를 넘는 " + hours(res.avgExtra) + "에 통상 시급의 " + res.multiplier + "배를 적용합니다."));
    reasons.push(L("The payslip paid " + hours(res.totals.paidNormal) + " at the normal rate and " + hours(res.totals.paidOT) + " at the overtime rate, against " + hours(res.totals.worked) + " worked.",
      "급여명세서는 통상 시급 " + hours(res.totals.paidNormal) + ", 연장 시급 " + hours(res.totals.paidOT) + "를 지급했습니다. 실제 근무는 " + hours(res.totals.worked) + "입니다."));
    if (res.verdict === "owed") {
      reasons.push(L("Difference: " + money(res.totals.shortfall) + " over " + res.weeks + (res.weeks === 1 ? " week" : " weeks") + ". The annualised figure assumes the same pattern for 52 weeks.",
        "차액: " + res.weeks + "주 동안 " + money(res.totals.shortfall) + "입니다. 연간 환산은 같은 패턴이 52주 이어진다고 가정한 값입니다."));
    }
    if (res.verdict === "settled") {
      reasons.push(L("Owed is not a checker of local law. It applies the threshold and multiplier you entered; if they differ from your contract, change the fields.",
        "Owed는 현지 법을 대조하지 않습니다. 직접 넣은 기준 시간과 배율을 적용합니다. 계약과 다르면 입력칸을 바꾸세요."));
    }
    $("#reasonList").innerHTML = reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("");
  }

  function renderLedger(res) {
    var body = $("#ledgerBody");
    if (!res.rows.length) {
      body.innerHTML = "<tr><td colspan=\"6\" style=\"color:var(--ink-3)\">" +
        esc(L("No weeks yet.", "아직 주가 없습니다.")) + "</td></tr>";
      $("#ledgerMeta").textContent = "";
      $("#ledgerSum").innerHTML = "";
      $("#ledgerNote").textContent = "";
      return;
    }
    $("#ledgerMeta").textContent = L(
      "regular rate " + money(res.rate, { decimals: 2 }) + " · overtime after " + hours(res.threshold) + " at " + res.multiplier + "×",
      "통상 시급 " + money(res.rate, { decimals: 2 }) + " · " + hours(res.threshold) + " 이후 연장 " + res.multiplier + "배"
    );
    body.innerHTML = res.rows.map(function (r) {
      var label = r.week ? longDate(r.week) : L("week ", "주 ") + r.no;
      var cls = r.diff > 0 ? "short" : (r.diff === 0 ? "zero" : "short");
      return "<tr class=\"" + (r.inWindow ? "" : "out") + "\">" +
        "<td class=\"year\">" + esc(label) + (r.note ? " · " + esc(r.note) : "") + "</td>" +
        "<td class=\"num\">" + esc(hours(r.worked)) + "</td>" +
        "<td class=\"num\">" + esc(hours(r.extra)) + "</td>" +
        "<td class=\"num\">" + esc(money(r.expected)) + "</td>" +
        "<td class=\"num\">" + esc(money(r.paid)) + "</td>" +
        "<td class=\"num " + cls + "\">" + esc(money(r.diff)) + "</td></tr>";
    }).join("") +
      "<tr class=\"totalRow\"><td>" + esc(L("Total", "합계")) + "</td>" +
      "<td class=\"num\">" + esc(hours(res.totals.worked)) + "</td>" +
      "<td class=\"num\">" + esc(hours(res.totals.extra)) + "</td>" +
      "<td class=\"num\">" + esc(money(res.totals.expected)) + "</td>" +
      "<td class=\"num\">" + esc(money(res.totals.paid)) + "</td>" +
      "<td class=\"num short\">" + esc(money(res.totals.shortfall)) + "</td></tr>";

    var chips = [
      [L("weeks", "주"), String(res.weeks)],
      [L("worked", "근무"), hours(res.totals.worked)],
      [L("overtime", "연장"), hours(res.totals.extra)],
      [L("terms pay", "조건상"), money(res.totals.expected)],
      [L("paid", "지급"), money(res.totals.paid)],
      [L("difference", "차액"), money(res.totals.shortfall)],
      [L("a year at this pace", "연간 환산"), money(res.annualisedShortfall)]
    ];
    if (res.cutoff) chips.push([L("inside window", "기간 내 차액"), money(res.totals.inWindowShortfall)]);
    $("#ledgerSum").innerHTML = chips.map(function (c) {
      return "<span class=\"sumChip\"><b>" + esc(c[0]) + "</b>" + esc(c[1]) + "</span>";
    }).join("");

    var note = L("Terms pay is the hours worked priced at your rate: hours up to the threshold at the regular rate, hours above it at the multiplier. Difference is terms pay minus what the payslip paid; a negative row means the payslip paid more that week.",
      "조건상 지급액은 근무 시간을 내 시급으로 계산한 값입니다. 기준 시간까지는 통상 시급, 그 위는 배율을 적용합니다. 차액은 조건상 지급액에서 급여명세서 지급액을 뺀 값이고, 음수 줄은 그 주에 급여명세서가 더 지급했다는 뜻입니다.");
    if (res.cutoff) {
      note += " " + L("Rows struck through are older than the " + res.lookbackMonths + "-month window (cutoff " + longDate(res.cutoff) + ") and stay out of the in-window figure.",
        "줄이 그어진 행은 " + res.lookbackMonths + "개월 기간(" + longDate(res.cutoff) + " 이후)보다 오래돼 기간 내 차액에서 빠집니다.");
    }
    $("#ledgerNote").textContent = note;

    // show the per-row difference in the editor
    var rowEls = $$("#rows .rowWeek");
    res.rows.forEach(function (r, i) {
      var el = rowEls[i];
      if (!el) return;
      var d = $(".wkDiff", el);
      if (d) d.textContent = r.diff ? money(r.diff) : "";
    });
  }

  function renderPack(res) {
    var ev = C.evidence(state.lang);
    var checked = state.evidence || [];
    var list = $("#evidenceList");
    list.innerHTML = ev.map(function (e) {
      var on = checked.indexOf(e.no) !== -1 ? " checked" : "";
      return "<li><label><input type=\"checkbox\" data-ev=\"" + e.no + "\"" + on + " /><span><b>" + e.no + "</b>" + esc(e.text) + "</span></label></li>";
    }).join("");
    $$("#evidenceList input[data-ev]").forEach(function (box) {
      box.addEventListener("change", function () {
        var no = Number(this.getAttribute("data-ev"));
        var idx = state.evidence.indexOf(no);
        if (this.checked && idx === -1) state.evidence.push(no);
        if (!this.checked && idx !== -1) state.evidence.splice(idx, 1);
        save();
        evidenceNote();
      });
    });
    evidenceNote();

    var qs = C.questions(state.lang);
    $("#questionList").innerHTML = qs.map(function (q) { return "<li>" + esc(q.text) + "</li>"; }).join("");
  }

  function evidenceNote() {
    var n = (state.evidence || []).length;
    $("#evidenceNote").textContent = L(
      "You have " + n + " of 12 in hand. Tick a box to mark it; the ticks stay on this device.",
      "지금 " + n + "/12가 준비됐습니다. 찾은 항목에 체크하세요. 체크 표시는 이 기기에만 남습니다."
    );
  }

  function currentLetter(res) {
    var kind = state.letterKind;
    if (state.letterEdits && typeof state.letterEdits[kind] === "string") return state.letterEdits[kind];
    return C.letter(kind, state.details, res, state.lang);
  }

  var LETTER_NOTE = {
    query: {
      en: "Stage 1: a short, polite query. It asks payroll to check the calculation and send the records. Send it by email or the payroll portal and keep a copy.",
      ko: "1단계: 짧고 정중한 확인 요청서입니다. 급여팀에 계산 확인과 기록 발송을 요청합니다. 메일이나 급여 포털로 보내고 사본을 남기세요."
    },
    claim: {
      en: "Stage 2: a formal claim for the difference, with a reply date 14 days out. Use it when the query has had no answer or the answer left the gap in place.",
      ko: "2단계: 차액에 대한 정식 지급 청구서입니다. 회신 기한을 14일 뒤로 잡습니다. 확인 요청에 답이 없었거나 답을 받았는데도 차액이 남아 있을 때 쓰세요."
    },
    escalation: {
      en: "Stage 3: a summary for a union representative, the company grievance stage or the labour authority. It lists the weeks, the figures and the steps you already took.",
      ko: "3단계: 노조 대표, 회사 고충 절차, 노동기관에 보낼 요약서입니다. 주별 내역, 금액, 이미 거친 절차를 적습니다."
    }
  };

  function renderLetter(res) {
    if (res.verdict === "empty") {
      $("#letterSubject").textContent = "";
      $("#letterOut").value = "";
      $("#letterNote").textContent = L("Add at least one week to build the letter.", "편지를 만들려면 최소 한 주를 추가하세요.");
      $("#deadlineRow").innerHTML = "";
      return;
    }
    var kind = state.letterKind;
    var note = LETTER_NOTE[kind] || LETTER_NOTE.query;
    $("#letterNote").textContent = state.lang === "ko" ? note.ko : note.en;
    $("#letterSubject").textContent = L("Subject: ", "제목: ") + C.letterSubject(kind, state.details, res, state.lang);
    $("#letterOut").value = currentLetter(res);
    $("#letterOut").lang = state.lang;

    var today = res.today;
    var chips = [
      [L("send", "발송"), C.addDays(today, 1)],
      [L("reply due", "회신 기한"), C.addDays(today, 14)],
      [L("escalate", "다음 단계"), C.addDays(today, 28)]
    ];
    $("#deadlineRow").innerHTML = chips.map(function (c) {
      return "<span class=\"deadlineChip\"><b>" + esc(c[0]) + "</b>" + esc(longDate(c[1])) + "</span>";
    }).join("");
  }

  /* ---------- print sheet ---------- */

  function populateSheet() {
    var res = C.assess(inputFor());
    if (res.verdict === "empty") return;
    var d = state.details || {};
    $("#sheetTitle").textContent = L("Owed: the pay-check sheet", "Owed: 급여 확인 시트");
    $("#sheetMeta").textContent = [
      (d.name || "").trim(),
      (d.employer || "").trim(),
      C.fmtDate(res.today, state.lang)
    ].filter(Boolean).join(" · ");
    $("#sheetLead").innerHTML =
      "<div><span>" + esc(L("difference", "차액")) + "</span><b>" + esc(money(res.totals.shortfall)) + "</b></div>" +
      "<div><span>" + esc(L("verdict", "판정")) + "</span><b>" + esc(tierText(res.tier)) + "</b></div>" +
      "<div><span>" + esc(L("a year at this pace", "연간 환산")) + "</span><b>" + esc(money(res.annualisedShortfall)) + "</b></div>";
    $("#sheetTableHead").textContent = L("Week ledger", "주별 장부");
    var head = "<tr><th>" + esc(L("Week beginning", "주 시작일")) + "</th><th>" + esc(L("Worked", "근무")) + "</th><th>" + esc(L("Overtime", "연장")) +
      "</th><th>" + esc(L("Terms pay", "조건상")) + "</th><th>" + esc(L("Paid", "지급")) + "</th><th>" + esc(L("Difference", "차액")) + "</th></tr>";
    var rows = res.rows.map(function (r) {
      return "<tr><td>" + esc(r.week ? longDate(r.week) : L("week ", "주 ") + r.no) + "</td><td class=\"num\">" + esc(hours(r.worked)) +
        "</td><td class=\"num\">" + esc(hours(r.extra)) + "</td><td class=\"num\">" + esc(money(r.expected)) +
        "</td><td class=\"num\">" + esc(money(r.paid)) + "</td><td class=\"num\">" + esc(money(r.diff)) + "</td></tr>";
    }).join("");
    $("#sheetTable").innerHTML = head + rows +
      "<tr><td><b>" + esc(L("Total", "합계")) + "</b></td><td class=\"num\">" + esc(hours(res.totals.worked)) +
      "</td><td class=\"num\">" + esc(hours(res.totals.extra)) + "</td><td class=\"num\">" + esc(money(res.totals.expected)) +
      "</td><td class=\"num\">" + esc(money(res.totals.paid)) + "</td><td class=\"num\">" + esc(money(res.totals.shortfall)) + "</td></tr>";
    $("#sheetReasonsHead").textContent = L("What decides it", "무엇이 결정하는가");
    $("#sheetReasons").innerHTML = [
      L("Regular rate " + money(res.rate, { decimals: 2 }) + " an hour from the terms you entered.", "입력한 조건의 통상 시급 " + money(res.rate, { decimals: 2 }) + "."),
      L("Overtime after " + hours(res.threshold) + " a week, at " + res.multiplier + " times.", "주 " + hours(res.threshold) + " 이후 연장, " + res.multiplier + "배."),
      L("Worked " + hours(res.totals.worked) + " against " + hours(res.totals.paidNormal + res.totals.paidOT) + " paid.", "근무 " + hours(res.totals.worked) + ", 지급 " + hours(res.totals.paidNormal + res.totals.paidOT) + "."),
      L("Arithmetic on the numbers entered. Not legal advice.", "직접 입력한 숫자로 한 계산입니다. 법률 자문이 아닙니다.")
    ].map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    $("#sheetDatesHead").textContent = L("Dates", "날짜");
    $("#sheetDates").textContent = L("Send " + longDate(C.addDays(res.today, 1)) + " · reply due " + longDate(C.addDays(res.today, 14)) + " · escalate " + longDate(C.addDays(res.today, 28)),
      "발송 " + longDate(C.addDays(res.today, 1)) + " · 회신 기한 " + longDate(C.addDays(res.today, 14)) + " · 다음 단계 " + longDate(C.addDays(res.today, 28)));
    $("#sheetLetterHead").textContent = L("Letter subject", "편지 제목");
    $("#sheetSubject").textContent = C.letterSubject(state.letterKind, state.details, res, state.lang);
    $("#sheetFoot").textContent = L("Owed · free pay-check desk · nothing leaves the tab", "Owed · 무료 급여 확인 데스크 · 탭 밖으로 나가지 않음");
    $("#sheetWarn").textContent = L("Not legal advice. Check your contract and the labour authority for your area.", "법률 자문이 아닙니다. 계약서와 관할 노동기관을 확인하세요.");
  }

  function printSheet() {
    populateSheet();
    if (typeof window.print === "function") window.print();
  }

  /* ---------- downloads and clipboard ---------- */

  function flash(btn, text) {
    if (!btn) return;
    var original = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", original);
    btn.textContent = text;
    window.setTimeout(function () { btn.textContent = original; }, 1400);
  }

  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      window.setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    } catch (e) { /* download may be blocked */ }
  }

  function copyText(text, btn) {
    function done() { flash(btn, L("Copied", "복사됨")); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, btn); });
    } else { fallbackCopy(text, btn); }
  }

  function fallbackCopy(text, btn) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
      flash(btn, L("Copied", "복사됨"));
    } catch (e) { flash(btn, L("Copy failed", "복사 실패")); }
  }

  function copyLetter(btn) {
    var res = C.assess(inputFor());
    if (res.verdict === "empty") return;
    copyText($("#letterOut").value, btn);
  }

  function downloadIcs() {
    var res = C.assess(inputFor());
    if (res.verdict === "empty") return;
    download("owed-dates.ics", C.ics(res, state.details, { lang: state.lang }), "text/calendar");
  }

  function downloadCsv() {
    var res = C.assess(inputFor());
    if (res.verdict === "empty") return;
    download("owed-week-ledger.csv", C.csv(res, state.lang), "text/csv");
  }

  /* ---------- bind ---------- */

  function bind() {
    $$(".lang button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.lang = btn.getAttribute("data-lang") === "ko" ? "ko" : "en";
        state.letterEdits = {};
        applyLang();
        renderRows();
        writeForm();
        save();
        render();
      });
    });

    $$(".chip[data-example]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".chip[data-example]").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
        btn.setAttribute("aria-pressed", "true");
        loadExample(btn.getAttribute("data-example"));
      });
    });

    ["#currency", "#payType", "#salaryPeriod"].forEach(function (sel) {
      $(sel).addEventListener("change", function () { readForm(); updatePayFields(); save(); render(); });
    });
    ["#rate", "#salary", "#weeklyHours", "#bonusYear", "#threshold", "#multiplier", "#lookbackMonths",
      "#dName", "#dEmployer", "#dRole", "#dPayroll", "#dRef"].forEach(function (sel) {
      $(sel).addEventListener("input", function () {
        readForm();
        state.letterEdits = {};
        save();
        render();
      });
    });

    $("#addRow").addEventListener("click", function () {
      var last = state.rows[state.rows.length - 1];
      var weeks = C.num(state.threshold);
      var row = blankRow(weeks === null ? 40 : weeks);
      if (last && C.isISO(last.week)) row.week = C.addDays(last.week, 7);
      state.rows.push(row);
      save();
      renderRows();
      render();
    });

    $("#clearBtn").addEventListener("click", function () {
      var lang = state.lang;
      state = blankState();
      state.lang = lang;
      writeForm();
      renderRows();
      save();
      render();
    });

    $("#printBtn").addEventListener("click", printSheet);
    $("#copyLetterBtn").addEventListener("click", function () { copyLetter(this); });
    $("#copyLetterBtn2").addEventListener("click", function () { copyLetter(this); });
    $("#regenBtn").addEventListener("click", function () {
      if (state.letterEdits) delete state.letterEdits[state.letterKind];
      save();
      render();
    });
    $$(".tab[data-letter]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        state.letterKind = tab.getAttribute("data-letter");
        updateTabs();
        save();
        render();
      });
    });
    $("#letterOut").addEventListener("input", function () {
      if (!state.letterEdits) state.letterEdits = {};
      state.letterEdits[state.letterKind] = this.value;
      save();
    });
    $("#icsBtn").addEventListener("click", downloadIcs);
    $("#csvBtn").addEventListener("click", downloadCsv);

    if ("serviceWorker" in navigator && location.protocol === "https:") {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("./sw.js").catch(function () { /* offline shell is optional */ });
      });
    }
  }

  function boot() {
    load();
    writeForm();
    applyLang();
    renderRows();
    bind();
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
