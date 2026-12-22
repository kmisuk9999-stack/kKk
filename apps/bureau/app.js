/* ------------------------------------------------------------------
   Bureau: page controller. Reads and writes localStorage only; no
   network request is ever made. The rule engine lives in core.js.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.BureauCore;
  var KEY = "bureau.v1";
  var $ = function (s, root) { return (root || document).querySelector(s); };
  var $$ = function (s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); };

  function todayISO() { return C.todayISO(); }

  function blankItem() {
    return {
      creditor: "", account: "", type: "collection", status: "collection", balance: "",
      dofd: "", eventDate: "", opened: "", bureaus: ["eq", "ex", "tu"], claim: "none",
      disputedBefore: "no", disputedDate: "", note: ""
    };
  }

  function blankState() {
    return {
      lang: "en",
      details: { name: "", address: "", city: "", state: "", zip: "", reportDate: "", disputeDate: "", freeReport: "no" },
      items: [],
      letterKind: "bureau",
      letterBureau: "eq",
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

  function money(n, opts) { return C.fmtMoney(n, "USD"); }
  function longDate(iso) { return C.fmtDate(iso, state.lang); }
  function optLabel(pair) { return state.lang === "ko" ? pair.ko : pair.en; }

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
    state.details = {
      name: $("#dName").value, address: $("#dAddress").value, city: $("#dCity").value,
      state: $("#dState").value, zip: $("#dZip").value, reportDate: $("#dReportDate").value,
      disputeDate: $("#dDisputeDate").value, freeReport: $("#freeReport").value
    };
  }

  function writeForm() {
    $("#dName").value = state.details.name || "";
    $("#dAddress").value = state.details.address || "";
    $("#dCity").value = state.details.city || "";
    $("#dState").value = state.details.state || "";
    $("#dZip").value = state.details.zip || "";
    $("#dReportDate").value = state.details.reportDate || "";
    $("#dDisputeDate").value = state.details.disputeDate || "";
    $("#freeReport").value = state.details.freeReport || "no";
    updateTabs();
  }

  function updateTabs() {
    $$(".tab").forEach(function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-letter") === state.letterKind ? "true" : "false");
    });
    var wrap = $("#letterBureauWrap");
    if (wrap) wrap.hidden = state.letterKind !== "bureau";
    var sel = $("#letterBureau");
    if (sel) sel.value = state.letterBureau || "eq";
  }

  /* ---------- the item editor ---------- */

  function optionsFor(list, cur) {
    return list.map(function (x) {
      return '<option value="' + x.id + '"' + (x.id === cur ? " selected" : "") + ">" + esc(optLabel(x)) + "</option>";
    }).join("");
  }

  function renderItems() {
    var host = $("#items");
    host.innerHTML = "";
    state.items.forEach(function (item, i) {
      var wrap = document.createElement("div");
      wrap.className = "itemCard";
      wrap.innerHTML =
        '<div class="itemCard__top">' +
          '<span class="itemCard__no">' + (i + 1) + "</span>" +
          '<input class="itCreditor" type="text" aria-label="' + esc(L("Creditor or collector", "채권자·추심사")) + '" placeholder="' + esc(L("Creditor or collector, e.g. Midland Credit Management", "채권자·추심사, 예: Midland Credit Management")) + '" />' +
          '<button type="button" class="rowDel" aria-label="' + esc(L("Remove item", "항목 삭제")) + '">×</button>' +
        "</div>" +
        '<div class="itemCard__grid">' +
          '<label class="lf"><span>' + esc(L("Account last 4", "계정 끝 4자리")) + '</span><input class="itAccount" type="text" inputmode="numeric" maxlength="8" /></label>' +
          '<label class="lf"><span>' + esc(L("Type", "유형")) + '</span><select class="itType">' + optionsFor(C.TYPES, item.type) + "</select></label>" +
          '<label class="lf"><span>' + esc(L("Status on the report", "보고서상 상태")) + '</span><select class="itStatus">' + optionsFor(C.STATUSES, item.status) + "</select></label>" +
          '<label class="lf"><span>' + esc(L("Balance", "잔액")) + '</span><input class="itBalance" type="text" inputmode="decimal" /></label>' +
          '<label class="lf lf--date"><span>' + esc(L("First delinquency / late date", "첫 연체일 / 연체 발생일")) + '</span><input class="itDofd" type="date" /></label>' +
          '<label class="lf lf--date"><span>' + esc(L("Event date (bk, judgment, lien, repo)", "사건일(파산·판결·유치권·회수)")) + '</span><input class="itEvent" type="date" /></label>' +
          '<label class="lf lf--date"><span>' + esc(L("Date opened (optional)", "개설일(선택)")) + '</span><input class="itOpened" type="date" /></label>' +
          '<div class="lf lf--bureaus"><span>' + esc(L("Reported on", "보고된 신용국")) + '</span><div class="bureauChips">' +
            C.REPORTS.map(function (b) {
              var on = (item.bureaus || []).indexOf(b.id) !== -1 ? " checked" : "";
              return '<label class="bureauChip"><input type="checkbox" data-bureau="' + b.id + '"' + on + " /><span>" + esc(state.lang === "ko" ? b.ko : b.name) + "</span></label>";
            }).join("") +
          "</div></div>" +
          '<label class="lf lf--claim"><span>' + esc(L("What is wrong", "무엇이 문제인가")) + '</span><select class="itClaim">' + optionsFor(C.CLAIMS, item.claim) + "</select></label>" +
          '<label class="lf lf--prior"><span>' + esc(L("Disputed before?", "이전에 다퉜나요?")) + '</span><select class="itPrior">' + optionsFor(C.PRIOR, item.disputedBefore) + "</select></label>" +
          '<label class="lf lf--priorDate"><span>' + esc(L("Earlier dispute date", "이전 이의 날짜")) + '</span><input class="itPriorDate" type="date" /></label>' +
          '<label class="lf lf--note"><span>' + esc(L("Note", "메모")) + '</span><input class="itNote" type="text" /></label>' +
        "</div>" +
        '<div class="itemCard__foot"><span class="itStatusLine"></span><span class="itWhy"></span></div>';

      $(".itCreditor", wrap).value = item.creditor || "";
      $(".itAccount", wrap).value = item.account || "";
      $(".itType", wrap).value = item.type || "collection";
      $(".itStatus", wrap).value = item.status || "collection";
      $(".itBalance", wrap).value = item.balance === 0 || item.balance ? item.balance : "";
      $(".itDofd", wrap).value = item.dofd || "";
      $(".itEvent", wrap).value = item.eventDate || "";
      $(".itOpened", wrap).value = item.opened || "";
      $(".itClaim", wrap).value = item.claim || "none";
      $(".itPrior", wrap).value = item.disputedBefore || "no";
      $(".itPriorDate", wrap).value = item.disputedDate || "";
      $(".itNote", wrap).value = item.note || "";

      var map = { ".itCreditor": "creditor", ".itAccount": "account", ".itType": "type", ".itStatus": "status",
        ".itBalance": "balance", ".itDofd": "dofd", ".itEvent": "eventDate", ".itOpened": "opened",
        ".itClaim": "claim", ".itPrior": "disputedBefore", ".itPriorDate": "disputedDate", ".itNote": "note" };
      Object.keys(map).forEach(function (sel) {
        var el = $(sel, wrap);
        var ev = el.tagName === "SELECT" ? "change" : "input";
        el.addEventListener(ev, function () {
          state.items[i][map[sel]] = this.value;
          save();
          render();
        });
      });
      $$("input[data-bureau]", wrap).forEach(function (box) {
        box.addEventListener("change", function () {
          var id = this.getAttribute("data-bureau");
          var arr = state.items[i].bureaus || [];
          var idx = arr.indexOf(id);
          if (this.checked && idx === -1) arr.push(id);
          if (!this.checked && idx !== -1) arr.splice(idx, 1);
          state.items[i].bureaus = arr;
          save();
          render();
        });
      });
      $(".rowDel", wrap).addEventListener("click", function () {
        state.items.splice(i, 1);
        save();
        renderItems();
        render();
      });
      host.appendChild(wrap);
    });
    $("#itemsEmpty").hidden = state.items.length > 0;
  }

  /* ---------- examples ---------- */

  function loadExample(id) {
    var ex = C.examples(state.lang, todayISO()).filter(function (e) { return e.id === id; })[0];
    if (!ex) return;
    var inp = ex.input;
    state.details = Object.assign({ name: "", address: "", city: "", state: "", zip: "", reportDate: "", disputeDate: "", freeReport: "no" }, inp.details);
    state.items = inp.items.map(function (r) {
      return {
        creditor: r.creditor || "", account: r.account || "", type: r.type || "collection", status: r.status || "collection",
        balance: r.balance === null || r.balance === undefined ? "" : r.balance,
        dofd: r.dofd || "", eventDate: r.eventDate || "", opened: r.opened || "",
        bureaus: (r.bureaus || []).slice(), claim: r.claim || "none",
        disputedBefore: r.disputedBefore || "no", disputedDate: r.disputedDate || "", note: r.note || ""
      };
    });
    state.letterEdits = {};
    writeForm();
    renderItems();
    save();
    render();
  }

  /* ---------- render ---------- */

  function inputFor() {
    return {
      lang: state.lang,
      today: todayISO(),
      details: state.details,
      items: state.items.map(function (r) {
        return {
          creditor: r.creditor, account: r.account, type: r.type, status: r.status, balance: r.balance,
          dofd: r.dofd, eventDate: r.eventDate, opened: r.opened, bureaus: r.bureaus,
          claim: r.claim, disputedBefore: r.disputedBefore, disputedDate: r.disputedDate, note: r.note
        };
      })
    };
  }

  function render() {
    var res = C.assess(inputFor());
    window.__BUREAU_RES__ = res;
    renderVerdict(res);
    renderLedger(res);
    renderDeadlines(res);
    renderPack(res);
    renderLetter(res);
  }

  function tierText(res) { return state.lang === "ko" ? res.tierName.ko : res.tierName.en; }
  function actionLabel(id) { var a = C.actionById(id); return state.lang === "ko" ? a.ko : a.en; }
  function claimLabel(id) { var c = C.claimById(id); return state.lang === "ko" ? c.ko : c.en; }
  function bureauShort(b) { var r = C.reportById(b); if (!r) return ""; return state.lang === "ko" ? r.ko : r.name; }
  function bureauList(bureaus) { return bureaus.map(function (b) { return bureauShort(b); }).join(" · "); }

  function renderVerdict(res) {
    var empty = res.itemCount === 0;
    $("#verdictEmpty").hidden = !empty;
    $("#verdictBody").hidden = empty;
    if (empty) return;

    var tier = $("#verdictTier");
    tier.textContent = tierText(res);
    tier.setAttribute("data-tier", res.tier);

    $("#verdictNumber").textContent = money(res.totals.disputed);
    $("#verdictNumber").style.color = res.totals.disputed > 0 ? "var(--accent)" : "";

    var sub;
    if (res.disputedCount > 0) {
      sub = L(
        res.disputedCount + (res.disputedCount === 1 ? " item" : " items") + " in dispute of " + res.itemCount +
          " · " + res.totals.bureausHit + (res.totals.bureausHit === 1 ? " bureau" : " bureaus") +
          " · " + res.sendNow.length + (res.sendNow.length === 1 ? " letter" : " letters") + " to send",
        res.itemCount + "개 중 " + res.disputedCount + "개 항목이 이의 대상 · 신용국 " + res.totals.bureausHit +
          "곳 · 보낼 편지 " + res.sendNow.length + "통"
      );
    } else if (res.totals.missing > 0) {
      sub = L("an item needs a date before the reporting period can be worked out", "보고 기간을 계산하려면 항목에 날짜가 필요합니다");
    } else {
      sub = L("no item is disputed against the dates you entered", "입력한 날짜와 대조해 다툴 항목이 없습니다");
    }
    $("#verdictSub").textContent = sub;

    var say;
    if (res.totals.block > 0) {
      say = L(
        "Identity theft: the bureau must block the item within 4 business days of receiving proof of identity, the identity theft report, the identification of the information and your statement (15 U.S.C. 1681c-2(a)).",
        "명의 도용: 신분 증빙, 명의 도용 보고서, 해당 정보 표시, 진술서를 받은 뒤 영업일 4일 안에 차단해야 합니다(15 U.S.C. 1681c-2(a))."
      );
    } else if (res.totals.obsolete > 0) {
      say = L(
        "Past the reporting period: " + res.totals.obsolete + (res.totals.obsolete === 1 ? " item" : " items") + ", " +
          money(res.totals.obsoleteAmount) + ", should be deleted under 15 U.S.C. 1681i(a)(5)(A). Send the bureau dispute and cite the date the period ended.",
        "보고 기간이 지났습니다: " + res.totals.obsolete + "개 항목, " + money(res.totals.obsoleteAmount) +
          "은 15 U.S.C. 1681i(a)(5)(A)에 따라 삭제되어야 합니다. 이의 편지를 보내고 기간이 끝난 날짜를 적으세요."
      );
    } else if (res.disputedCount > 0) {
      say = L(
        "The bureau that receives your dispute has 30 days to reinvestigate, or 45 days if the dispute is based on your free annual report (15 U.S.C. 1681i(a)(1), 1681j(a)(3)). Results are due within 5 business days after the investigation is completed.",
        "이의를 받은 신용국은 30일 안에 재조사해야 하고, 무료 연례 보고서를 보고 다툰 경우 45일입니다(15 U.S.C. 1681i(a)(1), 1681j(a)(3)). 결과는 조사 완료 뒤 영업일 5일 안에 옵니다."
      );
    } else {
      say = L(
        "Every item matches the dates you entered: nothing here reaches a reporting period end or needs a dispute. Keep the ledger as your record.",
        "모든 항목이 입력한 날짜와 맞습니다. 보고 기간이 끝난 항목도, 이의를 제기할 항목도 없습니다. 장부를 기록으로 남기세요."
      );
    }
    if (res.totals.verifiedBefore > 0) {
      say += " " + L(
        "An item came back verified before: ask for the description of the verification procedure within 15 days (15 U.S.C. 1681i(a)(7)), then the CFPB complaint.",
        "이전에 '확인됨'으로 돌아온 항목이 있습니다. 15일 안에 검증 절차 설명을 요청하고(15 U.S.C. 1681i(a)(7)), 그다음 CFPB 민원을 넣으세요."
      );
    }
    $("#verdictSay").textContent = say;

    $("#kpiRow").innerHTML =
      "<div><b>" + esc(money(res.totals.disputed)) + "</b><span>" + esc(L("in dispute", "이의 금액")) + "</span></div>" +
      "<div><b>" + esc(String(res.sendNow.length)) + "</b><span>" + esc(L("letters to send now", "지금 보낼 편지")) + "</span></div>" +
      "<div><b>" + esc(String(res.totals.bureausHit)) + "</b><span>" + esc(L("bureaus to write", "쓸 신용국")) + "</span></div>";

    var rows = [
      [L("Items on the ledger", "장부의 항목"), String(res.itemCount)],
      [L("Items in dispute", "이의 항목"), String(res.disputedCount)],
      [L("Total balance in dispute", "이의 잔액 합계"), money(res.totals.disputed)],
      [L("Past the reporting period", "보고 기간 경과"), String(res.totals.obsolete) + " · " + money(res.totals.obsoleteAmount)],
      [L("Identity theft blocks", "명의 도용 차단"), String(res.totals.block)],
      [L("Items with a date missing", "날짜가 빠진 항목"), String(res.totals.missing)],
      [L("Past period within 180 days", "180일 안에 기간 만료"), String(res.totals.nearEnd)],
      [L("Letters to send now", "지금 보낼 편지"), String(res.sendNow.length)],
      [L("Letters if verified again", "다시 확인되면 보낼 편지"), String(res.escalation.length)]
    ];
    $("#verdictKv").innerHTML = rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd><b>" + esc(r[1]) + "</b></dd>";
    }).join("");

    var reasons = [];
    reasons.push(L(
      "The reporting period runs on the dates the item carries: 7 years from the first delinquency, and for a collection or charge-off the 7 years begins 180 days after it (15 U.S.C. 1681c(a)(4), (c)(1)). Bankruptcy: 10 years. Today is " + longDate(res.today) + ".",
      "보고 기간은 항목이 가진 날짜로 셉니다. 첫 연체일부터 7년이고, 추심·대손은 그 첫 연체일에서 180일이 지난 날부터 7년을 셉니다(15 U.S.C. 1681c(a)(4), (c)(1)). 파산은 10년입니다. 오늘은 " + longDate(res.today) + "입니다."
    ));
    res.items.forEach(function (r) {
      if (r.action === "none") return;
      var who = (r.creditor || L("Item ", "항목 ") + r.no) + (r.account ? " (" + r.account + ")" : "");
      var periodTxt = r.endDate
        ? L("period ends " + longDate(r.endDate) + (r.daysToEnd < 0 ? " (past by " + Math.abs(r.daysToEnd) + " days)" : " (in " + r.daysToEnd + " days)"),
          "기간 종료 " + longDate(r.endDate) + (r.daysToEnd < 0 ? " (" + Math.abs(r.daysToEnd) + "일 지남)" : " (" + r.daysToEnd + "일 남음)"))
        : L("no period date on the item", "항목에 기간 날짜 없음");
      reasons.push(who + ": " + claimLabel(r.claim) + " · " + actionLabel(r.action) + " · " + periodTxt + " · " +
        L("disputed ", "이의 ") + money(r.disputed) + (r.bureaus.length ? " · " + bureauList(r.bureaus) : " · " + L("no bureau selected", "신용국 미선택")) + ".");
    });
    if (res.totals.missing > 0) {
      reasons.push(L(
        "An item marked too old, re-aged or wrong dates needs its date of first delinquency (or event date) before the period can be tested. Enter it on the item.",
        "기한 지남·연체일 재설정·날짜 오류로 표시한 항목은 보고 기간을 따져 보려면 첫 연체일(또는 사건일)이 필요합니다. 항목에 넣어 주세요."
      ));
    }
    reasons.push(L(
      "Arithmetic on the dates and amounts you entered. Bureau does not pull a credit report, does not read one, does not decide whether an item is accurate, and this is not legal advice.",
      "직접 입력한 날짜와 금액으로 한 계산입니다. Bureau는 신용보고서를 조회하거나 읽지 않고, 항목의 정확 여부를 판단하지 않으며, 법률 자문이 아닙니다."
    ));
    $("#reasonList").innerHTML = reasons.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");

    // per-item foot lines in the editor
    var cards = $$("#items .itemCard");
    res.items.forEach(function (r, i) {
      var el = cards[i];
      if (!el) return;
      var box = $(".itStatusLine", el);
      if (box) {
        box.textContent = r.action === "none"
          ? ""
          : actionLabel(r.action) + " · " + money(r.disputed) + (r.endDate ? " · " + (r.daysToEnd < 0 ? L(Math.abs(r.daysToEnd) + " days past the period", "기간 경과 " + Math.abs(r.daysToEnd) + "일") : L("period ends " + longDate(r.endDate), "기간 종료 " + longDate(r.endDate))) : "");
        box.className = "itStatusLine" + (r.action !== "none" ? " on" : "");
      }
      var why = $(".itWhy", el);
      if (why) why.textContent = r.claim !== "none" ? claimLabel(r.claim) : "";
    });
  }

  function renderLedger(res) {
    var body = $("#ledgerBody");
    if (!res.items.length) {
      body.innerHTML = "<tr><td colspan=\"10\" style=\"color:var(--ink-3)\">" + esc(L("No items yet.", "아직 항목이 없습니다.")) + "</td></tr>";
      $("#ledgerMeta").textContent = "";
      $("#ledgerSum").innerHTML = "";
      $("#ledgerNote").textContent = "";
      return;
    }
    $("#ledgerMeta").textContent = L(
      "report dated " + (state.details.reportDate ? longDate(state.details.reportDate) : "not entered") +
        " · mail date " + (state.details.disputeDate ? longDate(state.details.disputeDate) : "today") +
        " · " + (res.freeReport ? "free annual report: 45 days" : "30-day clock"),
      "보고서 날짜 " + (state.details.reportDate ? longDate(state.details.reportDate) : "미입력") +
        " · 발송일 " + (state.details.disputeDate ? longDate(state.details.disputeDate) : "오늘") +
        " · " + (res.freeReport ? "무료 연례 보고서: 45일" : "30일 기한")
    );
    body.innerHTML = res.items.map(function (r) {
      var active = r.action !== "none";
      var who = (r.creditor || L("Item ", "항목 ") + r.no) + (r.account ? " · " + L("ending ", "끝 ") + r.account : "") + (r.note ? " · " + r.note : "");
      var days;
      if (r.daysToEnd === null) days = "";
      else if (r.daysToEnd < 0) days = L(Math.abs(r.daysToEnd) + " days past", Math.abs(r.daysToEnd) + "일 지남");
      else days = L("in " + r.daysToEnd + " days", r.daysToEnd + "일 남음");
      return "<tr class=\"" + (active ? "isFlagged" : "") + "\">" +
        "<td class=\"num\">" + r.no + "</td>" +
        "<td class=\"svc\">" + esc(who) + "</td>" +
        "<td>" + esc((state.lang === "ko" ? r.typeName.ko : r.typeName.en) + " · " + (state.lang === "ko" ? r.statusName.ko : r.statusName.en)) + "</td>" +
        "<td>" + esc(r.bureaus.map(function (b) { return C.reportById(b).name.slice(0, 2).toUpperCase(); }).join(" ")) + "</td>" +
        "<td class=\"num\">" + esc(money(r.balance)) + "</td>" +
        "<td>" + esc(r.dofd || r.eventDate || "") + "</td>" +
        "<td>" + esc(r.endDate || "") + "</td>" +
        "<td class=\"issueCol\">" + esc(days) + "</td>" +
        "<td class=\"issueCol\">" + esc(active ? actionLabel(r.action) : "") + "</td>" +
        "<td class=\"num " + (active ? "short" : "zero") + "\">" + esc(active ? money(r.disputed) : money(0)) + "</td></tr>";
    }).join("") +
      "<tr class=\"totalRow\"><td></td><td>" + esc(L("Total", "합계")) + "</td><td></td><td></td>" +
      "<td class=\"num\">" + esc(money(res.totals.balance)) + "</td><td></td><td></td><td></td><td></td>" +
      "<td class=\"num short\">" + esc(money(res.totals.disputed)) + "</td></tr>";

    var chips = [
      [L("items", "항목"), String(res.itemCount)],
      [L("in dispute", "이의"), String(res.disputedCount)],
      [L("balance", "잔액"), money(res.totals.balance)],
      [L("disputed", "이의 금액"), money(res.totals.disputed)],
      [L("past the period", "기간 경과"), money(res.totals.obsoleteAmount)],
      [L("blocks", "차단"), money(res.totals.blockAmount)],
      [L("letters now", "지금 편지"), String(res.sendNow.length)],
      [L("if verified", "확인 시 편지"), String(res.escalation.length)]
    ];
    $("#ledgerSum").innerHTML = chips.map(function (c) {
      return "<span class=\"sumChip\"><b>" + esc(c[0]) + "</b>" + esc(c[1]) + "</span>";
    }).join("");

    var note = L(
      "Bureaus: EQ Equifax, EX Experian, TU TransUnion. First delinquency is the date the account first went unpaid and stayed unpaid; for a late payment it is the date of the late payment. The period end is 180 days plus 7 years after a collection or charge-off, 7 years after a late payment or judgment, 7 years after a paid tax lien, 7 years after a repossession or foreclosure, and 10 years after a bankruptcy order.",
      "신용국: EQ 에퀴팩스, EX 엑스페리안, TU 트랜스유니언. 첫 연체일은 계정이 처음 미납 상태로 남은 날짜이고, 연체 기록은 그 연체가 생긴 날입니다. 기간 종료는 추심·대손이면 첫 연체일 + 180일 + 7년, 연체·판결은 7년, 납부한 세금 유치권은 7년, 차량 회수·주택 압류는 7년, 파산은 10년입니다."
    );
    $("#ledgerNote").textContent = note;
  }

  function renderDeadlines(res) {
    var list = C.deadlines(inputFor(), res);
    var host = $("#deadlineList");
    if (!host) return;
    host.innerHTML = list.map(function (d) {
      var dateTxt = d.date ? longDate(d.date) : L("no date: rule only", "날짜 없음: 규칙만");
      var leftTxt = "";
      if (d.date) {
        if (d.daysLeft === 0) leftTxt = L("due today", "오늘 마감");
        else if (d.daysLeft > 0) leftTxt = L("in " + d.daysLeft + (d.daysLeft === 1 ? " day" : " days"), d.daysLeft + "일 남음");
        else leftTxt = L(Math.abs(d.daysLeft) + " days ago", Math.abs(d.daysLeft) + "일 지남");
      }
      var cls = d.date && d.daysLeft !== null && d.daysLeft < 0 ? "past" : (d.date && d.daysLeft !== null && d.daysLeft <= 14 ? "soon" : "");
      return '<li class="' + cls + '">' +
        '<div class="dlDate"><b>' + esc(dateTxt) + "</b><span>" + esc(leftTxt) + "</span></div>" +
        '<div class="dlBody"><p>' + esc(state.lang === "ko" ? d.ko : d.en) + "</p>" +
        (d.cite ? '<span class="dlCite">' + esc(d.cite) + "</span>" : "") + "</div></li>";
    }).join("");
    var note = $("#deadlineNote");
    if (note) {
      note.textContent = L(
        "Dates are counted from the mailing date you entered (today if blank). Delivery adds 2 to 5 days in practice, so these are the earliest possible dates. Business-day counts skip weekends only; federal holidays are not modelled. The FCRA sets federal minimums and a state may add its own rule.",
        "날짜는 입력한 발송일(비어 있으면 오늘)부터 셉니다. 실제 배달에 2~5일이 걸리므로 아래는 가장 이른 날짜입니다. 영업일 계산은 주말만 빼고 연방 공휴일은 반영하지 않았습니다. FCRA는 연방 최소 기준이고 주법이 별도 규정을 더할 수 있습니다."
      );
    }
  }

  function renderPack(res) {
    var ev = C.evidence(state.lang);
    var checked = state.evidence || [];
    $("#evidenceList").innerHTML = ev.map(function (e) {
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
    return C.letter(kind, state.details, res, state.lang, { bureau: state.letterBureau });
  }

  var LETTER_NOTE = {
    bureau: {
      en: "Send one to each bureau that shows the item, by certified mail with return receipt. Switch the bureau below to change the letter. The 30-day clock starts when the bureau receives it; 45 days if the dispute is based on your free annual report.",
      ko: "항목이 나타난 신용국마다 한 통씩 수신 확인이 되는 증명 우편으로 보내세요. 아래에서 신용국을 바꾸면 편지가 바뀝니다. 30일 기한은 신용국이 편지를 받은 날부터 시작하고, 무료 연례 보고서를 보고 다툰 경우 45일입니다."
    },
    furnisher: {
      en: "A direct dispute goes to the company that furnished the account (15 U.S.C. 1681s-2(a)(8); 12 CFR 1022.43). Send each furnisher its own letter with only its items.",
      ko: "직접 이의는 계정 정보를 제공한 회사에 보냅니다(15 U.S.C. 1681s-2(a)(8), 12 CFR 1022.43). 정보 제공자마다 자기 항목만 담은 편지를 따로 보내세요."
    },
    block: {
      en: "Use when an account was opened by someone else. The bureau must block within 4 business days of receiving proof of identity, the identity theft report, the identification of the information and your statement (15 U.S.C. 1681c-2(a)).",
      ko: "다른 사람이 계정을 열었을 때 씁니다. 신분 증빙, 명의 도용 보고서, 정보 표시, 진술서를 받은 뒤 영업일 4일 안에 차단해야 합니다(15 U.S.C. 1681c-2(a))."
    },
    moved: {
      en: "After a verified result: the bureau must describe the procedure and name the furnisher it contacted within 15 days (15 U.S.C. 1681i(a)(7)).",
      ko: "확인됨 결과 뒤에 씁니다. 신용국은 15일 안에 절차를 설명하고 연락한 정보 제공자를 밝혀야 합니다(15 U.S.C. 1681i(a)(7))."
    },
    cfpb: {
      en: "File at consumerfinance.gov/complaint after the bureau has answered the dispute. Companies generally respond in 15 days, with a final response within 60 days.",
      ko: "신용국이 이의에 답한 뒤 consumerfinance.gov/complaint에 접수합니다. 회사는 보통 15일 안에 답하고 최종 답변은 60일 안에 옵니다."
    },
    followup: {
      en: "After a verified result or no answer: new evidence, the same request, a description of the procedure, and a note that the CFPB and 15 U.S.C. 1681n and 1681o remedies are next.",
      ko: "확인됨 결과가 오거나 답이 없을 때 씁니다. 새 증빙과 같은 요청, 절차 설명 요구, 그리고 CFPB와 15 U.S.C. 1681n·1681o 구제 절차로 이어질 수 있다는 점을 적습니다."
    }
  };

  function renderLetter(res) {
    if (res.itemCount === 0) {
      $("#letterSubject").textContent = "";
      $("#letterOut").value = "";
      $("#letterNote").textContent = L("Add at least one item to build the letter.", "편지를 만들려면 최소 한 항목을 추가하세요.");
      $("#deadlineRow").innerHTML = "";
      return;
    }
    var kind = state.letterKind;
    var note = LETTER_NOTE[kind] || LETTER_NOTE.bureau;
    $("#letterNote").textContent = state.lang === "ko" ? note.ko : note.en;
    $("#letterSubject").textContent = L("Subject: ", "제목: ") + C.letterSubject(kind, state.details, res, state.lang, { bureau: state.letterBureau });
    $("#letterOut").value = currentLetter(res);
    $("#letterOut").lang = state.lang;

    var list = C.deadlines(inputFor(), res).filter(function (d) { return d.date && !d.info; }).slice(0, 5);
    $("#deadlineRow").innerHTML = list.map(function (d) {
      return "<span class=\"deadlineChip\"><b>" + esc(longDate(d.date)) + "</b>" +
        esc((state.lang === "ko" ? d.ko : d.en).split(":")[0]) + "</span>";
    }).join("");
  }

  /* ---------- print sheet ---------- */

  function populateSheet() {
    var res = C.assess(inputFor());
    if (res.itemCount === 0) return;
    var d = state.details || {};
    $("#sheetTitle").textContent = L("Bureau: the credit report dispute sheet", "Bureau: 신용보고서 이의 시트");
    $("#sheetMeta").textContent = [
      (d.name || "").trim(), [d.address, d.city, d.state, d.zip].filter(Boolean).join(" "),
      d.reportDate ? L("report ", "보고서 ") + longDate(d.reportDate) : "",
      d.disputeDate ? L("mail ", "발송 ") + longDate(d.disputeDate) : "",
      res.today ? longDate(res.today) : ""
    ].filter(Boolean).join(" · ");
    $("#sheetLead").innerHTML =
      "<div><span>" + esc(L("in dispute", "이의 금액")) + "</span><b>" + esc(money(res.totals.disputed)) + "</b></div>" +
      "<div><span>" + esc(L("past the period", "기간 경과")) + "</span><b>" + esc(money(res.totals.obsoleteAmount)) + "</b></div>" +
      "<div><span>" + esc(L("letters to send", "보낼 편지")) + "</span><b>" + esc(String(res.sendNow.length)) + "</b></div>";
    $("#sheetTableHead").textContent = L("Items in dispute", "이의 항목");
    var head = "<tr><th>#</th><th>" + esc(L("Creditor", "채권자")) + "</th><th>" + esc(L("Bureaus", "신용국")) + "</th><th>" + esc(L("Balance", "잔액")) +
      "</th><th>" + esc(L("First delinquency", "첫 연체일")) + "</th><th>" + esc(L("Period ends", "기간 종료")) + "</th><th>" + esc(L("Action", "조치")) + "</th><th>" + esc(L("Disputed", "이의 금액")) + "</th></tr>";
    var rows = res.items.map(function (r) {
      var active = r.action !== "none";
      return "<tr><td>" + r.no + "</td><td>" + esc((r.creditor || "") + (r.account ? " (" + r.account + ")" : "")) + "</td><td>" +
        esc(r.bureaus.map(function (b) { return C.reportById(b).name.slice(0, 2).toUpperCase(); }).join(" ")) + "</td><td class=\"num\">" + esc(money(r.balance)) +
        "</td><td>" + esc(r.dofd || r.eventDate || "") + "</td><td>" + esc(r.endDate || "") + "</td><td>" + esc(active ? actionLabel(r.action) : "") +
        "</td><td class=\"num\">" + esc(active ? money(r.disputed) : money(0)) + "</td></tr>";
    }).join("");
    $("#sheetTable").innerHTML = head + rows +
      "<tr><td></td><td><b>" + esc(L("Total", "합계")) + "</b></td><td></td><td class=\"num\">" + esc(money(res.totals.balance)) + "</td><td></td><td></td><td></td><td class=\"num\">" + esc(money(res.totals.disputed)) + "</td></tr>";
    $("#sheetReasonsHead").textContent = L("What decides it", "무엇이 결정하는가");
    $("#sheetReasons").innerHTML = [
      L("7 years from the first delinquency; for a collection or charge-off the 7 years begins 180 days after it (15 U.S.C. 1681c(a)(4), (c)(1)). Bankruptcy 10 years.", "첫 연체일부터 7년, 추심·대손은 그 첫 연체일에서 180일이 지난 날부터 7년(15 U.S.C. 1681c(a)(4), (c)(1)). 파산은 10년."),
      L("Bureau reinvestigation: 30 days from receipt; 45 if based on the free annual report (15 U.S.C. 1681i(a)(1), 1681j(a)(3)). Results within 5 business days after completion.", "신용국 재조사: 받은 날부터 30일, 무료 연례 보고서면 45일(15 U.S.C. 1681i(a)(1), 1681j(a)(3)). 결과는 완료 뒤 영업일 5일 안."),
      L("Arithmetic on the dates and amounts entered. Not legal advice.", "직접 입력한 날짜와 금액으로 한 계산입니다. 법률 자문이 아닙니다.")
    ].map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    $("#sheetDatesHead").textContent = L("Deadlines", "마감일");
    var dl = C.deadlines(inputFor(), res).filter(function (x) { return x.date && !x.info; }).slice(0, 5);
    $("#sheetDates").textContent = dl.map(function (x) { return longDate(x.date) + ": " + (state.lang === "ko" ? x.ko : x.en); }).join(" · ");
    $("#sheetLetterHead").textContent = L("Letter subject", "편지 제목");
    $("#sheetSubject").textContent = C.letterSubject(state.letterKind, state.details, res, state.lang, { bureau: state.letterBureau });
    $("#sheetFoot").textContent = L("Bureau · free credit report error desk · nothing leaves the tab", "Bureau · 무료 신용보고서 오류 데스크 · 탭 밖으로 나가지 않음");
    $("#sheetWarn").textContent = L("Not legal advice. Confirm dates and state rules with the report and the bureau before you rely on them.", "법률 자문이 아닙니다. 의존하기 전에 보고서와 신용국에서 날짜와 주법을 확인하세요.");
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
    if (res.itemCount === 0) return;
    copyText($("#letterOut").value, btn);
  }

  function downloadIcs() {
    var res = C.assess(inputFor());
    if (res.itemCount === 0) return;
    download("bureau-dates.ics", C.ics(res, state.details, { lang: state.lang }), "text/calendar");
  }

  function downloadCsv() {
    var res = C.assess(inputFor());
    if (res.itemCount === 0) return;
    download("bureau-report.csv", C.csv(res, state.lang), "text/csv");
  }

  function downloadJson() {
    download("bureau-case.json", C.exportCase(state), "application/json");
  }

  function importJson(file) {
    var note = $("#importNote");
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var back = C.importCase(String(reader.result || ""));
      if (!back) {
        if (note) note.textContent = L("That file is not a Bureau case.", "Bureau 사건 파일이 아닙니다.");
        return;
      }
      var keepLang = state.lang;
      state = back;
      if (keepLang === "ko") state.lang = "ko";
      writeForm();
      renderItems();
      save();
      render();
      if (note) note.textContent = L("Case loaded: " + state.items.length + " items.", "사건을 불러왔습니다: " + state.items.length + "개 항목.");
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
        renderItems();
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

    ["#dName", "#dAddress", "#dCity", "#dState", "#dZip", "#dReportDate", "#dDisputeDate", "#freeReport"].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      var ev = el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(ev, function () {
        readForm();
        state.letterEdits = {};
        save();
        render();
      });
    });

    $("#addItem").addEventListener("click", function () {
      state.items.push(blankItem());
      save();
      renderItems();
      render();
    });

    $("#clearBtn").addEventListener("click", function () {
      var lang = state.lang;
      state = blankState();
      state.lang = lang;
      writeForm();
      renderItems();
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
    var lb = $("#letterBureau");
    if (lb) lb.addEventListener("change", function () {
      state.letterBureau = this.value;
      save();
      render();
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
    renderItems();
    bind();
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
