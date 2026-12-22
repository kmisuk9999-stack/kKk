/* ------------------------------------------------------------------
   Itemize: page controller. Reads and writes localStorage only; no
   network request is ever made. The rule engine lives in core.js.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.ItemizeCore;
  var KEY = "itemize.v1";
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };

  function todayISO() { return C.todayISO(); }

  function blankLine() {
    return { desc: "", code: "", units: 1, charge: "", allowed: "", planPaid: "", patientResp: "", ref: "", flag: "none", note: "" };
  }

  function blankState() {
    return {
      lang: "en",
      currency: "USD",
      coverage: "commercial",
      gfe: "",
      details: { name: "", provider: "", account: "", dos: "", billDate: "", eobDate: "", plan: "", memberId: "", state: "", phone: "" },
      lines: [],
      letterKind: "itemized",
      letterEdits: {},
      evidence: []
    };
  }

  var state = blankState();

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function money(n, opts) { return C.fmtMoney(n, state.currency, opts); }
  function longDate(iso) { return C.fmtDate(iso, state.lang); }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* the desk still works for this visit */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      var back = C.importCase(JSON.stringify(saved));
      if (!back) return;
      var base = blankState();
      Object.keys(base).forEach(function (k) {
        if (back[k] !== undefined && back[k] !== null) base[k] = back[k];
        else if (k === "gfe" && back.gfe !== undefined) base.gfe = back.gfe;
      });
      if (base.lang !== "ko") base.lang = "en";
      if (saved.letterEdits && typeof saved.letterEdits === "object") base.letterEdits = saved.letterEdits;
      state = base;
    } catch (e) { /* ignore a corrupt draft */ }
  }

  function applyLang() {
    document.documentElement.lang = state.lang;
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute(state.lang === "ko" ? "data-ko" : "data-en");
      if (v !== null && !el.hasAttribute("data-keep")) el.textContent = v;
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
  }

  function readForm() {
    state.currency = $("#currency").value;
    state.coverage = $("#coverage").value;
    state.gfe = $("#gfe").value;
    state.details = {
      name: $("#dName").value, provider: $("#dProvider").value, account: $("#dAccount").value,
      dos: $("#dDos").value, billDate: $("#dBillDate").value, eobDate: $("#dEobDate").value,
      plan: $("#dPlan").value, memberId: $("#dMember").value, state: $("#dState").value, phone: ""
    };
  }

  function writeForm() {
    $("#currency").value = state.currency;
    $("#coverage").value = state.coverage;
    $("#gfe").value = state.gfe || "";
    $("#dName").value = state.details.name || "";
    $("#dProvider").value = state.details.provider || "";
    $("#dAccount").value = state.details.account || "";
    $("#dDos").value = state.details.dos || "";
    $("#dBillDate").value = state.details.billDate || "";
    $("#dEobDate").value = state.details.eobDate || "";
    $("#dPlan").value = state.details.plan || "";
    $("#dMember").value = state.details.memberId || "";
    $("#dState").value = state.details.state || "";
    updateTabs();
  }

  function updateTabs() {
    $$(".tab").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-letter") === state.letterKind ? "true" : "false");
    });
  }

  /* ---------- the line editor ---------- */

  var LINE_FIELDS = ["desc", "code", "units", "charge", "allowed", "planPaid", "patientResp", "ref", "note"];

  function flagOptions() {
    return C.FLAGS.map(function (f) {
      return '<option value="' + f.id + '">' + esc(state.lang === "ko" ? f.ko : f.en) + "</option>";
    }).join("");
  }

  function renderLines() {
    var host = $("#lines");
    host.innerHTML = "";
    state.lines.forEach(function (line, i) {
      var wrap = document.createElement("div");
      wrap.className = "lineCard";
      wrap.innerHTML =
        '<div class="lineCard__top">' +
          '<span class="lineCard__no">' + (i + 1) + "</span>" +
          '<input class="lnDesc" type="text" aria-label="' + esc(L("Service description", "진료 항목")) + '" placeholder="' + esc(L("Service, e.g. Chest X-ray, two views", "진료 항목, 예: 흉부 엑스레이 2면")) + '" />' +
          '<button type="button" class="rowDel" aria-label="' + esc(L("Remove line", "줄 삭제")) + '">×</button>' +
        "</div>" +
        '<div class="lineCard__grid">' +
          '<label class="lf"><span>' + esc(L("Code", "코드")) + '</span><input class="lnCode" type="text" aria-label="' + esc(L("Billing code", "청구 코드")) + '" /></label>' +
          '<label class="lf"><span>' + esc(L("Units", "수량")) + '</span><input class="lnUnits" type="text" inputmode="decimal" /></label>' +
          '<label class="lf"><span>' + esc(L("Charge", "청구액")) + '</span><input class="lnCharge" type="text" inputmode="decimal" /></label>' +
          '<label class="lf"><span>' + esc(L("Allowed (EOB)", "허용액 (EOB)")) + '</span><input class="lnAllowed" type="text" inputmode="decimal" /></label>' +
          '<label class="lf"><span>' + esc(L("Plan paid", "보험 지급")) + '</span><input class="lnPlanPaid" type="text" inputmode="decimal" /></label>' +
          '<label class="lf"><span>' + esc(L("Patient share", "환자 부담")) + '</span><input class="lnPatient" type="text" inputmode="decimal" /></label>' +
          '<label class="lf"><span>' + esc(L("Reference (optional)", "참고 금액 (선택)")) + '</span><input class="lnRef" type="text" inputmode="decimal" /></label>' +
          '<label class="lf lf--flag"><span>' + esc(L("Issue on this line", "이 줄의 문제")) + '</span><select class="lnFlag">' + flagOptions() + "</select></label>" +
          '<label class="lf lf--note"><span>' + esc(L("Note", "메모")) + '</span><input class="lnNote" type="text" /></label>' +
        "</div>" +
        '<div class="lineCard__foot"><span class="lnIssue"></span><span class="lnWhy"></span></div>';

      $(".lnDesc", wrap).value = line.desc || "";
      $(".lnCode", wrap).value = line.code || "";
      $(".lnUnits", wrap).value = line.units;
      $(".lnCharge", wrap).value = line.charge;
      $(".lnAllowed", wrap).value = line.allowed;
      $(".lnPlanPaid", wrap).value = line.planPaid;
      $(".lnPatient", wrap).value = line.patientResp;
      $(".lnRef", wrap).value = line.ref;
      $(".lnFlag", wrap).value = line.flag || "none";
      $(".lnNote", wrap).value = line.note || "";

      var map = { desc: ".lnDesc", code: ".lnCode", units: ".lnUnits", charge: ".lnCharge", allowed: ".lnAllowed",
        planPaid: ".lnPlanPaid", patientResp: ".lnPatient", ref: ".lnRef", note: ".lnNote" };
      LINE_FIELDS.forEach(function (field) {
        $(map[field], wrap).addEventListener("input", function () {
          state.lines[i][field] = this.value;
          save();
          render();
        });
      });
      $(".lnFlag", wrap).addEventListener("change", function () {
        state.lines[i].flag = this.value;
        save();
        render();
      });
      $(".rowDel", wrap).addEventListener("click", function () {
        state.lines.splice(i, 1);
        save();
        renderLines();
        render();
      });
      host.appendChild(wrap);
    });
    $("#linesEmpty").hidden = state.lines.length > 0;
    var why = $$("#lines .lineCard");
    // refresh the flag explanation and issue text in the current language
    state.lines.forEach(function (line, i) {
      var el = why[i];
      if (!el) return;
      var f = C.flagById(line.flag);
      $(".lnWhy", el).textContent = state.lang === "ko" ? f.koNote : f.enNote;
    });
  }

  /* ---------- examples ---------- */

  function loadExample(id) {
    var ex = C.examples(state.lang, todayISO()).filter(function (e) { return e.id === id; })[0];
    if (!ex) return;
    var inp = ex.input;
    state.currency = inp.currency;
    state.coverage = inp.coverage;
    state.gfe = inp.gfe === null || inp.gfe === undefined ? "" : String(inp.gfe);
    state.details = Object.assign({ name: "", provider: "", account: "", dos: "", billDate: "", eobDate: "", plan: "", memberId: "", state: "", phone: "" }, inp.details);
    state.lines = inp.lines.map(function (r) {
      return {
        desc: r.desc || "", code: r.code || "", units: r.units === null || r.units === undefined ? 1 : r.units,
        charge: r.charge === null || r.charge === undefined ? "" : r.charge,
        allowed: r.allowed === null || r.allowed === undefined ? "" : r.allowed,
        planPaid: r.planPaid === null || r.planPaid === undefined ? "" : r.planPaid,
        patientResp: r.patientResp === null || r.patientResp === undefined ? "" : r.patientResp,
        ref: r.ref === null || r.ref === undefined ? "" : r.ref,
        flag: r.flag || "none", note: r.note || ""
      };
    });
    state.letterEdits = {};
    writeForm();
    renderLines();
    save();
    render();
  }

  /* ---------- render ---------- */

  function inputFor() {
    return {
      lang: state.lang,
      currency: state.currency,
      coverage: state.coverage,
      gfe: C.num(state.gfe),
      today: todayISO(),
      details: state.details,
      lines: state.lines.map(function (r) {
        return {
          desc: r.desc, code: r.code, units: r.units, charge: r.charge, allowed: r.allowed,
          planPaid: r.planPaid, patientResp: r.patientResp, ref: r.ref, flag: r.flag, note: r.note
        };
      })
    };
  }

  var TIER_LABEL = {
    clean: { en: "Nothing flagged", ko: "걸리는 항목 없음" },
    minor: { en: "Worth a question", ko: "확인해 볼 만함" },
    dispute: { en: "Dispute the bill", ko: "이의 제기" },
    major: { en: "A major audit flag", ko: "큰 오류 가능성" }
  };

  function tierText(id) {
    var t = TIER_LABEL[id] || TIER_LABEL.clean;
    return state.lang === "ko" ? t.ko : t.en;
  }

  function flagLabel(id) {
    if (id === "eob") return L("Billed above the EOB share", "EOB 부담보다 많이 청구");
    var f = C.flagById(id);
    return state.lang === "ko" ? f.ko : f.en;
  }

  function render() {
    var res = C.assess(inputFor());
    window.__ITEMIZE_RES__ = res;
    renderVerdict(res);
    renderLedger(res);
    renderDeadlines(res);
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
    tier.setAttribute("data-tier", res.tier);

    if (res.verdict === "clean") {
      $("#verdictNumber").textContent = money(0);
    } else {
      $("#verdictNumber").textContent = money(res.totals.disputed);
    }
    $("#verdictNumber").style.color = res.verdict === "flagged" ? "var(--accent)" : "";

    var sub;
    if (res.verdict === "flagged") {
      sub = L(
        res.flaggedCount + (res.flaggedCount === 1 ? " line" : " lines") + " flagged of " + res.lineCount +
          " · " + C.fmtPct(res.share) + " of the " + money(res.totals.charge) + " billed · your share " + money(res.totals.patientAtRisk),
        res.lineCount + "줄 중 " + res.flaggedCount + "줄에 문제 · 청구액 " + money(res.totals.charge) + "의 " + C.fmtPct(res.share) +
          " · 내 부담분 " + money(res.totals.patientAtRisk)
      );
    } else {
      sub = L("no line is flagged against the numbers you entered", "입력한 숫자와 대조해 걸리는 줄이 없습니다");
    }
    $("#verdictSub").textContent = sub;

    var say;
    if (res.verdict === "flagged") {
      say = L(
        "If the flagged lines come off the bill, the corrected total is " + money(res.totals.correctedTotal) + ". " +
          "The EOB shows " + money(res.totals.allowed) + " allowed and " + money(res.totals.eobPatient) + " as your share; the bill asks you for " + money(res.totals.patientResp) + ".",
        "표시된 줄이 정정되면 청구 총액은 " + money(res.totals.correctedTotal) + "입니다. EOB상 허용액은 " + money(res.totals.allowed) +
          ", 내 부담은 " + money(res.totals.eobPatient) + "인데 청구서는 " + money(res.totals.patientResp) + "을 요구합니다."
      );
    } else {
      say = L(
        "Every line matches the numbers you entered: " + money(res.totals.charge) + " billed, " + money(res.totals.allowed) +
          " allowed, " + money(res.totals.patientResp) + " patient share. Keep the line table as your record.",
        "모든 줄이 입력한 숫자와 맞습니다. 청구 " + money(res.totals.charge) + ", 허용 " + money(res.totals.allowed) +
          ", 환자 부담 " + money(res.totals.patientResp) + "입니다. 줄 표를 기록으로 남기세요."
      );
    }
    if (res.ppdrEligible) {
      say += " " + L(
        "The total billed is " + money(res.gfeOver) + " above your " + money(res.gfe) + " good faith estimate, over the $400 threshold: you may start patient-provider dispute resolution within 120 days of the initial bill.",
        "청구 총액이 사전 견적 " + money(res.gfe) + "보다 " + money(res.gfeOver) + " 많아 $400 기준을 넘습니다. 첫 청구서를 받은 날부터 120일 안에 환자-의료기관 분쟁조정을 신청할 수 있습니다."
      );
    }
    $("#verdictSay").textContent = say;

    var kpi = $("#kpiRow");
    kpi.innerHTML =
      "<div><b>" + esc(money(res.totals.disputed)) + "</b><span>" + esc(L("in dispute", "이의 금액")) + "</span></div>" +
      "<div><b>" + esc(money(res.totals.patientAtRisk)) + "</b><span>" + esc(L("your share on flagged lines", "표시된 줄의 내 부담")) + "</span></div>" +
      "<div><b>" + esc(money(res.totals.correctedTotal)) + "</b><span>" + esc(L("corrected total", "정정 후 총액")) + "</span></div>";

    var kv = $("#verdictKv");
    var rows = [
      [L("Billed", "청구 총액"), money(res.totals.charge)],
      [L("Allowed (EOB)", "허용액 (EOB)"), money(res.totals.allowed)],
      [L("Plan paid", "보험 지급"), money(res.totals.planPaid)],
      [L("Patient share on the bill", "청구서상 환자 부담"), money(res.totals.patientResp)],
      [L("Patient share on the EOB", "EOB상 환자 부담"), money(res.totals.eobPatient)],
      [L("Amount in dispute", "이의 금액"), money(res.totals.disputed)],
      [L("Share of the bill", "청구액 대비 비율"), C.fmtPct(res.share)],
      [L("Corrected total", "정정 후 총액"), money(res.totals.correctedTotal)]
    ];
    kv.innerHTML = rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd><b>" + esc(r[1]) + "</b></dd>";
    }).join("");

    var reasons = [];
    reasons.push(L(
      res.lineCount + " lines: " + money(res.totals.charge) + " billed, " + money(res.totals.allowed) + " allowed, " +
        money(res.totals.planPaid) + " paid by the plan. The EOB leaves " + money(res.totals.eobPatient) + " to you; the bill asks for " + money(res.totals.patientResp) + ".",
      res.lineCount + "줄: 청구 " + money(res.totals.charge) + ", 허용 " + money(res.totals.allowed) + ", 보험 지급 " + money(res.totals.planPaid) +
        ". EOB상 내 부담은 " + money(res.totals.eobPatient) + "인데 청구서는 " + money(res.totals.patientResp) + "을 요구합니다."
    ));
    if (res.verdict === "flagged") {
      reasons.push(L(
        "Dispute amount: the flagged charge on each line, or the gap between the EOB share and the billed share when that is larger. Never counted twice.",
        "이의 금액: 표시한 줄의 청구액, 또는 EOB 부담과 청구 부담의 차이가 더 크면 그 차이입니다. 같은 금액을 두 번 세지 않습니다."
      ));
      reasons.push(L(
        "Charge above the allowed amount on the bill: " + money(res.totals.balanceGap) + ". An in-network provider generally cannot balance-bill that difference; an out-of-network bill may fall under the No Surprises Act.",
        "허용액을 넘는 청구 차액: " + money(res.totals.balanceGap) + ". 네트워크 내 병원은 이 차액을 따로 청구할 수 없고, 비네트워크 청구는 No Surprises Act가 적용될 수 있습니다."
      ));
    }
    if (res.coverage === "uninsured" || res.gfe !== null) {
      reasons.push(L(
        "Good faith estimate: " + (res.gfe === null ? "none entered" : money(res.gfe)) + ". " +
          (res.ppdrEligible ? "The bill exceeds it by $400 or more, so patient-provider dispute resolution is available within 120 days of the initial bill ($25 fee)."
            : "Patient-provider dispute resolution needs a bill at least $400 above the estimate."),
        "사전 견적: " + (res.gfe === null ? "입력 없음" : money(res.gfe)) + ". " +
          (res.ppdrEligible ? "청구가 $400 이상 많아 첫 청구서를 받은 날부터 120일 안에 환자-의료기관 분쟁조정을 신청할 수 있습니다(수수료 $25)."
            : "환자-의료기관 분쟁조정은 견적보다 $400 이상 많을 때 가능합니다.")
      ));
    }
    reasons.push(L(
      "Arithmetic on the numbers you entered. Itemize does not decide coverage or medical necessity, and this is not legal or medical advice.",
      "직접 입력한 숫자로 한 계산입니다. Itemize는 보장 여부나 의학적 필요성을 판단하지 않으며 법률·의료 자문이 아닙니다."
    ));
    $("#reasonList").innerHTML = reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("");
  }

  function renderLedger(res) {
    var body = $("#ledgerBody");
    if (!res.lines.length) {
      body.innerHTML = "<tr><td colspan=\"8\" style=\"color:var(--ink-3)\">" + esc(L("No lines yet.", "아직 줄이 없습니다.")) + "</td></tr>";
      $("#ledgerMeta").textContent = "";
      $("#ledgerSum").innerHTML = "";
      $("#ledgerNote").textContent = "";
      return;
    }
    $("#ledgerMeta").textContent = L(
      "currency " + res.currency + " · " + res.coverage + " coverage" + (res.gfe !== null ? " · GFE " + money(res.gfe) : ""),
      "통화 " + res.currency + " · " + (state.lang === "ko" ? C.coverageById(res.coverage).ko : C.coverageById(res.coverage).en) +
        (res.gfe !== null ? " · 사전 견적 " + money(res.gfe) : "")
    );
    body.innerHTML = res.lines.map(function (r) {
      var flagged = r.disputed > 0.005;
      var label = (r.desc || L("line ", "항목 ") + r.no) + (r.code ? " · " + r.code : "") + (r.note ? " · " + r.note : "");
      return "<tr class=\"" + (flagged ? "isFlagged" : "") + "\">" +
        "<td class=\"num\">" + r.no + "</td>" +
        "<td class=\"svc\">" + esc(label) + "</td>" +
        "<td class=\"num\">" + esc(money(r.charge)) + "</td>" +
        "<td class=\"num\">" + esc(r.allowed === null ? "" : money(r.allowed)) + "</td>" +
        "<td class=\"num\">" + esc(r.patientResp === null ? "" : money(r.patientResp)) + "</td>" +
        "<td class=\"issueCol\">" + esc(flagged ? flagLabel(r.issue) : "") + "</td>" +
        "<td class=\"num " + (flagged ? "short" : "zero") + "\">" + esc(flagged ? money(r.disputed) : money(0)) + "</td>" +
        "<td class=\"num\">" + esc(r.flagAmount > 0 && r.flagAmount > r.disputed ? money(r.flagAmount) : "") + "</td></tr>";
    }).join("") +
      "<tr class=\"totalRow\"><td></td><td>" + esc(L("Total", "합계")) + "</td>" +
      "<td class=\"num\">" + esc(money(res.totals.charge)) + "</td>" +
      "<td class=\"num\">" + esc(money(res.totals.allowed)) + "</td>" +
      "<td class=\"num\">" + esc(money(res.totals.patientResp)) + "</td>" +
      "<td></td>" +
      "<td class=\"num short\">" + esc(money(res.totals.disputed)) + "</td>" +
      "<td class=\"num\">" + esc(money(res.totals.correctedTotal)) + "</td></tr>";

    var chips = [
      [L("lines", "줄"), String(res.lineCount)],
      [L("flagged", "표시"), String(res.flaggedCount)],
      [L("billed", "청구"), money(res.totals.charge)],
      [L("allowed", "허용"), money(res.totals.allowed)],
      [L("plan paid", "보험 지급"), money(res.totals.planPaid)],
      [L("patient share", "환자 부담"), money(res.totals.patientResp)],
      [L("in dispute", "이의"), money(res.totals.disputed)],
      [L("corrected total", "정정 후"), money(res.totals.correctedTotal)]
    ];
    if (res.ppdrEligible) chips.push([L("PPDR eligible", "PPDR 가능"), money(res.gfeOver) + " " + L("over GFE", "견적 초과")]);
    $("#ledgerSum").innerHTML = chips.map(function (c) {
      return "<span class=\"sumChip\"><b>" + esc(c[0]) + "</b>" + esc(c[1]) + "</span>";
    }).join("");

    var note = L(
      "Charge is the line on the bill. Allowed is what your plan accepts as the price, plan paid is what the plan sent, patient share is what the EOB leaves to you. The dispute column is the amount Itemize counts for that line; the last column is the full flagged charge when it is higher than the dispute amount.",
      "청구액은 청구서의 금액입니다. 허용액은 보험이 인정한 가격, 보험 지급은 보험이 보낸 금액, 환자 부담은 EOB가 내게 남긴 금액입니다. 이의 열은 Itemize가 그 줄에서 세는 금액이고, 마지막 열은 표시한 청구액이 이의 금액보다 클 때 그 전액입니다."
    );
    if (res.totals.balanceGap > 0) {
      note += " " + L(
        "Charges above the allowed amount: " + money(res.totals.balanceGap) + " across the bill.",
        "허용액을 넘는 청구 차액: 청구서 전체에서 " + money(res.totals.balanceGap) + "입니다."
      );
    }
    $("#ledgerNote").textContent = note;

    // per-line issue amounts in the editor
    var els = $$("#lines .lineCard");
    res.lines.forEach(function (r, i) {
      var el = els[i];
      if (!el) return;
      var box = $(".lnIssue", el);
      if (!box) return;
      box.textContent = r.disputed > 0.005 ? L("Disputed: ", "이의 금액: ") + money(r.disputed) : "";
      box.className = "lnIssue" + (r.disputed > 0.005 ? " on" : "");
      if (r.issue !== "none" && r.issue !== "eob") {
        $(".lnFlag", el).value = r.flag;
      }
    });
  }

  function renderDeadlines(res) {
    var list = C.deadlines(inputFor(), res);
    var host = $("#deadlineList");
    if (!host) return;
    host.innerHTML = list.map(function (d) {
      var dateTxt = d.date ? longDate(d.date) : L("after the next notice", "다음 통지 후");
      var leftTxt = "";
      if (d.date) {
        if (d.daysLeft === 0) leftTxt = L("due today", "오늘 마감");
        else if (d.daysLeft > 0) leftTxt = L("in " + d.daysLeft + (d.daysLeft === 1 ? " day" : " days"), d.daysLeft + "일 남음");
        else leftTxt = L(Math.abs(d.daysLeft) + " days ago", Math.abs(d.daysLeft) + "일 지남");
      }
      var cls = (d.date && d.daysLeft !== null && d.daysLeft < 0) ? "past" : (d.date && d.daysLeft !== null && d.daysLeft <= 14 ? "soon" : "");
      return '<li class="' + cls + '">' +
        '<div class="dlDate"><b>' + esc(dateTxt) + "</b><span>" + esc(leftTxt) + "</span></div>" +
        '<div class="dlBody"><p>' + esc(state.lang === "ko" ? d.ko : d.en) + "</p>" +
        (d.cite ? '<span class="dlCite">' + esc(d.cite) + "</span>" : "") + "</div></li>";
    }).join("");
    var note = $("#deadlineNote");
    if (note) {
      note.textContent = L(
        "Dates are calculated from the bill date, the EOB date and the coverage you chose. Federal rules are shown; your plan document, state law or a collective agreement can set a longer period, and a state may add its own deadline. Confirm the dates in your plan's denial notice before you rely on them.",
        "날짜는 청구서 날짜, EOB 날짜와 선택한 보험 유형으로 계산합니다. 연방 규정을 표시하며, 보험 약관·주법·단체협약이 더 긴 기간을 정할 수 있고 주마다 별도 기한이 있을 수 있습니다. 의존하기 전에 보험 부인 통지서의 날짜를 확인하세요."
      );
    }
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
    itemized: {
      en: "Step 1: ask for the fully itemized bill with codes, units and charges. The medical-record copy has a 30-day response time under 45 CFR 164.524.",
      ko: "1단계: 코드·수량·청구액이 적힌 항목별 청구서를 요청합니다. 진료기록 사본은 45 CFR 164.524에 따라 30일 안에 응해야 합니다."
    },
    dispute: {
      en: "Step 2: list the flagged lines and ask the hospital to correct them, hold the account and stop collection activity. Reply date is 14 days out.",
      ko: "2단계: 표시한 줄을 나열하고 병원에 정정, 계정 보류, 추심 중단을 요청합니다. 회신 기한은 14일 뒤입니다."
    },
    surprise: {
      en: "No Surprises Act: use it for an out-of-network balance bill after emergency care, at an in-network facility or for air ambulance. Self-pay patients can add the good faith estimate and the 120-day PPDR path.",
      ko: "No Surprises Act: 응급 진료, 네트워크 내 시설, 항공 앰뷸런스 뒤의 비네트워크 잔액 청구에 씁니다. 자비 부담 환자는 사전 견적과 120일 PPDR 경로를 함께 적을 수 있습니다."
    },
    appeal: {
      en: "Insurance internal appeal: use it within 180 days of the denial notice. Ask for the claim file, the experts consulted and the external review instructions.",
      ko: "보험 내부 이의: 부인 통지를 받은 날부터 180일 안에 씁니다. 청구 파일, 검토 전문가, 외부 검토 절차를 함께 요청합니다."
    },
    external: {
      en: "External review request: file it within 4 months of the adverse benefit determination or final internal denial. Attach the denial notices and records.",
      ko: "외부 검토 요청: 보험 부인 또는 최종 내부 부인 통지를 받은 날부터 4개월 안에 제출합니다. 부인 통지와 기록을 첨부하세요."
    },
    financial: {
      en: "501(r) financial assistance: for a nonprofit hospital. Ask for the FAP application and pause collection until the 240-day application period has run.",
      ko: "501(r) 의료비 지원: 비영리 병원에 씁니다. FAP 신청서를 요청하고 240일 신청 기간이 끝날 때까지 추심을 멈추도록 요청합니다."
    }
  };

  function renderLetter(res) {
    if (res.verdict === "empty") {
      $("#letterSubject").textContent = "";
      $("#letterOut").value = "";
      $("#letterNote").textContent = L("Add at least one line to build the letter.", "편지를 만들려면 최소 한 줄을 추가하세요.");
      $("#deadlineRow").innerHTML = "";
      return;
    }
    var kind = state.letterKind;
    var note = LETTER_NOTE[kind] || LETTER_NOTE.itemized;
    $("#letterNote").textContent = state.lang === "ko" ? note.ko : note.en;
    $("#letterSubject").textContent = L("Subject: ", "제목: ") + C.letterSubject(kind, state.details, res, state.lang);
    $("#letterOut").value = currentLetter(res);
    $("#letterOut").lang = state.lang;

    var list = C.deadlines(inputFor(), res).filter(function (d) { return d.date && d.id !== "hipaa30-info"; }).slice(0, 5);
    $("#deadlineRow").innerHTML = list.map(function (d) {
      return "<span class=\"deadlineChip\"><b>" + esc(longDate(d.date)) + "</b>" +
        esc(state.lang === "ko" ? d.ko.split(":")[0] : d.en.split(":")[0]) + "</span>";
    }).join("");
  }

  /* ---------- print sheet ---------- */

  function populateSheet() {
    var res = C.assess(inputFor());
    if (res.verdict === "empty") return;
    var d = state.details || {};
    $("#sheetTitle").textContent = L("Itemize: the bill-audit sheet", "Itemize: 청구 감사 시트");
    $("#sheetMeta").textContent = [
      (d.name || "").trim(), (d.provider || "").trim(), (d.account || "").trim(),
      res.today ? longDate(res.today) : ""
    ].filter(Boolean).join(" · ");
    $("#sheetLead").innerHTML =
      "<div><span>" + esc(L("in dispute", "이의 금액")) + "</span><b>" + esc(money(res.totals.disputed)) + "</b></div>" +
      "<div><span>" + esc(L("billed", "청구액")) + "</span><b>" + esc(money(res.totals.charge)) + "</b></div>" +
      "<div><span>" + esc(L("corrected total", "정정 후 총액")) + "</span><b>" + esc(money(res.totals.correctedTotal)) + "</b></div>";
    $("#sheetTableHead").textContent = L("Flagged lines", "표시된 줄");
    var head = "<tr><th>#</th><th>" + esc(L("Service", "항목")) + "</th><th>" + esc(L("Code", "코드")) + "</th><th>" + esc(L("Charge", "청구액")) +
      "</th><th>" + esc(L("Issue", "문제")) + "</th><th>" + esc(L("Disputed", "이의 금액")) + "</th></tr>";
    var rows = res.lines.map(function (r) {
      var flagged = r.disputed > 0.005;
      return "<tr><td>" + r.no + "</td><td>" + esc(r.desc) + "</td><td>" + esc(r.code) + "</td><td class=\"num\">" + esc(money(r.charge)) +
        "</td><td>" + esc(flagged ? flagLabel(r.issue) : "") + "</td><td class=\"num\">" + esc(flagged ? money(r.disputed) : money(0)) + "</td></tr>";
    }).join("");
    $("#sheetTable").innerHTML = head + rows +
      "<tr><td></td><td><b>" + esc(L("Total", "합계")) + "</b></td><td></td><td class=\"num\">" + esc(money(res.totals.charge)) +
      "</td><td></td><td class=\"num\">" + esc(money(res.totals.disputed)) + "</td></tr>";
    $("#sheetReasonsHead").textContent = L("What decides it", "무엇이 결정하는가");
    $("#sheetReasons").innerHTML = [
      L("Allowed " + money(res.totals.allowed) + ", plan paid " + money(res.totals.planPaid) + ", EOB patient share " + money(res.totals.eobPatient) + ".", "허용 " + money(res.totals.allowed) + ", 보험 지급 " + money(res.totals.planPaid) + ", EOB 환자 부담 " + money(res.totals.eobPatient) + "."),
      L("Patient responsibility on the bill: " + money(res.totals.patientResp) + ". Disputed: " + money(res.totals.disputed) + " (" + C.fmtPct(res.share) + " of the bill).", "청구서상 환자 부담 " + money(res.totals.patientResp) + ", 이의 " + money(res.totals.disputed) + " (청구액의 " + C.fmtPct(res.share) + ")."),
      L("Arithmetic on the numbers entered. Not legal or medical advice.", "직접 입력한 숫자로 한 계산입니다. 법률·의료 자문이 아닙니다.")
    ].map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    $("#sheetDatesHead").textContent = L("Deadlines", "마감일");
    var dl = C.deadlines(inputFor(), res).filter(function (x) { return x.date && x.id !== "hipaa30-info"; }).slice(0, 4);
    $("#sheetDates").textContent = dl.map(function (x) { return longDate(x.date) + ": " + (state.lang === "ko" ? x.ko : x.en); }).join(" · ");
    $("#sheetLetterHead").textContent = L("Letter subject", "편지 제목");
    $("#sheetSubject").textContent = C.letterSubject(state.letterKind, state.details, res, state.lang);
    $("#sheetFoot").textContent = L("Itemize · free bill-audit desk · nothing leaves the tab", "Itemize · 무료 청구 감사 데스크 · 탭 밖으로 나가지 않음");
    $("#sheetWarn").textContent = L("Not legal or medical advice. Confirm the deadlines in your plan document and state law.", "법률·의료 자문이 아닙니다. 마감일은 보험 약관과 주법에서 확인하세요.");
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
    download("itemize-dates.ics", C.ics(res, state.details, { lang: state.lang }), "text/calendar");
  }

  function downloadCsv() {
    var res = C.assess(inputFor());
    if (res.verdict === "empty") return;
    download("itemize-audit.csv", C.csv(res, state.lang), "text/csv");
  }

  function downloadJson() {
    download("itemize-case.json", C.exportCase(state), "application/json");
  }

  function importJson(file) {
    var note = $("#importNote");
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var back = C.importCase(String(reader.result || ""));
      if (!back) {
        if (note) note.textContent = L("That file is not an Itemize case.", "Itemize 사건 파일이 아닙니다.");
        return;
      }
      var keepLang = state.lang;
      state = back;
      if (keepLang === "ko") state.lang = "ko";
      writeForm();
      renderLines();
      save();
      render();
      if (note) note.textContent = L("Case loaded: " + state.lines.length + " lines.", "사건을 불러왔습니다: " + state.lines.length + "줄.");
    };
    reader.readAsText(file);
  }

  /* ---------- bind ---------- */

  function bind() {
    $$(".lang button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.lang = btn.getAttribute("data-lang") === "ko" ? "ko" : "en";
        state.letterEdits = {};
        applyLang();
        renderLines();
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

    ["#currency", "#coverage"].forEach(function (sel) {
      $(sel).addEventListener("change", function () { readForm(); save(); render(); });
    });
    ["#gfe", "#dName", "#dProvider", "#dAccount", "#dDos", "#dBillDate", "#dEobDate", "#dPlan", "#dMember", "#dState"].forEach(function (sel) {
      $(sel).addEventListener("input", function () {
        readForm();
        state.letterEdits = {};
        save();
        render();
      });
    });

    $("#addLine").addEventListener("click", function () {
      state.lines.push(blankLine());
      save();
      renderLines();
      render();
    });

    $("#clearBtn").addEventListener("click", function () {
      var lang = state.lang;
      state = blankState();
      state.lang = lang;
      writeForm();
      renderLines();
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
    var exBtn = $("#exportBtn"); if (exBtn) exBtn.addEventListener("click", downloadJson);
    var imBtn = $("#importBtn"); if (imBtn) imBtn.addEventListener("click", function () { $("#importInput").click(); });
    var imInput = $("#importInput"); if (imInput) imInput.addEventListener("change", function () { importJson(this.files && this.files[0]); this.value = ""; });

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
    renderLines();
    bind();
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
