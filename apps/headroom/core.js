/* ------------------------------------------------------------------
   CrownRule: core engine (original, dependency-free, no network).

   An ID photo desk on millimetres. Every form draws a print box and
   two lines inside it: the head from crown to chin, and on some forms
   the eye line from the bottom edge. The engine holds ten official
   specs plus a custom size, turns the guide lines on a photo into
   millimetres on the frame, checks the source pixels against the
   print grid at 300 dpi, samples the top corners for background
   colour, counts the freshness window, and packs print sheets.

   Everything here is arithmetic on numbers the page measured in the
   tab. Nothing is uploaded, and no government office is contacted.

   Exported as `HeadroomCore` in the browser and CommonJS in tests.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.HeadroomCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DPI = 300;
  var MM_PER_IN = 25.4;
  var RULES_CHECKED = "December 2026";

  /* ---------- print sheets ---------- */

  var SHEETS = [
    { id: "4x6", en: "4 × 6 in sheet", ko: "4 × 6 in 시트", wMM: 101.6, hMM: 152.4, wPx: 1200, hPx: 1800, gap: 0 },
    { id: "a4", en: "A4 sheet", ko: "A4 시트", wMM: 210, hMM: 297, wPx: 2480, hPx: 3508, gap: 12 }
  ];

  /* ---------- the ten specs + custom ----------

     head / eye / margins are [min, max] in millimetres.
     eye is the eye level measured from the bottom edge of the print.
     freshnessMonths is how old the photo may be when it is filed.
     bgMin is the luminance floor the corner sample must clear.       */

  var PRESETS = [
    {
      id: "us-passport",
      name: { en: "United States · passport (print)", ko: "미국 · 여권 (인화)" },
      short: { en: "US passport", ko: "미국 여권" },
      widthMM: 50.8, heightMM: 50.8, outW: 600, outH: 600,
      size: { en: "2 × 2 in (51 × 51 mm)", ko: "2 × 2 in (51 × 51 mm)" },
      head: [25.4, 34.9], eye: null, margins: null,
      bg: { en: "Plain white or off-white", ko: "흰색 또는 흰색에 가까운 단색" },
      bgMin: 0.80, freshnessMonths: 6, digital: null,
      notice: {
        en: "Paper forms take a printed 2 × 2 in photo. Online renewal takes the original, uncropped file (JPG, PNG or HEIC, 54 KB to 10 MB) and crops it inside the form.",
        ko: "종이 신청은 2 × 2 in 인화 사진을 냅니다. 온라인 갱신은 자르지 않은 원본 파일(JPG·PNG·HEIC, 54 KB~10 MB)을 올리면 신청서 안에서 직접 자릅니다."
      },
      source: "U.S. Department of State, passport photo requirements, checked December 2026"
    },
    {
      id: "us-visa",
      name: { en: "United States · visa DS-160 / DV", ko: "미국 · 비자 DS-160 / DV" },
      short: { en: "US visa / DV", ko: "미국 비자 / DV" },
      widthMM: 50.8, heightMM: 50.8, outW: 600, outH: 600,
      size: { en: "2 × 2 in (51 × 51 mm), digital", ko: "2 × 2 in (51 × 51 mm), 디지털" },
      head: [25.4, 34.9], eye: [28.6, 34.9], margins: null,
      bg: { en: "Plain white or off-white", ko: "흰색 또는 흰색에 가까운 단색" },
      bgMin: 0.80, freshnessMonths: 6,
      digital: {
        w: 600, h: 600, minKB: 0, maxKB: 240,
        note: {
          en: "JPEG, 600 × 600 px at 300 dpi, 240 KB or less. The DV entry form uses exactly 600 × 600; DS-160 accepts 600 to 1200 px.",
          ko: "JPEG, 300 dpi 기준 600 × 600 px, 240 KB 이하. DV 응모는 정확히 600 × 600, DS-160은 600~1200 px까지 받습니다."
        }
      },
      notice: {
        en: "The head is 50 to 69 percent of the image height and the eyes sit 56 to 69 percent up from the bottom. Keep the file 24-bit sRGB and do not retouch it.",
        ko: "머리는 이미지 높이의 50~69%, 눈높이는 아래에서 56~69% 지점입니다. 24비트 sRGB JPEG로 보정 없이 저장하세요."
      },
      source: "U.S. Department of State, Digital Image Requirements and Photo Composition Template, checked December 2026"
    },
    {
      id: "schengen",
      name: { en: "Schengen · short-stay visa", ko: "솅겐 · 단기 체류 비자" },
      short: { en: "Schengen visa", ko: "솅겐 비자" },
      widthMM: 35, heightMM: 45, outW: 413, outH: 531,
      size: { en: "35 × 45 mm", ko: "35 × 45 mm" },
      head: [32, 36], eye: null, margins: null,
      bg: { en: "Plain light colour (white or light grey)", ko: "균일한 밝은 색 (흰색 또는 연회색)" },
      bgMin: 0.68, freshnessMonths: 6, digital: null,
      notice: {
        en: "Consulates add their own rules: German missions take 32-36 mm and photos no older than 3 months; Polish consulates ask for a white background.",
        ko: "영사관마다 조건이 더 붙습니다. 독일은 32~36 mm에 촬영 3개월 이내, 폴란드 영사관은 흰 배경을 요구합니다."
      },
      source: "European Commission, Schengen visa photo guidance, checked December 2026"
    },
    {
      id: "uk",
      name: { en: "United Kingdom · passport (print)", ko: "영국 · 여권 (인화)" },
      short: { en: "UK passport", ko: "영국 여권" },
      widthMM: 35, heightMM: 45, outW: 413, outH: 531,
      size: { en: "35 × 45 mm", ko: "35 × 45 mm" },
      head: [29, 34], eye: null, margins: null,
      bg: { en: "Plain cream or light grey", ko: "균일한 크림색 또는 연회색" },
      bgMin: 0.68, freshnessMonths: 1, digital: null,
      notice: {
        en: "UK online applications take an uncropped digital photo: at least 600 × 750 px, 50 KB to 10 MB, taken in the last month. Do not crop it; the form crops it for you.",
        ko: "영국 온라인 신청은 자르지 않은 디지털 사진을 받습니다. 600 × 750 px 이상, 50 KB~10 MB, 촬영 1개월 이내. 자르지 말고 그대로 올리면 신청서가 잘라 씁니다."
      },
      source: "GOV.UK, Get a passport photo, checked December 2026"
    },
    {
      id: "korea",
      name: { en: "Korea · passport", ko: "대한민국 · 여권" },
      short: { en: "Korea passport", ko: "한국 여권" },
      widthMM: 35, heightMM: 45, outW: 413, outH: 531,
      size: { en: "35 × 45 mm", ko: "35 × 45 mm" },
      head: [32, 36], eye: null, margins: null,
      bg: { en: "White, plain", ko: "흰색, 균일" },
      bgMin: 0.80, freshnessMonths: 6,
      digital: {
        w: 413, h: 531, minKB: 0, maxKB: 500,
        note: {
          en: "Online renewal: 413 × 531 px recommended (accepted 395-431 × 507-550 px), JPEG, 500 KB or less.",
          ko: "온라인 재발급: 413 × 531 px 권장(395~431 × 507~550 px 허용), JPEG, 500 KB 이하."
        }
      },
      notice: {
        en: "White background only. Editing, background removal and AI retouching are refused, and the crown is measured without hair volume.",
        ko: "배경은 흰색만 됩니다. 보정·배경 제거·AI 합성은 반려되고, 정수리는 머리카락 부피를 뺀 머리 최상부로 잽니다."
      },
      source: "Ministry of Foreign Affairs, passport.go.kr, checked December 2026"
    },
    {
      id: "japan",
      name: { en: "Japan · passport", ko: "일본 · 여권" },
      short: { en: "Japan passport", ko: "일본 여권" },
      widthMM: 35, heightMM: 45, outW: 413, outH: 531,
      size: { en: "35 × 45 mm", ko: "35 × 45 mm" },
      head: [32, 36], eye: null,
      margins: { top: [2, 6], bottom: [5, 9] },
      bg: { en: "White, plain, no gradient", ko: "흰색, 균일, 그라데이션 없음" },
      bgMin: 0.80, freshnessMonths: 6, digital: null,
      notice: {
        en: "Japan fixes three numbers: head 34 ± 2 mm, space above the crown 4 ± 2 mm, and space below the chin 7 ± 2 mm. All three are checked here.",
        ko: "일본은 세 가지를 정해 둡니다. 머리 34 ± 2 mm, 정수리 위 여백 4 ± 2 mm, 턱 아래 여백 7 ± 2 mm. 세 가지를 모두 확인합니다."
      },
      source: "Ministry of Foreign Affairs of Japan, passport photo specification, checked December 2026"
    },
    {
      id: "china-visa",
      name: { en: "China · visa", ko: "중국 · 비자" },
      short: { en: "China visa", ko: "중국 비자" },
      widthMM: 33, heightMM: 48, outW: 390, outH: 567,
      size: { en: "33 × 48 mm", ko: "33 × 48 mm" },
      head: [28, 33], eye: null, margins: null,
      bg: { en: "White, no border", ko: "흰색, 테두리 없음" },
      bgMin: 0.80, freshnessMonths: 6, digital: null,
      notice: {
        en: "The head width must be 15-22 mm; this desk measures height only. Ears visible, glossy photo paper, no shadow.",
        ko: "머리 너비는 15~22 mm여야 합니다. 이 데스크는 세로 길이만 잽니다. 귀가 보여야 하고, 유광 인화지에 그림자 없이 인화합니다."
      },
      source: "Chinese Visa Application Service Center, photo requirements, checked December 2026"
    },
    {
      id: "india",
      name: { en: "India · passport / OCI", ko: "인도 · 여권 / OCI" },
      short: { en: "India passport", ko: "인도 여권" },
      widthMM: 50.8, heightMM: 50.8, outW: 600, outH: 600,
      size: { en: "51 × 51 mm (2 × 2 in)", ko: "51 × 51 mm (2 × 2 in)" },
      head: [25, 35], eye: [28.6, 34.9], margins: null,
      bg: { en: "Plain white or off-white", ko: "흰색 또는 흰색에 가까운 단색" },
      bgMin: 0.78, freshnessMonths: 6,
      digital: {
        w: 600, h: 600, minKB: 20, maxKB: 100,
        note: {
          en: "Passport upload: JPEG, 20 to 100 KB, at 600 × 600 px.",
          ko: "여권 업로드: JPEG, 20~100 KB, 600 × 600 px."
        }
      },
      notice: {
        en: "Print two 2 × 2 in copies on photo paper for the passport application. The 20-100 KB band applies to the online upload.",
        ko: "여권 신청에는 2 × 2 in 인화 사진 두 장을 인화지에 뽑아 냅니다. 20~100 KB 범위는 온라인 업로드 파일에 적용됩니다."
      },
      source: "Embassy of India passport photograph specification, checked December 2026"
    },
    {
      id: "canada",
      name: { en: "Canada · passport", ko: "캐나다 · 여권" },
      short: { en: "Canada passport", ko: "캐나다 여권" },
      widthMM: 50, heightMM: 70, outW: 591, outH: 827,
      size: { en: "50 × 70 mm", ko: "50 × 70 mm" },
      head: [31, 36], eye: null, margins: null,
      bg: { en: "Plain white or light colour", ko: "흰색 또는 밝은 단색" },
      bgMin: 0.72, freshnessMonths: 6, digital: null,
      notice: {
        en: "Canada requires the photo to be taken by a commercial photographer, printed on photographic paper and left untouched. Home prints, crops and edits are refused, so use this desk to check the framing only.",
        ko: "캐나다는 사진관에서 촬영해 인화지에 인화한, 손대지 않은 사진만 받습니다. 집 인화·크롭·보정은 반려되므로 이 데스크는 구도 확인용으로만 쓰세요."
      },
      source: "Immigration, Refugees and Citizenship Canada, passport photo requirements, checked December 2026"
    },
    {
      id: "australia",
      name: { en: "Australia · passport", ko: "호주 · 여권" },
      short: { en: "Australia passport", ko: "호주 여권" },
      widthMM: 35, heightMM: 45, outW: 413, outH: 531,
      size: { en: "35 × 45 mm (accepted 35-40 wide, 45-50 high)", ko: "35 × 45 mm (너비 35~40, 높이 45~50 허용)" },
      head: [32, 36], eye: null, margins: null,
      bg: { en: "Plain white or light grey", ko: "흰색 또는 연회색, 균일" },
      bgMin: 0.72, freshnessMonths: 6, digital: null,
      notice: {
        en: "Australia accepts only lab prints on heavy glossy paper (200 gsm or more, dye sublimation). Inkjet prints from home are refused: check the framing here, then have a lab print the file.",
        ko: "호주는 사진관의 두꺼운 유광 인화지(200 gsm 이상, 염료승화) 인화만 받습니다. 집 잉크젯 인화는 반려되므로 구도를 확인한 뒤 파일을 사진관에서 인화하세요."
      },
      source: "Australian Passport Office, photo guidelines, checked December 2026"
    }
  ];

  var CUSTOM_DEFAULT = { widthMM: 40, heightMM: 50, headMin: 30, headMax: 36 };

  /* ---------- small number helpers ---------- */

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function round1(v) { return Math.round(v * 10) / 10; }

  function mmToPx(mm, dpi) { return Math.round(mm / MM_PER_IN * (dpi || DPI)); }

  function pxToMm(px, dpi) { return px * MM_PER_IN / (dpi || DPI); }

  function formatMM(v) {
    if (v === null || v === undefined || isNaN(v)) return "";
    return (Math.round(v * 10) / 10).toFixed(1);
  }

  function presetById(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  function validNumber(s, lo, hi) {
    if (s === null || s === undefined || s === "") return null;
    var n = Number(String(s).replace(",", "."));
    if (!isFinite(n) || n < lo || n > hi) return null;
    return n;
  }

  /* Resolve the selected preset. A custom size must survive bad input. */
  function resolvePreset(input) {
    var id = input && input.presetId;
    var p = presetById(id);
    if (p) return p;
    var c = (input && input.custom) || {};
    var w = validNumber(c.widthMM, 15, 200) || CUSTOM_DEFAULT.widthMM;
    var h = validNumber(c.heightMM, 15, 200) || CUSTOM_DEFAULT.heightMM;
    var hMin = validNumber(c.headMin, 5, 200);
    var hMax = validNumber(c.headMax, 5, 200);
    if (hMin === null) hMin = Math.min(CUSTOM_DEFAULT.headMin, h - 2);
    if (hMax === null) hMax = Math.min(CUSTOM_DEFAULT.headMax, h);
    if (hMin > hMax) { var t = hMin; hMin = hMax; hMax = t; }
    if (hMax > h) hMax = h;
    if (hMin > hMax) hMin = hMax;
    return {
      id: "custom", custom: true,
      name: { en: "Custom size", ko: "직접 입력" },
      short: { en: "Custom", ko: "직접 입력" },
      widthMM: w, heightMM: h,
      outW: mmToPx(w), outH: mmToPx(h),
      size: { en: round1(w) + " × " + round1(h) + " mm", ko: round1(w) + " × " + round1(h) + " mm" },
      head: [hMin, hMax], eye: null, margins: null,
      bg: { en: "Your office's rule", ko: "제출처 규정" },
      bgMin: 0.60, freshnessMonths: 6, digital: null,
      notice: {
        en: "Enter the print size and the head range printed on your form. Everything else works the same way.",
        ko: "신청서에 적힌 인화 크기와 머리 길이 범위를 넣으세요. 나머지는 똑같이 동작합니다."
      },
      source: "Your form"
    };
  }

  /* ---------- storage input ---------- */

  function emptyInput() {
    return {
      lang: "en", presetId: "us-passport", takenDate: "",
      sheetId: "4x6",
      custom: { widthMM: String(CUSTOM_DEFAULT.widthMM), heightMM: String(CUSTOM_DEFAULT.heightMM), headMin: String(CUSTOM_DEFAULT.headMin), headMax: String(CUSTOM_DEFAULT.headMax) }
    };
  }

  function validDate(iso) {
    return typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso) && parseISO(iso) !== null;
  }

  function sanitizeInput(raw) {
    var b = emptyInput();
    if (!raw || typeof raw !== "object") return b;
    b.lang = raw.lang === "ko" ? "ko" : "en";
    b.presetId = presetById(raw.presetId) ? raw.presetId : (raw.presetId === "custom" ? "custom" : "us-passport");
    b.takenDate = validDate(raw.takenDate) ? raw.takenDate : "";
    b.sheetId = sheetById(raw.sheetId).id;
    var c = raw.custom || {};
    ["widthMM", "heightMM", "headMin", "headMax"].forEach(function (k) {
      if (c[k] !== null && c[k] !== undefined) b.custom[k] = String(c[k]).slice(0, 6);
    });
    return b;
  }

  function sheetById(id) {
    for (var i = 0; i < SHEETS.length; i++) if (SHEETS[i].id === id) return SHEETS[i];
    return SHEETS[0];
  }

  /* ---------- dates ---------- */

  function parseISO(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = Date.UTC(y, mo - 1, d);
    var chk = new Date(t);
    if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d, t: t };
  }

  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  function addMonths(iso, months) {
    var p = parseISO(iso);
    if (!p) return "";
    var total = p.y * 12 + (p.m - 1) + months;
    var y = Math.floor(total / 12), m = total % 12 + 1;
    var d = Math.min(p.d, daysInMonth(y, m));
    return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }

  function daysBetween(fromISO, toISO) {
    var a = parseISO(fromISO), b = parseISO(toISO);
    if (!a || !b) return null;
    return Math.round((b.t - a.t) / 86400000);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function freshness(preset, takenDate, today) {
    var base = validDate(today) ? today : todayISO();
    if (!validDate(takenDate)) return { known: false, validUntil: "", daysLeft: null, months: preset.freshnessMonths };
    var until = addMonths(takenDate, preset.freshnessMonths);
    var left = daysBetween(base, until);
    return { known: true, validUntil: until, daysLeft: left, months: preset.freshnessMonths };
  }

  /* ---------- placement math ---------- */

  function fitScale(frameW, frameH, imgW, imgH) {
    if (!(frameW > 0 && frameH > 0 && imgW > 0 && imgH > 0)) return 1;
    return Math.max(frameW / imgW, frameH / imgH);
  }

  function clampPan(tx, ty, frameW, frameH, imgW, imgH, scale) {
    var w = imgW * scale, h = imgH * scale;
    var x = w <= frameW ? (frameW - w) / 2 : clamp(tx, frameW - w, 0);
    var y = h <= frameH ? (frameH - h) / 2 : clamp(ty, frameH - h, 0);
    return { tx: x, ty: y };
  }

  /* Guides are stored in source-image pixels, so panning and zooming
     keep them on the same point of the face. This puts them where
     the frame's middle wants the head by default. */
  var EYE_BELOW_CROWN = 0.48;   /* eye line sits 48 percent down crown to chin */

  function defaultGuides(preset, frameW, frameH, scale, tx, ty) {
    var mid = (preset.head[0] + preset.head[1]) / 2;
    var pxPerMM = frameH / preset.heightMM;
    var crownScreen, chinScreen, eyeScreen = null;
    if (preset.eye) {
      /* put the eyes in the middle of their band and hang the head from them */
      eyeScreen = frameH - ((preset.eye[0] + preset.eye[1]) / 2) * pxPerMM;
      crownScreen = eyeScreen - EYE_BELOW_CROWN * mid * pxPerMM;
      chinScreen = crownScreen + mid * pxPerMM;
    } else if (preset.margins) {
      var topMM = (preset.margins.top[0] + preset.margins.top[1]) / 2;
      var bottomMM = (preset.margins.bottom[0] + preset.margins.bottom[1]) / 2;
      crownScreen = topMM * pxPerMM;
      chinScreen = frameH - bottomMM * pxPerMM;
    } else {
      var top2 = Math.max(0, (preset.heightMM - mid) / 2);
      crownScreen = top2 * pxPerMM;
      chinScreen = crownScreen + mid * pxPerMM;
    }
    return {
      crownY: (crownScreen - ty) / scale,
      chinY: (chinScreen - ty) / scale,
      eyeY: preset.eye && eyeScreen !== null ? (eyeScreen - ty) / scale : null
    };
  }

  /* All the measured numbers for the panel. */
  function measure(preset, geo) {
    var out = {
      loaded: !!geo.loaded,
      headMM: null, eyeMM: null, topMM: null, bottomMM: null,
      srcCropW: 0, srcCropH: 0, needW: preset.outW, needH: preset.outH,
      pxPerMM: geo.fh / preset.heightMM,
      headIn: false, eyeIn: null, topIn: null, bottomIn: null,
      insideFrame: false
    };
    if (!geo.loaded) return out;
    var s = geo.scale, tx = geo.tx, ty = geo.ty, fh = geo.fh, fw = geo.fw;
    var pxPerMM = fh / preset.heightMM;
    var crownScreen = geo.crownY * s + ty;
    var chinScreen = geo.chinY * s + ty;
    out.topMM = crownScreen / pxPerMM;
    out.bottomMM = (fh - chinScreen) / pxPerMM;
    out.headMM = (chinScreen - crownScreen) / pxPerMM;
    out.insideFrame = crownScreen >= 0 && chinScreen <= fh && chinScreen > crownScreen;
    if (preset.eye && geo.eyeY !== null && geo.eyeY !== undefined) {
      var eyeScreen = geo.eyeY * s + ty;
      out.eyeMM = (fh - eyeScreen) / pxPerMM;
    }
    out.srcCropW = fw / s;
    out.srcCropH = fh / s;
    out.headIn = out.headMM >= preset.head[0] && out.headMM <= preset.head[1];
    out.eyeIn = (preset.eye && out.eyeMM !== null) ? (out.eyeMM >= preset.eye[0] && out.eyeMM <= preset.eye[1]) : null;
    out.topIn = preset.margins ? (out.topMM >= preset.margins.top[0] && out.topMM <= preset.margins.top[1]) : null;
    out.bottomIn = preset.margins ? (out.bottomMM >= preset.margins.bottom[0] && out.bottomMM <= preset.margins.bottom[1]) : null;
    return out;
  }

  /* ---------- background sample ---------- */

  /* r, g, b are 0-255 averages of the sampled corner pixels. */
  function classifyBackground(r, g, b, bgMin) {
    var L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var sat = max === 0 ? 0 : (max - min) / max;
    var hex = "#" + [r, g, b].map(function (v) {
      return Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
    }).join("");
    var floor = typeof bgMin === "number" ? bgMin : 0.78;
    var level;
    if (L >= floor && sat <= 0.20) level = "pass";
    else if (L >= floor - 0.14 && sat <= 0.40) level = "warn";
    else level = "fail";
    return { L: Math.round(L * 100) / 100, sat: Math.round(sat * 100) / 100, hex: hex, level: level };
  }

  /* ---------- the verdict ---------- */

  function evaluate(preset, input, geo, today) {
    var m = measure(preset, geo);
    var fresh = freshness(preset, input && input.takenDate, today);
    var checks = [];
    var bg = geo && geo.bg ? geo.bg : null;

    if (!geo || !geo.loaded) {
      return { status: "empty", metrics: m, fresh: fresh, checks: checks, bg: bg };
    }

    /* 1. head height */
    checks.push({
      id: "head", level: m.headIn ? "pass" : "fail",
      label: { en: "Head, crown to chin", ko: "머리 길이 (정수리~턱)" },
      value: {
        en: formatMM(m.headMM) + " mm · range " + formatMM(preset.head[0]) + "-" + formatMM(preset.head[1]) + " mm",
        ko: formatMM(m.headMM) + " mm · 기준 " + formatMM(preset.head[0]) + "-" + formatMM(preset.head[1]) + " mm"
      },
      hint: m.headIn ? null : {
        en: m.headMM < preset.head[0]
          ? "Too small by " + formatMM(preset.head[0] - m.headMM) + " mm. Drag the crown line up or the chin line down."
          : "Too large by " + formatMM(m.headMM - preset.head[1]) + " mm. Drag the crown line down or the chin line up.",
        ko: m.headMM < preset.head[0]
          ? formatMM(preset.head[0] - m.headMM) + " mm 작습니다. 정수리선을 위로, 턱선을 아래로 옮기세요."
          : formatMM(m.headMM - preset.head[1]) + " mm 큽니다. 정수리선을 아래로, 턱선을 위로 옮기세요."
      }
    });

    /* 2. eye line, where the form publishes one */
    if (preset.eye) {
      var eyeOk = m.eyeIn === true;
      checks.push({
        id: "eye", level: eyeOk ? "pass" : "fail",
        label: { en: "Eyes from the bottom edge", ko: "아래 가장자리에서 눈높이" },
        value: {
          en: (m.eyeMM === null ? "move the eye line" : formatMM(m.eyeMM) + " mm") + " · range " + formatMM(preset.eye[0]) + "-" + formatMM(preset.eye[1]) + " mm",
          ko: (m.eyeMM === null ? "눈선을 옮기세요" : formatMM(m.eyeMM) + " mm") + " · 기준 " + formatMM(preset.eye[0]) + "-" + formatMM(preset.eye[1]) + " mm"
        },
        hint: eyeOk ? null : {
          en: "Move the photo up or down, or drag the dashed eye line.",
          ko: "사진을 위아래로 옮기거나 점선 눈선을 끌어 맞추세요."
        }
      });
    }

    /* 3. margins, where the form fixes them */
    if (preset.margins) {
      checks.push({
        id: "top", level: m.topIn ? "pass" : "fail",
        label: { en: "Space above the crown", ko: "정수리 위 여백" },
        value: {
          en: formatMM(m.topMM) + " mm · range " + formatMM(preset.margins.top[0]) + "-" + formatMM(preset.margins.top[1]) + " mm",
          ko: formatMM(m.topMM) + " mm · 기준 " + formatMM(preset.margins.top[0]) + "-" + formatMM(preset.margins.top[1]) + " mm"
        },
        hint: null
      });
      checks.push({
        id: "bottom", level: m.bottomIn ? "pass" : "fail",
        label: { en: "Space below the chin", ko: "턱 아래 여백" },
        value: {
          en: formatMM(m.bottomMM) + " mm · range " + formatMM(preset.margins.bottom[0]) + "-" + formatMM(preset.margins.bottom[1]) + " mm",
          ko: formatMM(m.bottomMM) + " mm · 기준 " + formatMM(preset.margins.bottom[0]) + "-" + formatMM(preset.margins.bottom[1]) + " mm"
        },
        hint: null
      });
    }

    /* 4. both lines inside the frame */
    checks.push({
      id: "inside", level: m.insideFrame ? "pass" : "fail",
      label: { en: "Crown and chin inside the frame", ko: "정수리와 턱이 프레임 안에" },
      value: m.insideFrame
        ? { en: "both lines visible", ko: "두 선 모두 보임" }
        : { en: "a line is at or past the edge", ko: "선이 가장자리에 걸치거나 밖에 있음" },
      hint: m.insideFrame ? null : {
        en: "Zoom out or pan the photo until the crown and chin are both inside the frame.",
        ko: "정수리와 턱이 모두 프레임 안에 들어오게 축소하거나 사진을 옮기세요."
      }
    });

    /* 5. resolution of the source crop against the 300 dpi grid */
    var resOk = m.srcCropW + 0.5 >= preset.outW && m.srcCropH + 0.5 >= preset.outH;
    checks.push({
      id: "resolution", level: resOk ? "pass" : "fail",
      label: { en: "Source pixels in the crop", ko: "크롭 안 원본 픽셀" },
      value: {
        en: Math.round(m.srcCropW) + " × " + Math.round(m.srcCropH) + " px · needs " + preset.outW + " × " + preset.outH + " px at 300 dpi",
        ko: Math.round(m.srcCropW) + " × " + Math.round(m.srcCropH) + " px · 300 dpi 기준 " + preset.outW + " × " + preset.outH + " px 필요"
      },
      hint: resOk ? null : {
        en: "The crop is smaller than the print grid. Zoom out a little or use the original camera file, not a screenshot or a messaging-app copy.",
        ko: "크롭 영역이 인화 픽셀보다 작습니다. 조금 축소하거나, 스크린샷·메신저 사본이 아닌 카메라 원본 파일을 쓰세요."
      }
    });

    /* 6. background colour, top corners only */
    if (bg) {
      checks.push({
        id: "background", level: bg.level,
        label: { en: "Background sample (top corners)", ko: "배경 표본 (위쪽 두 모서리)" },
        value: {
          en: bg.hex + " · luminance " + bg.L.toFixed(2) + " · " + bgRow(preset.bg.en, bg.level, "en"),
          ko: bg.hex + " · 밝기 " + bg.L.toFixed(2) + " · " + bgRow(preset.bg.ko, bg.level, "ko")
        },
        hint: bg.level === "pass" ? null : {
          en: "The rule asks for " + preset.bg.en.toLowerCase() + ". A dark or coloured wall shows up in the corners.",
          ko: "규정 배경은 " + preset.bg.ko + "입니다. 어두운 벽이나 색이 있는 벽은 모서리에 그대로 나옵니다."
        }
      });
    }

    /* 7. freshness */
    if (fresh.known) {
      var freshLevel = fresh.daysLeft < 0 ? "fail" : (fresh.daysLeft <= 14 ? "warn" : "pass");
      checks.push({
        id: "fresh", level: freshLevel,
        label: { en: "Photo age", ko: "촬영 후 경과" },
        value: {
          en: "use by " + fresh.validUntil + " · " + (fresh.daysLeft < 0 ? Math.abs(fresh.daysLeft) + " days past" : fresh.daysLeft + " days left"),
          ko: "사용 기한 " + fresh.validUntil + " · " + (fresh.daysLeft < 0 ? Math.abs(fresh.daysLeft) + "일 지남" : fresh.daysLeft + "일 남음")
        },
        hint: freshLevel === "fail" ? {
          en: "The photo is older than the " + fresh.months + "-month rule. Retake it before you apply.",
          ko: "촬영 후 " + fresh.months + "개월이 지났습니다. 다시 찍어 신청하세요."
        } : null
      });
    } else {
      checks.push({
        id: "fresh", level: "info",
        label: { en: "Photo age", ko: "촬영 후 경과" },
        value: {
          en: "add the date it was taken (" + preset.freshnessMonths + "-month rule)",
          ko: "촬영일을 넣으면 " + preset.freshnessMonths + "개월 기준으로 계산합니다"
        },
        hint: null
      });
    }

    var fails = checks.filter(function (c) { return c.level === "fail"; }).length;
    var warns = checks.filter(function (c) { return c.level === "warn"; }).length;
    var status = fails ? "adjust" : (warns ? "check" : "ready");
    return { status: status, metrics: m, fresh: fresh, checks: checks, bg: bg };
  }

  function bgRow(bgText, level, lang) {
    if (lang === "ko") {
      if (level === "pass") return "일치: " + bgText;
      if (level === "warn") return "가깝지만 다름: " + bgText;
      return "불일치: " + bgText;
    }
    if (level === "pass") return "matches: " + bgText.toLowerCase();
    if (level === "warn") return "close to the rule (" + bgText.toLowerCase() + ")";
    return "does not match: " + bgText.toLowerCase();
  }

  /* ---------- sheet packing ---------- */

  function packSheet(sheet, tileW, tileH) {
    var gap = sheet.gap || 0;
    var cols = Math.max(0, Math.floor((sheet.wPx + gap) / (tileW + gap)));
    var rows = Math.max(0, Math.floor((sheet.hPx + gap) / (tileH + gap)));
    var totalW = cols * tileW + Math.max(0, cols - 1) * gap;
    var totalH = rows * tileH + Math.max(0, rows - 1) * gap;
    var ox = Math.floor((sheet.wPx - totalW) / 2);
    var oy = Math.floor((sheet.hPx - totalH) / 2);
    var positions = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        positions.push({ x: ox + c * (tileW + gap), y: oy + r * (tileH + gap) });
      }
    }
    return { cols: cols, rows: rows, count: positions.length, positions: positions, offsetX: ox, offsetY: oy, totalW: totalW, totalH: totalH };
  }

  /* ---------- JPEG dpi stamp ---------- */

  /* A canvas JPEG carries no useful density. Write 300 dpi into the
     JFIF APP0 segment (or insert one right after SOI). Pure bytes. */
  function setJpegDpi(bytes, dpi) {
    var b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    var d = dpi || DPI;
    if (b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8) return b;
    var hasJfif = b.length > 20 && b[2] === 0xFF && b[3] === 0xE0 && b[6] === 0x4A && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46 && b[10] === 0x00;
    if (hasJfif) {
      var out1 = new Uint8Array(b);
      out1[11] = 1; out1[12] = 1;       /* version 1.1 */
      out1[13] = 1;                     /* units: dots per inch */
      out1[14] = (d >> 8) & 255; out1[15] = d & 255;
      out1[16] = (d >> 8) & 255; out1[17] = d & 255;
      return out1;
    }
    var app0 = [0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01,
      (d >> 8) & 255, d & 255, (d >> 8) & 255, d & 255, 0x00, 0x00];
    var out = new Uint8Array(b.length + app0.length);
    out.set(b.subarray(0, 2), 0);
    out.set(app0, 2);
    out.set(b.subarray(2), 2 + app0.length);
    return out;
  }

  /* ---------- calendar file ---------- */

  function icsEscape(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  /* Fold a content line at 75 bytes without splitting a UTF-8 sequence. */
  function foldLine(line) {
    var enc = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
    if (!enc) return line;
    var out = [], cur = "", curLen = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      var len = enc.encode(ch).length;
      var limit = out.length === 0 ? 75 : 74;
      if (curLen + len > limit) { out.push(cur); cur = ""; curLen = 0; }
      cur += ch; curLen += len;
    }
    out.push(cur);
    return out.join("\r\n ");
  }

  function buildIcs(opts) {
    var o = opts || {};
    var date = String(o.dateISO || "").replace(/-/g, "");
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var title = o.lang === "ko" ? o.titleKo : o.titleEn;
    var desc = o.lang === "ko" ? o.descKo : o.descEn;
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//CrownRule//ID photo desk//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + (o.uid || "crownrule-expiry-" + date) + "@crownrule.local",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + date,
      "DTEND;VALUE=DATE:" + date,
      "SUMMARY:" + icsEscape(title),
      "DESCRIPTION:" + icsEscape(desc),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-P7D",
      "DESCRIPTION:" + icsEscape(title),
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR"
    ];
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  return {
    DPI: DPI, MM_PER_IN: MM_PER_IN, RULES_CHECKED: RULES_CHECKED,
    SHEETS: SHEETS, PRESETS: PRESETS, CUSTOM_DEFAULT: CUSTOM_DEFAULT,
    clamp: clamp, round1: round1, mmToPx: mmToPx, pxToMm: pxToMm, formatMM: formatMM,
    presetById: presetById, resolvePreset: resolvePreset, sheetById: sheetById,
    emptyInput: emptyInput, sanitizeInput: sanitizeInput, validDate: validDate,
    parseISO: parseISO, addMonths: addMonths, daysBetween: daysBetween, todayISO: todayISO,
    freshness: freshness, fitScale: fitScale, clampPan: clampPan, defaultGuides: defaultGuides,
    measure: measure, classifyBackground: classifyBackground, evaluate: evaluate, EYE_BELOW_CROWN: EYE_BELOW_CROWN,
    packSheet: packSheet, setJpegDpi: setJpegDpi, buildIcs: buildIcs, foldLine: foldLine, icsEscape: icsEscape
  };
});
