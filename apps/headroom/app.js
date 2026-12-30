/* ------------------------------------------------------------------
   CrownRule: page controller. Reads and writes localStorage only;
   no network requests, no analytics, no third-party code.
   The photo lives in this tab as an Image object and is never stored.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.HeadroomCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "headroom.v1";
  var TITLES = {
    en: "CrownRule: your passport photo is a measurement, not a picture.",
    ko: "CrownRule: 여권 사진은 사진이 아니라 길이입니다."
  };

  /* the drawn sample: 900 × 1200, original flat shapes, not a person */
  var SAMPLE = { w: 900, h: 1200, crownY: 200, chinY: 705, eyeY: 445, centerX: 450 };

  var state = {
    lang: "en",
    input: C.emptyInput(),
    preset: null,
    photo: null,
    photoW: 0,
    photoH: 0,
    isSample: false,
    geo: { fw: 0, fh: 0, scale: 1, tx: 0, ty: 0 },
    fit: 1,
    guides: { crownY: 0, chinY: 0, eyeY: null },
    zoom: 100,
    bg: null,
    drag: null,
    activeGuide: "pan",
    sampleCanvas: null,
    bgCanvas: null
  };

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ---------- storage ---------- */

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state.input)); } catch (e) { /* private mode */ }
  }

  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    state.input = C.sanitizeInput(raw);
    state.lang = state.input.lang;
    state.preset = C.resolvePreset(state.input);
  }

  /* ---------- language ---------- */

  function applyLang(lang) {
    state.lang = lang === "ko" ? "ko" : "en";
    state.input.lang = state.lang;
    save();
    document.documentElement.lang = state.lang === "ko" ? "ko" : "en";
    document.title = TITLES[state.lang];
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute(state.lang === "ko" ? "data-ko" : "data-en");
      if (v !== null) el.textContent = v;
    });
    $$("[data-lang]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === state.lang));
    });
    rebuildPresetOptions();
    rebuildSheetOptions();
    renderSpecTable();
    updateHints();
    if (state.photo) render(); else updatePanel();
  }

  function rebuildPresetOptions() {
    var sel = $("#presetSelect");
    var keep = state.input.presetId;
    var html = "";
    C.PRESETS.forEach(function (p) { html += '<option value="' + p.id + '">' + esc(p.name[state.lang]) + "</option>"; });
    html += '<option value="custom">' + esc(L("Custom size (mm)", "직접 입력 (mm)")) + "</option>";
    sel.innerHTML = html;
    sel.value = keep;
  }

  function rebuildSheetOptions() {
    var sel = $("#sheetSelect");
    var keep = state.input.sheetId;
    var p = state.preset;
    var html = "";
    C.SHEETS.forEach(function (s) {
      var pack = C.packSheet(s, p.outW, p.outH);
      html += '<option value="' + s.id + '">' + esc((state.lang === "ko" ? s.ko : s.en) + " · " + pack.count + L(" prints", "장")) + "</option>";
    });
    sel.innerHTML = html;
    sel.value = keep;
  }

  function renderSpecTable() {
    var tb = $("#specRows");
    var p = state.preset;
    var months = function (n) { return state.lang === "ko" ? n + "개월" : (n === 1 ? "1 month" : n + " months"); };
    var html = "";
    C.PRESETS.forEach(function (x) {
      var headTxt = C.formatMM(x.head[0]) + "-" + C.formatMM(x.head[1]) + " mm";
      if (x.margins) headTxt += L(" · top ", " · 위 ") + C.formatMM(x.margins.top[0]) + "-" + C.formatMM(x.margins.top[1]) + L(", below ", ", 아래 ") + C.formatMM(x.margins.bottom[0]) + "-" + C.formatMM(x.margins.bottom[1]) + " mm";
      var eyeTxt = x.eye ? C.formatMM(x.eye[0]) + "-" + C.formatMM(x.eye[1]) + " mm" : L("not published", "규정 없음");
      var digitalTxt = x.digital
        ? x.digital.w + " × " + x.digital.h + " px · " + (x.digital.minKB ? x.digital.minKB + "-" : "≤ ") + x.digital.maxKB + " KB"
        : L("print only", "인화만");
      html += '<tr data-preset="' + x.id + '"' + (p.id === x.id ? ' class="is-on"' : "") + ">" +
        "<td><b>" + esc(x.short[state.lang]) + "</b><span>" + esc(x.size[state.lang]) + " · " + x.outW + " × " + x.outH + " px</span></td>" +
        "<td>" + esc(x.size[state.lang]) + "</td>" +
        "<td>" + esc(headTxt) + "</td>" +
        "<td>" + esc(eyeTxt) + "</td>" +
        "<td>" + esc(x.bg[state.lang]) + "</td>" +
        "<td>" + esc(months(x.freshnessMonths)) + "</td>" +
        "<td>" + esc(digitalTxt) + "</td>" +
        "</tr>";
    });
    tb.innerHTML = html;
  }

  function updateHints() {
    var p = state.preset;
    var hint = $("#presetHint");
    if (hint) hint.textContent = L("Checked: ", "확인 출처: ") + p.source;
    var fresh = C.freshness(p, state.input.takenDate, C.todayISO());
    var fh = $("#freshHint");
    if (fh) {
      if (fresh.known) {
        fh.textContent = fresh.daysLeft < 0
          ? L("Past the " + fresh.months + "-month rule by " + Math.abs(fresh.daysLeft) + " days (" + fresh.validUntil + ")", fresh.months + "개월 기준을 " + Math.abs(fresh.daysLeft) + "일 넘겼습니다 (" + fresh.validUntil + ")")
          : L("Use by " + fresh.validUntil + " · " + fresh.daysLeft + " days left", "사용 기한 " + fresh.validUntil + " · " + fresh.daysLeft + "일 남음");
      } else {
        fh.textContent = L("The rule for this form is " + fresh.months + (fresh.months === 1 ? " month" : " months") + " from the day it is taken.", "이 신청서는 촬영일부터 " + fresh.months + "개월입니다.");
      }
    }
    /* the sheet labels depend on the preset's pixel size */
    rebuildSheetOptions();
  }

  /* ---------- the drawn sample ---------- */

  function makeSample() {
    if (state.sampleCanvas) return state.sampleCanvas;
    var c = document.createElement("canvas");
    c.width = SAMPLE.w; c.height = SAMPLE.h;
    var x = c.getContext("2d");
    x.fillStyle = "#f2f1ec"; x.fillRect(0, 0, SAMPLE.w, SAMPLE.h);
    /* shoulders */
    x.fillStyle = "#33475a";
    x.beginPath();
    x.moveTo(110, 1200);
    x.bezierCurveTo(130, 1020, 250, 950, 450, 930);
    x.bezierCurveTo(650, 950, 770, 1020, 790, 1200);
    x.closePath(); x.fill();
    /* collar */
    x.fillStyle = "#f6f6f3";
    x.beginPath();
    x.moveTo(372, 952); x.lineTo(450, 1010); x.lineTo(528, 952);
    x.lineTo(506, 932); x.lineTo(450, 974); x.lineTo(394, 932);
    x.closePath(); x.fill();
    /* neck */
    x.fillStyle = "#d9b090";
    x.fillRect(392, 690, 116, 270);
    /* hair behind */
    x.fillStyle = "#2b2622";
    x.beginPath(); x.ellipse(450, 396, 188, 204, 0, 0, Math.PI * 2); x.fill();
    /* ears */
    x.fillStyle = "#e3bd9f";
    x.beginPath(); x.ellipse(283, 474, 24, 42, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(617, 474, 24, 42, 0, 0, Math.PI * 2); x.fill();
    /* face */
    x.fillStyle = "#e8c4a8";
    x.beginPath(); x.ellipse(450, 470, 167, 235, 0, 0, Math.PI * 2); x.fill();
    /* fringe */
    x.fillStyle = "#2b2622";
    x.beginPath();
    x.moveTo(290, 402);
    x.bezierCurveTo(300, 262, 600, 262, 610, 402);
    x.bezierCurveTo(560, 336, 340, 336, 290, 402);
    x.closePath(); x.fill();
    /* brows */
    x.fillStyle = "#2b2622";
    x.beginPath(); x.ellipse(374, 419, 30, 5, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(526, 419, 30, 5, 0, 0, Math.PI * 2); x.fill();
    /* eyes */
    x.fillStyle = "#ffffff";
    x.beginPath(); x.ellipse(374, 445, 19, 9, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(526, 445, 19, 9, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = "#3a2f2a";
    x.beginPath(); x.arc(374, 445, 8, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.arc(526, 445, 8, 0, Math.PI * 2); x.fill();
    /* nose */
    x.strokeStyle = "#c69c7d"; x.lineWidth = 4; x.lineCap = "round";
    x.beginPath(); x.moveTo(448, 458); x.quadraticCurveTo(438, 528, 458, 534); x.stroke();
    /* mouth */
    x.strokeStyle = "#9c5f55"; x.lineWidth = 6;
    x.beginPath(); x.moveTo(412, 606); x.quadraticCurveTo(450, 622, 488, 606); x.stroke();
    state.sampleCanvas = c;
    return c;
  }

  /* ---------- layout ---------- */

  function relayout() {
    var p = state.preset;
    var g = state.geo;
    var dz = $("#dropzone");
    var avail = Math.max(200, dz.clientWidth - 22);
    var w = Math.min(380, avail);
    var h = w * p.heightMM / p.widthMM;
    if (h > 470) { h = 470; w = h * p.widthMM / p.heightMM; }
    g.fw = w; g.fh = h;
    var canvas = $("#frame");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(2, Math.round(w * dpr));
    canvas.height = Math.max(2, Math.round(h * dpr));
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    var wrap = $("#frameWrap");
    wrap.style.width = w + "px";
    wrap.style.height = h + "px";
  }

  function resetPlacement(autoSample) {
    var p = state.preset, g = state.geo;
    var fs = C.fitScale(g.fw, g.fh, state.photoW, state.photoH);
    state.fit = fs;
    if (autoSample && state.isSample) {
      placeSample();
    } else {
      state.zoom = 100;
      g.scale = fs;
      var pan = C.clampPan((g.fw - state.photoW * fs) / 2, (g.fh - state.photoH * fs) / 2, g.fw, g.fh, state.photoW, state.photoH, fs);
      g.tx = pan.tx; g.ty = pan.ty;
      state.guides = C.defaultGuides(p, g.fw, g.fh, g.scale, g.tx, g.ty);
    }
    state.activeGuide = "pan";
    syncZoom();
    sampleBg();
    render();
  }

  function placeSample() {
    var p = state.preset, g = state.geo;
    var headSrc = SAMPLE.chinY - SAMPLE.crownY;
    var headMM = (p.head[0] + p.head[1]) / 2;
    var pxPerMM = g.fh / p.heightMM;
    var s = Math.max(state.fit, headMM * pxPerMM / headSrc);
    var crownScreen, eyeScreen = null;
    if (p.eye) {
      eyeScreen = g.fh - ((p.eye[0] + p.eye[1]) / 2) * pxPerMM;
      crownScreen = eyeScreen - C.EYE_BELOW_CROWN * headMM * pxPerMM;
    } else if (p.margins) {
      crownScreen = ((p.margins.top[0] + p.margins.top[1]) / 2) * pxPerMM;
    } else {
      crownScreen = Math.max(0, (p.heightMM - headMM) / 2) * pxPerMM;
    }
    var ty = crownScreen - SAMPLE.crownY * s;
    var tx = g.fw / 2 - SAMPLE.centerX * s;
    var pan = C.clampPan(tx, ty, g.fw, g.fh, state.photoW, state.photoH, s);
    g.scale = s; g.tx = pan.tx; g.ty = pan.ty;
    state.guides = { crownY: SAMPLE.crownY, chinY: SAMPLE.chinY, eyeY: p.eye ? SAMPLE.eyeY : null };
    state.zoom = Math.max(100, Math.min(500, Math.round(s / state.fit * 100)));
  }

  function syncZoom() {
    var z = $("#zoom");
    z.value = String(Math.round(state.zoom));
    $("#zoomOut").textContent = Math.round(state.zoom) + "%";
  }

  /* sample the top corners of the current crop for background colour */
  function sampleBg() {
    if (!state.photo) { state.bg = null; return; }
    var p = state.preset, g = state.geo;
    if (!state.bgCanvas) {
      state.bgCanvas = document.createElement("canvas");
      state.bgCanvas.width = 48; state.bgCanvas.height = 48;
    }
    var c = state.bgCanvas, x = c.getContext("2d", { willReadFrequently: true });
    var f = 48 / g.fw;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 48, 48);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(state.photo, g.tx * f, g.ty * f, state.photoW * g.scale * f, state.photoH * g.scale * f);
    var img;
    try { img = x.getImageData(0, 0, 48, 48).data; } catch (e) { state.bg = null; return; }
    var blocks = [
      { x0: 0, x1: 8, y0: 0, y1: 5 },
      { x0: 40, x1: 48, y0: 0, y1: 5 }
    ];
    var r = 0, gg = 0, b = 0, n = 0;
    blocks.forEach(function (bl) {
      for (var yy = bl.y0; yy < bl.y1; yy++) {
        for (var xx = bl.x0; xx < bl.x1; xx++) {
          var i = (yy * 48 + xx) * 4;
          r += img[i]; gg += img[i + 1]; b += img[i + 2]; n++;
        }
      }
    });
    state.bg = C.classifyBackground(r / n, gg / n, b / n, p.bgMin);
  }

  /* ---------- drawing ---------- */

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function pill(ctx, x, y, text, bg, fg) {
    ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    var tw = ctx.measureText(text).width;
    var w = tw + 16, h = 20;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = bg; ctx.fill();
    ctx.fillStyle = fg;
    ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.fillText(text, x + 8, y + h / 2 + 0.5);
    return w;
  }

  function guideColor(ok) { return ok ? accent() : warn(); }
  function accent() { return getCss("--accent"); }
  function warn() { return getCss("--warn"); }
  function getCss(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#0e6a5f"; }

  function render() {
    var p = state.preset, g = state.geo;
    var canvas = $("#frame");
    if (!state.photo) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, g.fw, g.fh);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, g.fw, g.fh);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(state.photo, g.tx, g.ty, state.photoW * g.scale, state.photoH * g.scale);

    var m = C.measure(p, {
      loaded: true, fw: g.fw, fh: g.fh, scale: g.scale, tx: g.tx, ty: g.ty,
      crownY: state.guides.crownY, chinY: state.guides.chinY, eyeY: state.guides.eyeY
    });
    var acc = accent(), wrn = warn();
    var s = g.scale, ty = g.ty;

    function drawLine(srcY, label, ok, dashed) {
      var sy = srcY * s + ty;
      var clamped = Math.max(0, Math.min(g.fh, sy));
      ctx.save();
      ctx.strokeStyle = ok ? acc : wrn;
      ctx.lineWidth = 1.6;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(0, clamped); ctx.lineTo(g.fw, clamped); ctx.stroke();
      ctx.restore();
      /* handle */
      ctx.fillStyle = ok ? acc : wrn;
      ctx.beginPath(); ctx.arc(g.fw / 2, clamped, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(g.fw / 2, clamped, 5.5, 0, Math.PI * 2); ctx.stroke();
      /* label pill, inside the frame */
      var py = clamped + 6;
      if (py + 20 > g.fh) py = clamped - 26;
      pill(ctx, 6, py, label, ok ? acc : wrn, "#ffffff");
    }

    var crownOk = m.headIn;
    drawLine(state.guides.crownY, L("CROWN", "정수리"), crownOk, false);
    drawLine(state.guides.chinY, L("CHIN", "턱"), crownOk, false);
    if (p.eye && state.guides.eyeY !== null && state.guides.eyeY !== undefined) {
      drawLine(state.guides.eyeY, L("EYES", "눈"), m.eyeIn !== false, true);
    }

    /* ruler between crown and chin */
    var y1 = state.guides.crownY * s + ty, y2 = state.guides.chinY * s + ty;
    if (y1 > -20 && y2 < g.fh + 20) {
      var rx = g.fw - 10;
      ctx.save();
      ctx.strokeStyle = crownOk ? acc : wrn; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(rx, Math.max(0, y1)); ctx.lineTo(rx, Math.min(g.fh, y2)); ctx.stroke();
      ctx.restore();
      var mid = (y1 + y2) / 2;
      var txt = C.formatMM(m.headMM) + " mm";
      ctx.font = "700 13px Georgia, serif";
      var tw = ctx.measureText(txt).width;
      var bw = tw + 16, bh = 24;
      var bx = g.fw - bw - 4, by = mid - bh / 2;
      roundRect(ctx, bx, by, bw, bh, 6);
      ctx.fillStyle = crownOk ? acc : wrn; ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillText(txt, bx + 8, by + bh / 2 + 1);
    }
    updatePanel();
  }

  /* ---------- the panel ---------- */

  function updatePanel() {
    var p = state.preset;
    var g = state.geo;
    var geo = {
      loaded: !!state.photo, fw: g.fw, fh: g.fh, scale: g.scale, tx: g.tx, ty: g.ty,
      crownY: state.guides.crownY, chinY: state.guides.chinY, eyeY: state.guides.eyeY, bg: state.bg
    };
    var v = C.evaluate(p, state.input, geo, C.todayISO());
    var statusEl = $("#resStatus");
    statusEl.setAttribute("data-status", v.status);
    statusEl.textContent = v.status === "empty" ? L("Add a photo to begin", "사진을 넣으면 시작됩니다")
      : v.status === "ready" ? L("Ready to print", "인화 준비됨")
      : v.status === "check" ? L("Check the details", "세부 항목 확인")
      : L("Adjust the frame", "프레임 조정 필요");

    var amountEl = $("#resAmount");
    if (v.status === "empty") {
      amountEl.textContent = "…";
      $("#resSub").textContent = L("Crown to chin, in millimetres on the printed frame.", "인화 프레임 기준 정수리부터 턱까지, 밀리미터.");
    } else {
      amountEl.innerHTML = esc(C.formatMM(v.metrics.headMM)) + " <small>mm</small>";
      $("#resSub").innerHTML = esc(L("Head range ", "머리 기준 ")) + "<b>" + esc(C.formatMM(p.head[0]) + "-" + C.formatMM(p.head[1]) + " mm") + "</b>" +
        " · " + esc(p.size[state.lang]) + " · " + p.outW + " × " + p.outH + " px";
    }

    var ul = $("#resChecks");
    if (v.status === "empty") {
      ul.innerHTML = "";
    } else {
      var icon = function (lv) { return lv === "pass" ? "✓" : lv === "warn" ? "!" : lv === "fail" ? "×" : "i"; };
      ul.innerHTML = v.checks.map(function (c) {
        return '<li class="check" data-level="' + c.level + '">' +
          '<span class="check__dot" aria-hidden="true">' + icon(c.level) + "</span>" +
          "<div>" +
          '<span class="check__label">' + esc(c.label[state.lang]) + "</span>" +
          '<span class="check__value">' + esc(c.value[state.lang]) + "</span>" +
          (c.hint ? '<span class="check__hint">' + esc(c.hint[state.lang]) + "</span>" : "") +
          "</div></li>";
      }).join("");
    }

    var notice = $("#presetNotice");
    if (p.notice) {
      notice.hidden = false;
      $("#presetNoticeText").textContent = p.notice[state.lang];
    } else {
      notice.hidden = true;
    }

    /* export controls */
    var loaded = !!state.photo;
    $("#photoBtn").disabled = !loaded;
    $("#sheetBtn").disabled = !loaded;
    var portal = $("#portalBtn");
    if (p.digital) {
      portal.hidden = false;
      portal.disabled = !loaded;
      portal.textContent = L("Portal file · " + (p.digital.minKB ? p.digital.minKB + "-" : "≤ ") + p.digital.maxKB + " KB",
        "포털 파일 · " + (p.digital.minKB ? p.digital.minKB + "-" : "") + p.digital.maxKB + " KB 이하");
      portal.title = p.digital.note[state.lang];
    } else {
      portal.hidden = true;
    }
    var ics = $("#icsBtn");
    ics.hidden = !(v.fresh && v.fresh.known);
    $("#exportHint").textContent = p.digital
      ? L("Print at 100% on photo paper with fit to page off. " + p.digital.note.en,
          "인화지에 100% 크기로, 페이지에 맞춤을 끄고 인쇄하세요. " + p.digital.note.ko)
      : L("Print at 100% on photo paper with fit to page turned off. Every export is stamped 300 dpi.",
          "인화지에 100% 크기로, 페이지에 맞춤을 끄고 인쇄하세요. 내보내는 모든 파일에 300 dpi가 박힙니다.");

    updateHintsFreshOnly(v.fresh);
  }

  function updateHintsFreshOnly(fresh) {
    var fhEl = $("#freshHint");
    if (!fhEl) return;
    if (fresh && fresh.known) {
      fhEl.textContent = fresh.daysLeft < 0
        ? L("Past the " + fresh.months + "-month rule by " + Math.abs(fresh.daysLeft) + " days (" + fresh.validUntil + ")", fresh.months + "개월 기준을 " + Math.abs(fresh.daysLeft) + "일 넘겼습니다 (" + fresh.validUntil + ")")
        : L("Use by " + fresh.validUntil + " · " + fresh.daysLeft + " days left", "사용 기한 " + fresh.validUntil + " · " + fresh.daysLeft + "일 남음");
    } else {
      fhEl.textContent = L("The rule for this form is " + fresh.months + (fresh.months === 1 ? " month" : " months") + " from the day it is taken.", "이 신청서는 촬영일부터 " + fresh.months + "개월입니다.");
    }
  }

  function note(text) { $("#exportNote").textContent = text; }

  /* ---------- photo input ---------- */

  function showFrame() {
    $("#frameWrap").hidden = false;
    $("#dropHint").hidden = true;
  }

  function acceptPhoto(img, isSample) {
    state.photo = img;
    state.photoW = img.naturalWidth || img.width;
    state.photoH = img.naturalHeight || img.height;
    state.isSample = !!isSample;
    if (!(state.photoW > 0 && state.photoH > 0)) { note(L("That image has no pixels.", "픽셀이 없는 이미지입니다.")); return; }
    showFrame();
    relayout();
    resetPlacement(state.isSample);
    note("");
  }

  function loadFile(file) {
    if (!file) return;
    if (file.type && !/^image\//.test(file.type)) {
      note(L("That file is not an image. Use a JPEG or PNG photo.", "이미지 파일이 아닙니다. JPEG 또는 PNG 사진을 넣으세요."));
      return;
    }
    var img = new Image();
    var url = URL.createObjectURL(file);
    img.onload = function () {
      URL.revokeObjectURL(url);
      acceptPhoto(img, false);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      note(L("This browser could not open that file. JPEG or PNG works best; on an iPhone set the camera format to Most Compatible and try again.", "브라우저가 이 파일을 열지 못했습니다. JPEG나 PNG가 가장 잘 열립니다. 아이폰은 카메라 설정을 '높은 호환성'으로 바꿔 다시 찍어 보세요."));
    };
    img.src = url;
  }

  function loadSample() {
    var c = makeSample();
    acceptPhoto(c, true);
  }

  /* ---------- pointer + keyboard on the frame ---------- */

  function posFromEvent(e) {
    var r = $("#frame").getBoundingClientRect();
    var g = state.geo;
    return { x: (e.clientX - r.left) * (g.fw / r.width), y: (e.clientY - r.top) * (g.fh / r.height) };
  }

  function screenY(srcY) { return srcY * state.geo.scale + state.geo.ty; }

  function hitGuide(y) {
    var p = state.preset, g = state.geo;
    var best = null, bestD = 16;
    ["crown", "chin"].forEach(function (k) {
      var d = Math.abs(y - screenY(state.guides[k === "crown" ? "crownY" : "chinY"]));
      if (d <= bestD) { bestD = d; best = k; }
    });
    if (p.eye && state.guides.eyeY !== null && state.guides.eyeY !== undefined) {
      var de = Math.abs(y - screenY(state.guides.eyeY));
      if (de <= bestD) { bestD = de; best = "eye"; }
    }
    return best;
  }

  function onDown(e) {
    if (!state.photo) return;
    var pos = posFromEvent(e);
    var g = state.geo;
    var hit = hitGuide(pos.y);
    e.preventDefault();
    $("#frame").focus({ preventScroll: true });
    try { $("#frame").setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    if (hit) {
      state.activeGuide = hit;
      var key = hit === "crown" ? "crownY" : hit === "chin" ? "chinY" : "eyeY";
      state.drag = { mode: hit, offset: pos.y - screenY(state.guides[key]) };
    } else {
      state.activeGuide = "pan";
      state.drag = { mode: "pan", sx: pos.x, sy: pos.y, tx: g.tx, ty: g.ty };
    }
    $("#frame").classList.add("is-dragging");
  }

  function onMove(e) {
    if (!state.drag || !state.photo) return;
    var pos = posFromEvent(e);
    var g = state.geo, d = state.drag;
    if (d.mode === "pan") {
      var pan = C.clampPan(d.tx + (pos.x - d.sx), d.ty + (pos.y - d.sy), g.fw, g.fh, state.photoW, state.photoH, g.scale);
      g.tx = pan.tx; g.ty = pan.ty;
    } else {
      var srcY = (pos.y - d.offset - g.ty) / g.scale;
      var gap = Math.max(6, state.photoH * 0.04);
      srcY = Math.max(0, Math.min(state.photoH, srcY));
      if (d.mode === "crown") state.guides.crownY = Math.min(srcY, state.guides.chinY - gap);
      else if (d.mode === "chin") state.guides.chinY = Math.max(srcY, state.guides.crownY + gap);
      else if (d.mode === "eye") {
        state.guides.eyeY = Math.min(Math.max(srcY, state.guides.crownY + gap), state.guides.chinY - gap);
      }
    }
    sampleBg();
    render();
  }

  function onUp(e) {
    if (!state.drag) return;
    state.drag = null;
    $("#frame").classList.remove("is-dragging");
    try { $("#frame").releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  function onKey(e) {
    if (!state.photo) return;
    var step = e.shiftKey ? 5 : 1;
    var g = state.geo;
    var dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
    var dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    if (state.activeGuide === "pan" || dx) {
      if (state.activeGuide !== "pan" && !dx) { /* vertical nudge of a guide */ }
    }
    if (state.activeGuide !== "pan" && dy) {
      var d = dy / g.scale;
      var gap = Math.max(6, state.photoH * 0.04);
      if (state.activeGuide === "crown") state.guides.crownY = Math.max(0, Math.min(state.guides.chinY - gap, state.guides.crownY + d));
      else if (state.activeGuide === "chin") state.guides.chinY = Math.min(state.photoH, Math.max(state.guides.crownY + gap, state.guides.chinY + d));
      else if (state.activeGuide === "eye" && state.guides.eyeY !== null) {
        state.guides.eyeY = Math.min(state.guides.chinY - gap, Math.max(state.guides.crownY + gap, state.guides.eyeY + d));
      }
    } else if (dx) {
      var pan = C.clampPan(g.tx + dx, g.ty, g.fw, g.fh, state.photoW, state.photoH, g.scale);
      g.tx = pan.tx; g.ty = pan.ty;
    } else if (dy) {
      var pan2 = C.clampPan(g.tx, g.ty + dy, g.fw, g.fh, state.photoW, state.photoH, g.scale);
      g.tx = pan2.tx; g.ty = pan2.ty;
    }
    sampleBg();
    render();
  }

  /* ---------- export ---------- */

  function canvasCrop(pxW, pxH) {
    var g = state.geo;
    var c = document.createElement("canvas");
    c.width = pxW; c.height = pxH;
    var x = c.getContext("2d");
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, pxW, pxH);
    var f = pxW / g.fw;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(state.photo, g.tx * f, g.ty * f, state.photoW * g.scale * f, state.photoH * g.scale * f);
    return c;
  }

  function jpegBlob(canvas, q) {
    return new Promise(function (resolve) {
      canvas.toBlob(function (b) { resolve(b); }, "image/jpeg", q);
    });
  }

  function download(name, data, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || "application/octet-stream" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    return blob.size;
  }

  function kb(bytes) { return Math.round(bytes / 1024) + " KB"; }

  function guard() {
    if (!state.photo) { note(L("Add a photo first.", "먼저 사진을 넣으세요.")); return false; }
    if (state.drag) return false;
    return true;
  }

  function exportPhoto() {
    if (!guard()) return;
    var p = state.preset;
    var c = canvasCrop(p.outW, p.outH);
    jpegBlob(c, 0.95).then(function (blob) {
      return blob.arrayBuffer().then(function (buf) {
        var out = C.setJpegDpi(new Uint8Array(buf), 300);
        var name = "crownrule_" + p.id + "_" + p.outW + "x" + p.outH + ".jpg";
        var size = download(name, new Blob([out], { type: "image/jpeg" }));
        note(L("Saved " + name + " · " + p.outW + " × " + p.outH + " px · " + kb(size) + " · 300 dpi stamped.",
          name + " 저장됨 · " + p.outW + " × " + p.outH + " px · " + kb(size) + " · 300 dpi 박힘."));
      });
    }).catch(function () { note(L("The browser could not encode the photo.", "브라우저가 사진을 저장하지 못했습니다.")); });
  }

  function exportSheet() {
    if (!guard()) return;
    var p = state.preset;
    var sheet = C.sheetById(state.input.sheetId);
    var pack = C.packSheet(sheet, p.outW, p.outH);
    if (!pack.count) { note(L("This photo is larger than the sheet.", "이 사진은 시트보다 큽니다.")); return; }
    var tile = canvasCrop(p.outW, p.outH);
    var sc = document.createElement("canvas");
    sc.width = sheet.wPx; sc.height = sheet.hPx;
    var x = sc.getContext("2d");
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, sheet.wPx, sheet.hPx);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    pack.positions.forEach(function (pos, i) {
      x.drawImage(tile, pos.x, pos.y);
      /* cut line around every tile */
      x.save();
      x.strokeStyle = "#b9b9b9"; x.lineWidth = 1.5; x.setLineDash([9, 7]);
      x.strokeRect(pos.x - 0.75, pos.y - 0.75, p.outW + 1.5, p.outH + 1.5);
      x.restore();
    });
    jpegBlob(sc, 0.95).then(function (blob) {
      return blob.arrayBuffer().then(function (buf) {
        var out = C.setJpegDpi(new Uint8Array(buf), 300);
        var name = "crownrule_" + p.id + "_" + sheet.id + "_" + pack.count + "prints.jpg";
        var size = download(name, new Blob([out], { type: "image/jpeg" }));
        note(L("Saved " + name + " · " + sheet.wPx + " × " + sheet.hPx + " px · " + pack.count + " prints · " + kb(size) + " · print at 100%.",
          name + " 저장됨 · " + sheet.wPx + " × " + sheet.hPx + " px · " + pack.count + "장 · " + kb(size) + " · 100%로 인쇄하세요."));
      });
    }).catch(function () { note(L("The browser could not encode the sheet.", "브라우저가 시트를 저장하지 못했습니다.")); });
  }

  function exportPortal() {
    if (!guard()) return;
    var p = state.preset;
    if (!p.digital) return;
    var d = p.digital;
    var c = canvasCrop(d.w, d.h);
    var maxB = d.maxKB * 1000, minB = d.minKB * 1000;
    var q = 0.92;
    note(L("Packing the portal file…", "포털 파일을 맞추는 중…"));
    jpegBlob(c, q).then(function (blob) {
      var chain = Promise.resolve(blob);
      chain = chain.then(function (b) {
        if (b.size <= maxB) {
          /* under the ceiling: raise quality if a floor exists and we are under it */
          var qUp = q;
          function raise(bb) {
            if (bb.size >= minB || qUp >= 1) return Promise.resolve(bb);
            qUp = Math.min(1, Math.round((qUp + 0.02) * 100) / 100);
            return jpegBlob(c, qUp).then(function (nb) { if (nb.size > maxB) return bb; return raise(nb); });
          }
          return raise(b).then(function (bb) { return { blob: bb, q: qUp }; });
        }
        var qDown = q;
        function lower(bb) {
          if (bb.size <= maxB || qDown <= 0.2) return { blob: bb, q: qDown };
          qDown = Math.max(0.2, Math.round((qDown - 0.04) * 100) / 100);
          return jpegBlob(c, qDown).then(lower);
        }
        return lower(b);
      });
      return chain;
    }).then(function (res) {
      var b = res.blob;
      return b.arrayBuffer().then(function (buf) {
        var out = C.setJpegDpi(new Uint8Array(buf), 300);
        var name = "crownrule_" + p.id + "_" + d.w + "x" + d.h + "_" + Math.round(out.length / 1024) + "kb.jpg";
        download(name, new Blob([out], { type: "image/jpeg" }));
        if (out.length > maxB) {
          note(L("This photo stays above " + d.maxKB + " KB at " + d.w + " × " + d.h + " px (" + kb(out.length) + "). Try a different photo or a smaller crop.", "이 사진은 " + d.w + " × " + d.h + " px에서 " + d.maxKB + " KB 아래로 줄지 않습니다 (" + kb(out.length) + "). 다른 사진으로 시도하세요."));
        } else if (out.length < minB) {
          note(L("Saved " + name + " at " + kb(out.length) + ", under the " + d.minKB + " KB minimum. Use a sharper or larger original.", name + " 저장됨 · " + kb(out.length) + "로 " + d.minKB + " KB 최소값보다 작습니다. 더 선명한 원본을 쓰세요."));
        } else {
          note(L("Saved " + name + " · " + kb(out.length) + " (limit " + (d.minKB ? d.minKB + "-" : "≤ ") + d.maxKB + " KB) · quality " + res.q.toFixed(2) + " · " + d.w + " × " + d.h + " px.",
            name + " 저장됨 · " + kb(out.length) + " (" + (d.minKB ? d.minKB + "-" : "") + d.maxKB + " KB 이하) · 품질 " + res.q.toFixed(2) + " · " + d.w + " × " + d.h + " px."));
        }
      });
    }).catch(function () { note(L("The browser could not pack the portal file.", "포털 파일을 만들지 못했습니다.")); });
  }

  function exportIcs() {
    var p = state.preset;
    var fresh = C.freshness(p, state.input.takenDate, C.todayISO());
    if (!fresh.known) return;
    var ics = C.buildIcs({
      dateISO: fresh.validUntil,
      lang: state.lang,
      titleEn: "ID photo expires: retake it before you apply",
      titleKo: "신분증 사진 사용 기한: 신청 전에 다시 찍으세요",
      descEn: "The photo taken on " + state.input.takenDate + " passes the " + fresh.months + "-month rule on this date (" + p.name.en + "). CrownRule.",
      descKo: state.input.takenDate + "에 찍은 사진의 " + fresh.months + "개월 기한이 끝나는 날입니다 (" + p.name.ko + "). CrownRule.",
      uid: "crownrule-" + p.id + "-" + fresh.validUntil
    });
    var size = download("crownrule_photo_expiry_" + fresh.validUntil + ".ics", ics, "text/calendar");
    note(L("Saved the calendar file · " + size + " bytes · reminder 7 days before " + fresh.validUntil + ".", "캘린더 파일 저장됨 · " + size + " 바이트 · " + fresh.validUntil + " 7일 전에 알림."));
  }

  /* ---------- events ---------- */

  function toggleCustom() {
    var isCustom = state.input.presetId === "custom";
    $("#customFields").hidden = !isCustom;
    if (isCustom) {
      $("#customW").value = state.input.custom.widthMM;
      $("#customH").value = state.input.custom.heightMM;
      $("#customMin").value = state.input.custom.headMin;
      $("#customMax").value = state.input.custom.headMax;
    }
  }

  function onPresetChange() {
    state.input.presetId = $("#presetSelect").value;
    if (state.input.presetId === "custom") {
      var c = state.input.custom;
      if (!c.widthMM) c.widthMM = String(C.CUSTOM_DEFAULT.widthMM);
    }
    state.preset = C.resolvePreset(state.input);
    toggleCustom();
    save();
    renderSpecTable();
    note("");
    if (state.photo) {
      relayout();
      resetPlacement(state.isSample);
    } else {
      rebuildSheetOptions();
      updateHints();
      updatePanel();
    }
  }

  function onCustomChange() {
    state.input.custom = {
      widthMM: $("#customW").value, heightMM: $("#customH").value,
      headMin: $("#customMin").value, headMax: $("#customMax").value
    };
    state.preset = C.resolvePreset(state.input);
    save();
    renderSpecTable();
    if (state.photo) {
      relayout();
      resetPlacement(state.isSample);
    } else {
      rebuildSheetOptions();
      updateHints();
      updatePanel();
    }
  }

  function wire() {
    $$("[data-lang]").forEach(function (b) {
      b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); });
    });
    $("#presetSelect").addEventListener("change", onPresetChange);
    ["customW", "customH", "customMin", "customMax"].forEach(function (id) {
      $("#" + id).addEventListener("change", onCustomChange);
    });
    $("#takenDate").addEventListener("change", function () {
      state.input.takenDate = C.validDate($("#takenDate").value) ? $("#takenDate").value : "";
      save();
      if (state.photo) render(); else updatePanel();
    });
    $("#sheetSelect").addEventListener("change", function () {
      state.input.sheetId = C.sheetById($("#sheetSelect").value).id;
      save();
    });
    $("#photoFile").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      loadFile(f);
      e.target.value = "";
    });
    $("#sampleBtn").addEventListener("click", loadSample);
    $("#resetBtn").addEventListener("click", function () { if (state.photo) { resetPlacement(state.isSample); note(""); } });

    $("#zoom").addEventListener("input", function () {
      if (!state.photo) return;
      var g = state.geo;
      var v = Number($("#zoom").value);
      state.zoom = v;
      var ns = state.fit * v / 100;
      var cx = (g.fw / 2 - g.tx) / g.scale, cy = (g.fh / 2 - g.ty) / g.scale;
      g.scale = ns;
      var pan = C.clampPan(g.fw / 2 - cx * ns, g.fh / 2 - cy * ns, g.fw, g.fh, state.photoW, state.photoH, ns);
      g.tx = pan.tx; g.ty = pan.ty;
      $("#zoomOut").textContent = Math.round(v) + "%";
      sampleBg();
      render();
    });

    var frame = $("#frame");
    frame.addEventListener("pointerdown", onDown);
    frame.addEventListener("pointermove", onMove);
    frame.addEventListener("pointerup", onUp);
    frame.addEventListener("pointercancel", onUp);
    frame.addEventListener("keydown", onKey);

    /* drag and drop on the stage */
    var dz = $("#dropzone");
    ["dragenter", "dragover"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("is-drag"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("is-drag"); });
    });
    dz.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) loadFile(f);
    });

    $("#photoBtn").addEventListener("click", exportPhoto);
    $("#sheetBtn").addEventListener("click", exportSheet);
    $("#portalBtn").addEventListener("click", exportPortal);
    $("#icsBtn").addEventListener("click", exportIcs);

    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (!state.photo) return;
        relayout();
        resetPlacement(state.isSample);
      }, 140);
    });
  }

  function init() {
    load();
    $("#takenDate").value = state.input.takenDate;
    wire();
    toggleCustom();
    applyLang(state.lang);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(function () { /* file:// or private mode */ });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
