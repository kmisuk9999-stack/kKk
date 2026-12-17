/* ------------------------------------------------------------------
   Opener — page controller. Reads and writes localStorage only; no
   network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.OpenerCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var KEY = "opener.v1";
  var STORE_KEYS = ["bio", "answers", "photoChecks", "opDetail", "opTone", "opCheck", "planPlace", "planDay"];

  var state = {
    lang: "en",
    bio: "",
    answers: { place: "", hill: "", laugh: "", sunday: "", person: "", teach: "" },
    photoChecks: {},
    opDetail: "",
    opTone: "playful",
    opCheck: "",
    planPlace: "",
    planDay: ""
  };

  /* ---------- copy ---------- */

  var S = {
    en: {
      marks: { time: "time / number", proper: "name or place", choice: "choice", claim: "claim", story: "story", question: "question" },
      kind: { handle: "Handle", cliche: "Cliché", plain: "Wallpaper" },
      verdictHandle: "Reply handles",
      verdictHandleLine: function (h, n) { return h + " of " + n + (n === 1 ? " line has" : " lines have") + " something a stranger can grab."; },
      verdictChars: function (c, w) { return c + " characters · " + w + " words"; },
      verdictClichés: function (n) { return n + (n === 1 ? " cliché" : " clichés"); },
      verdictBand: "Reading",
      adviceLabel: "What to fix first",
      lineNo: function (n) { return "0" + n; },
      swapsTitle: function (n) { return n + (n === 1 ? " swap to make" : " swaps to make"); },
      lineSwap: "Instead:",
      draftShort: "Short · within 150",
      draftStandard: "Standard · within 300",
      draftPrompts: "Hinge-style prompts · 150 each",
      copy: "Copy",
      copied: "Copied",
      auditThis: "Audit this draft ↑",
      chars: function (n) { return n + " chars"; },
      handlesN: function (n) { return n + " handle" + (n === 1 ? "" : "s"); },
      scoreN: function (n) { return "score " + n; },
      missingNote: "Still empty: ",
      clicheWarnTitle: "A cliché slipped into an answer — swap it before you paste:",
      promptOver: function (n) { return n + " over 150"; },
      promptFits: "fits 150",
      noDrafts: "Fill a couple of answers — the drafts appear here as you type.",
      photoDone: function (d, t) { return d + " of " + t + " photo checks done"; },
      photoGaps: "Still to fix",
      photoAllGood: "Nothing left to fix — the set has a face, a body, something you do, a person, a thing to ask about and a sixth photo from another day.",
      slotDone: "done",
      slotOpen: "open",
      openerEmpty: "Type one detail from their profile above — the ceramic bowls, the paragliding photo — and three lines appear here.",
      openerWords: function (n) { return n + " words"; },
      openerPass: "pass",
      openerFail: "fix",
      checkEmpty: "Type a message to check it against the four rules.",
      checkPass: function (n) { return "Passes — " + n + " words, one detail and a question or choice."; },
      checkIssues: "What to fix",
      issue: {
        empty: "Write a message first.",
        greeting: "A bare “hey” gives them nothing to answer. Add the detail and a question.",
        looks: "A comment on their body is not a first line. Name something they chose.",
        long: "Over 25 words — cut to one detail and one question.",
        no_ask: "No question and no choice — end with something easy to answer."
      },
      planEmpty: "Type a place, a day, or both — two lines appear here.",
      sheetMeta: function (date) { return "Printed " + date + " · from the free desk · nothing was uploaded"; },
      sheetNoBio: "(No bio yet — paste one in the audit or build one from six answers.)",
      sheetNoPrompts: "(No prompt answers built yet.)",
      sheetNoPhotos: "All twelve photo checks are done.",
      sheetNoOpeners: "(No openers yet — type a detail in the first-message section.)",
      sheetFoot: "Opener · free desk and $19 kit at kmisuk9999-stack.github.io/kKk/apps/opener/ · a text heuristic, not a verdict on a person. Meet in public; tell a friend where you are.",
      opens: "opens",
      examplesPressed: "example"
    },
    ko: {
      marks: { time: "시간·숫자", proper: "이름·장소", choice: "선택지", claim: "주장", story: "스토리", question: "질문" },
      kind: { handle: "핸들", cliche: "상투어", plain: "배경지" },
      verdictHandle: "답장할 거리",
      verdictHandleLine: function (h, n) { return n + "문장 중 " + h + "문장에 상대가 잡을 것이 있습니다."; },
      verdictChars: function (c, w) { return c + "자 · " + w + "단어"; },
      verdictClichés: function (n) { return "상투어 " + n + "개"; },
      verdictBand: "판정",
      adviceLabel: "먼저 고칠 것",
      lineNo: function (n) { return "0" + n; },
      swapsTitle: function (n) { return "바꿀 문장 " + n + "개"; },
      lineSwap: "대신:",
      draftShort: "짧게 · 150자 안",
      draftStandard: "표준 · 300자 안",
      draftPrompts: "Hinge 프롬프트 · 각 150자",
      copy: "복사",
      copied: "복사됨",
      auditThis: "이 초안 진단하기 ↑",
      chars: function (n) { return n + "자"; },
      handlesN: function (n) { return "핸들 " + n; },
      scoreN: function (n) { return "점수 " + n; },
      missingNote: "아직 비어 있음: ",
      clicheWarnTitle: "답변에 상투어가 들어갔습니다 — 붙여넣기 전에 바꾸세요:",
      promptOver: function (n) { return "150자보다 " + n + "자 김"; },
      promptFits: "150자 안",
      noDrafts: "두어 칸만 채우면 입력하는 대로 초안이 여기 나타납니다.",
      photoDone: function (d, t) { return "사진 체크 " + t + "개 중 " + d + "개 완료"; },
      photoGaps: "아직 고칠 것",
      photoAllGood: "고칠 것이 없습니다 — 얼굴, 전신, 하는 일, 함께한 사람, 물어볼 것, 다른 날의 여섯 번째 사진까지 갖췄습니다.",
      slotDone: "완료",
      slotOpen: "비어 있음",
      openerEmpty: "위에 상대 프로필에서 본 것 하나를 적으세요 — 도자기 그릇, 패러글라이딩 사진 — 세 문장이 여기 나타납니다.",
      openerWords: function (n) { return n + "단어"; },
      openerPass: "통과",
      openerFail: "고칠 것",
      checkEmpty: "문장을 적으면 네 가지 규칙으로 검사합니다.",
      checkPass: function (n) { return "통과 — " + n + "단어, 디테일 하나와 질문·선택지가 있습니다."; },
      checkIssues: "고칠 것",
      issue: {
        empty: "먼저 문장을 쓰세요.",
        greeting: "“안녕”만으로는 답할 거리가 없습니다. 디테일과 질문을 붙이세요.",
        looks: "몸매 칭찬은 첫마디가 아닙니다. 상대가 고른 것 하나를 짚으세요.",
        long: "25단어를 넘습니다 — 디테일 하나, 질문 하나로 줄이세요.",
        no_ask: "질문도 선택지도 없습니다 — 답하기 쉬운 말로 끝내세요."
      },
      planEmpty: "장소나 요일, 또는 둘 다 적으세요 — 두 문장이 여기 나타납니다.",
      sheetMeta: function (date) { return date + " 인쇄 · 무료 데스크 · 아무것도 업로드하지 않음"; },
      sheetNoBio: "(아직 소개글이 없습니다 — 위 진단에 붙여넣거나 여섯 답으로 만들어 보세요.)",
      sheetNoPrompts: "(아직 만든 프롬프트 답변이 없습니다.)",
      sheetNoPhotos: "사진 체크 12개를 모두 통과했습니다.",
      sheetNoOpeners: "(아직 첫마디가 없습니다 — 첫마디 칸에 디테일을 적어 보세요.)",
      sheetFoot: "Opener · 무료 데스크와 $19 키트: kmisuk9999-stack.github.io/kKk/apps/opener/ · 문장에 대한 휴리스틱이지 사람에 대한 판정이 아닙니다. 공공장소에서 만나고, 어디에 가는지 친구에게 알리세요.",
      opens: "열림",
      examplesPressed: "예시"
    }
  };

  function t() { return S[state.lang]; }

  /* ---------- storage ---------- */

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object") return;
      if (o.answers && typeof o.answers === "object") {
        C.PROMPTS.forEach(function (p) { if (typeof o.answers[p.id] === "string") state.answers[p.id] = o.answers[p.id].slice(0, 200); });
      }
      if (typeof o.bio === "string") state.bio = o.bio.slice(0, 2000);
      if (o.photoChecks && typeof o.photoChecks === "object") {
        C.PHOTO_CHECKS.forEach(function (c) { if (o.photoChecks[c.id]) state.photoChecks[c.id] = true; });
      }
      if (typeof o.opDetail === "string") state.opDetail = o.opDetail.slice(0, 120);
      if (o.opTone === "playful" || o.opTone === "plain" || o.opTone === "curious") state.opTone = o.opTone;
      if (typeof o.opCheck === "string") state.opCheck = o.opCheck.slice(0, 400);
      if (typeof o.planPlace === "string") state.planPlace = o.planPlace.slice(0, 80);
      if (typeof o.planDay === "string") state.planDay = o.planDay.slice(0, 40);
      if (o.lang === "ko" || o.lang === "en") state.lang = o.lang;
    } catch (e) { /* private mode or corrupt value: start clean */ }
  }

  function save() {
    try {
      var out = { lang: state.lang };
      STORE_KEYS.forEach(function (k) { out[k] = state[k]; });
      localStorage.setItem(KEY, JSON.stringify(out));
    } catch (e) { /* storage unavailable: the desk still works in memory */ }
  }

  /* ---------- language ---------- */

  function applyLang(next) {
    state.lang = next === "ko" ? "ko" : "en";
    document.documentElement.lang = state.lang;
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute("data-" + state.lang);
      if (v !== null) el.textContent = v;
    });
    $$("[data-" + state.lang + "-ph]").forEach(function (el) {
      el.setAttribute("placeholder", el.getAttribute("data-" + state.lang + "-ph"));
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
    renderAll();
  }

  /* ---------- audit ---------- */

  function renderAudit() {
    var el = $("#verdict");
    var list = $("#lineList");
    var swaps = $("#swaps");
    var count = $("#bioCount");
    var text = state.bio;
    var a = C.auditBio(text, state.lang);
    var T = t();

    count.textContent = T.verdictChars(a.chars, a.words);

    if (!a.chars) {
      el.innerHTML = '<div class="verdict__empty">' + C.escapeHtml(state.lang === "ko"
        ? "소개글을 붙여넣거나 예시를 눌러 보세요. 이 페이지의 어떤 것도 업로드되지 않습니다. 읽기는 브라우저 안에서 일어납니다."
        : "Paste a bio or press an example chip. Nothing on this page is uploaded — the reading happens in your browser.") + "</div>";
      list.innerHTML = "";
      swaps.className = "swaps hidden";
      swaps.innerHTML = "";
      return;
    }

    var marksHtml = C.SIGNAL_ORDER.map(function (k) {
      return '<span class="mark-chip' + (a.marks[k] > 0 ? " on" : "") + '">' + C.escapeHtml(T.marks[k]) + (a.marks[k] > 0 ? " " + a.marks[k] : "") + "</span>";
    }).join("");

    var fitHtml = ["tinder", "bumble", "hinge"].map(function (k) {
      var label = k === "tinder" ? "Tinder 500" : k === "bumble" ? "Bumble 300" : "Hinge 150";
      return '<span class="fit ' + (a.fits[k] ? "ok" : "over") + '">' + label + " · " + C.escapeHtml(a.fits[k] ? T.openerPass : T.openerFail) + "</span>";
    }).join("");

    var adviceHtml = a.advice.length
      ? '<p class="verdict__label">' + C.escapeHtml(T.adviceLabel) + '</p><ul class="issueList">' + a.advice.map(function (x) { return "<li>" + C.escapeHtml(x) + "</li>"; }).join("") + "</ul>"
      : "";

    el.innerHTML =
      '<div class="verdict__top">' +
        '<span class="verdict__name">' + C.escapeHtml(T.verdictHandle) + "</span>" +
        '<span class="tier" data-tier="' + a.band + '">' + C.escapeHtml(a.bandLabel) + "</span>" +
      "</div>" +
      '<div class="verdict__score">' + a.score + "<small>/ 100 · " + C.escapeHtml(T.verdictClichés(a.clicheCount)) + "</small></div>" +
      '<div class="meter"><i style="width:' + a.score + '%"></i></div>' +
      '<p class="verdict__say"><b>' + C.escapeHtml(T.verdictHandleLine(a.handleLines, a.lineCount)) + "</b></p>" +
      '<div class="markrow">' + marksHtml + "</div>" +
      '<div class="fitrow">' + fitHtml + "</div>" +
      adviceHtml;

    list.innerHTML = a.lines.map(function (line, i) {
      var tags = [];
      if (line.kind === "handle") tags.push('<span class="tag tag--handle">' + C.escapeHtml(T.kind.handle) + "</span>");
      if (line.kind === "cliche") tags.push('<span class="tag tag--cliche">' + C.escapeHtml(T.kind.cliche) + "</span>");
      if (line.kind === "plain") tags.push('<span class="tag">' + C.escapeHtml(T.kind.plain) + "</span>");
      line.signals.forEach(function (s) { tags.push('<span class="tag">' + C.escapeHtml(T.marks[s]) + "</span>"); });
      line.cliches.forEach(function (c) { tags.push('<span class="tag tag--cliche">' + C.escapeHtml(c.term) + "</span>"); });
      var swapHtml = "";
      line.swaps.forEach(function (sw) {
        swapHtml += '<p class="lineCard__swap"><b>' + C.escapeHtml(sw.term) + "</b> → " + C.escapeHtml(sw.swap) + "</p>";
      });
      return '<div class="lineCard">' +
        '<span class="lineCard__no">' + C.escapeHtml(T.lineNo(i + 1)) + "</span>" +
        "<div><div class=\"lineCard__text\">" + C.escapeHtml(line.text) + "</div>" + swapHtml + "</div>" +
        '<div class="lineCard__tags">' + tags.join("") + "</div>" +
      "</div>";
    }).join("");

    if (a.cliches.length) {
      var uniq = [];
      var seen = {};
      a.cliches.forEach(function (c) {
        if (!seen[c.id]) { seen[c.id] = 1; uniq.push(c); }
      });
      swaps.className = "swaps";
      swaps.innerHTML = '<h3>' + C.escapeHtml(T.swapsTitle(uniq.length)) + "</h3><ul>" +
        uniq.map(function (c) { return "<li><b>" + C.escapeHtml(c.term) + "</b>" + C.escapeHtml(c.swap) + "</li>"; }).join("") + "</ul>";
    } else {
      swaps.className = "swaps hidden";
      swaps.innerHTML = "";
    }
  }

  /* ---------- builder ---------- */

  function renderDrafts() {
    var box = $("#drafts");
    var T = t();
    var b = C.buildBio(state.answers, state.lang);
    if (b.empty) {
      box.innerHTML = '<div class="empty">' + C.escapeHtml(T.noDrafts) + "</div>";
      return;
    }
    var html = "";
    b.drafts.forEach(function (d) {
      var fitChips = ["tinder", "bumble", "hinge"].map(function (k) {
        var label = k === "tinder" ? "Tinder 500" : k === "bumble" ? "Bumble 300" : "Hinge 150";
        return '<span class="fit ' + (d.fits[k] ? "ok" : "over") + '">' + label + "</span>";
      }).join("");
      var label = d.id === "short" ? T.draftShort : T.draftStandard;
      html += '<div class="draft">' +
        '<div class="draft__head"><span class="draft__label">' + C.escapeHtml(label) + "</span></div>" +
        '<div class="draft__text" data-draft-text="' + d.id + '">' + C.escapeHtml(d.text) + "</div>" +
        '<div class="draft__tools">' +
          '<button type="button" class="btn btn--small" data-copy="' + C.escapeHtml(d.text) + '">' + C.escapeHtml(T.copy) + "</button>" +
          '<button type="button" class="btn btn--small" data-audit="' + d.id + '">' + C.escapeHtml(T.auditThis) + "</button>" +
          '<span class="draft__meta">' + C.escapeHtml(T.chars(d.chars)) + " · " + C.escapeHtml(T.handlesN(d.handleLines)) + " · " + C.escapeHtml(T.scoreN(d.score)) + "</span>" +
        "</div>" +
        '<div class="fitrow">' + fitChips + "</div>" +
        (d.dropped && d.dropped.length ? '<p class="field__hint">' + C.escapeHtml((state.lang === "ko" ? "300자를 맞추려고 뺀 항목: " : "Left out to fit 300: ") + d.dropped.join(", ")) + "</p>" : "") +
      "</div>";
    });

    if (b.prompts.length) {
      html += '<div class="draft"><div class="draft__head"><span class="draft__label">' + C.escapeHtml(T.draftPrompts) + "</span></div>";
      b.prompts.forEach(function (p, i) {
        html += '<div class="promptRow">' +
          '<p class="promptRow__q">' + C.escapeHtml(p.question) + "</p>" +
          '<p class="promptRow__a">' + C.escapeHtml(p.answer) + "</p>" +
          '<div class="promptRow__meta">' +
            '<span class="fit ' + (p.fitsHinge ? "ok" : "over") + '">' + C.escapeHtml(p.fitsHinge ? T.chars(p.chars) + " · " + T.promptFits : T.chars(p.chars) + " · " + T.promptOver(p.over)) + "</span>" +
            '<button type="button" class="btn btn--small" data-copy="' + C.escapeHtml(p.answer) + '">' + C.escapeHtml(T.copy) + "</button>" +
          "</div>" +
        "</div>";
      });
      html += "</div>";
    }

    if (b.clicheWarn.length) {
      html += '<div class="note note--warn"><b>' + C.escapeHtml(T.clicheWarnTitle) + "</b><ul class=\"issueList\">";
      b.clicheWarn.forEach(function (w) {
        w.swaps.forEach(function (sw) {
          html += "<li>" + C.escapeHtml(sw.term) + " → " + C.escapeHtml(sw.swap) + "</li>";
        });
      });
      html += "</ul></div>";
    }
    box.innerHTML = html;
  }

  /* ---------- photos ---------- */

  function renderPhotoChecks() {
    var box = $("#photoChecks");
    var T = t();
    var items = C.photoChecks(state.lang);
    box.innerHTML = items.map(function (c) {
      var on = !!state.photoChecks[c.id];
      return '<li><label class="check"><input type="checkbox" data-photo="' + c.id + '"' + (on ? " checked" : "") + ' /><span>' + C.escapeHtml(c.text) + "</span></label></li>";
    }).join("");
    renderPhotoVerdict();
  }

  function renderPhotoVerdict() {
    var box = $("#photoVerdict");
    var T = t();
    var p = C.photoPlan(state.photoChecks, state.lang);
    var slotsHtml = p.slots.map(function (s) {
      return "<li><span class=\"no\">" + s.no + '</span><span>' + C.escapeHtml(s.title) + '</span><span class="st ' + (s.complete ? "on" : "") + '">' + C.escapeHtml(s.complete ? T.slotDone : T.slotOpen) + "</span></li>";
    }).join("");
    var gapsHtml = p.gaps.length
      ? '<p class="verdict__label" style="margin-top:18px">' + C.escapeHtml(T.photoGaps) + '</p><ul class="issueList">' + p.gaps.map(function (g) { return "<li>" + C.escapeHtml(g.text) + "</li>"; }).join("") + "</ul>"
      : '<div class="note" style="margin-top:14px">' + C.escapeHtml(T.photoAllGood) + "</div>";
    box.innerHTML =
      '<div class="verdict__top"><span class="verdict__name">' + C.escapeHtml(T.photoDone(p.done, p.total)) + '</span><span class="tier" data-tier="' + (p.tier === "reset" ? "wallpaper" : p.tier === "half" ? "partly" : p.tier === "almost" ? "ready" : "magnet") + '">' + C.escapeHtml(p.tierLabel) + "</span></div>" +
      '<div class="meter"><i style="width:' + p.pct + '%"></i></div>' +
      '<ul class="slotList" style="margin-top:16px">' + slotsHtml + "</ul>" +
      gapsHtml;
  }

  /* ---------- opener ---------- */

  function renderOpeners() {
    var box = $("#openerList");
    var T = t();
    var list = C.openers(state.opDetail, state.opTone, state.lang);
    if (!list.length) {
      box.innerHTML = '<div class="empty">' + C.escapeHtml(T.openerEmpty) + "</div>";
      return;
    }
    box.innerHTML = list.map(function (o) {
      return '<div class="openerCard">' +
        '<p>' + C.escapeHtml(o.text) + "</p>" +
        '<div class="openerCard__meta">' +
          '<button type="button" class="btn btn--small" data-copy="' + C.escapeHtml(o.text) + '">' + C.escapeHtml(T.copy) + "</button>" +
          '<span class="draft__meta">' + C.escapeHtml(T.openerWords(o.check.words)) + "</span>" +
          '<span class="pill-' + (o.check.pass ? "ok" : "bad") + '">' + C.escapeHtml(o.check.pass ? T.openerPass : T.openerFail) + "</span>" +
        "</div>" +
      "</div>";
    }).join("");
  }

  function renderCheck() {
    var box = $("#opCheckOut");
    var T = t();
    var text = state.opCheck;
    if (!text.trim()) {
      box.innerHTML = '<span class="muted">' + C.escapeHtml(T.checkEmpty) + "</span>";
      return;
    }
    var r = C.checkOpener(text, state.lang);
    var issues = r.issues.map(function (k) { return T.issue[k] || k; });
    var html = '<span class="pill-' + (r.pass ? "ok" : "bad") + '">' + C.escapeHtml(r.pass ? T.openerPass : T.openerFail) + "</span>" +
      '<span class="draft__meta">' + C.escapeHtml(T.openerWords(r.words)) + "</span>";
    if (r.pass) {
      html += '<span>' + C.escapeHtml(T.checkPass(r.words)) + "</span>";
    } else {
      html += '<ul class="issueList">' + issues.map(function (x) { return "<li>" + C.escapeHtml(x) + "</li>"; }).join("") + "</ul>";
    }
    box.innerHTML = html;
  }

  function renderPlan() {
    var box = $("#planOut");
    var T = t();
    var lines = C.planInvite(state.planPlace, state.planDay, state.lang);
    if (!lines.length) {
      box.innerHTML = '<div class="empty">' + C.escapeHtml(T.planEmpty) + "</div>";
      return;
    }
    box.innerHTML = lines.map(function (l) {
      return '<div class="planLine"><span>' + C.escapeHtml(l) + '</span><button type="button" class="btn btn--small" data-copy="' + C.escapeHtml(l) + '">' + C.escapeHtml(T.copy) + "</button></div>";
    }).join("");
  }

  /* ---------- print sheet ---------- */

  function renderSheet() {
    var T = t();
    var d = new Date();
    var iso = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
    var meta = T.sheetMeta(iso);

    $("#sheetMeta").textContent = meta;
    $("#sheetBio").textContent = state.bio.trim() || C.buildBio(state.answers, state.lang).drafts.map(function (x) { return x.text; })[0] || T.sheetNoBio;

    var b = C.buildBio(state.answers, state.lang);
    var sp = $("#sheetPrompts");
    if (!b.prompts.length) {
      sp.innerHTML = '<p class="foot">' + C.escapeHtml(T.sheetNoPrompts) + "</p>";
    } else {
      sp.innerHTML = b.prompts.slice(0, 3).map(function (p) {
        return '<div class="op"><b>' + C.escapeHtml(p.question) + "</b> — " + C.escapeHtml(p.answer) + "</div>";
      }).join("");
    }

    var pp = C.photoPlan(state.photoChecks, state.lang);
    var sph = $("#sheetPhotos");
    if (!pp.gaps.length) {
      sph.innerHTML = "<li>" + C.escapeHtml(T.sheetNoPhotos) + "</li>";
    } else {
      sph.innerHTML = pp.gaps.slice(0, 8).map(function (g) { return "<li>" + C.escapeHtml(g.text) + "</li>"; }).join("");
    }

    var openers = C.openers(state.opDetail, state.opTone, state.lang);
    var so = $("#sheetOpeners");
    if (!openers.length) {
      so.innerHTML = '<p class="foot">' + C.escapeHtml(T.sheetNoOpeners) + "</p>";
    } else {
      so.innerHTML = openers.map(function (o) { return '<div class="op">' + C.escapeHtml(o.text) + "</div>"; }).join("");
    }
    $("#sheetFoot").textContent = T.sheetFoot;
  }

  /* ---------- events ---------- */

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    ta.remove();
  }

  function flash(btn) {
    var T = t();
    var old = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", old);
    btn.textContent = T.copied;
    setTimeout(function () { btn.textContent = btn.getAttribute("data-label") || old; }, 1200);
  }

  function syncInputsFromState() {
    $("#bioInput").value = state.bio;
    C.PROMPTS.forEach(function (p) {
      var el = $("#q-" + p.id);
      if (el) el.value = state.answers[p.id] || "";
    });
    $("#opDetail").value = state.opDetail;
    $("#opTone").value = state.opTone;
    $("#opCheck").value = state.opCheck;
    $("#planPlace").value = state.planPlace;
    $("#planDay").value = state.planDay;
  }

  function renderAll() {
    renderAudit();
    renderDrafts();
    renderPhotoChecks();
    renderOpeners();
    renderCheck();
    renderPlan();
  }

  function bind() {
    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); save(); });
    });

    var bio = $("#bioInput");
    bio.addEventListener("input", function () {
      state.bio = bio.value;
      save();
      renderAudit();
    });
    $$("#bioExamples .chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var id = chip.getAttribute("data-example");
        var ex = C.exampleBios(state.lang).filter(function (x) { return x.id === id; })[0];
        if (!ex) return;
        state.bio = ex.text;
        bio.value = ex.text;
        save();
        renderAudit();
      });
    });
    $("#auditClear").addEventListener("click", function () {
      state.bio = "";
      bio.value = "";
      save();
      renderAudit();
    });

    $$("[data-answer]").forEach(function (inp) {
      inp.addEventListener("input", function () {
        state.answers[inp.getAttribute("data-answer")] = inp.value;
        save();
        renderDrafts();
      });
    });
    $("#buildExample").addEventListener("click", function () {
      var ex = C.exampleAnswers(state.lang);
      C.PROMPTS.forEach(function (p) { state.answers[p.id] = ex[p.id] || ""; });
      syncInputsFromState();
      save();
      renderDrafts();
    });
    $("#buildClear").addEventListener("click", function () {
      C.PROMPTS.forEach(function (p) { state.answers[p.id] = ""; });
      syncInputsFromState();
      save();
      renderDrafts();
    });

    $("#photoChecks").addEventListener("change", function (e) {
      var id = e.target && e.target.getAttribute("data-photo");
      if (!id) return;
      if (e.target.checked) state.photoChecks[id] = true; else delete state.photoChecks[id];
      save();
      renderPhotoVerdict();
    });

    var opDetail = $("#opDetail");
    opDetail.addEventListener("input", function () {
      state.opDetail = opDetail.value;
      save();
      renderOpeners();
    });
    $("#opTone").addEventListener("change", function () {
      state.opTone = $("#opTone").value;
      save();
      renderOpeners();
    });
    var opCheck = $("#opCheck");
    opCheck.addEventListener("input", function () {
      state.opCheck = opCheck.value;
      save();
      renderCheck();
    });
    var planPlace = $("#planPlace"), planDay = $("#planDay");
    planPlace.addEventListener("input", function () { state.planPlace = planPlace.value; save(); renderPlan(); });
    planDay.addEventListener("input", function () { state.planDay = planDay.value; save(); renderPlan(); });

    document.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest("[data-copy]") : null;
      if (btn) {
        copyText(btn.getAttribute("data-copy"));
        flash(btn);
        return;
      }
      var aud = e.target.closest ? e.target.closest("[data-audit]") : null;
      if (aud) {
        var id = aud.getAttribute("data-audit");
        var node = document.querySelector('[data-draft-text="' + id + '"]');
        if (node) {
          state.bio = node.textContent;
          $("#bioInput").value = state.bio;
          save();
          renderAudit();
          var target = $("#audit");
          if (target && target.scrollIntoView) target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
      var pr = e.target.closest ? e.target.closest(".js-print") : null;
      if (pr) {
        renderSheet();
        window.print();
      }
    });
  }

  function init() {
    load();
    syncInputsFromState();
    bind();
    applyLang(state.lang);
    if ("serviceWorker" in navigator) {
      try { navigator.serviceWorker.register("./sw.js"); } catch (e) { /* offline copy is optional */ }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
