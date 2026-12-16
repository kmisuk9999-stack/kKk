/* ------------------------------------------------------------------
   Notice — the desk. Reads the form, keeps a list of contracts in
   local storage, renders the verdict, the clock, the letter, the proof
   log, the CSV/ICS exports and the printed sheet. No network calls.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.NoticeCore;
  var STORE = "notice.state.v1";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- language ---------- */
  var lang = "en";
  var T = {
    en: {
      tier: { withdraw: "Withdrawal window", today: "Today", week: "This week", month: "This month", safe: "Later", missed: "Missed", none: "—" },
      labelBy: "Last day to give notice",
      labelWithdraw: "Withdrawal window ends",
      labelMissed: "Next day to act — one charge is already committed",
      inDays: function (n) { return n + (n === 1 ? " day left" : " days left"); },
      today: "Today is the last day",
      overdue: function (n) { return Math.abs(n) + (Math.abs(n) === 1 ? " day ago" : " days ago"); },
      chargeOn: "Next charge",
      endsOn: "Agreement ends",
      yearly: "Costs a year",
      notice: "Notice",
      how: "How",
      minTerm: "Minimum term",
      exits: "Earliest exit",
      risk: function (m) { return "A missed notice costs " + m + "."; },
      riskMulti: function (m, n) { return n + (n === 1 ? " charge is" : " charges are") + " already past a notice date — " + m + " in total."; },
      missedFirst: function (m, d) { return "The " + d + " charge happens: " + m + "."; },
      aYear: "a year",
      mixed: "mixed",
      safeLine: function (m) { return "Act by this date and the " + m + " charge does not renew."; },
      withdrawLine: function (d) { return "Different right from notice: withdraw in writing by " + d + ". Some contracts exclude it (for example digital content supplied immediately with your consent)."; },
      minTermLine: function (d, n) {
        return "The minimum term runs to " + d + " (" + n + " days). The clock skips the charges it already commits you to.";
      },
      fullMonthsLine: "Counted in full calendar months.",
      noAuto: "This one does not renew on its own — the deadline matters less.",
      noNotice: "No notice period written in: the deadline is the day before the charge.",
      invalidName: "Give the contract a name.",
      invalidDate: "Pick the next charge date.",
      added: "Added to the clock.",
      updated: "Contract updated.",
      deleted: "Removed from the clock.",
      letters: { open: "Open", letter: "Write the notice", cal: "Calendar", del: "Delete", sure: "Sure?", restore: "Restore" },
      copyDone: "Copied. Paste it into their form or your mail app.",
      copyFail: "Could not copy — select the text and copy it by hand.",
      recorded: "Recorded. The date is kept in this browser.",
      noSel: "Select a contract above to write its notice",
      forContract: function (n) { return "The notice for " + n; },
      printed: "The sheet is ready — choose “Save as PDF” in the print dialog to keep a copy.",
      proofEmpty: "Nothing recorded yet.",
      channels: { email: "Email", portal: "Their form", post: "Registered post", phone: "Phone", inperson: "In person" },
      periods: { week: "week", month: "month", quarter: "3 months", year: "year", custom: "cycle" },
      per: function (p) { return "per " + p; },
      sheetMeta: function (n) { return n + (n === 1 ? " contract" : " contracts") + " · sorted by the day to act · printed from the free desk"; },
      sheetFoot: "Notice — arithmetic on the terms you typed in, not legal advice. Keep the sending record: the sent mail, the portal reference or the post receipt.",
      stamp: "TODAY",
      rowsCount: function (n) { return n + (n === 1 ? " contract" : " contracts"); },
      totalYearly: "A year of renewals",
      totalRisk: "Already past a notice date",
      totalUrgent: "To act this week"
    },
    ko: {
      tier: { withdraw: "청약철회 기간", today: "오늘", week: "이번 주", month: "이번 달", safe: "여유 있음", missed: "놓침", none: "—" },
      labelBy: "통보할 수 있는 마지막 날",
      labelWithdraw: "청약철회 기간 종료일",
      labelMissed: "다음 행동일 — 한 번의 결제는 이미 확정",
      inDays: function (n) { return n + "일 남음"; },
      today: "오늘이 마지막 날입니다",
      overdue: function (n) { return Math.abs(n) + "일 지났습니다"; },
      chargeOn: "다음 결제",
      endsOn: "계약 종료",
      yearly: "연간 금액",
      notice: "통보 기간",
      how: "방법",
      minTerm: "최소기간",
      exits: "가장 이른 종료",
      risk: function (m) { return "통보를 놓치면 " + m + "을 냅니다."; },
      riskMulti: function (m, n) { return n + "회 결제가 이미 통보 기한을 지났습니다 — 합계 " + m + "."; },
      missedFirst: function (m, d) { return d + " 결제는 그대로 나갑니다: " + m + "."; },
      aYear: "(1년)",
      mixed: "통화 혼합",
      safeLine: function (m) { return "이 날까지 통보하면 " + m + " 결제는 갱신되지 않습니다."; },
      withdrawLine: function (d) { return "통보 기간과 다른 권리입니다. " + d + "까지 서면으로 철회하세요. 즉시 제공에 동의한 디지털 콘텐츠처럼 예외가 있을 수 있습니다."; },
      minTermLine: function (d, n) { return "최소기간은 " + d + "까지(" + n + "일)입니다. 이미 확정된 결제는 계산에서 건너뜁니다."; },
      fullMonthsLine: "만월 기준으로 계산했습니다.",
      noAuto: "자동 갱신이 아니므로 마감의 무게가 덜합니다.",
      noNotice: "통보 기간이 0일로 입력되었습니다. 결제 전날이 마감입니다.",
      invalidName: "계약 이름을 넣어 주세요.",
      invalidDate: "다음 결제일을 골라 주세요.",
      added: "시계에 올렸습니다.",
      updated: "계약을 수정했습니다.",
      deleted: "시계에서 지웠습니다.",
      letters: { open: "열기", letter: "통보문 쓰기", cal: "캘린더", del: "삭제", sure: "정말?", restore: "복원" },
      copyDone: "복사했습니다. 상대 양식이나 메일 앱에 붙여 넣으세요.",
      copyFail: "복사하지 못했습니다. 텍스트를 선택해 직접 복사해 주세요.",
      recorded: "기록했습니다. 날짜는 이 브라우저에 남습니다.",
      noSel: "위에서 계약을 선택하면 통보문이 만들어집니다",
      forContract: function (n) { return n + " 통보문"; },
      printed: "시트가 준비되었습니다. 인쇄 창에서 ‘PDF로 저장’을 고르면 보관할 수 있습니다.",
      proofEmpty: "아직 기록이 없습니다.",
      channels: { email: "이메일", portal: "홈페이지 양식", post: "등기 우편", phone: "전화", inperson: "방문" },
      periods: { week: "매주", month: "매월", quarter: "3개월마다", year: "매년", custom: "주기마다" },
      per: function (p) { return p; },
      sheetMeta: function (n) { return "계약 " + n + "건 · 움직일 날 순서 · 무료 데스크에서 인쇄"; },
      sheetFoot: "Notice — 입력한 조항에 대한 계산이며 법률 자문이 아닙니다. 보낸 메일, 홈페이지 접수번호, 우편 영수증 등 발송 기록을 보관하세요.",
      stamp: "오늘",
      rowsCount: function (n) { return "계약 " + n + "건"; },
      totalYearly: "1년 갱신 금액",
      totalRisk: "이미 지난 통보",
      totalUrgent: "이번 주에 할 일"
    }
  };
  function t(key) {
    var v = T[lang][key];
    return v == null ? key : v;
  }

  /* ---------- state ---------- */
  var state = { contracts: [], lang: "en", name: "", selected: "" };
  var editing = "";

  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && Array.isArray(s.contracts)) {
          state = {
            contracts: s.contracts.map(C.normalise),
            lang: s.lang === "ko" ? "ko" : "en",
            name: s.name || "",
            selected: s.selected || ""
          };
        }
      }
    } catch (e) { /* a broken store is an empty store */ }
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        contracts: state.contracts.map(C.normalise).slice(0, 60),
        lang: state.lang, name: state.name, selected: state.selected
      }));
    } catch (e) { /* private mode: the desk still works for this tab */ }
  }

  /* ---------- language application ---------- */
  function applyLang(next) {
    state.lang = next === "ko" ? "ko" : "en";
    lang = state.lang;
    document.documentElement.lang = lang;
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute(lang === "ko" ? "data-ko" : "data-en");
      if (v != null) el.textContent = v;
    });
    $$("[data-" + (lang === "ko" ? "ko" : "en") + "-ph]").forEach(function (el) {
      var v = el.getAttribute(lang === "ko" ? "data-ko-ph" : "data-en-ph");
      if (v != null) el.setAttribute("placeholder", v);
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang));
    });
    renderAll();
    save();
  }

  /* ---------- dates in words ---------- */
  function fmt(iso, opts) {
    if (!C.isISO(iso)) return "—";
    var d = C.parseISO(iso);
    var dt = new Date(Date.UTC(d.y, d.m - 1, d.d));
    try {
      return new Intl.DateTimeFormat(lang === "ko" ? "ko-KR" : "en-GB", Object.assign({
        day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
      }, opts || {})).format(dt);
    } catch (e) { return iso; }
  }
  function fmtShort(iso) {
    return fmt(iso, { year: "numeric" });
  }
  function money(n, cur) { return C.money(n, cur || "USD", lang); }

  /* ---------- the form ---------- */
  var F = {};
  function bind() {
    F = {
      name: $("#name"), provider: $("#provider"), amount: $("#amount"), currency: $("#currency"),
      period: $("#period"), customDays: $("#customDays"), nextCharge: $("#nextCharge"),
      noticeValue: $("#noticeValue"), noticeUnit: $("#noticeUnit"), channel: $("#channel"),
      minTermEnd: $("#minTermEnd"), start: $("#start"), country: $("#country"),
      yourName: $("#yourName"), fullMonths: $("#fullMonths"), autoRenew: $("#autoRenew"), ref: $("#ref")
    };
    Object.keys(F).forEach(function (k) {
      if (!F[k]) return;
      F[k].addEventListener("input", onDraft);
      F[k].addEventListener("change", onDraft);
    });
    F.period.addEventListener("change", function () {
      $("#customWrap").classList.toggle("hidden", F.period.value !== "custom");
      onDraft();
    });
    F.yourName.addEventListener("input", function () { state.name = F.yourName.value; save(); renderLetter(); });
    $("#form").addEventListener("submit", function (e) { e.preventDefault(); addContract(); });
    $("#updateBtn").addEventListener("click", function () { if (editing) addContract(); });
    $("#form").addEventListener("reset", function () { setTimeout(clearForm, 0); });
    $$("[data-example]").forEach(function (b) {
      b.addEventListener("click", function () { example(b.getAttribute("data-example")); });
    });
  }

  function readForm() {
    return {
      id: editing || "",
      name: F.name.value.trim(),
      provider: F.provider.value.trim(),
      ref: F.ref.value.trim(),
      amount: +F.amount.value || 0,
      currency: F.currency.value,
      period: F.period.value,
      customDays: +F.customDays.value || 0,
      nextCharge: F.nextCharge.value,
      notice: { value: +F.noticeValue.value || 0, unit: F.noticeUnit.value },
      fullMonths: F.fullMonths.checked,
      channel: F.channel.value,
      minTermEnd: F.minTermEnd.value,
      start: F.start.value,
      country: F.country.value,
      autoRenew: F.autoRenew.checked
    };
  }

  function fillForm(c) {
    F.name.value = c.name || "";
    F.provider.value = c.provider || "";
    F.ref.value = c.ref || "";
    F.amount.value = c.amount === 0 ? "" : c.amount;
    F.currency.value = c.currency || "USD";
    F.period.value = c.period || "month";
    F.customDays.value = c.customDays || "";
    $("#customWrap").classList.toggle("hidden", F.period.value !== "custom");
    F.nextCharge.value = c.nextCharge || "";
    F.noticeValue.value = c.notice ? c.notice.value : 0;
    F.noticeUnit.value = (c.notice && c.notice.unit) || "days";
    F.fullMonths.checked = !!c.fullMonths;
    F.channel.value = c.channel || "portal";
    F.minTermEnd.value = c.minTermEnd || "";
    F.start.value = c.start || "";
    F.country.value = c.country || "";
    F.autoRenew.checked = c.autoRenew !== false;
  }

  function clearForm() {
    editing = "";
    $("#updateBtn").classList.add("hidden");
    $("#formNote").textContent = "";
    renderVerdict(null);
    renderLetter();
  }

  function onDraft() {
    var draft = readForm();
    var a = C.assess(draft, C.todayISO());
    renderVerdict(a.ok ? a : null);
  }

  function addContract() {
    var draft = readForm();
    var a = C.assess(draft, C.todayISO());
    if (!a.ok) {
      $("#formNote").textContent = a.error === "name" ? t("invalidName") : t("invalidDate");
      if (a.error === "name") F.name.focus(); else F.nextCharge.focus();
      return;
    }
    var c = C.normalise(draft);
    if (editing) {
      var i = state.contracts.findIndex(function (x) { return x.id === editing; });
      if (i !== -1) { c.id = editing; state.contracts[i] = c; }
      else { c.id = newId(); state.contracts.push(c); }
      $("#formNote").textContent = t("updated");
    } else {
      c.id = newId();
      state.contracts.push(c);
      editing = c.id;
      $("#updateBtn").classList.remove("hidden");
      $("#formNote").textContent = t("added");
    }
    state.selected = c.id;
    save();
    renderAll();
  }

  function newId() { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---------- examples ---------- */
  function firstOfMonth(offset) {
    var d = C.parseISO(C.todayISO());
    var m = d.m + offset;
    var y = d.y;
    while (m > 12) { m -= 12; y += 1; }
    return C.toISO({ y: y, m: m, d: 1 });
  }
  var EXAMPLES = {
    gym: function () {
      return {
        name: lang === "ko" ? "헬스장 회원권" : "Gym membership",
        provider: lang === "ko" ? "핏피플" : "Fit People",
        ref: "M-8842",
        amount: 39, currency: "EUR", period: "month",
        nextCharge: firstOfMonth(4),
        notice: { value: 3, unit: "months" }, fullMonths: true, channel: "post",
        minTermEnd: C.addMonths(C.todayISO(), 2), start: C.addMonths(C.todayISO(), -10),
        country: "DE", autoRenew: true
      };
    },
    streaming: function () {
      return {
        name: lang === "ko" ? "스트리밍 요금제" : "Streaming plan",
        provider: "Northline", amount: 12.99, currency: "USD", period: "month",
        nextCharge: C.addDays(C.todayISO(), 9),
        notice: { value: 0, unit: "days" }, channel: "portal",
        start: C.addMonths(C.todayISO(), -8), country: "US", autoRenew: true
      };
    },
    insurance: function () {
      return {
        name: lang === "ko" ? "주택 보험" : "Home insurance",
        provider: "Northgate", ref: "POL-77341",
        amount: 640, currency: "GBP", period: "year",
        nextCharge: C.addMonths(C.todayISO(), 5),
        notice: { value: 30, unit: "days" }, channel: "post",
        country: "UK", autoRenew: true
      };
    },
    domain: function () {
      return {
        name: lang === "ko" ? "도메인 갱신" : "Domain renewal",
        provider: "Registrar", amount: 14, currency: "USD", period: "year",
        nextCharge: C.addMonths(C.todayISO(), 2),
        notice: { value: 30, unit: "days" }, channel: "email",
        country: "US", autoRenew: true
      };
    }
  };

  function example(key) {
    if (!EXAMPLES[key]) return;
    editing = "";
    $("#updateBtn").classList.add("hidden");
    fillForm(C.normalise(EXAMPLES[key]()));
    $("#formNote").textContent = "";
    onDraft();
  }

  /* ---------- verdict ---------- */
  function renderVerdict(a) {
    var box = $("#verdict");
    if (!a) {
      box.innerHTML = '<div class="verdict__empty">' + esc(lang === "ko"
        ? "아직 시계에 올린 계약이 없습니다. 계약을 입력하거나 예시를 눌러 보세요 — 3개월 통보 헬스장, 월간 스트리밍, 연간 보험, 30일 도메인."
        : "Nothing on the clock yet. Fill in a contract, or press an example chip — a gym with a three-month notice, a monthly streaming plan, an annual insurance policy, a domain with thirty days.") + "</div>";
      return;
    }
    var c = a.contract;
    var tier = a.tier;
    var by = tier === "withdraw" ? a.withdrawBy : (a.window ? a.window.by : null);
    var label = tier === "withdraw" ? t("labelWithdraw") : (tier === "missed" ? t("labelMissed") : t("labelBy"));
    var countLine = "";
    if (tier === "withdraw") countLine = t("inDays")(Math.max(0, a.withdrawal.left));
    else if (a.daysLeft == null) countLine = "";
    else if (a.daysLeft === 0) countLine = t("today");
    else if (a.daysLeft > 0) countLine = t("inDays")(a.daysLeft);
    else countLine = t("overdue")(a.daysLeft);

    var lines = [];
    if (tier === "withdraw") lines.push(t("withdrawLine")(fmt(by)));
    else if (tier === "missed") {
      if (a.windows[0]) lines.push(t("missedFirst")(money(c.amount, c.currency), fmt(a.windows[0].charge)));
      if (a.window) lines.push(t("riskMulti")(money(a.atRisk, c.currency), a.missedCount));
    } else if (a.window) {
      lines.push(t("safeLine")(money(c.amount, c.currency)));
    }
    if (a.flags.indexOf("minTerm") !== -1) lines.push(t("minTermLine")(fmt(c.minTermEnd), a.minTermDays));
    if (a.flags.indexOf("fullMonths") !== -1) lines.push(t("fullMonthsLine"));
    if (c.autoRenew === false) lines.push(t("noAuto"));
    if (c.notice.value === 0) lines.push(t("noNotice"));

    var html = "";
    html += '<div class="verdict__top"><span class="verdict__name">' + esc(c.name || "—") + '</span>' +
      '<span class="tier" data-tier="' + tier + '">' + esc(t("tier")[tier] || tier) + "</span></div>";
    html += '<p class="verdict__label">' + esc(label) + "</p>";
    html += '<p class="verdict__date">' + esc(by ? fmt(by, { weekday: "short" }) : "—") + "</p>";
    if (countLine) html += '<p class="verdict__say"><b>' + esc(countLine) + "</b></p>";
    lines.forEach(function (l) { html += '<p class="verdict__say">' + esc(l) + "</p>"; });

    html += '<dl class="kv">';
    html += "<dt>" + esc(t("chargeOn")) + "</dt><dd>" + esc(money(c.amount, c.currency) + " · " + fmt(c.nextCharge)) + "</dd>";
    if (a.serviceEnds) html += "<dt>" + esc(t("endsOn")) + "</dt><dd>" + esc(fmt(a.serviceEnds)) + "</dd>";
    if (a.exit) html += "<dt>" + esc(t("exits")) + "</dt><dd>" + esc(fmt(a.exit)) + "</dd>";
    html += "<dt>" + esc(t("notice")) + "</dt><dd>" + esc(C.noticeText(c.notice, c.fullMonths, lang)) + "</dd>";
    html += "<dt>" + esc(t("how")) + "</dt><dd>" + esc(T[lang].channels[c.channel] || c.channel) + "</dd>";
    html += "<dt>" + esc(t("yearly")) + "</dt><dd>" + esc(money(a.yearCost, c.currency)) + "</dd>";
    html += "</dl>";
    box.innerHTML = html;
  }

  /* ---------- the clock ---------- */
  function renderRows() {
    var p = C.portfolio(state.contracts, C.todayISO());
    var ul = $("#rows");
    ul.innerHTML = "";
    $("#rowsEmpty").classList.toggle("hidden", p.rows.length !== 0);

    p.rows.forEach(function (r) {
      var c = r.contract;
      var li = document.createElement("li");
      li.className = "row";
      li.setAttribute("data-id", c.id);
      var when = r.tier === "withdraw" ? r.withdrawBy : (r.window ? r.window.by : null);
      var whenText = when ? fmt(when) : "—";
      var days = r.tier === "withdraw" ? r.withdrawal.left : r.daysLeft;
      var daysText = days == null ? "" : (days >= 0 ? t("inDays")(days) : t("overdue")(days));
      li.innerHTML =
        '<div><div class="row__name">' + esc(c.name) + '</div>' +
        '<div class="row__sub">' + esc([c.provider, C.noticeText(c.notice, c.fullMonths, lang), T[lang].channels[c.channel]].filter(Boolean).join(" · ")) + "</div></div>" +
        '<div class="row__mono row__mono--yearly">' + esc(money(c.amount, c.currency)) + '<div class="row__sub">' + esc(t("per")(T[lang].periods[c.period] || c.period) + (c.period === "year" ? "" : " · " + money(r.yearCost, c.currency) + " " + t("aYear"))) + "</div></div>" +
        '<div class="row__when"><b>' + esc(whenText) + "</b><div class=\"row__sub\">" + esc(tierName(r) + (daysText ? " · " + daysText : "")) + "</div></div>" +
        '<div class="row__mono row__risk' + (r.atRisk ? "" : " is-empty") + '">' + (r.atRisk ? esc("−" + money(r.atRisk, c.currency)) : '<span class="muted">—</span>') + "</div>" +
        '<div class="row__actions">' +
          '<button type="button" class="iconbtn" data-act="open" title="' + esc(t("letters").open) + '">' + esc(t("letters").open) + "</button>" +
          '<button type="button" class="iconbtn" data-act="letter" title="' + esc(t("letters").letter) + '">✎</button>' +
          '<button type="button" class="iconbtn" data-act="cal" title="' + esc(t("letters").cal) + '">ICS</button>' +
          '<button type="button" class="iconbtn" data-act="del" title="' + esc(t("letters").del) + '">×</button>' +
        "</div>";
      ul.appendChild(li);
    });

    var tot = p.total;
    var currencies = {};
    state.contracts.forEach(function (c) { currencies[c.currency] = 1; });
    var keys = Object.keys(currencies);
    var yearly = keys.length === 1 ? money(tot.yearly, keys[0]) : (keys.length ? t("mixed") : money(0, "USD"));
    $("#totals").innerHTML =
      "<div>" + esc(t("totalYearly")) + "<b>" + esc(yearly) + "</b></div>" +
      "<div>" + esc(t("totalUrgent")) + "<b>" + tot.urgent + "</b></div>" +
      "<div>" + esc(t("totalRisk")) + "<b>" + tot.missed + "</b></div>" +
      '<div class="muted">' + esc(t("rowsCount")(tot.count)) + "</div>";
  }

  function tierName(r) { return t("tier")[r.tier] || r.tier; }

  function contractById(id) {
    return state.contracts.filter(function (c) { return c.id === id; })[0] || null;
  }

  function renderProof() {
    var body = $("#proofBody");
    body.innerHTML = "";
    var rows = [];
    state.contracts.forEach(function (c) {
      (c.sent || []).forEach(function (s) { rows.push({ c: c, s: s }); });
    });
    rows.sort(function (a, b) { return a.s < b.s ? 1 : -1; });
    rows.forEach(function (r) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td>" + esc(r.c.name) + "</td><td>" + esc(fmt(r.s)) + "</td><td>" + esc(T[lang].channels[r.c.channel] || r.c.channel) + "</td>";
      body.appendChild(tr);
    });
    $("#proofEmpty").classList.toggle("hidden", rows.length !== 0);
  }

  /* ---------- the letter ---------- */
  function selectedAssessment() {
    var c = contractById(state.selected) || state.contracts[0] || null;
    if (!c) return null;
    return { contract: c, a: C.assess(c, C.todayISO()) };
  }

  function renderLetter() {
    var sel = selectedAssessment();
    var ta = $("#letterText");
    if (!sel) {
      $("#letterFor").textContent = t("noSel");
      ta.value = "";
      return;
    }
    state.selected = sel.contract.id;
    $("#letterFor").textContent = t("forContract")(sel.contract.name);
    ta.value = C.letter(sel.contract, sel.a, {
      lang: lang, name: state.name || F.yourName.value, today: C.todayISO(),
      date: function (iso) { return fmt(iso); }
    });
  }

  function renderAll() {
    renderVerdict(draftAssessment());
    renderRows();
    renderLetter();
    renderProof();
  }

  function draftAssessment() {
    var d = readForm();
    var a = C.assess(d, C.todayISO());
    return a.ok ? a : null;
  }

  /* ---------- downloads ---------- */
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  function allEvents() {
    var today = C.todayISO();
    var evs = [];
    state.contracts.forEach(function (c) {
      var a = C.assess(c, today);
      if (!a.ok) return;
      var by = a.tier === "withdraw" ? a.withdrawBy : (a.window ? a.window.by : null);
      if (!by) return;
      evs.push({
        date: by,
        title: c.name + (a.tier === "withdraw" ? " — withdrawal window ends" : " — last day to give notice"),
        description: money(c.amount, c.currency) + " charge on " + (a.window ? a.window.charge : c.nextCharge) +
          ". Notice: " + C.noticeText(c.notice, c.fullMonths, "en") + ". Send by " + (T.en.channels[c.channel] || c.channel) + ".",
        alarmDays: 7
      });
    });
    return evs;
  }

  function csvRows() {
    var today = C.todayISO();
    var rows = state.contracts.map(function (c) {
      var a = C.assess(c, today);
      var by = a.tier === "withdraw" ? a.withdrawBy : (a.window ? a.window.by : null);
      return [c.name, c.provider, c.ref, c.amount, c.currency, c.period, c.nextCharge,
        C.noticeText(c.notice, c.fullMonths, "en"), T.en.channels[c.channel] || c.channel,
        by || "", a.daysLeft == null ? "" : a.daysLeft, a.tier, a.effectiveEnd || "",
        a.yearCost, a.atRisk, (c.sent || []).length];
    });
    return rows;
  }

  /* ---------- the printed sheet ---------- */
  function buildSheet() {
    var today = C.todayISO();
    var p = C.portfolio(state.contracts, today);
    var body = $("#sheetRows");
    body.innerHTML = "";
    p.rows.forEach(function (r) {
      var c = r.contract;
      var by = r.tier === "withdraw" ? r.withdrawBy : (r.window ? r.window.by : null);
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td><b>" + esc(c.name) + "</b><br><span class=\"muted\">" + esc([c.provider, c.ref].filter(Boolean).join(" · ")) + "</span></td>" +
        "<td>" + esc(by ? fmt(by) : "—") + "</td>" +
        "<td>" + esc(T[lang].channels[c.channel] || c.channel) + "<br><span class=\"muted\">" + esc(C.noticeText(c.notice, c.fullMonths, lang)) + "</span></td>" +
        "<td>" + esc(fmt(c.nextCharge)) + "<br><span class=\"muted\">" + esc(money(c.amount, c.currency)) + "</span></td>" +
        '<td class="num">' + esc(r.atRisk ? money(r.atRisk, c.currency) : money(c.amount, c.currency)) + "</td>";
      body.appendChild(tr);
    });
    $("#sheetMeta").textContent = fmt(today, { weekday: "short" }) + " · " + t("sheetMeta")(p.rows.length);
    $("#sheetStamp").textContent = t("stamp") + " " + fmt(today);
    var sel = selectedAssessment();
    $("#sheetLetter").textContent = sel ? C.letter(sel.contract, sel.a, {
      lang: lang, name: state.name || F.yourName.value, today: today,
      date: function (iso) { return fmt(iso); }
    }) : "";
    $("#sheetFoot").textContent = t("sheetFoot");
  }

  function printSheet() {
    buildSheet();
    setTimeout(function () { window.print(); }, 40);
  }

  /* ---------- events ---------- */
  function wire() {
    $(".lang").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-lang]");
      if (!b) return;
      applyLang(b.getAttribute("data-lang"));
    });

    $("#rows").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var li = btn.closest(".row");
      var c = contractById(li.getAttribute("data-id"));
      if (!c) return;
      var act = btn.getAttribute("data-act");

      if (act === "open") {
        editing = c.id;
        state.selected = c.id;
        fillForm(c);
        $("#updateBtn").classList.remove("hidden");
        $("#formNote").textContent = "";
        renderVerdict(C.assess(c, C.todayISO()));
        renderLetter();
        $("#desk").scrollIntoView({ behavior: "smooth", block: "start" });
        F.name.focus({ preventScroll: true });
        save();
      } else if (act === "letter") {
        state.selected = c.id;
        renderLetter();
        save();
        $("#letter").scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (act === "cal") {
        var a = C.assess(c, C.todayISO());
        var by = a.tier === "withdraw" ? a.withdrawBy : (a.window ? a.window.by : null);
        if (!by) return;
        download("notice-" + slug(c.name) + ".ics", C.ics([{
          date: by, title: c.name + " — last day to give notice",
          description: money(c.amount, c.currency) + " on " + c.nextCharge, alarmDays: 7
        }]), "text/calendar;charset=utf-8");
      } else if (act === "del") {
        if (btn.getAttribute("data-sure") !== "1") {
          btn.setAttribute("data-sure", "1");
          btn.textContent = t("letters").sure;
          setTimeout(function () {
            if (!btn.isConnected) return;
            btn.removeAttribute("data-sure");
            btn.textContent = "×";
          }, 3200);
          return;
        }
        state.contracts = state.contracts.filter(function (x) { return x.id !== c.id; });
        if (state.selected === c.id) state.selected = state.contracts[0] ? state.contracts[0].id : "";
        if (editing === c.id) clearForm();
        $("#formNote").textContent = t("deleted");
        save();
        renderAll();
      }
    });

    $("#printBtn").addEventListener("click", printSheet);
    $("#icsAllBtn").addEventListener("click", function () {
      download("notice-deadlines.ics", C.ics(allEvents()), "text/calendar;charset=utf-8");
    });
    $("#csvBtn").addEventListener("click", function () {
      download("notice-clock.csv", C.csv(csvRows(), ["contract", "provider", "reference", "amount", "currency",
        "period", "next_charge", "notice", "channel", "act_by", "days_left", "status", "ends", "year_cost", "at_risk", "notices_sent"]),
        "text/csv;charset=utf-8");
    });
    $("#backupBtn").addEventListener("click", function () {
      download("notice-backup.json", JSON.stringify({ v: 1, contracts: state.contracts, name: state.name }, null, 2), "application/json");
    });
    $("#restore").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var s = JSON.parse(String(rd.result));
          if (s && Array.isArray(s.contracts)) {
            state.contracts = s.contracts.map(C.normalise).map(function (c) {
              if (!c.id) c.id = newId();
              return c;
            });
            state.selected = state.contracts[0] ? state.contracts[0].id : "";
            state.name = s.name || state.name;
            F.yourName.value = state.name;
            save();
            renderAll();
          }
        } catch (err) { $("#formNote").textContent = "JSON?"; }
      };
      rd.readAsText(f);
    });

    $("#copyBtn").addEventListener("click", function () {
      var text = $("#letterText").value;
      var done = function () { $("#copyNote").textContent = t("copyDone"); };
      var fail = function () { $("#copyNote").textContent = t("copyFail"); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          $("#letterText").select(); document.execCommand("copy") ? done() : fail();
        });
      } else {
        $("#letterText").select();
        document.execCommand("copy") ? done() : fail();
      }
    });
    $("#letterTxtBtn").addEventListener("click", function () {
      var sel = selectedAssessment();
      if (!sel) return;
      download("notice-" + slug(sel.contract.name) + ".txt", $("#letterText").value + "\n", "text/plain;charset=utf-8");
    });
    $("#letterIcsBtn").addEventListener("click", function () {
      var sel = selectedAssessment ? selectedAssessment() : null;
      if (!sel) return;
      var a = sel.a;
      var by = a.tier === "withdraw" ? a.withdrawBy : (a.window ? a.window.by : null);
      if (!by) return;
      download("notice-" + slug(sel.contract.name) + ".ics", C.ics([{
        date: by, title: sel.contract.name + " — last day to give notice",
        description: money(sel.contract.amount, sel.contract.currency) + " on " + sel.contract.nextCharge, alarmDays: 7
      }]), "text/calendar;charset=utf-8");
    });
    $("#sentBtn").addEventListener("click", function () {
      var sel = selectedAssessment ? selectedAssessment() : null;
      if (!sel) return;
      var c = sel.contract;
      c.sent = (c.sent || []).concat([C.todayISO()]);
      save();
      renderProof();
      $("#copyNote").textContent = t("recorded");
    });
  }

  function slug(s) {
    return String(s || "contract").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "contract";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    load();
    lang = state.lang;
    bind();
    wire();
    if (state.name) F.yourName.value = state.name;
    applyLang(state.lang);
    if (state.contracts.length) {
      var first = contractById(state.selected) || state.contracts[0];
      fillForm(first);
      state.selected = first.id;
      renderVerdict(C.assess(first, C.todayISO()));
      renderLetter();
    } else {
      // an empty desk still demonstrates the clock with the gym example in the verdict
      renderVerdict(null);
    }
    if ("serviceWorker" in navigator) {
      try { navigator.serviceWorker.register("./sw.js"); } catch (e) { /* offline copy is optional */ }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
