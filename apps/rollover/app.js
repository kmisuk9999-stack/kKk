/* ------------------------------------------------------------------
   Rollover: page controller. Reads and writes localStorage for the
   ledger and IndexedDB for meter photos on this device only; no
   network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.RolloverCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "rollover.v1";
  var TITLES = {
    en: "Rollover: your meter is the receipt. Make the bill match it.",
    ko: "Rollover: 계량기가 곧 영수증입니다. 청구서가 그 숫자와 맞는지 확인하세요."
  };

  /* ?today=YYYY-MM-DD pins the day used for defaults and reply dates (tests use it). */
  var qs = new URLSearchParams(location.search);
  var pinnedToday = C.validDate(qs.get("today")) ? qs.get("today") : "";
  function today() { return pinnedToday || C.todayISO(); }

  var state = C.emptyState();
  var activeId = null;
  var lastCheck = null;
  var pendingPhoto = null;
  var photoMem = {};
  var DB = null;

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
    activeId = state.meters.length ? state.meters[0].id : null;
  }

  /* ---------- photo store (IndexedDB on this device, memory fallback) ---------- */

  function openDB() {
    return new Promise(function (resolve) {
      if (!("indexedDB" in window)) return resolve(null);
      try {
        var req = indexedDB.open("rollover-photos", 1);
        req.onupgradeneeded = function () {
          try { req.result.createObjectStore("photos"); } catch (e) { /* exists */ }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }

  function idbPut(id, data) {
    return new Promise(function (resolve) {
      if (!DB) { photoMem[id] = data; return resolve(); }
      try {
        var tx = DB.transaction("photos", "readwrite");
        tx.objectStore("photos").put(data, id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { photoMem[id] = data; resolve(); };
      } catch (e) { photoMem[id] = data; resolve(); }
    });
  }

  function idbGet(id) {
    return new Promise(function (resolve) {
      if (photoMem[id]) return resolve(photoMem[id]);
      if (!DB) return resolve(null);
      try {
        var tx = DB.transaction("photos", "readonly");
        var rq = tx.objectStore("photos").get(id);
        rq.onsuccess = function () { resolve(rq.result || null); };
        rq.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }

  function idbDel(id) {
    return new Promise(function (resolve) {
      delete photoMem[id];
      if (!DB) return resolve();
      try {
        var tx = DB.transaction("photos", "readwrite");
        tx.objectStore("photos").delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      } catch (e) { resolve(); }
    });
  }

  function idbClearAll() {
    return new Promise(function (resolve) {
      photoMem = {};
      if (!DB) return resolve();
      try {
        var tx = DB.transaction("photos", "readwrite");
        tx.objectStore("photos").clear();
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      } catch (e) { resolve(); }
    });
  }

  /* Shrink a chosen photo to at most 900px on its long edge and keep it as JPEG. */
  function fileToDataURL(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onerror = function () { resolve(null); };
      reader.onload = function () {
        var img = new Image();
        img.onerror = function () { resolve(null); };
        img.onload = function () {
          try {
            var w = img.naturalWidth, h = img.naturalHeight;
            if (!w || !h) return resolve(reader.result);
            var s = Math.min(1, 900 / Math.max(w, h));
            var cv = document.createElement("canvas");
            cv.width = Math.max(1, Math.round(w * s));
            cv.height = Math.max(1, Math.round(h * s));
            var cx = cv.getContext("2d");
            cx.drawImage(img, 0, 0, cv.width, cv.height);
            resolve(cv.toDataURL("image/jpeg", 0.72));
          } catch (e) { resolve(reader.result); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* ---------- current meter ---------- */

  function currentMeter() {
    if (!activeId) return null;
    for (var i = 0; i < state.meters.length; i++) if (state.meters[i].id === activeId) return state.meters[i];
    activeId = state.meters.length ? state.meters[0].id : null;
    return state.meters.length ? state.meters[0] : null;
  }

  function meterLabel(m) {
    return m.name || C.kindLabel(m.kind, state.lang);
  }

  /* ---------- rendering: static language ---------- */

  function applyLang() {
    var ko = state.lang === "ko";
    document.documentElement.lang = ko ? "ko" : "en";
    document.title = ko ? TITLES.ko : TITLES.en;
    $$("[data-en][data-ko]").forEach(function (el) {
      el.textContent = ko ? el.getAttribute("data-ko") : el.getAttribute("data-en");
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
  }

  /* ---------- rendering: meters and settings ---------- */

  function renderMeters() {
    var box = $("#meterTabs");
    if (!state.meters.length) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = state.meters.map(function (m) {
      var on = m.id === activeId;
      return '<button type="button" class="tab" role="tab" aria-selected="' + (on ? "true" : "false") + '" data-id="' + esc(m.id) + '">' + esc(meterLabel(m)) + "</button>";
    }).join("");
  }

  function fillSelect(sel, items, value, labelOf) {
    sel.innerHTML = items.map(function (it) {
      return '<option value="' + esc(it.id) + '">' + esc(labelOf(it)) + "</option>";
    }).join("");
    sel.value = value;
  }

  function updateHint() {
    var m = currentMeter();
    var hint = $("#unitHint");
    if (!m) { hint.textContent = ""; return; }
    var bu = C.billUnit(m);
    var text;
    if (C.isGasConvertible(m)) {
      var one = C.toBill(m, 1).units;
      text = L(
        "Gas conversion: 1 " + C.unitLabel(m.unit, "en") + " = " + C.fmtNumber(one, 3) + " kWh (factor " + C.fmtNumber(m.factor, 5) + " × " + C.fmtNumber(m.cv, 2) + " MJ ÷ 3.6). The bill is read in kWh.",
        "가스 환산: 1 " + C.unitLabel(m.unit, "ko") + " = " + C.fmtNumber(one, 3) + " kWh (계수 " + C.fmtNumber(m.factor, 5) + " × " + C.fmtNumber(m.cv, 2) + " MJ ÷ 3.6). 청구서는 kWh로 읽습니다."
      );
    } else if (m.unit === "m3" || m.unit === "ft3") {
      text = L(
        "This meter is priced per " + C.unitLabel(m.unit, "en") + ", as typed. For a gas bill in kWh, tick the conversion box above.",
        "이 계량기는 적은 그대로 " + C.unitLabel(m.unit, "ko") + " 단위로 값을 매깁니다. kWh로 나오는 가스 청구서라면 위의 환산을 체크하세요."
      );
    } else {
      text = L(
        "This meter is priced per " + C.unitLabel(bu, "en") + ". Usage is shown in " + C.unitLabel(bu, "en") + ".",
        "이 계량기는 " + C.unitLabel(bu, "ko") + " 단위로 값을 매깁니다. 사용량도 " + C.unitLabel(bu, "ko") + "(으)로 표시합니다."
      );
    }
    if (!C.hasTariff(m)) text += L(" No unit rate is set, so bills are compared in units only.", " 단가가 없어 청구서는 사용량만 비교합니다.");
    hint.textContent = text;
  }

  function renderSettings() {
    var m = currentMeter();
    var box = $("#meterBox");
    box.hidden = !m;
    if (!m) {
      $("#meterName").value = "";
      return;
    }
    $("#meterName").value = m.name;
    fillSelect($("#meterKind"), C.KINDS, m.kind, function (k) { return k[state.lang]; });
    fillSelect($("#meterUnit"), C.UNITS, m.unit, function (u) { return u[state.lang]; });
    fillSelect($("#currencySel"), C.CURRENCIES.map(function (c) { return { id: c.code, label: c.code + " " + c.symbol.trim() }; }), state.currency, function (c) { return c.label; });
    $("#meterDigits").value = m.digits;
    $("#rate").value = m.rate;
    $("#rate2").value = m.rate2;
    $("#threshold").value = m.threshold;
    $("#standing").value = m.standing;
    $("#tax").value = m.tax;
    $("#meterConvert").checked = m.convertGas === true;
    $("#meterCv").value = m.cv;
    $("#meterFactor").value = m.factor;
    $("#gasRow").hidden = m.kind !== "gas";
    updateHint();
  }

  function readSettings() {
    var m = currentMeter();
    if (!m) return;
    m.name = $("#meterName").value.trim().slice(0, 40);
    m.kind = $("#meterKind").value;
    m.unit = $("#meterUnit").value;
    var d = C.num($("#meterDigits").value);
    m.digits = C.clamp(isFinite(d) ? Math.round(d) : 5, 3, 8);
    state.currency = $("#currencySel").value;
    var r = C.num($("#rate").value); m.rate = isFinite(r) && r >= 0 ? r : 0;
    var r2 = C.num($("#rate2").value); m.rate2 = isFinite(r2) && r2 >= 0 ? r2 : m.rate;
    var th = C.num($("#threshold").value); m.threshold = isFinite(th) && th >= 0 ? th : 0;
    var st = C.num($("#standing").value); m.standing = isFinite(st) && st >= 0 ? st : 0;
    var tx = C.num($("#tax").value); m.tax = isFinite(tx) && tx >= 0 ? C.clamp(tx, 0, 100) : 0;
    m.convertGas = $("#meterConvert").checked;
    var cv = C.num($("#meterCv").value); m.cv = isFinite(cv) && cv > 0 ? cv : C.GAS_CV;
    var f = C.num($("#meterFactor").value); m.factor = isFinite(f) && f > 0 ? f : C.GAS_FACTOR;
  }

  /* ---------- rendering: readings ---------- */

  function renderPhotoCells() {
    $$("img.thumb[data-photo]").forEach(function (img) {
      var id = img.getAttribute("data-photo");
      idbGet(id).then(function (data) {
        if (data) img.src = data;
        else img.replaceWith(Object.assign(document.createElement("span"), { className: "nophoto", textContent: "-" }));
      });
    });
  }

  function renderReadings() {
    var m = currentMeter();
    var tbody = $("#readRows");
    if (!m || !m.readings.length) {
      tbody.innerHTML = "";
      $("#readEmpty").hidden = false;
      return;
    }
    $("#readEmpty").hidden = true;
    var led = C.buildLedger(m);
    var bu = C.unitLabel(C.billUnit(m), state.lang);
    var rows = led.slice().reverse().map(function (r) {
      var used = r.reset ? L("new meter", "새 계량기") : (r.bill === null ? "-" : C.fmtNumber(r.bill, 2) + " " + bu);
      var dpd = (r.days === null) ? "-" : (C.fmtNumber(r.days, 0) + " d" + (r.perDay !== null ? " · " + C.fmtNumber(r.perDay, 2) : ""));
      var tags = [];
      if (r.rollover) tags.push(L("rollover", "한 바퀴"));
      if (r.implausible) tags.push(L("check this jump", "큰 점프 확인"));
      if (r.sameDay) tags.push(L("same day", "같은 날"));
      var note = esc(r.note || "") + (tags.length ? '<div class="dim">' + esc(tags.join(" · ")) + "</div>" : "");
      var photo = r.photoId
        ? '<img class="thumb" data-photo="' + esc(r.photoId) + '" alt="' + esc(L("Meter photo", "계량기 사진")) + '" />'
        : '<span class="nophoto">' + esc(L("none", "없음")) + "</span>";
      return '<tr data-id="' + esc(r.id) + '"' + (r.implausible ? ' class="is-over"' : "") + ">" +
        '<td class="num mono">' + esc(C.fmtDateShort(r.date)) + "</td>" +
        '<td class="mono">' + esc(r.value) + "</td>" +
        '<td class="num">' + esc(used) + "</td>" +
        '<td class="opt dim">' + esc(dpd) + "</td>" +
        '<td class="opt">' + note + "</td>" +
        "<td>" + photo + "</td>" +
        '<td><button type="button" class="del" data-del="' + esc(r.id) + '" aria-label="' + esc(L("Remove reading", "검침 삭제")) + '">×</button></td>' +
        "</tr>";
    }).join("");
    tbody.innerHTML = rows;
    renderPhotoCells();
  }

  function readMsg(text, kind) {
    var el = $("#readMsg");
    el.textContent = text || "";
    el.className = "msg" + (kind ? " " + kind : "");
  }

  var ISSUE_TEXT = {
    date: ["Pick a date for the reading.", "검침 날짜를 골라 주세요."],
    value: ["Type the digits shown on the dial, numbers only.", "다이얼에 보이는 숫자만 적어 주세요."],
    range: ["That number has more digits than the dial. Check the digit count in the meter settings.", "다이얼 자릿수보다 긴 숫자입니다. 계량기 설정의 자릿수를 확인하세요."],
    duplicate: ["That date and reading are already in the ledger.", "같은 날짜와 숫자가 이미 원장에 있습니다."],
    empty: ["Type a reading first.", "먼저 검침 숫자를 적어 주세요."]
  };

  function addReading() {
    var m = currentMeter();
    if (!m) { readMsg(L("Add a meter first.", "먼저 계량기를 추가하세요."), "err"); return; }
    var draft = {
      id: "r" + Date.now() + Math.floor(Math.random() * 900 + 100),
      date: $("#readDate").value,
      value: $("#readValue").value.trim(),
      note: $("#readNote").value.trim().slice(0, 160),
      photoId: null,
      reset: $("#readReset").checked
    };
    var issue = C.readingIssue(m, draft, m.readings);
    if (issue) {
      var tx = ISSUE_TEXT[issue] || ["Check the reading.", "검침을 확인하세요."];
      readMsg(L(tx[0], tx[1]), "err");
      return;
    }
    var finish = function (photoId) {
      draft.photoId = photoId;
      m.readings.push(draft);
      save();
      $("#readValue").value = "";
      $("#readNote").value = "";
      $("#readReset").checked = false;
      $("#readPhoto").value = "";
      pendingPhoto = null;
      $("#photoPrev").hidden = true;
      $("#photoPrev").removeAttribute("src");
      readMsg(L("Added to the ledger. " + m.readings.length + " readings.", "원장에 추가했습니다. 검침 " + m.readings.length + "개."), "ok");
      renderAll();
    };
    if (pendingPhoto) {
      var pid = "p" + Date.now() + Math.floor(Math.random() * 900 + 100);
      idbPut(pid, pendingPhoto).then(function () { finish(pid); });
    } else {
      finish(null);
    }
  }

  function deleteReading(id) {
    var m = currentMeter();
    if (!m) return;
    var keep = [], gone = null;
    m.readings.forEach(function (r) { if (r.id === id) gone = r; else keep.push(r); });
    if (!gone) return;
    m.readings = keep;
    if (gone.photoId) idbDel(gone.photoId);
    save();
    readMsg(L("Reading removed.", "검침을 삭제했습니다."), "");
    renderAll();
  }

  /* ---------- rendering: side panel and KPIs ---------- */

  function renderSide() {
    var m = currentMeter();
    var big = $("#resBig"), sub = $("#resSub"), list = $("#resChecks");
    if (!m) {
      big.textContent = "…";
      sub.textContent = L("No meter yet. Add one or load the sample home.", "아직 계량기가 없습니다. 하나 추가하거나 표본 가구를 불러오세요.");
      list.innerHTML = "";
      return;
    }
    var s = C.meterSummary(m);
    var bu = C.unitLabel(C.billUnit(m), state.lang);
    if (s.lastDeltaBill !== null) {
      big.innerHTML = esc(C.fmtNumber(s.lastDeltaBill, 2)) + "<small>" + esc(bu) + "</small>";
      var bits = [];
      var prevDate = s.ledger.length > 1 ? s.ledger[s.ledger.length - 2].date : s.firstDate;
      bits.push(L("Used between " + C.fmtDateShort(prevDate) + " and " + C.fmtDateShort(s.lastDate), C.fmtDateShort(prevDate) + " ~ " + C.fmtDateShort(s.lastDate) + " 사이 사용량"));
      if (s.lastDays !== null) bits.push(L(s.lastDays + " days", s.lastDays + "일"));
      if (s.lastPerDay !== null) bits.push(L(C.fmtNumber(s.lastPerDay, 2) + " " + bu + " a day", "하루 " + C.fmtNumber(s.lastPerDay, 2) + " " + bu));
      sub.textContent = bits.join(" · ");
    } else if (s.lastValue !== null) {
      big.innerHTML = esc(s.lastValue) + "<small>" + esc(C.unitLabel(m.unit, state.lang)) + "</small>";
      sub.textContent = L("First reading on " + C.fmtDate(s.lastDate, "en") + ". Add the next one to measure usage.", C.fmtDate(s.lastDate, "ko") + " 첫 검침입니다. 다음 검침을 넣으면 사용량이 계산됩니다.");
    } else {
      big.textContent = "…";
      sub.textContent = L("No readings yet for this meter.", "이 계량기의 검침이 아직 없습니다.");
    }
    var items = [];
    if (s.lastDate) {
      items.push(L("Last reading <b>" + esc(s.lastValue) + " " + esc(C.unitLabel(m.unit, "en")) + "</b> on " + esc(C.fmtDate(s.lastDate, "en")) + ".",
        "마지막 검침 <b>" + esc(s.lastValue) + " " + esc(C.unitLabel(m.unit, "ko")) + "</b> · " + esc(C.fmtDate(s.lastDate, "ko")) + "."));
    }
    if (s.averagePerDay !== null) {
      items.push(L("Average <b>" + esc(C.fmtNumber(s.averagePerDay, 2)) + " " + esc(bu) + " a day</b> over " + s.stepped + " steps (" + s.totalDays + " days), " + esc(C.fmtNumber(s.totalBillUnits, 1)) + " " + esc(bu) + " in all.",
        "평균 <b>하루 " + esc(C.fmtNumber(s.averagePerDay, 2)) + " " + esc(bu) + "</b>, " + s.stepped + "구간(" + s.totalDays + "일) 합계 " + esc(C.fmtNumber(s.totalBillUnits, 1)) + " " + esc(bu) + "."));
    }
    var proj = C.projection(m);
    if (proj) {
      items.push(L("Next 30 days at this pace and tariff: about <b>" + esc(C.fmtNumber(proj.units, 1)) + " " + esc(bu) + "</b>, " + esc(C.fmtMoney(proj.cost, state.currency)) + ".",
        "이 속도와 요금표라면 다음 30일은 약 <b>" + esc(C.fmtNumber(proj.units, 1)) + " " + esc(bu) + "</b>, " + esc(C.fmtMoney(proj.cost, state.currency)) + "입니다."));
    }
    var withPhoto = (m.readings || []).filter(function (r) { return r.photoId; }).length;
    items.push(L("<b>" + s.count + "</b> readings in the ledger" + (withPhoto ? ", " + withPhoto + " with a photo on this device" : "") + ".",
      "원장에 검침 <b>" + s.count + "개</b>" + (withPhoto ? ", 이 기기에 사진 " + withPhoto + "장" : "") + "."));
    list.innerHTML = items.map(function (t) { return "<li>" + t + "</li>"; }).join("");
  }

  function renderKpis() {
    var a = C.auditSummary(state, today());
    $("#kpiMeters").textContent = String(a.meters);
    $("#kpiReads").textContent = String(a.readings);
    $("#kpiBills").textContent = String(a.bills);
    $("#kpiOver").textContent = C.fmtMoney(a.overTotal, state.currency);
  }

  /* ---------- rendering: bills and verdict ---------- */

  var STATUS_TEXT = {
    match: ["MATCHES", "일치"],
    over: ["OVERCHARGED", "더 청구됨"],
    under: ["UNDERCHARGED", "덜 청구됨"],
    "no-data": ["NEED A READING", "검침 필요"],
    invalid: ["CHECK THE FIELDS", "입력 확인"]
  };

  function statusLabel(st) { return STATUS_TEXT[st] ? L(STATUS_TEXT[st][0], STATUS_TEXT[st][1]) : String(st).toUpperCase(); }

  function signedMoney(v) { return (v > 0 ? "+" : "") + C.fmtMoney(v, state.currency); }
  function signedNum(v, d) { return (v > 0 ? "+" : "") + C.fmtNumber(v, d); }

  function renderVerdict() {
    var box = $("#verdict");
    if (!lastCheck) { box.hidden = true; return; }
    box.hidden = false;
    var m = lastCheck.meter, b = lastCheck.bill, r = lastCheck.res;
    var st = r.status;
    var pill = $("#vStatus");
    pill.textContent = statusLabel(st);
    pill.setAttribute("data-status", st);
    var bigEl = $("#vBig");
    bigEl.setAttribute("data-status", st);
    var bu = C.unitLabel(r.unitId, state.lang);
    var big = "…";
    if (st === "over" || st === "under" || st === "match") {
      if (r.gap.cost !== null) big = signedMoney(r.gap.cost);
      else if (r.gap.units !== null) big = signedNum(r.gap.units, 2) + " " + bu;
    }
    bigEl.textContent = big;
    var sub = "";
    if (st === "no-data") {
      var why = r.reason;
      if (why === "no-start") sub = L("There is no reading on or before " + C.fmtDate(b.start, "en") + ". Add one and check the bill again.", C.fmtDate(b.start, "ko") + " 이전 검침이 없습니다. 하나 추가하고 다시 검산하세요.");
      else if (why === "no-end") sub = L("There is no reading on or after " + C.fmtDate(b.end, "en") + ". Read the meter and add it, then check again.", C.fmtDate(b.end, "ko") + " 이후 검침이 없습니다. 계량기를 읽고 추가한 뒤 다시 검산하세요.");
      else if (why === "reset") sub = L("The meter was replaced inside this period, so the usage cannot be compared across it.", "이 기간 안에 계량기가 교체되어 사용량을 이어서 비교할 수 없습니다.");
      else sub = L("A reading on each side of the period is needed.", "기간 양쪽의 검침이 필요합니다.");
    } else if (st === "invalid") {
      sub = L("Check the period dates and type at least the units or the amount.", "청구 기간과 사용량 또는 금액을 확인하세요.");
    } else {
      var exp = r.expected || {};
      var bits = [];
      if (r.billed.amount !== null && exp.cost !== undefined) {
        bits.push(L("Billed " + C.fmtMoney(r.billed.amount, state.currency) + " against " + C.fmtMoney(exp.cost, state.currency) + " expected", "청구 " + C.fmtMoney(r.billed.amount, state.currency) + ", 나와야 하는 금액 " + C.fmtMoney(exp.cost, state.currency)));
      }
      if (r.billed.units !== null) {
        bits.push(L(C.fmtNumber(r.billed.units, 2) + " " + bu + " billed against " + C.fmtNumber(exp.billUnits, 2) + " " + bu + " from your readings", "청구 " + C.fmtNumber(r.billed.units, 2) + " " + bu + ", 내 검침 " + C.fmtNumber(exp.billUnits, 2) + " " + bu));
      }
      bits.push(L(r.days + " days", r.days + "일"));
      sub = bits.join(" · ");
    }
    $("#vSub").textContent = sub;

    var linesHtml = "";
    if (r.expected && r.expected.lines) {
      var c = r.expected.lines;
      linesHtml += '<li><span>' + esc(L("Your readings", "내 검침")) + "</span><span>" + esc(r.boundary.start.value + " → " + r.boundary.end.value + " " + C.unitLabel(m.unit, state.lang)) + "</span></li>";
      if (m.unit !== C.billUnit(m)) {
        linesHtml += '<li><span>' + esc(L("Converted to " + bu, bu + "로 환산")) + "</span><span>" + esc(C.fmtNumber(r.expected.billUnits, 2) + " " + bu) + "</span></li>";
      }
      linesHtml += '<li><span>' + esc(L("First block " + C.fmtNumber(c.firstUnits, 2) + " × " + C.fmtNumber(c.rate, 4), "1구간 " + C.fmtNumber(c.firstUnits, 2) + " × " + C.fmtNumber(c.rate, 4))) + "</span><span>" + esc(C.fmtMoney(C.round2(c.firstUnits * c.rate), state.currency)) + "</span></li>";
      if (c.secondUnits > 0) linesHtml += '<li><span>' + esc(L("Second block " + C.fmtNumber(c.secondUnits, 2) + " × " + C.fmtNumber(c.rate2, 4), "2구간 " + C.fmtNumber(c.secondUnits, 2) + " × " + C.fmtNumber(c.rate2, 4))) + "</span><span>" + esc(C.fmtMoney(C.round2(c.secondUnits * c.rate2), state.currency)) + "</span></li>";
      linesHtml += '<li><span>' + esc(L("Standing charge " + c.days + " days × " + C.fmtNumber(c.standingRate, 4), "기본료 " + c.days + "일 × " + C.fmtNumber(c.standingRate, 4))) + "</span><span>" + esc(C.fmtMoney(c.standingCost, state.currency)) + "</span></li>";
      linesHtml += '<li><span>' + esc(L("Tax " + C.fmtNumber(c.taxPct, 2) + "%", "세금 " + C.fmtNumber(c.taxPct, 2) + "%")) + "</span><span>" + esc(C.fmtMoney(c.taxCost, state.currency)) + "</span></li>";
      linesHtml += '<li class="total"><span>' + esc(L("Expected bill", "나와야 하는 금액")) + "</span><span>" + esc(C.fmtMoney(c.total, state.currency)) + "</span></li>";
      if (r.billed.units !== null || r.billed.amount !== null) {
        var bl = [];
        if (r.billed.units !== null) bl.push(C.fmtNumber(r.billed.units, 2) + " " + bu);
        if (r.billed.amount !== null) bl.push(C.fmtMoney(r.billed.amount, state.currency));
        linesHtml += '<li><span>' + esc(L("Bill sent", "받은 청구서")) + "</span><span>" + esc(bl.join(" · ")) + "</span></li>";
      }
      linesHtml += '<li><span>' + esc(L("Difference", "차이")) + "</span><span>" + esc((r.gap.cost !== null ? signedMoney(r.gap.cost) : signedNum(r.gap.units, 2) + " " + bu)) + "</span></li>";
      if (r.tolerance !== null) linesHtml += '<li><span>' + esc(L("Match tolerance ±", "일치 허용 오차 ±")) + "</span><span>" + esc(r.gap.cost !== null ? C.fmtMoney(r.tolerance, state.currency) : C.fmtNumber(r.tolerance, 2) + " " + bu) + "</span></li>";
    } else if (r.expected) {
      linesHtml += '<li><span>' + esc(L("Expected usage", "나와야 하는 사용량")) + "</span><span>" + esc(C.fmtNumber(r.expected.billUnits, 2) + " " + bu) + "</span></li>";
      if (r.billed.units !== null) linesHtml += '<li class="total"><span>' + esc(L("Bill sent", "받은 청구서")) + "</span><span>" + esc(C.fmtNumber(r.billed.units, 2) + " " + bu) + "</span></li>";
    }
    $("#vLines").innerHTML = linesHtml;

    var flags = [];
    var has = function (k) { return r.messages.indexOf(k) !== -1; };
    if (r.boundary) {
      if (r.interpolated) flags.push(["warn", L("No reading exactly on the first and last day of this bill. Usage is spread between your readings of " + C.fmtDate(r.boundary.start.date, "en") + " and " + C.fmtDate(r.boundary.end.date, "en") + " by days.", "청구 기간 첫날과 마지막 날에 정확한 검침이 없어 " + C.fmtDate(r.boundary.start.date, "ko") + "과 " + C.fmtDate(r.boundary.end.date, "ko") + " 검침 사이 사용량을 날수 비율로 나눴습니다.")]);
      if (has("rollover")) flags.push(["", L("The dial rolled over inside this period, so one full turn was added.", "이 기간에 다이얼이 한 바퀴 넘어가 한 바퀴를 더했습니다.")]);
    }
    if (has("estimatedGap")) flags.push(["warn", L("This bill used an estimated reading: it is " + C.fmtNumber(Math.abs(r.gap.units), 2) + " " + bu + " " + (r.gap.units > 0 ? "ahead of" : "behind") + " your meter. Suppliers usually put that right on the next bill.", "추정 검침 청구서입니다. 내 계량기보다 " + C.fmtNumber(Math.abs(r.gap.units), 2) + " " + bu + (r.gap.units > 0 ? " 더" : " 덜") + " 청구했습니다. 보통 다음 청구서에서 정산됩니다.")]);
    if (has("unitsDiffer")) flags.push(["warn", L("The money is within tolerance but the units printed on the bill differ from your reading.", "금액은 오차 안이지만 청구서에 적힌 사용량이 내 검침과 다릅니다.")]);
    if (has("noTariff")) flags.push(["warn", L("No unit rate is set, so only the units were compared. Add the rate to check the money.", "단가가 없어 사용량만 비교했습니다. 금액을 검산하려면 단가를 넣으세요.")]);
    if (st === "match" && r.messages.length === 0) flags.push(["good", L("The bill agrees with your readings and tariff within tolerance.", "청구서가 내 검침과 요금표에 오차 안에서 맞습니다.")]);
    if (st === "over" && r.gap.cost !== null) flags.push(["bad", L("Ask the supplier to check the reading and the calculation. The letter below is ready to copy.", "공급자에게 검침과 계산을 다시 확인해 달라고 요청하세요. 아래 요청서를 그대로 복사해 보내면 됩니다.")]);
    if (st === "under" && r.gap.cost !== null) flags.push(["", L("The bill is lower than your readings show. The next bill may correct it upward.", "청구서가 내 검침보다 적습니다. 다음 청구서에서 올려 정산될 수 있습니다.")]);
    if (st === "invalid") flags.push(["bad", L("The bill could not be read. Check the dates and numbers.", "청구서를 읽을 수 없습니다. 날짜와 숫자를 확인하세요.")]);
    $("#vFlags").innerHTML = flags.map(function (f) { return '<li class="' + f[0] + '">' + esc(f[1]) + "</li>"; }).join("");
  }

  function renderBills() {
    var m = currentMeter();
    var tbody = $("#billRows");
    var list = m ? state.bills.filter(function (b) { return b.meterId === m.id; }) : [];
    if (!list.length) { tbody.innerHTML = ""; $("#billEmpty").hidden = false; return; }
    $("#billEmpty").hidden = true;
    tbody.innerHTML = list.map(function (b) {
      var res = C.checkBill(m, b);
      var txt = "-";
      if (res.status === "over" || res.status === "under" || res.status === "match") {
        txt = res.gap.cost !== null ? signedMoney(res.gap.cost) : signedNum(res.gap.units, 2);
      }
      var billedBits = [];
      if (b.billed !== "") billedBits.push(b.billed + " " + C.unitLabel(res.unitId, state.lang));
      if (b.amount !== "") billedBits.push(C.fmtMoney(C.num(b.amount), state.currency));
      return '<tr data-id="' + esc(b.id) + '">' +
        '<td class="mono">' + esc(C.fmtDateShort(b.start)) + " - " + esc(C.fmtDateShort(b.end)) + (b.estimated ? ' <span class="dim">' + esc(L("est.", "추정")) + "</span>" : "") + "</td>" +
        '<td class="mono">' + esc(billedBits.join(" · ") || "-") + "</td>" +
        '<td><span class="bpill ' + esc(res.status) + '">' + esc(statusLabel(res.status)) + "</span> " + esc(txt) + "</td>" +
        '<td><button type="button" class="del" data-delbill="' + esc(b.id) + '" aria-label="' + esc(L("Remove bill", "청구서 삭제")) + '">×</button></td>' +
        "</tr>";
    }).join("");
  }

  function billMsg(text, kind) {
    var el = $("#billMsg");
    el.textContent = text || "";
    el.className = "msg" + (kind ? " " + kind : "");
  }

  function checkBillNow() {
    var m = currentMeter();
    if (!m) { billMsg(L("Add a meter first.", "먼저 계량기를 추가하세요."), "err"); return; }
    var start = $("#billStart").value, end = $("#billEnd").value;
    if (!C.validDate(start) || !C.validDate(end)) { billMsg(L("Give the bill's start and end dates.", "청구 기간의 시작일과 종료일을 넣어 주세요."), "err"); return; }
    if (C.daysBetween(start, end) <= 0) { billMsg(L("The end date must be after the start date.", "종료일은 시작일보다 뒤여야 합니다."), "err"); return; }
    var units = $("#billUnits").value.trim(), amount = $("#billAmount").value.trim();
    var u = C.num(units), a = C.num(amount);
    if ((!isFinite(u) || u < 0) && (!isFinite(a) || a < 0)) { billMsg(L("Type the units billed, the amount, or both.", "청구 사용량, 금액, 또는 둘 다 적어 주세요."), "err"); return; }
    var b = {
      id: "b" + Date.now() + Math.floor(Math.random() * 900 + 100),
      meterId: m.id,
      supplier: $("#billSupplier").value.trim().slice(0, 40),
      start: start, end: end,
      billed: units, amount: amount,
      estimated: $("#billEst").checked,
      note: $("#billNote").value.trim().slice(0, 160)
    };
    state.bills.push(b);
    save();
    lastCheck = { bill: b, meter: m, res: C.checkBill(m, b) };
    var res = lastCheck.res;
    var msg = res.status === "no-data" ? L("The desk needs a reading on each side of this period.", "이 기간 양쪽의 검침이 필요합니다.")
      : res.status === "over" ? L("Checked: the bill is above your readings.", "검산 완료: 청구서가 내 기록보다 높습니다.")
      : res.status === "under" ? L("Checked: the bill is below your readings.", "검산 완료: 청구서가 내 기록보다 낮습니다.")
      : res.status === "match" ? L("Checked: the bill agrees with your readings.", "검산 완료: 청구서가 내 기록과 맞습니다.")
      : L("Checked.", "검산했습니다.");
    billMsg(msg, res.status === "over" ? "err" : "ok");
    renderVerdict();
    renderBills();
    renderKpis();
    if ($("#verdict").scrollIntoView) {
      try { $("#verdict").scrollIntoView({ block: "nearest" }); } catch (e) { /* old browser */ }
    }
  }

  function openBill(id) {
    var b = null;
    state.bills.forEach(function (x) { if (x.id === id) b = x; });
    if (!b) return;
    var m = null;
    state.meters.forEach(function (x) { if (x.id === b.meterId) m = x; });
    if (!m) return;
    if (m.id !== activeId) { activeId = m.id; renderAll(); }
    lastCheck = { bill: b, meter: m, res: C.checkBill(m, b) };
    renderVerdict();
    billMsg("", "");
  }

  /* ---------- downloads and clipboard ---------- */

  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.left = "-999px"; ta.style.top = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function slug(m) {
    var s = (m && m.name || "meter").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return s || "meter";
  }

  function currentLetter() {
    if (!lastCheck) return "";
    return C.buildLetter(lastCheck.meter, lastCheck.bill, lastCheck.res, state.lang, {
      name: state.profile.name, account: state.profile.account, date: today(), currency: state.currency
    });
  }

  /* ---------- print audit sheet ---------- */

  function person() {
    return {
      name: state.profile.name || "________________",
      account: state.profile.account || "________________"
    };
  }

  function renderPrintSheet() {
    var p = person();
    var h = [];
    h.push('<div class="ps">');
    h.push("<h1>Rollover · " + esc(L("Meter ledger and bill audit", "계량기 원장과 청구서 검사표")) + "</h1>");
    h.push('<p class="ps__meta">' + esc(L("Printed", "출력일")) + " " + esc(C.fmtDate(today(), state.lang)) + " · " + esc(L("Holdings", "성명")) + ": " + esc(p.name) + " · " + esc(L("Account", "계좌·고객 번호")) + ": " + esc(p.account) + "</p>");
    var a = C.auditSummary(state, today());
    h.push("<p><b>" + esc(L("Meters", "계량기")) + " " + a.meters + " · " + esc(L("Readings", "검침")) + " " + a.readings + " · " + esc(L("Bills checked", "점검 청구서")) + " " + a.bills + " · " + esc(L("Billed above your readings", "내 기록보다 더 청구된 금액")) + " " + esc(C.fmtMoney(a.overTotal, state.currency)) + "</b></p>");
    state.meters.forEach(function (m) {
      var s = C.meterSummary(m);
      h.push("<h2>" + esc(meterLabel(m)) + " · " + esc(C.kindLabel(m.kind, state.lang)) + " · " + esc(C.unitLabel(m.unit, state.lang)) + " · " + m.digits + esc(L(" digits", "자리")) + "</h2>");
      h.push("<p>" + esc(L("Tariff: ", "요금표: ")) + esc(C.fmtNumber(m.rate, 4)) + " " + esc(L("per", "/")) + " " + esc(C.unitLabel(C.billUnit(m), state.lang)) +
        (m.threshold > 0 ? " (" + esc(C.fmtNumber(m.threshold, 2)) + " + " + esc(C.fmtNumber(m.rate2, 4)) + ")" : "") +
        " · " + esc(L("standing", "기본료")) + " " + esc(C.fmtNumber(m.standing, 4)) + esc(L("/day", "/일")) + " · " + esc(L("tax", "세금")) + " " + esc(C.fmtNumber(m.tax, 2)) + "%" +
        (C.isGasConvertible(m) ? " · " + esc(L("factor", "계수")) + " " + esc(C.fmtNumber(m.factor, 5)) + " · " + esc(L("CV", "발열량")) + " " + esc(C.fmtNumber(m.cv, 2)) + " MJ/m³" : "") + "</p>");
      h.push("<p>" + esc(L("Average ", "평균 ")) + (s.averagePerDay !== null ? esc(C.fmtNumber(s.averagePerDay, 2)) + " " + esc(C.unitLabel(C.billUnit(m), state.lang)) + esc(L(" a day", "/일")) : "-") + " · " + esc(L("total ", "합계 ")) + esc(C.fmtNumber(s.totalBillUnits, 1)) + " " + esc(C.unitLabel(C.billUnit(m), state.lang)) + " / " + s.totalDays + esc(L(" days", "일")) + "</p>");
      var led = C.buildLedger(m);
      if (led.length) {
        h.push("<table><thead><tr><th>" + esc(L("Date", "날짜")) + "</th><th>" + esc(L("Reading", "숫자")) + "</th><th class='r'>" + esc(L("Used", "사용량")) + " (" + esc(C.unitLabel(C.billUnit(m), state.lang)) + ")</th><th class='r'>" + esc(L("Days", "날수")) + "</th><th class='r'>" + esc(L("Per day", "하루")) + "</th><th>" + esc(L("Note", "메모")) + "</th></tr></thead><tbody>");
        led.forEach(function (r) {
          h.push("<tr><td>" + esc(C.fmtDateShort(r.date)) + "</td><td>" + esc(r.value) + "</td><td class='r'>" + (r.reset ? esc(L("new meter", "새 계량기")) : (r.bill === null ? "-" : esc(C.fmtNumber(r.bill, 2)) + (r.rollover ? " ↻" : ""))) + "</td><td class='r'>" + (r.days === null ? "-" : r.days) + "</td><td class='r'>" + (r.perDay === null ? "-" : esc(C.fmtNumber(r.perDay, 2))) + "</td><td>" + esc(r.note || "") + (r.photoId ? " · " + esc(L("photo", "사진")) : "") + "</td></tr>");
        });
        h.push("</tbody></table>");
      }
      var bills = state.bills.filter(function (b) { return b.meterId === m.id; });
      if (bills.length) {
        h.push("<table><thead><tr><th>" + esc(L("Bill period", "청구 기간")) + "</th><th class='r'>" + esc(L("Billed", "청구")) + "</th><th class='r'>" + esc(L("Expected", "나와야 함")) + "</th><th class='r'>" + esc(L("Difference", "차이")) + "</th><th>" + esc(L("Verdict", "판정")) + "</th></tr></thead><tbody>");
        bills.forEach(function (b) {
          var r = C.checkBill(m, b);
          var expTxt = r.expected ? (r.gap.cost !== null ? esc(C.fmtMoney(r.expected.cost, state.currency)) : esc(C.fmtNumber(r.expected.billUnits, 2))) : "-";
          var billTxt = [b.billed !== "" ? esc(b.billed) + " " + esc(C.unitLabel(r.unitId, state.lang)) : "", b.amount !== "" ? esc(C.fmtMoney(C.num(b.amount), state.currency)) : ""].filter(Boolean).join(" · ");
          var gapTxt = (r.status === "over" || r.status === "under" || r.status === "match") ? (r.gap.cost !== null ? esc(signedMoney(r.gap.cost)) : esc(signedNum(r.gap.units, 2))) : "-";
          h.push("<tr><td>" + esc(C.fmtDateShort(b.start)) + " - " + esc(C.fmtDateShort(b.end)) + (b.estimated ? " (" + esc(L("est.", "추정")) + ")" : "") + "</td><td class='r'>" + (billTxt || "-") + "</td><td class='r'>" + expTxt + "</td><td class='r'>" + gapTxt + "</td><td>" + esc(statusLabel(r.status)) + "</td></tr>");
        });
        h.push("</tbody></table>");
      }
    });
    h.push('<p class="ps__note">' + esc(L("The figures come from the readings, tariff and gas values typed by the household. Photos of the dial stay on the device and are not printed. A bill within the larger of 0.50 or one percent of the expected amount counts as matching.", "숫자는 가구가 직접 적은 검침, 요금표, 가스 값에서 나옵니다. 다이얼 사진은 기기에 남고 인쇄되지 않습니다. 나와야 하는 금액의 1퍼센트 또는 0.50 중 큰 값 안의 차이는 맞는 것으로 봅니다.")) + "</p>");
    h.push('<p class="ps__foot">Rollover · Halftone Studio · kmisuk9999-stack.github.io/kKk/apps/rollover/ · ' + esc(L("Not affiliated with any utility or landlord. This is not legal or financial advice.", "어떤 공급자·집주인과도 무관합니다. 법률·재무 자문이 아닙니다.")) + "</p>");
    h.push("</div>");
    $("#printSheet").innerHTML = h.join("");
  }

  /* ---------- full render ---------- */

  function fillProfile() {
    $("#profName").value = state.profile.name || "";
    $("#profAccount").value = state.profile.account || "";
  }

  function renderAll() {
    applyLang();
    renderMeters();
    renderSettings();
    fillProfile();
    renderReadings();
    renderSide();
    renderKpis();
    renderBills();
    renderVerdict();
  }

  /* ---------- events ---------- */

  function bind() {
    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.lang = b.getAttribute("data-lang") === "ko" ? "ko" : "en";
        save();
        renderAll();
      });
    });

    $("#meterTabs").addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest(".tab") : null;
      if (!t) return;
      activeId = t.getAttribute("data-id");
      lastCheck = null;
      renderAll();
    });

    $("#addMeterBtn").addEventListener("click", function () {
      if (state.meters.length >= C.MAX_METERS) { readMsg(L("This ledger already holds " + C.MAX_METERS + " meters.", "이 원장에는 이미 계량기가 " + C.MAX_METERS + "개 있습니다."), "err"); return; }
      var id = "m" + Date.now();
      var m = C.newMeter(id);
      m.name = L("Meter ", "계량기 ") + (state.meters.length + 1);
      state.meters.push(m);
      activeId = id;
      lastCheck = null;
      save();
      renderAll();
      $("#meterName").focus();
    });

    $("#meterKind").addEventListener("change", function () {
      var m = currentMeter();
      if (!m) return;
      readSettings();
      m.unit = C.defaultUnit(m.kind);
      m.convertGas = m.kind === "gas";
      save();
      renderAll();
    });

    ["meterName", "meterUnit", "meterDigits", "currencySel", "rate", "rate2", "threshold", "standing", "tax", "meterConvert", "meterCv", "meterFactor"].forEach(function (id) {
      var el = $("#" + id);
      var ev = (el.tagName === "SELECT" || el.type === "checkbox") ? "change" : "input";
      el.addEventListener(ev, function () {
        readSettings();
        save();
        renderMeters();
        renderReadings();
        renderSide();
        renderKpis();
        renderBills();
        updateHint();
      });
    });

    $("#saveMeter").addEventListener("click", function () {
      var m = currentMeter();
      if (!m) return;
      readSettings();
      save();
      renderAll();
      readMsg(L("Meter and tariff saved.", "계량기와 요금표를 저장했습니다."), "ok");
    });

    $("#deleteMeter").addEventListener("click", function () {
      var m = currentMeter();
      if (!m) return;
      (m.readings || []).forEach(function (r) { if (r.photoId) idbDel(r.photoId); });
      state.meters = state.meters.filter(function (x) { return x.id !== m.id; });
      state.bills = state.bills.filter(function (b) { return b.meterId !== m.id; });
      activeId = state.meters.length ? state.meters[0].id : null;
      lastCheck = null;
      save();
      renderAll();
      readMsg(L("Meter removed with its readings and bills.", "계량기와 그 검침·청구서를 삭제했습니다."), "");
    });

    $("#readPhoto").addEventListener("change", function () {
      var f = this.files && this.files[0];
      pendingPhoto = null;
      $("#photoPrev").hidden = true;
      if (!f) return;
      fileToDataURL(f).then(function (data) {
        if (!data) { readMsg(L("That file could not be read as a photo.", "이 파일은 사진으로 읽을 수 없습니다."), "err"); return; }
        pendingPhoto = data;
        var img = $("#photoPrev");
        img.src = data;
        img.hidden = false;
        readMsg(L("Photo ready. It is saved with the reading on this device only.", "사진이 준비되었습니다. 이 기기에만 검침과 함께 저장됩니다."), "");
      });
    });

    $("#addReading").addEventListener("click", addReading);

    $("#readRows").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-del]") : null;
      if (!b) return;
      deleteReading(b.getAttribute("data-del"));
    });

    $("#checkBillBtn").addEventListener("click", checkBillNow);

    $("#billRows").addEventListener("click", function (e) {
      var del = e.target.closest ? e.target.closest("[data-delbill]") : null;
      if (del) {
        var id = del.getAttribute("data-delbill");
        state.bills = state.bills.filter(function (b) { return b.id !== id; });
        if (lastCheck && lastCheck.bill.id === id) { lastCheck = null; renderVerdict(); }
        save(); renderBills(); renderKpis();
        billMsg(L("Bill removed.", "청구서를 삭제했습니다."), "");
        return;
      }
      var tr = e.target.closest ? e.target.closest("tr[data-id]") : null;
      if (tr) openBill(tr.getAttribute("data-id"));
    });

    ["profName", "profAccount"].forEach(function (id) {
      $("#" + id).addEventListener("input", function () {
        state.profile.name = $("#profName").value.slice(0, 60);
        state.profile.account = $("#profAccount").value.slice(0, 60);
        save();
      });
    });

    $("#copyLetterBtn").addEventListener("click", function () {
      var txt = currentLetter();
      if (!txt) return;
      copyText(txt).then(function (ok) {
        billMsg(ok ? L("Letter copied. Paste it into an email or a letter to your supplier.", "요청서를 복사했습니다. 이메일이나 편지에 붙여 넣으세요.") : L("Copy was blocked. Use Download .txt instead.", "복사가 막혔습니다. .txt 내려받기를 이용하세요."), ok ? "ok" : "err");
      });
    });

    $("#dlLetterBtn").addEventListener("click", function () {
      if (!lastCheck) return;
      var txt = currentLetter();
      download("rollover-letter-" + lastCheck.bill.start + ".txt", txt, "text/plain;charset=utf-8");
      billMsg(L("Letter saved as a text file.", "요청서를 텍스트 파일로 저장했습니다."), "ok");
    });

    $("#copySummaryBtn").addEventListener("click", function () {
      var txt = C.summaryLines(state, state.lang).join("\n");
      copyText(txt).then(function (ok) {
        billMsg(ok ? L("Summary copied.", "요약을 복사했습니다.") : L("Copy was blocked.", "복사가 막혔습니다."), ok ? "ok" : "err");
      });
    });

    $("#sampleBtn").addEventListener("click", function () {
      var lang = state.lang;
      state = C.sampleState();
      state.lang = lang;
      activeId = state.meters[0].id;
      lastCheck = null;
      save();
      renderAll();
      readMsg(L("Sample home loaded: two meters, 26 readings, three bills. One of them is over.", "표본 가구를 불러왔습니다. 계량기 2개, 검침 26개, 청구서 3건이며 한 건이 더 청구되었습니다."), "ok");
      billMsg("", "");
    });

    $("#icsBtn").addEventListener("click", function () {
      var ics = C.buildIcs(state, today(), 12);
      if (!ics) { readMsg(L("Add a meter and a reading first.", "먼저 계량기와 검침을 추가하세요."), "err"); return; }
      download("rollover-reminders.ics", ics, "text/calendar;charset=utf-8");
      var n = (ics.match(/BEGIN:VEVENT/g) || []).length;
      readMsg(L("Saved " + n + " monthly reminders. Open the .ics file to add them to your calendar.", "매달 알림 " + n + "개를 저장했습니다. .ics 파일을 열어 달력에 추가하세요."), "ok");
    });

    $("#csvBtn").addEventListener("click", function () {
      var m = currentMeter();
      if (!m || !m.readings.length) { readMsg(L("Add a reading first.", "먼저 검침을 추가하세요."), "err"); return; }
      download("rollover-" + slug(m) + "-readings.csv", C.csvReadings(m), "text/csv;charset=utf-8");
      readMsg(L("Readings saved as CSV.", "검침을 CSV로 저장했습니다."), "ok");
    });

    $("#backupBtn").addEventListener("click", function () {
      download("rollover-backup-" + today().replace(/-/g, "") + ".json", JSON.stringify(state, null, 2), "application/json;charset=utf-8");
      readMsg(L("Backup saved. The photos stay on this device and are not in the backup.", "백업을 저장했습니다. 사진은 이 기기에 남으며 백업에 들어가지 않습니다."), "ok");
    });

    $("#restoreInput").addEventListener("change", function () {
      var f = this.files && this.files[0];
      var input = this;
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var r = C.importState(reader.result);
        if (!r.ok) { readMsg(L("That file is not a Rollover backup.", "Rollover 백업 파일이 아닙니다."), "err"); input.value = ""; return; }
        var lang = state.lang;
        state = r.state;
        state.lang = lang;
        activeId = state.meters.length ? state.meters[0].id : null;
        lastCheck = null;
        save();
        renderAll();
        readMsg(L("Backup restored: " + state.meters.length + " meters, " + state.bills.length + " bills.", "백업을 복원했습니다. 계량기 " + state.meters.length + "개, 청구서 " + state.bills.length + "건."), "ok");
        input.value = "";
      };
      reader.onerror = function () { readMsg(L("The file could not be read.", "파일을 읽을 수 없습니다."), "err"); };
      reader.readAsText(f);
    });

    $("#printBtn").addEventListener("click", function () {
      renderPrintSheet();
      window.print();
    });

    $("#clearAll").addEventListener("click", function () {
      var lang = state.lang;
      state = C.emptyState();
      state.lang = lang;
      activeId = null;
      lastCheck = null;
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      idbClearAll();
      renderAll();
      readMsg(L("Cleared. The ledger, bills and photos on this device are gone.", "모두 지웠습니다. 이 기기의 원장, 청구서, 사진이 사라졌습니다."), "");
      billMsg("", "");
    });
  }

  /* ---------- boot ---------- */

  function boot() {
    load();
    bind();
    renderAll();
    /* default date for a new reading: today */
    var rd = $("#readDate");
    if (!rd.value) rd.value = today();
    openDB().then(function (db) {
      DB = db;
      renderPhotoCells();
    });
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("./sw.js").catch(function () { /* offline is optional */ });
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
