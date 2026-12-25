/* ------------------------------------------------------------------
   Chargeback: page controller. Reads and writes localStorage only;
   no network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.ChargebackCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "chargeback.v1";
  var TITLES = {
    en: "Chargeback: you paid by card. The goods never came.",
    ko: "Chargeback: 카드로 냈는데 물건이 오지 않았습니다."
  };
  var DEFAULT_CUR = { US: "USD", UK: "GBP", EU: "EUR", CA: "CAD", AU: "AUD", OTHER: "USD" };

  var state = {
    lang: "en",
    input: C.emptyInput(),
    exampleId: null,
    tab: "purchase",
    letterTab: "merchant",
    drafts: { merchant: null, issuer: null, escalate: null }
  };

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function today() { return C.todayISO(); }

  function longDate(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso + "T00:00:00Z");
      return new Intl.DateTimeFormat(state.lang === "ko" ? "ko-KR" : "en-GB",
        { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
    } catch (e) { return iso; }
  }

  function relDays(n) {
    if (n === null || n === undefined) return "";
    if (state.lang === "ko") {
      if (n < 0) return Math.abs(n) + "일 지남";
      if (n === 0) return "오늘";
      if (n === 1) return "내일";
      return n + "일 남음";
    }
    if (n < 0) return Math.abs(n) + (Math.abs(n) === 1 ? " day ago" : " days ago");
    if (n === 0) return "today";
    if (n === 1) return "1 day left";
    return n + " days left";
  }

  /* ---------- storage ---------- */

  function sanitize(raw) {
    var base = C.emptyInput();
    if (!raw || typeof raw !== "object") return base;
    base.lang = raw.lang === "ko" ? "ko" : "en";
    base.country = C.regimeById(raw.country).id;
    base.currency = C.CURRENCIES[raw.currency] ? raw.currency : "USD";
    base.reason = C.reasonById(raw.reason).id;
    ["amount", "transactionDate", "statementDate", "expectedDate", "receivedDate", "refundPromisedDate", "merchantContacted", "merchantContactDate", "details"].forEach(function (k) {
      if (raw[k] !== null && raw[k] !== undefined) base[k] = String(raw[k]);
    });
    if (!C.validDate(base.transactionDate)) base.transactionDate = "";
    if (!C.validDate(base.statementDate)) base.statementDate = "";
    if (!C.validDate(base.expectedDate)) base.expectedDate = "";
    if (!C.validDate(base.receivedDate)) base.receivedDate = "";
    if (!C.validDate(base.refundPromisedDate)) base.refundPromisedDate = "";
    if (!C.validDate(base.merchantContactDate)) base.merchantContactDate = "";
    base.details = base.details.slice(0, 1200);
    base.amount = base.amount.slice(0, 16);
    base.merchantContacted = base.merchantContacted === "yes" ? "yes" : "";
    var b = raw.buyer || {}, m = raw.merchant || {}, c = raw.card || {};
    base.buyer.name = String(b.name || "").slice(0, 80);
    base.buyer.contact = String(b.contact || "").slice(0, 120);
    base.merchant.name = String(m.name || "").slice(0, 80);
    base.merchant.orderRef = String(m.orderRef || "").slice(0, 40);
    base.card.network = C.networkById(c.network).id;
    base.card.kind = (c.kind === "debit" || c.kind === "prepaid") ? c.kind : "credit";
    base.card.last4 = String(c.last4 || "").replace(/\D/g, "").slice(0, 4);
    base.card.issuer = String(c.issuer || "").slice(0, 60);
    if (raw.evidence && typeof raw.evidence === "object") {
      C.EVIDENCE.forEach(function (e) { base.evidence[e.id] = raw.evidence[e.id] === true; });
    }
    return base;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return false;
      var o = JSON.parse(raw);
      state.input = sanitize(o.input || o);
      state.lang = state.input.lang === "ko" ? "ko" : "en";
      state.exampleId = o.exampleId ? String(o.exampleId) : null;
      state.letterTab = (o.letterTab === "issuer" || o.letterTab === "escalate") ? o.letterTab : "merchant";
      return true;
    } catch (e) { return false; }
  }

  function save() {
    try {
      state.input.lang = state.lang;
      localStorage.setItem(KEY, JSON.stringify({ input: state.input, exampleId: state.exampleId, letterTab: state.letterTab }));
    } catch (e) { /* storage full or blocked: the desk still works for this session */ }
  }

  /* ---------- language ---------- */

  function applyLang() {
    document.documentElement.lang = state.lang;
    document.title = TITLES[state.lang];
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute(state.lang === "ko" ? "data-ko" : "data-en");
      if (v !== null) el.textContent = v;
    });
    $$("[data-ph-en]").forEach(function (el) {
      var v = el.getAttribute(state.lang === "ko" ? "data-ph-ko" : "data-ph-en");
      if (v !== null) el.setAttribute("placeholder", v);
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
    var sn = $("#saveNote");
    if (sn) sn.setAttribute("data-orig", sn.getAttribute(state.lang === "ko" ? "data-ko" : "data-en") || "");
    relabelSelects();
  }

  function relabelSelects() {
    var rs = $("#reasonSelect");
    if (rs) {
      $$("option", rs).forEach(function (o) {
        var r = C.reasonById(o.value);
        o.textContent = state.lang === "ko" ? r.ko : r.en;
      });
    }
  }

  /* ---------- binding ---------- */

  function getPath(obj, path) {
    var parts = path.split(".");
    var cur = obj;
    for (var i = 0; i < parts.length; i++) cur = cur[parts[i]];
    return cur;
  }
  function setPath(obj, path, value) {
    var parts = path.split(".");
    var cur = obj;
    for (var i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
    cur[parts[parts.length - 1]] = value;
  }

  function syncForm() {
    var inp = state.input;
    $$("[data-bind]").forEach(function (el) {
      var path = el.getAttribute("data-bind");
      var v = getPath(inp, path);
      if (el.type === "checkbox") el.checked = v === true;
      else el.value = (v === null || v === undefined) ? "" : v;
    });
    updateTabs();
  }

  function readField(el) {
    var path = el.getAttribute("data-bind");
    var v;
    if (el.type === "checkbox") v = el.checked;
    else v = el.value;
    if (path === "card.last4") v = String(v).replace(/\D/g, "").slice(0, 4);
    if (path === "amount") v = String(v).replace(/[^0-9.,]/g, "").slice(0, 16);
    if (path === "country") {
      var prev = state.input.country;
      state.input.country = v;
      if (state.input.currency === (DEFAULT_CUR[prev] || "USD")) state.input.currency = DEFAULT_CUR[v] || "USD";
      return;
    }
    setPath(state.input, path, v);
  }

  function onFieldChange(e) {
    var el = e.target;
    if (!el || !el.getAttribute || !el.getAttribute("data-bind")) return;
    readField(el);
    if (state.exampleId) { state.exampleId = null; markExamples(); }
    if (el.getAttribute("data-bind") === "country" || el.getAttribute("data-bind") === "reason") syncForm();
    clearDraftsSoft();
    save();
    render();
  }

  function clearDraftsSoft() {
    state.drafts = { merchant: null, issuer: null, escalate: null };
  }

  /* ---------- tabs ---------- */

  function setTab(name) {
    state.tab = name;
    $$(".tab[data-tab]").forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    ["purchase", "problem", "evidence"].forEach(function (p) {
      var pane = $("#pane-" + p);
      if (pane) pane.hidden = p !== name;
    });
  }
  function bindTabs() {
    $$(".tab[data-tab]").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
      b.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        var all = $$(".tab[data-tab]");
        var i = all.indexOf(b);
        var next = all[(i + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length];
        next.focus(); setTab(next.getAttribute("data-tab"));
      });
    });
  }

  function updateTabs() {
    var ev = state.input.evidence || {};
    var n = 0;
    C.EVIDENCE.forEach(function (e) { if (ev[e.id]) n++; });
    var badge = $("#tabN-evidence");
    if (badge) badge.textContent = n + "/12";
    var count = $("#evCount");
    if (count) count.textContent = n + " / 12";
  }

  /* ---------- examples ---------- */

  function markExamples() {
    $$(".ex").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-ex") === state.exampleId ? "true" : "false");
    });
  }

  function renderExamples() {
    var box = $("#examples");
    if (!box) return;
    $$(".ex", box).forEach(function (b) { b.remove(); });
    C.examples(state.lang, today()).forEach(function (ex) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ex";
      b.setAttribute("data-ex", ex.id);
      b.setAttribute("aria-pressed", "false");
      b.textContent = ex.name;
      b.addEventListener("click", function () {
        state.input = sanitize(ex.input);
        state.exampleId = ex.id;
        state.input.lang = state.lang;
        state.letterTab = "merchant";
        clearDraftsSoft();
        syncForm();
        markExamples();
        save();
        render();
      });
      box.appendChild(b);
    });
    markExamples();
  }

  /* ---------- evidence list ---------- */

  function renderEvidence(ev) {
    var ul = $("#evList");
    if (!ul) return;
    var core = ev.coreEvidence || [];
    ul.innerHTML = C.EVIDENCE.map(function (e) {
      var on = state.input.evidence[e.id] === true;
      var isCore = core.indexOf(e.id) !== -1;
      return '<li><label class="evitem' + (isCore ? " evitem--core" : "") + '">' +
        '<input type="checkbox" data-ev="' + e.id + '"' + (on ? " checked" : "") + ' />' +
        '<span>' + esc(state.lang === "ko" ? e.ko : e.en) + '</span>' +
        (isCore ? '<span class="evtag">' + (state.lang === "ko" ? "핵심" : "key") + '</span>' : '<span></span>') +
        '</label></li>';
    }).join("");
  }

  function bindEvidence() {
    var ul = $("#evList");
    if (!ul) return;
    ul.addEventListener("change", function (e) {
      var el = e.target;
      if (!el || el.type !== "checkbox" || !el.getAttribute("data-ev")) return;
      state.input.evidence[el.getAttribute("data-ev")] = el.checked;
      clearDraftsSoft();
      save();
      render();
    });
  }

  /* ---------- status labels ---------- */

  function statusLabel(ev) {
    var ko = state.lang === "ko";
    if (ev.status === "incomplete") return ko ? "금액과 결제일을 기다리는 중" : "Waiting for the amount and the date";
    if (ev.status === "open") return ko ? "아직 접수할 수 있습니다" : "You can still file";
    if (ev.status === "urgent") return ko ? ev.daysLeft + "일 남았습니다" : ev.daysLeft + (ev.daysLeft === 1 ? " day left" : " days left");
    if (ev.status === "closed") return ko ? "카드망 기한이 지났습니다" : "The card window has closed";
    if (ev.status === "alt") return ko ? "카드망 기한은 지났지만 다른 경로가 열려 있습니다" : "Card window closed, another route is open";
    return "";
  }

  function statusSub(ev) {
    var ko = state.lang === "ko";
    if (ev.status === "incomplete") {
      return ko ? "결제한 날과 금액을 넣으면 카드망 코드와 마감일이 나옵니다." : "Add the day you paid and the amount, and the network code and deadline appear.";
    }
    if (ev.status === "open" || ev.status === "urgent") {
      return ko ? "카드사는 " + longDate(ev.windowEnd) + "까지 접수할 수 있습니다." : "The issuer can file until " + longDate(ev.windowEnd) + ".";
    }
    if (ev.status === "alt") {
      if (ev.s75 && ev.s75.eligible) return ko ? "영국 제75조 청구는 " + longDate(ev.s75.deadline) + "까지 가능합니다." : "The UK section 75 claim runs until " + longDate(ev.s75.deadline) + ".";
      if (ev.fcba && ev.fcba.open) return ko ? "미국 FCBA 통지는 " + longDate(ev.fcba.deadline) + "까지 남아 있습니다." : "The US FCBA notice is open until " + longDate(ev.fcba.deadline) + ".";
    }
    return ko ? "다른 경로를 문의하세요. 아래 근거를 보세요." : "Ask the issuer about another route. See the reasons below.";
  }

  /* ---------- result panel ---------- */

  function renderResult(ev) {
    var ko = state.lang === "ko";
    var st = $("#resStatus");
    st.setAttribute("data-status", ev.status);
    st.textContent = statusLabel(ev);

    var amt = $("#resAmount");
    if (ev.ok && ev.amount > 0) {
      amt.innerHTML = esc(ev.amountText) + '<small>' + esc(ko ? "이의 금액" : "in dispute") + '</small>';
    } else {
      amt.innerHTML = "…";
    }
    $("#resSub").textContent = ev.ok ? statusSub(ev) : statusSub(ev);

    var facts = [];
    if (ev.ok) {
      facts.push([ko ? "사유 코드" : "Reason code", ev.code.label + " · " + (ko ? ev.reason.ko : ev.code.name)]);
      facts.push([ko ? "기준일" : "Clock runs from", longDate(ev.anchorDate) + (ev.reason.anchor === "expected" && !state.input.expectedDate ? "" : "")]);
      facts.push([ko ? "카드망 마감" : "Window closes", longDate(ev.windowEnd) + " · " + relDays(ev.daysLeft)]);
      if (ev.fcba && ev.fcba.deadline) {
        facts.push([ko ? "미국 FCBA 통지" : "US FCBA notice", longDate(ev.fcba.deadline) + " · " + relDays(ev.fcba.daysLeft)]);
      }
      if (ev.s75) {
        if (ev.s75.eligible) facts.push([ko ? "영국 제75조" : "UK section 75", longDate(ev.s75.deadline) + " · " + relDays(ev.s75.daysLeft)]);
        else facts.push([ko ? "영국 제75조" : "UK section 75", ko ? "해당 없음" : "not available"]);
      }
      var n = 0; C.EVIDENCE.forEach(function (e) { if (state.input.evidence[e.id]) n++; });
      facts.push([ko ? "증거" : "Evidence", n + " / 12"]);
      if (ev.merchant) facts.push([ko ? "가맹점" : "Merchant", ev.merchant]);
    } else {
      facts.push([ko ? "결제일" : "Payment date", state.input.transactionDate || "…"]);
      facts.push([ko ? "카드망" : "Network", ev.network.en]);
      facts.push([ko ? "사유" : "Reason", ko ? ev.reason.ko : ev.reason.en]);
    }
    $("#resFacts").innerHTML = facts.map(function (f) {
      return "<dt>" + esc(f[0]) + "</dt><dd>" + esc(f[1]) + "</dd>";
    }).join("");

    $("#resReasons").innerHTML = (ev.reasons || []).map(function (r) {
      return "<li>" + esc(ko ? r.ko : r.en) + "</li>";
    }).join("");

    $("#resNotes").innerHTML = (ev.notes || []).map(function (x) {
      var warn = x.key === "closed";
      return '<p class="' + (warn ? "is-warn" : "") + '">' + esc(ko ? x.ko : x.en) + "</p>";
    }).join("");
  }

  /* ---------- letters ---------- */

  function currentLetters() {
    var ev = C.evaluate(state.input, today());
    return C.letters(state.input, ev, state.lang);
  }

  function syncLetterArea(ev) {
    var ls = currentLetters();
    var tab = state.letterTab;
    var letter = ls.filter(function (l) { return l.id === tab; })[0] || ls[0];
    var ta = $("#letterText");
    var title = $("#letterTitle");
    if (title) title.textContent = letter.title;
    if (state.drafts[tab] === null || state.drafts[tab] === undefined) {
      ta.value = letter.text;
    } else {
      ta.value = state.drafts[tab];
    }
    $$("#letterTabs .tab").forEach(function (b) {
      var on = b.getAttribute("data-letter") === tab;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
  }

  function bindLetterTabs() {
    $$("#letterTabs .tab").forEach(function (b) {
      b.addEventListener("click", function () {
        state.letterTab = b.getAttribute("data-letter");
        save();
        syncLetterArea();
      });
    });
    var ta = $("#letterText");
    ta.addEventListener("input", function () {
      state.drafts[state.letterTab] = ta.value;
    });
    $("#resetLetter").addEventListener("click", function () {
      state.drafts[state.letterTab] = null;
      syncLetterArea();
      flash(L("The letter was rebuilt from the desk.", "데스크 내용으로 편지를 다시 만들었습니다."));
    });
    $("#copyLetter").addEventListener("click", function () {
      copyText(ta.value);
    });
    $("#downloadLetter").addEventListener("click", function () {
      var ls = currentLetters();
      var letter = ls.filter(function (l) { return l.id === state.letterTab; })[0] || ls[0];
      download(ta.value, "chargeback-" + state.letterTab + "-letter.txt", "text/plain");
      flash(L("Downloaded the letter.", "편지를 내려받았습니다."));
    });
  }

  function copyText(text) {
    function fallback() {
      var ta = $("#letterText");
      ta.focus(); ta.select();
      try { document.execCommand("copy"); } catch (e) { /* ignore */ }
      flash(L("Copied. Paste it into your email.", "복사했습니다. 메일에 붙여 넣으세요."));
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        flash(L("Copied. Paste it into your email.", "복사했습니다. 메일에 붙여 넣으세요."));
      }, fallback);
    } else fallback();
  }

  function download(text, name, mime) {
    var blob = new Blob([text], { type: (mime || "text/plain") + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function flash(msg) {
    var el = $("#saveNote");
    if (!el) return;
    if (!el.getAttribute("data-orig")) el.setAttribute("data-orig", el.textContent);
    el.textContent = msg;
    clearTimeout(flash._t);
    flash._t = setTimeout(function () {
      var orig = el.getAttribute("data-orig");
      if (orig) el.textContent = orig;
    }, 3200);
  }

  /* ---------- sheet ---------- */

  function row(label, value) {
    return '<div class="lineRow"><span>' + esc(label) + '</span><div>' + esc(value || "…") + '</div></div>';
  }

  function sheetHTML(ev) {
    var ko = state.lang === "ko";
    var inp = state.input;
    var n = 0; C.EVIDENCE.forEach(function (e) { if (inp.evidence[e.id]) n++; });
    var checked = C.EVIDENCE.filter(function (e) { return inp.evidence[e.id]; });
    var missingCore = (ev.coreEvidence || []).filter(function (id) { return !inp.evidence[id]; }).map(function (id) {
      var e = C.evidenceById(id); return e ? (ko ? e.ko : e.en) : id;
    });
    var details = String(inp.details || "").trim();
    var verify = addDays(today(), 10);
    var by = ko
      ? "가맹점 환불 요청: " + longDate(today()) + " 발송, " + longDate(verify) + "까지 답변 요청\n" +
        "카드사 차지백: " + (ev.ok ? ev.code.label + ", " + longDate(ev.windowEnd) + "까지 접수 요청" : "금액과 결제일을 넣으면 작성됩니다") + "\n" +
        "불만·신고: " + (ev.ok && ev.followUp ? longDate(ev.followUp.ackDate) + "까지 접수 알림이 없으면 발송" : "카드사 무응답 시 발송")
      : "Merchant refund request: sent " + longDate(today()) + ", reply asked by " + longDate(verify) + "\n" +
        "Chargeback to the issuer: " + (ev.ok ? ev.code.label + ", file by " + longDate(ev.windowEnd) : "the amount and the date build this line") + "\n" +
        "Escalation: send if the issuer has not acknowledged by " + (ev.ok && ev.followUp ? longDate(ev.followUp.ackDate) : "the acknowledgment date");

    var h = [];
    h.push('<div class="topline"><div class="who"><b>' + esc(ev.merchant || (ko ? "가맹점 이름" : "Merchant name")) + '</b><span>' +
      esc(ev.ok ? (ko ? ev.reason.ko : ev.reason.en) + " · " + ev.code.label : (ko ? "아직 입력 중" : "not filled in yet")) + '</span></div>' +
      '<div class="stamp">' + (ko ? "카드 차지백 청구 시트" : "CHARGEBACK CLAIM SHEET") + '<b>' + esc(longDate(today())) + '</b></div></div>');

    h.push('<div class="grid2">');
    h.push('<div class="block"><h2>' + (ko ? "결제" : "THE CHARGE") + '</h2>');
    h.push(row(ko ? "금액" : "Amount", ev.ok ? ev.amountText : (inp.amount || "…")));
    h.push(row(ko ? "결제일" : "Paid", longDate(inp.transactionDate) || "…"));
    h.push(row(ko ? "카드" : "Card", ev.network.en + " · " + (ko ? (inp.card.kind === "debit" ? "체크카드" : inp.card.kind === "prepaid" ? "선불카드" : "신용카드") : inp.card.kind) + (inp.card.last4 ? " · ···· " + inp.card.last4 : "")));
    h.push(row(ko ? "발급사" : "Issuer", inp.card.issuer || "…"));
    h.push(row(ko ? "주문 번호" : "Order ref", inp.merchant.orderRef || "…"));
    h.push(row(ko ? "명의자" : "Cardholder", inp.buyer.name || "…"));
    h.push('</div>');

    h.push('<div class="block"><h2>' + (ko ? "판정" : "THE VERDICT") + '</h2>');
    h.push('<div class="big">' + esc(ev.ok ? ev.amountText : "…") + '</div>');
    h.push(row(ko ? "상태" : "Status", statusLabel(ev)));
    if (ev.ok) {
      h.push(row(ko ? "사유 코드" : "Code", ev.code.label));
      h.push(row(ko ? "기준일" : "Clock from", longDate(ev.anchorDate)));
      h.push(row(ko ? "카드망 마감" : "Window closes", longDate(ev.windowEnd) + " · " + relDays(ev.daysLeft)));
      if (ev.fcba && ev.fcba.deadline) h.push(row(ko ? "미국 FCBA" : "US FCBA", longDate(ev.fcba.deadline)));
      if (ev.s75 && ev.s75.eligible) h.push(row(ko ? "영국 제75조" : "UK s.75", longDate(ev.s75.deadline)));
    }
    h.push('</div></div>');

    h.push('<h2>' + (ko ? "무슨 일이 있었나" : "WHAT HAPPENED") + '</h2>');
    h.push('<p style="margin:0;font-size:9.4pt">' + esc(details || (ev.ok ? (ko ? ev.reason.ko : ev.reason.en) : (ko ? "내용을 적으면 여기에 들어갑니다." : "Your description goes here."))) + '</p>');

    h.push('<h2>' + (ko ? "가진 증거 " + n + "/12" : "EVIDENCE ON HAND " + n + "/12") + '</h2>');
    h.push('<ul class="qs">' + (checked.length ? checked.map(function (e) { return "<li>" + esc(ko ? e.ko : e.en) + "</li>"; }).join("") : "<li>" + (ko ? "체크된 증거가 없습니다." : "No evidence ticked yet.") + "</li>") + '</ul>');
    if (missingCore.length) {
      h.push('<p style="margin:1mm 0 0;font-size:8pt;color:#8a2c2c">' + (ko ? "아직 없는 핵심 증거: " : "Key evidence still missing: ") + esc(missingCore.join(", ")) + '</p>');
    }

    h.push('<h2>' + (ko ? "보낼 세 통" : "THE THREE LETTERS") + '</h2>');
    h.push('<div style="font-size:8.6pt;white-space:pre-line">' + esc(by) + '</div>');

    h.push('<div class="foot">' + (ko
      ? "Chargeback이 직접 적은 사실로 만든 시트입니다. 법률·재무 자문이 아니며 카드사·가맹점과 연락하지 않습니다. 규정 확인 2026년 12월. 접수 전에 카드사에 기한을 확인하세요."
      : "Built by Chargeback from the facts you typed. Not legal or financial advice; Chargeback contacts no bank or merchant. Rules checked December 2026. Confirm the window with your issuer before filing.") +
      ' · kmisuk9999-stack.github.io/kKk/apps/chargeback/</div>');
    return h.join("");
  }

  function addDays(iso, n) { return C.addDays(iso, n); }

  function renderSheet(ev) {
    var html = sheetHTML(ev);
    var prev = $("#sheetPreview");
    if (prev) prev.innerHTML = html;
    var ps = $("#printSheet");
    if (ps) ps.innerHTML = html;
  }

  function doPrint() {
    var ev = C.evaluate(state.input, today());
    renderSheet(ev);
    window.print();
  }

  /* ---------- actions ---------- */

  function bindActions() {
    $("#printBtn").addEventListener("click", doPrint);
    $("#printBtn2").addEventListener("click", doPrint);

    $("#icsBtn").addEventListener("click", function () {
      var ev = C.evaluate(state.input, today());
      if (!ev.ok) { flash(L("Add the amount and the payment date first.", "먼저 금액과 결제일을 넣어 주세요.")); setTab("purchase"); return; }
      download(C.ics(state.input, ev), "chargeback-deadline.ics", "text/calendar");
      flash(L("Downloaded the calendar file with the deadline.", "마감일이 담긴 캘린더 파일을 내려받았습니다."));
    });

    $("#exportBtn").addEventListener("click", function () {
      var payload = { app: "Chargeback", version: 1, savedAt: today(), input: state.input };
      download(JSON.stringify(payload, null, 2), "chargeback-backup.json", "application/json");
      flash(L("Downloaded the JSON backup.", "JSON 백업을 내려받았습니다."));
    });

    $("#importBtn").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var o = JSON.parse(String(reader.result));
          state.input = sanitize(o.input || o);
          state.input.lang = state.lang;
          state.exampleId = null;
          clearDraftsSoft();
          syncForm();
          markExamples();
          save();
          render();
          flash(L("Backup restored.", "백업을 불러왔습니다."));
        } catch (err) {
          flash(L("That file is not a Chargeback backup.", "Chargeback 백업 파일이 아닙니다."));
        }
      };
      reader.readAsText(f);
      e.target.value = "";
    });

    $("#clearBtn").addEventListener("click", function () {
      var ok = window.confirm(L("Clear everything in this browser? This cannot be undone.", "이 브라우저의 내용을 모두 지울까요? 되돌릴 수 없습니다."));
      if (!ok) return;
      state.input = C.emptyInput();
      state.input.lang = state.lang;
      state.exampleId = null;
      state.letterTab = "merchant";
      clearDraftsSoft();
      try { localStorage.removeItem(KEY); } catch (e) {}
      syncForm(); markExamples(); render();
      flash(L("Cleared.", "지웠습니다."));
    });
  }

  /* ---------- render ---------- */

  function render() {
    var ev = C.evaluate(state.input, today());
    renderResult(ev);
    renderEvidence(ev);
    updateTabs();
    syncLetterArea(ev);
    renderSheet(ev);
  }

  /* ---------- boot ---------- */

  function boot() {
    load();
    applyLang();
    relabelSelects();
    syncForm();
    renderExamples();
    bindTabs();
    bindEvidence();
    bindLetterTabs();
    bindActions();

    var fields = $$("[data-bind]");
    fields.forEach(function (el) {
      var type = el.tagName === "SELECT" || el.type === "date" ? "change" : "input";
      el.addEventListener(type, onFieldChange);
      el.addEventListener("change", function () { /* date and select also fire change */ });
    });

    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () {
        var lang = b.getAttribute("data-lang") === "ko" ? "ko" : "en";
        if (lang === state.lang) return;
        state.lang = lang;
        state.input.lang = lang;
        clearDraftsSoft();
        applyLang();
        renderExamples();
        save();
        render();
      });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") return;
    });

    setTab("purchase");
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.documentElement.classList.add("reduce-motion");
    }
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
