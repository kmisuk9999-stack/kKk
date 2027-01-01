/* ------------------------------------------------------------------
   Carousel: page controller. Reads and writes localStorage only;
   no network requests, no analytics, no third-party code.
   The case lives in this tab; nothing is uploaded.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.CarouselCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "carousel.v1";
  var TITLES = {
    en: "Carousel: your bag missed the flight. The claim is already on the clock.",
    ko: "Carousel: 가방이 함께 오지 않았습니다. 청구 시계는 이미 돌고 있습니다."
  };

  /* ?today=YYYY-MM-DD pins the counting day (used by the tests and the curious). */
  var qs = new URLSearchParams(location.search);
  var pinnedToday = C.validDate(qs.get("today")) ? qs.get("today") : "";
  function today() { return pinnedToday || C.todayISO(); }

  var state = {
    lang: "en",
    input: C.emptyInput()
  };

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  var HINTS = {
    montreal: {
      en: "Departure and destination in different countries: the Montreal Convention applies.",
      ko: "출발지와 도착지가 다른 나라: 몬트리올 협약이 적용됩니다."
    },
    "eu-uk": {
      en: "A flight inside the EU or the UK: Regulation (EC) 889/2002 applies the treaty rules.",
      ko: "EU·영국 안의 비행: 규정 (EC) 889/2002가 협약 규칙을 적용합니다."
    },
    canada: {
      en: "A flight inside Canada: APPR s.23 applies the treaty rules to lost and damaged bags.",
      ko: "캐나다 안의 비행: APPR 제23조가 분실·손상 수하물에 협약 규칙을 적용합니다."
    },
    us: {
      en: "A flight inside the United States: US$4,700 cap, no fixed federal deadline.",
      ko: "미국 안의 비행: US$4,700 한도, 연방이 정한 기한은 없습니다."
    },
    other: {
      en: "Another country's domestic flight: the airline's conditions of carriage decide.",
      ko: "다른 나라의 국내선: 항공사 운송약관이 정합니다."
    }
  };

  /* ---------- storage ---------- */

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state.input)); } catch (e) { /* private mode */ }
  }

  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    state.input = C.sanitizeInput(raw);
    if (raw && raw.lang) state.lang = state.input.lang;
  }

  /* ---------- selects ---------- */

  function rebuildRegimeOptions() {
    var sel = $("#regimeSelect");
    var keep = state.input.regime;
    var html = "";
    C.REGIMES.forEach(function (r) { html += '<option value="' + r.id + '">' + esc(r.short[state.lang]) + "</option>"; });
    sel.innerHTML = html;
    sel.value = keep;
  }

  function rebuildEventOptions() {
    var sel = $("#eventSelect");
    var keep = state.input.event;
    var html = "";
    C.EVENTS.forEach(function (e) { html += '<option value="' + e.id + '">' + esc(e[state.lang]) + "</option>"; });
    sel.innerHTML = html;
    sel.value = keep;
  }

  /* ---------- the rows editor ---------- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function expenseRow(r, i) {
    var row = el("div", "row");
    row.dataset.idx = i;

    var label = el("input", "row__label");
    label.type = "text"; label.maxLength = 80; label.autocomplete = "off";
    label.placeholder = L("What you bought", "무엇을 샀나");
    label.setAttribute("aria-label", L("What you bought", "무엇을 샀나"));
    label.value = r.label;

    var cat = el("select", "row__cat");
    cat.setAttribute("aria-label", L("Kind", "종류"));
    C.EXPENSE_CATS.forEach(function (c) {
      var o = document.createElement("option"); o.value = c.id; o.textContent = c[state.lang]; cat.appendChild(o);
    });
    cat.value = r.cat;

    var amount = el("input", "row__amount");
    amount.type = "number"; amount.min = "0"; amount.step = "0.01"; amount.inputMode = "decimal";
    amount.placeholder = L("Amount", "금액");
    amount.setAttribute("aria-label", L("Amount", "금액"));
    amount.value = r.amount > 0 ? String(r.amount) : "";

    var chk = el("label", "row__chk");
    var cb = el("input", "row__receipt"); cb.type = "checkbox"; cb.checked = r.receipt !== false;
    chk.appendChild(cb); chk.appendChild(document.createTextNode(L("receipt", "영수증")));

    var del = el("button", "row__del", "×");
    del.type = "button"; del.setAttribute("aria-label", L("Remove this expense", "이 지출 삭제"));
    del.title = L("Remove", "삭제");

    row.appendChild(label); row.appendChild(cat); row.appendChild(amount); row.appendChild(chk); row.appendChild(del);
    return row;
  }

  function contentRow(r, i) {
    var row = el("div", "row row--content");
    row.dataset.idx = i;

    var label = el("input", "row__label");
    label.type = "text"; label.maxLength = 80; label.autocomplete = "off";
    label.placeholder = L("Item (suitcase, coat, camera)", "물건 (캐리어, 코트, 카메라)");
    label.setAttribute("aria-label", L("Item", "물건"));
    label.value = r.label;

    var price = el("input", "row__price");
    price.type = "number"; price.min = "0"; price.step = "0.01"; price.inputMode = "decimal";
    price.placeholder = L("Paid", "산 가격");
    price.setAttribute("aria-label", L("Price paid", "산 가격"));
    price.value = r.price > 0 ? String(r.price) : "";

    var age = el("input", "row__age");
    age.type = "number"; age.min = "0"; age.step = "0.5"; age.inputMode = "decimal";
    age.placeholder = L("Years old", "사용 연수");
    age.setAttribute("aria-label", L("Years old", "사용 연수"));
    age.value = r.age > 0 ? String(r.age) : "";

    var chk = el("label", "row__chk");
    var cb = el("input", "row__proof"); cb.type = "checkbox"; cb.checked = r.proof !== false;
    chk.appendChild(cb); chk.appendChild(document.createTextNode(L("invoice", "증빙")));

    var del = el("button", "row__del", "×");
    del.type = "button"; del.setAttribute("aria-label", L("Remove this item", "이 물건 삭제"));
    del.title = L("Remove", "삭제");

    row.appendChild(label); row.appendChild(price); row.appendChild(age); row.appendChild(chk); row.appendChild(del);
    return row;
  }

  function renderExpenseRows() {
    var box = $("#expenseRows");
    box.innerHTML = "";
    state.input.expenses.forEach(function (r, i) { box.appendChild(expenseRow(r, i)); });
  }

  function renderContentRows() {
    var box = $("#contentRows");
    box.innerHTML = "";
    state.input.contents.forEach(function (r, i) { box.appendChild(contentRow(r, i)); });
  }

  function toggleBlocks() {
    var ev = state.input.event;
    $("#expenseBlock").hidden = !(ev === "delayed" || ev === "lost");
    $("#contentBlock").hidden = !(ev === "lost" || ev === "damaged" || ev === "pilfered");
  }

  /* ---------- the panel ---------- */

  var DOT = { pass: "✓", warn: "!", fail: "×" };

  function checkRow(level, label, value, hint) {
    return '<li class="check" data-level="' + level + '">' +
      '<span class="check__dot" aria-hidden="true">' + DOT[level] + "</span>" +
      "<div><span class=\"check__label\">" + esc(label) + "</span>" +
      '<span class="check__value">' + esc(value) + "</span>" +
      (hint ? '<span class="check__hint">' + esc(hint) + "</span>" : "") +
      "</div></li>";
  }

  function levelFor(stateName) {
    if (stateName === "passed") return "fail";
    if (stateName === "today" || stateName === "soon") return "warn";
    return "pass";
  }

  function deadlineWords(d) {
    if (d.daysLeft < 0) return L(Math.abs(d.daysLeft) + " days ago", Math.abs(d.daysLeft) + "일 지남");
    if (d.daysLeft === 0) return L("today", "오늘");
    if (d.daysLeft === 1) return L("1 day left", "1일 남음");
    return L(d.daysLeft + " days left", d.daysLeft + "일 남음");
  }

  function capText(e, c) {
    if (e.cap.kind === "sdr") {
      var s = L("1,519 SDR per passenger", "승객 1인당 1,519 SDR");
      if (c.capLocal !== null) s += L(" = " + C.fmtMoney(c.capLocal, c.currency) + " at " + e.cap.rate, " = " + C.fmtMoney(c.capLocal, c.currency) + " (환율 " + e.cap.rate + ")");
      else s += L(" (type today's SDR rate to convert)", " (오늘 SDR 환율을 적으면 환산됩니다)");
      return s;
    }
    if (e.cap.kind === "fixed") return L("US$4,700 per passenger (14 CFR 254.4)", "승객 1인당 US$4,700 (14 CFR 254.4)");
    return L("Set by the airline's conditions of carriage", "항공사 운송약관이 정함");
  }

  function render() {
    var input = state.input;
    var t = today();
    var e = C.evaluate(input, t);
    var c = C.computeClaim(input, e);

    /* the rule table follows the case */
    $$("#ruleRows tr").forEach(function (tr) {
      tr.classList.toggle("is-on", tr.getAttribute("data-regime") === e.regime.id);
    });

    /* the SDR rate field only matters where a SDR cap applies */
    $("#sdrField").hidden = e.cap.kind !== "sdr";

    /* row counters */
    $("#expenseCount").textContent = input.expenses.length
      ? L(input.expenses.length + " items · " + C.fmtMoney(c.expenseTotal, c.currency),
          input.expenses.length + "건 · " + C.fmtMoney(c.expenseTotal, c.currency))
      : L("none yet", "아직 없음");
    $("#contentCount").textContent = input.contents.length
      ? L(input.contents.length + " items · worth today " + C.fmtMoney(c.contentsWorth, c.currency),
          input.contents.length + "개 · 오늘 가치 " + C.fmtMoney(c.contentsWorth, c.currency))
      : L("none yet", "아직 없음");

    /* the status pill */
    var status = $("#resStatus");
    var pill = "", pillState = "empty";
    if (e.code === "empty") { pill = L("NO FLIGHT DATE", "도착일 없음"); pillState = "empty"; }
    else if (e.code === "waiting") { pill = L("DAY " + e.daysSinceArrival + " OF 21", "21일 중 " + e.daysSinceArrival + "일째"); pillState = "check"; }
    else if (e.code === "onclock") { pill = L("ON THE CLOCK", "기한 진행 중"); pillState = "ready"; }
    else if (e.code === "soon") { pill = L("LAST DAYS", "마감 임박"); pillState = "check"; }
    else if (e.code === "today") { pill = L("DUE TODAY", "오늘 마감"); pillState = "adjust"; }
    else if (e.code === "passed") { pill = L("WINDOW CLOSED", "기한 지남"); pillState = "adjust"; }
    else if (e.code === "lost") { pill = L("TREATED AS LOST", "분실로 봄"); pillState = "adjust"; }
    else { pill = L("FILE IN WRITING", "서면으로 청구"); pillState = "check"; }
    status.textContent = pill;
    status.setAttribute("data-status", pillState);

    /* the big number: days left on the next clock */
    var amount = $("#resAmount");
    var sub = $("#resSub");
    var html = "", subText = "";
    if (e.code === "empty") {
      html = "…";
      subText = L("Add the arrival date and the clocks start counting.", "도착일을 넣으면 기한을 세기 시작합니다.");
    } else if (e.code === "open") {
      html = "<span>" + esc(C.fmtMoney(c.total, c.currency)) + "</span>";
      subText = L("claimed, in writing, with no fixed federal date: send the letter now.", "지금 서면으로 청구하세요. 연방이 정한 기한은 없습니다.");
    } else if (e.code === "passed") {
      html = "<span>0</span><small>" + esc(L("days", "일")) + "</small>";
      subText = L("the written window closed on " + C.fmtDate(e.primary.dateISO, state.lang) + ".", "서면 기한이 " + C.fmtDate(e.primary.dateISO, state.lang) + "에 지났습니다.");
    } else {
      html = "<span>" + e.primary.daysLeft + "</span><small>" + esc(L("days", "일")) + "</small>";
      var due = C.fmtDate(e.primary.dateISO, state.lang);
      if (e.phase === "waiting") subText = L("until the bag is treated as lost, on " + due + ". Claim the expenses now.", due + "에 분실로 보기까지 남은 날입니다. 비용 청구는 지금 하세요.");
      else if (e.code === "lost") subText = L("until the two-year court time limit on " + due + ". Send the claim for the loss now.", due + "의 2년 소송 기한까지 남은 날입니다. 분실 청구는 지금 보내세요.");
      else if (e.effectiveEvent === "damaged" || e.effectiveEvent === "pilfered") subText = L("left to send the written complaint for damage, due " + due + ".", due + "까지 파손 서면 이의가 남은 날입니다.");
      else subText = L("left to send the written claim for delay expenses, due " + due + ".", due + "까지 지연 비용 서면 청구가 남은 날입니다.");
    }
    amount.innerHTML = html;
    sub.textContent = subText;

    /* the checks */
    var rows = [];

    /* 1. the rule that applies */
    var ruleHint = "";
    if (e.regime.id === "eu-uk") ruleHint = L("A higher limit is possible by declaring the bag's value at check-in and paying a supplementary fee (EC 889/2002 Art. 3a); the Annex notice sets 7 days for damage and 21 days for delay in writing.", "체크인 때 가방 가치를 신고하고 추가 요금을 내면 한도를 높일 수 있습니다(EC 889/2002 제3a조). 부속 공지는 서면 이의를 파손 7일, 지연 21일로 정합니다.");
    rows.push(checkRow("pass", L("Rule that applies", "적용되는 규칙"), e.regime.name[state.lang] + " · " + e.event[state.lang === "ko" ? "longKo" : "longEn"], ruleHint));

    /* 2. written claim deadline */
    if (e.code === "empty") {
      rows.push(checkRow("warn", L("Written claim due", "서면 청구 기한"), L("Add the arrival date", "도착일을 넣으세요"), ""));
    } else if (e.code === "open") {
      rows.push(checkRow("warn", L("Written claim due", "서면 청구 기한"), L("No fixed date: file at the airport and in writing now", "정해진 날 없음: 공항 신고와 서면 청구를 지금"), e.regime.delayHint[state.lang]));
    } else if (e.primary && e.primary.id === "sue") {
      rows.push(checkRow("pass", L("Written claim due", "서면 청구 기한"), L("No written complaint deadline for a lost bag. Send the claim now.", "분실 가방에는 서면 청구 기한이 따로 없습니다. 지금 청구하세요."), L("The date on the right is the court time limit.", "오른쪽 큰 숫자는 소송 기한입니다.")));
    } else if (e.primary) {
      rows.push(checkRow(levelFor(e.primary.state), L("Written claim due", "서면 청구 기한"), C.fmtDate(e.primary.dateISO, state.lang) + " · " + deadlineWords(e.primary), state.lang === "ko" ? e.primary.labelKo : e.primary.labelEn));
    }

    /* 3. treated as lost date (only where the rule has one and the bag is late or lost) */
    if (e.deemedLostDate && (e.event.id === "delayed" || e.event.id === "lost")) {
      var lostOn = null;
      e.deadlines.forEach(function (d) { if (d.id === "lost-on") lostOn = d; });
      var lostVal = C.fmtDate(e.deemedLostDate, state.lang) + (lostOn ? " · " + deadlineWords(lostOn) : "");
      var lostLevel = !lostOn ? "pass" : (lostOn.state === "passed" ? (e.event.id === "lost" || e.phase === "deemed-lost" ? "pass" : "fail") : levelFor(lostOn.state));
      rows.push(checkRow(lostLevel, L("Bag treated as lost on", "분실로 보는 날"), lostVal, L("A bag still missing after 21 days is treated as lost (Art. 17).", "21일이 지나도록 안 온 가방은 분실로 봅니다(제17조).")));
    }

    /* 4. court limit */
    if (e.sueBy) {
      rows.push(checkRow("pass", L("Court time limit", "소송 기한"), C.fmtDate(e.sueBy, state.lang), L("2 years from arrival (Art. 35) / APPR s.23.", "도착일부터 2년(제35조) / APPR 제23조.")));
    }

    /* 5. cap */
    rows.push(checkRow("pass", L("Liability cap", "배상 한도"), capText(e, c), e.regime.source));

    /* 6. bag fee */
    if (c.bagFee > 0) {
      rows.push(checkRow(c.feeLine > 0 ? "pass" : "warn", L("Baggage fee", "수하물 요금"),
        C.fmtMoney(c.bagFee, c.currency) + (c.feeLine > 0 ? L(" · claimed back", " · 청구에 포함") : L(" · not part of this rule", " · 이 규칙의 환급 대상 아님")),
        c.feeLine > 0 ? L("Added to the claim as its own line.", "청구서에 별도 항목으로 들어갑니다.") : L("US 14 CFR 260.5 refunds the fee for a lost or significantly delayed bag, not a damaged one.", "미국 14 CFR 260.5는 분실되거나 크게 지연된 가방의 요금만 환급합니다. 파손은 대상이 아닙니다.")));
    }

    /* 7. expenses */
    if (e.event.id === "delayed" || e.event.id === "lost") {
      if (c.expenseRows.length) {
        rows.push(checkRow(c.withoutReceipt ? "warn" : "pass", L("Expenses while delayed", "지연 중 지출"),
          C.fmtMoney(c.expenseTotal, c.currency) + (c.withoutReceipt ? L(" · " + c.withoutReceipt + " without a receipt", " · 영수증 없는 항목 " + c.withoutReceipt + "건") : L(" · all with receipts", " · 모두 영수증 있음")),
          L("Reasonable and necessary only. Receipts for what is marked; the letter lists them all.", "합리적이고 꼭 필요한 것만. 표시한 항목은 영수증이 있고, 청구서에는 전부 적힙니다.")));
      } else {
        rows.push(checkRow("pass", L("Expenses while delayed", "지연 중 지출"), L("none entered", "입력 없음"), ""));
      }
    }

    /* 8. contents */
    if (c.contentRows.length) {
      if (c.lostNow) {
        rows.push(checkRow("pass", L("Contents, worth today", "내용물, 오늘 가치"),
          C.fmtMoney(c.contentsWorth, c.currency) + L(" (" + c.depRate + "% a year off " + C.fmtMoney(c.contentsPaid, c.currency) + ")", " (" + c.depRate + "% 감가, 산 가격 " + C.fmtMoney(c.contentsPaid, c.currency) + ")"),
          c.contentNoProof ? L(c.contentNoProof + " item(s) without an invoice or statement.", "증빙 없는 항목 " + c.contentNoProof + "개.") : L("Every item has an invoice or statement.", "모든 항목에 증빙이 있습니다.")));
      } else {
        rows.push(checkRow("warn", L("Contents, worth today", "내용물, 오늘 가치"),
          L("Held back while the bag is still on its way back", "가방이 아직 오는 중이라 지금은 계산하지 않음"),
          L("Worth today " + C.fmtMoney(c.contentsWorth, c.currency) + ". Claim it if the bag stays missing past day 21.", "오늘 가치 " + C.fmtMoney(c.contentsWorth, c.currency) + ". 21일이 지나도 안 오면 청구합니다.")));
      }
    }

    /* 9. total */
    if (c.total > 0) {
      var totalVal = C.fmtMoney(c.total, c.currency);
      if (c.overCap) totalVal += L(" · capped at " + C.fmtMoney(c.capped, c.currency), " · 한도 " + C.fmtMoney(c.capped, c.currency) + "로 제한");
      else if (c.capLocal !== null) totalVal += L(" · within the cap", " · 한도 안");
      rows.push(checkRow(c.overCap ? "warn" : "pass", L("Total claimed", "청구 합계"), totalVal,
        c.overCap ? L("The limit is a ceiling: claim the limit and let the airline apply the rate for the payment date.", "한도는 천장입니다. 한도를 청구하고 환율은 항공사가 지급일에 적용합니다.")
          : (c.capLocal === null && e.cap.kind === "sdr" ? L("Enter today's SDR rate to see the cap in your currency.", "오늘 SDR 환율을 넣으면 한도를 내 통화로 볼 수 있습니다.") : "")));
    }

    $("#resChecks").innerHTML = rows.join("");

    /* the rule note */
    $("#capNoticeText").textContent = e.regime.note[state.lang];
    $("#capNotice").hidden = false;
  }

  /* ---------- language ---------- */

  function applyLang(lang) {
    state.lang = lang === "ko" ? "ko" : "en";
    state.input.lang = state.lang;
    save();
    document.documentElement.lang = state.lang === "ko" ? "ko" : "en";
    document.title = TITLES[state.lang];
    $$("[data-en]").forEach(function (el2) {
      var v = el2.getAttribute(state.lang === "ko" ? "data-ko" : "data-en");
      if (v !== null) el2.textContent = v;
    });
    $$("[data-lang]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === state.lang));
    });
    rebuildRegimeOptions();
    rebuildEventOptions();
    renderExpenseRows();
    renderContentRows();
    updateHint();
    render();
  }

  function updateHint() {
    var r = C.regimeById(state.input.regime);
    $("#regimeHint").textContent = HINTS[r.id][state.lang];
  }

  /* ---------- binding ---------- */

  function bindField(id, prop) {
    var node = $("#" + id);
    node.addEventListener("input", function () {
      state.input[prop] = node.value;
      state.input = C.sanitizeInput(Object.assign({}, state.input, { lang: state.lang }));
      /* keep what is being typed in the box: do not write the sanitised value back */
      save();
      if (prop === "regime") updateHint();
      render();
    });
    node.addEventListener("change", function () {
      state.input[prop] = node.value;
      state.input = C.sanitizeInput(Object.assign({}, state.input, { lang: state.lang }));
      if (prop === "currency") node.value = state.input.currency;
      save();
      if (prop === "regime") updateHint();
      render();
    });
  }

  function bindAll() {
    var textFields = [["airline", "airline"], ["flight", "flight"], ["from", "from"], ["to", "to"], ["pir", "pir"],
      ["passenger", "passenger"], ["contact", "contact"], ["flightDate", "flightDate"], ["arrivalDate", "arrivalDate"],
      ["returnDate", "returnDate"], ["bagFee", "bagFee"], ["currency", "currency"], ["sdrRate", "sdrRate"]];
    textFields.forEach(function (pair) { bindField(pair[0], pair[1]); });

    $("#regimeSelect").addEventListener("change", function () {
      state.input.regime = this.value;
      save();
      updateHint();
      render();
    });
    $("#eventSelect").addEventListener("change", function () {
      state.input.event = this.value;
      save();
      toggleBlocks();
      render();
    });
    $("#depRate").addEventListener("change", function () {
      state.input.depRate = +this.value;
      save();
      render();
    });

    /* expenses: one listener on the container */
    var ex = $("#expenseRows");
    function exIdx(t) {
      var row = t.closest(".row");
      return row ? +row.dataset.idx : -1;
    }
    ex.addEventListener("input", function (ev) {
      var i = exIdx(ev.target); if (i < 0) return;
      var r = state.input.expenses[i]; if (!r) return;
      if (ev.target.classList.contains("row__label")) r.label = ev.target.value.slice(0, 80);
      else if (ev.target.classList.contains("row__amount")) r.amount = C.num(ev.target.value);
      save(); render();
    });
    ex.addEventListener("change", function (ev) {
      var i = exIdx(ev.target); if (i < 0) return;
      var r = state.input.expenses[i]; if (!r) return;
      if (ev.target.classList.contains("row__cat")) r.cat = C.catById(ev.target.value).id;
      else if (ev.target.classList.contains("row__receipt")) r.receipt = ev.target.checked;
      else if (ev.target.classList.contains("row__amount")) r.amount = C.num(ev.target.value);
      save(); render();
    });
    ex.addEventListener("click", function (ev) {
      if (!ev.target.classList.contains("row__del")) return;
      var i = exIdx(ev.target); if (i < 0) return;
      state.input.expenses.splice(i, 1);
      save(); renderExpenseRows(); render();
    });
    $("#addExpense").addEventListener("click", function () {
      if (state.input.expenses.length >= C.MAX_EXPENSES) return;
      state.input.expenses.push({ label: "", cat: "other", amount: 0, receipt: true });
      save(); renderExpenseRows(); render();
      var inputs = $$("#expenseRows .row__label"); if (inputs.length) inputs[inputs.length - 1].focus();
    });

    /* contents */
    var ct = $("#contentRows");
    function ctIdx(t) {
      var row = t.closest(".row");
      return row ? +row.dataset.idx : -1;
    }
    ct.addEventListener("input", function (ev) {
      var i = ctIdx(ev.target); if (i < 0) return;
      var r = state.input.contents[i]; if (!r) return;
      if (ev.target.classList.contains("row__label")) r.label = ev.target.value.slice(0, 80);
      else if (ev.target.classList.contains("row__price")) r.price = C.num(ev.target.value);
      else if (ev.target.classList.contains("row__age")) r.age = C.num(ev.target.value);
      save(); render();
    });
    ct.addEventListener("change", function (ev) {
      var i = ctIdx(ev.target); if (i < 0) return;
      var r = state.input.contents[i]; if (!r) return;
      if (ev.target.classList.contains("row__proof")) r.proof = ev.target.checked;
      else if (ev.target.classList.contains("row__price")) r.price = C.num(ev.target.value);
      else if (ev.target.classList.contains("row__age")) r.age = C.num(ev.target.value);
      save(); render();
    });
    ct.addEventListener("click", function (ev) {
      if (!ev.target.classList.contains("row__del")) return;
      var i = ctIdx(ev.target); if (i < 0) return;
      state.input.contents.splice(i, 1);
      save(); renderContentRows(); render();
    });
    $("#addContent").addEventListener("click", function () {
      if (state.input.contents.length >= C.MAX_CONTENTS) return;
      state.input.contents.push({ label: "", price: 0, age: 0, proof: true });
      save(); renderContentRows(); render();
      var inputs = $$("#contentRows .row__label"); if (inputs.length) inputs[inputs.length - 1].focus();
    });

    $$("[data-lang]").forEach(function (b) {
      b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); });
    });

    $("#sampleBtn").addEventListener("click", function () { loadCase(C.sampleInput()); });
    $("#sampleLostBtn").addEventListener("click", function () { loadCase(C.sampleLostInput()); });
    $("#clearBtn").addEventListener("click", function () {
      var lang = state.lang;
      state.input = C.emptyInput();
      state.input.lang = lang;
      save();
      fillForm();
      toggleBlocks();
      renderExpenseRows();
      renderContentRows();
      updateHint();
      setNote("");
      render();
    });

    /* exports */
    $("#copyLetterBtn").addEventListener("click", function () {
      var text = C.buildClaimLetter(state.input, today(), state.lang);
      copyText(text, L("Claim letter copied (" + text.length + " characters). Paste it into an email.", "청구서를 복사했습니다(" + text.length + "자). 이메일에 붙여넣으세요."));
    });
    $("#dlLetterBtn").addEventListener("click", function () {
      var text = C.buildClaimLetter(state.input, today(), state.lang);
      download("carousel-claim-letter.txt", text, "text/plain;charset=utf-8");
      setNote(L("Claim letter downloaded (" + text.length + " characters).", "청구서를 내려받았습니다(" + text.length + "자)."));
    });
    $("#copyFollowBtn").addEventListener("click", function () {
      var text = C.buildFollowupLetter(state.input, today(), state.lang);
      copyText(text, L("Follow-up letter copied (" + text.length + " characters). Send it if no reply arrives within 14 days.", "독촉장을 복사했습니다(" + text.length + "자). 14일 안에 회신이 없으면 보내세요."));
    });
    $("#icsBtn").addEventListener("click", function () {
      var e = C.evaluate(state.input, today());
      if (!e.deadlines.length) {
        setNote(L("No dates to put in a calendar yet. Add the arrival date first.", "달력에 넣을 날짜가 아직 없습니다. 도착일을 먼저 넣으세요."));
        return;
      }
      var ics = C.buildIcs(state.input, today(), state.lang);
      download("carousel-deadlines.ics", ics, "text/calendar;charset=utf-8");
      setNote(L("Calendar file downloaded: " + e.deadlines.length + " deadlines, one-day alarm.", "달력 파일을 내려받았습니다: 기한 " + e.deadlines.length + "개, 하루 전 알림."));
    });
    $("#printBtn").addEventListener("click", function () {
      renderPrint();
      setNote(L("Claim sheet ready to print.", "청구 시트를 인쇄할 준비가 되었습니다."));
      window.print();
    });
  }

  function setNote(msg) { $("#exportNote").textContent = msg; }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "0"; ta.style.left = "0"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      setNote(ok ? okMsg : L("Could not copy here. Use Download .txt instead.", "여기서 복사하지 못했습니다. .txt 내려받기를 쓰세요."));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { setNote(okMsg); }, fallback);
    } else fallback();
  }

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function renderPrint() {
    var e = C.evaluate(state.input, today());
    var ul = $("#printLines");
    ul.innerHTML = "";
    C.summaryLines(state.input, today(), state.lang).forEach(function (line) {
      var li = document.createElement("li"); li.textContent = line; ul.appendChild(li);
    });
    var head = $("#printSheet h1");
    head.textContent = L("Carousel: baggage claim sheet", "Carousel: 수하물 청구 시트");
    var hs = $$("#printSheet h2");
    if (hs.length >= 2) { hs[0].textContent = L("The case", "사건"); hs[1].textContent = L("The letter", "청구서"); }
    $("#printLetter").textContent = C.buildClaimLetter(state.input, today(), state.lang);
  }

  function fillForm() {
    $("#airline").value = state.input.airline;
    $("#flight").value = state.input.flight;
    $("#from").value = state.input.from;
    $("#to").value = state.input.to;
    $("#pir").value = state.input.pir;
    $("#flightDate").value = state.input.flightDate;
    $("#arrivalDate").value = state.input.arrivalDate;
    $("#returnDate").value = state.input.returnDate;
    $("#bagFee").value = state.input.bagFee > 0 ? String(state.input.bagFee) : "";
    $("#currency").value = state.input.currency;
    $("#sdrRate").value = state.input.sdrRate !== "" ? String(state.input.sdrRate) : "";
    $("#depRate").value = String(state.input.depRate);
    $("#passenger").value = state.input.passenger;
    $("#contact").value = state.input.contact;
    rebuildRegimeOptions();
    rebuildEventOptions();
    updateHint();
  }

  function loadCase(next) {
    var lang = state.lang;
    state.input = C.sanitizeInput(next);
    state.input.lang = lang;
    save();
    fillForm();
    toggleBlocks();
    renderExpenseRows();
    renderContentRows();
    setNote("");
    render();
  }

  /* ---------- start ---------- */

  function init() {
    load();
    fillForm();
    toggleBlocks();
    renderExpenseRows();
    renderContentRows();
    bindAll();
    applyLang(state.lang);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function () { /* file:// or private mode */ });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
