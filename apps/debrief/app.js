/* ------------------------------------------------------------------
   Debrief: page controller. Reads and writes localStorage only; no
   network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.DebriefCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "debrief.v1";
  var STORE_KEYS = ["lang", "exam", "taken", "next", "score", "total", "entries", "prep", "change", "log", "isExample", "exampleId"];

  var state = {
    lang: "en", exam: "", taken: "", next: "", score: "", total: "",
    entries: [], prep: "", change: "", log: [], isExample: false, exampleId: null
  };

  var TITLES = {
    en: "Debrief: where the marks went, and how to win them back before the next exam",
    ko: "Debrief: 잃은 점수가 어디로 갔는지, 다음 시험 전에 어떻게 되찾는지"
  };

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function fmt(n) { return C.fmtNum(n); }

  function longDate(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso + "T00:00:00Z");
      return new Intl.DateTimeFormat(state.lang === "ko" ? "ko-KR" : "en-GB",
        { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
    } catch (e) { return iso; }
  }

  function shortDate(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso + "T00:00:00Z");
      return new Intl.DateTimeFormat(state.lang === "ko" ? "ko-KR" : "en-GB",
        { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
    } catch (e) { return iso; }
  }

  function uid() {
    return "p" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  }

  function causeName(id) {
    var c = C.causeById(id);
    return c ? c[state.lang] : "";
  }

  /* ---------- storage ---------- */

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return false;
      var o = JSON.parse(raw);
      state.lang = o.lang === "ko" ? "ko" : "en";
      ["exam", "taken", "next", "score", "total", "prep", "change"].forEach(function (k) {
        if (o[k] !== null && o[k] !== undefined) state[k] = String(o[k]);
      });
      if (Array.isArray(o.entries)) {
        state.entries = o.entries.filter(function (e) { return e && typeof e === "object"; }).map(function (e) {
          return {
            topic: e.topic === null || e.topic === undefined ? "" : String(e.topic),
            marks: e.marks === null || e.marks === undefined ? "" : String(e.marks),
            cause: C.causeById(e.cause) ? e.cause : "careless"
          };
        });
      }
      if (Array.isArray(o.log)) {
        state.log = o.log.filter(function (x) { return x && typeof x === "object"; }).slice(0, 20).map(function (x) {
          return {
            id: String(x.id || uid()), savedAt: String(x.savedAt || ""), lang: x.lang === "ko" ? "ko" : "en",
            exam: String(x.exam || ""), taken: String(x.taken || ""), next: String(x.next || ""),
            score: x.score === null || x.score === undefined ? null : Number(x.score),
            total: x.total === null || x.total === undefined ? null : Number(x.total),
            lost: Number(x.lost) || 0, recoverable: Number(x.recoverable) || 0,
            topCause: C.causeById(x.topCause) ? x.topCause : null,
            entries: Array.isArray(x.entries) ? x.entries.slice(0, 40).map(function (e) {
              return { topic: String(e.topic || ""), marks: e.marks === null || e.marks === undefined ? "" : String(e.marks), cause: C.causeById(e.cause) ? e.cause : "careless" };
            }) : [],
            prep: String(x.prep || ""), change: String(x.change || "")
          };
        });
      }
      state.isExample = !!o.isExample;
      state.exampleId = o.exampleId ? String(o.exampleId) : null;
      return true;
    } catch (e) {
      return false;
    }
  }

  function save() {
    try {
      var out = {};
      STORE_KEYS.forEach(function (k) { out[k] = state[k]; });
      localStorage.setItem(KEY, JSON.stringify(out));
    } catch (e) { /* private mode: the desk still works for the session */ }
  }

  /* ---------- examples ---------- */

  function applyExampleToState(ex) {
    var inp = ex.input;
    state.exam = inp.exam;
    state.taken = inp.taken;
    state.next = inp.next;
    state.score = String(inp.score);
    state.total = String(inp.total);
    state.entries = inp.entries.map(function (e) {
      return { topic: e.topic, marks: String(e.marks), cause: e.cause };
    });
    state.prep = "";
    state.change = "";
    state.isExample = true;
    state.exampleId = ex.id;
  }

  function loadExample(i) {
    var ex = C.examples(state.lang, C.todayISO())[i];
    if (!ex) return;
    applyExampleToState(ex);
    syncInputs();
    renderRows();
    renderExamples();
    renderDynamic();
    save();
  }

  function renderExamples() {
    var box = $("#examples");
    if (!box) return;
    $$(".chip", box).forEach(function (c) { c.remove(); });
    C.examples(state.lang, C.todayISO()).forEach(function (ex, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = ex.name;
      b.setAttribute("aria-pressed", state.isExample && state.exampleId === ex.id ? "true" : "false");
      b.addEventListener("click", function () { loadExample(i); });
      box.appendChild(b);
    });
  }

  /* ---------- form sync ---------- */

  function syncInputs() {
    [["exam", "exam"], ["taken", "taken"], ["next", "next"], ["score", "score"], ["total", "total"], ["prep", "prep"], ["change", "change"]].forEach(function (p) {
      var el = $("#" + p[0]);
      if (el) el.value = state[p[1]] == null ? "" : state[p[1]];
    });
  }

  function renderRows() {
    var box = $("#rows");
    if (!box) return;
    var lang = state.lang;
    var causes = C.CAUSES.map(function (c) {
      return '<option value="' + c.id + '">' + esc(c[lang]) + "</option>";
    }).join("");
    box.innerHTML = state.entries.map(function (r, i) {
      var opts = C.CAUSES.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === r.cause ? " selected" : "") + ">" + esc(c[lang]) + "</option>";
      }).join("");
      return '<div class="rowEdit" data-i="' + i + '">' +
        '<input type="text" class="rowTopic" maxlength="60" spellcheck="false" value="' + esc(r.topic) + '" placeholder="' + esc(L("Topic, e.g. Algebra", "주제, 예: 대수")) + '" aria-label="' + esc(L("Topic", "주제")) + '" />' +
        '<input type="number" class="rowMarks" min="0" step="0.5" inputmode="decimal" value="' + esc(r.marks) + '" placeholder="4" aria-label="' + esc(L("Marks lost", "잃은 점수")) + '" />' +
        '<select class="rowCause" aria-label="' + esc(L("Why it slipped", "왜 놓쳤나")) + '">' + opts + "</select>" +
        '<button type="button" class="rowDel" data-del="' + i + '" aria-label="' + esc(L("Remove row", "줄 삭제")) + '">×</button>' +
        "</div>";
    }).join("");
    var empty = $("#rowsEmpty");
    if (empty) empty.hidden = state.entries.length > 0;
  }

  function buildInput() {
    var entries = state.entries.map(function (r) {
      return { topic: r.topic, marks: r.marks, cause: r.cause };
    });
    return {
      lang: state.lang, today: C.todayISO(), exam: state.exam, taken: state.taken, next: state.next,
      score: state.score === "" ? null : state.score,
      total: state.total === "" ? null : state.total,
      entries: entries
    };
  }

  function current() { return C.assess(buildInput()); }

  function touched() {
    state.isExample = false;
    state.exampleId = null;
    save();
    renderDynamic();
  }

  /* ---------- verdict ---------- */

  function renderVerdict(res) {
    var v = $("#verdict");
    var sum = $("#rowSum");
    if (sum) {
      sum.textContent = res.ok
        ? L(res.entries.length + (res.entries.length === 1 ? " row · " : " rows · ") + fmt(res.lost) + " marks lost", res.entries.length + "줄 · " + fmt(res.lost) + "점")
        : "";
    }
    if (!v) return;
    if (!res.ok) {
      v.innerHTML = '<div class="verdict__empty">' + esc(L(
        "Enter the score and the marks you lost. The leak map and the plan appear here.",
        "점수와 잃은 점수를 넣으세요. 새는 곳 지도와 계획이 여기 나타납니다."
      )) + "</div>";
      return;
    }
    var exam = res.exam || L("This paper", "이 시험지");
    var c = res.topCause ? C.causeById(res.topCause.id) : null;
    var html = "";
    html += '<div class="verdict__top"><span class="verdict__name">' + esc(exam) + "</span>";
    if (state.isExample) html += '<span class="tier">' + L("Example", "예시") + "</span>";
    else if (res.scorePct !== null) {
      var tier = res.scorePct >= 80 ? "high" : res.scorePct >= 60 ? "mid" : "low";
      html += '<span class="tier" data-tier="' + tier + '">' + fmt(res.scorePct) + "%</span>";
    }
    html += "</div>";

    html += '<p class="verdict__label" style="margin-top:8px">' + L("Still recoverable", "아직 건질 수 있는 점수") + "</p>";
    html += '<div class="verdict__amount">+' + fmt(res.recoverable) + "<small>" + L("marks", "점") + "</small></div>";


    var sub = "";
    if (res.score !== null && res.totalUse !== null) {
      sub = L("Score ", "현재 ") + esc(fmt(res.score)) + " / " + esc(fmt(res.totalUse)) + " (" + fmt(res.scorePct) + "%)";
      if (res.projected) {
        sub += state.lang === "ko"
          ? " · 다 챙기면 " + esc(fmt(res.projected.score)) + "점 (" + fmt(res.projected.pct) + "%)"
          : " · projected " + esc(fmt(res.projected.score)) + " (" + fmt(res.projected.pct) + "%)";
      }
      sub += L(" if the recoverable marks come back.", "");
    } else {
      sub = L("Marks lost: ", "잃은 점수: ") + esc(fmt(res.lost));
      if (res.score !== null) sub += " · " + L("score ", "현재 점수 ") + esc(fmt(res.score));
    }
    html += '<p class="verdict__sub">' + sub + "</p>";

    if (res.overBy) {
      html += '<div class="note note--warn"><b>' + L("Check the numbers. ", "숫자를 확인하세요. ") + "</b>" +
        esc(L("Score plus marks lost is " + fmt(res.overBy) + " more than the total marks.",
          "받은 점수와 잃은 점수의 합이 만점보다 " + fmt(res.overBy) + "점 큽니다.")) + "</div>";
    }

    if (c) {
      html += '<div class="verdict__label">' + L("Biggest leak", "가장 큰 새는 곳") + "</div>";
      html += '<p class="verdict__say"><b>' + esc(c[state.lang]) + " · " + fmt(res.topCause.marks) + L(" marks", "점") + " (" +
        Math.round(res.topCause.share * 100) + "%)</b>. " + esc(c.look[state.lang]) + "</p>";
      html += '<div class="causeBars">' + res.byCause.map(function (x) {
        var cc = C.causeById(x.id);
        return '<div class="causeBar' + (x.id === res.topCause.id ? " on" : "") + '">' +
          "<span>" + esc(cc[state.lang]) + "</span>" +
          '<span class="bar"><i style="width:' + Math.max(3, Math.round(x.share * 100)) + '%"></i></span>' +
          "<b>" + fmt(x.marks) + "</b></div>";
      }).join("") + "</div>";
    }

    if (res.topTopics.length) {
      html += '<div class="verdict__label">' + L("Topics to work on", "다음에 할 주제") + '</div><ol class="topList">';
      res.topTopics.forEach(function (t) {
        var tc = t.topCause ? C.causeById(t.topCause) : null;
        html += '<li><span class="topic">' + esc(t.topic) +
          (tc ? "<small>" + esc(tc[state.lang]) + " · " + t.count + " " + L("rows", "줄") + "</small>" : "") +
          '</span><span class="marks">' + C.fmtNum(t.marks) + "</span></li>";
      });
      html += "</ol>";
    }

    if (c) {
      html += '<div class="note"><b>' + esc(L("Start today: ", "오늘 시작: ")) + esc(c.drill[state.lang]) + ".</b> " +
        esc(c.how[state.lang]) + "</div>";
    }

    html += '<div class="actions">' +
      '<button type="button" class="btn btn--small" id="saveBtn">' + L("Save to the debrief log", "디브리핑 장부에 저장") + "</button>" +
      '<button type="button" class="btn btn--small js-print">' + L("Print one-page sheet", "한 장 시트 인쇄") + "</button>" +
      "</div>";
    v.innerHTML = html;
  }

  /* ---------- plan, retries, causes, playbook ---------- */

  function renderPlan(res) {
    var meta = $("#planMeta"), out = $("#planOut"), retry = $("#retryOut");
    if (!meta || !out || !retry) return;
    if (!res.ok) {
      meta.textContent = "";
      out.innerHTML = '<p class="rowsEmpty" style="grid-column:1/-1">' +
        esc(L("Fill in the desk above and the plan appears here.", "위 데스크를 채우면 계획이 여기 나타납니다.")) + "</p>";
      retry.innerHTML = "";
      return;
    }
    var p = C.buildPlan(res, state.lang);
    var m;
    if (res.daysLeft !== null && res.daysLeft > 0) {
      m = L("Planning against " + res.daysLeft + " days, to " + longDate(res.next), "다음 시험 " + longDate(res.next) + "까지 " + res.daysLeft + "일 기준");
    } else if (res.daysLeft !== null) {
      m = L("The next exam date is today or past", "다음 시험 날짜가 오늘이거나 지났습니다");
    } else {
      m = L("No next exam date: planning the next four weeks", "다음 시험 날짜 없음: 오늘부터 4주 계획");
    }
    if (p.note) m += " · " + p.note;
    meta.textContent = m;
    out.innerHTML = p.blocks.map(function (b) {
      return '<article class="planBlock"><p class="planBlock__label">' + esc(b.label) + "</p><h3>" + esc(b.title) + "</h3><ul>" +
        b.items.map(function (it) { return "<li>" + esc(it) + "</li>"; }).join("") + "</ul></article>";
    }).join("");
    retry.innerHTML = res.retries.map(function (r) {
      return '<span class="retryChip"><b>+' + r.days + L("d", "일") + "</b>" + esc(shortDate(r.date)) + "</span>";
    }).join("");
  }

  function renderStatic(res) {
    var grid = $("#causeGrid");
    if (grid) {
      var hk = res.horizon || "21";
      grid.innerHTML = C.CAUSES.map(function (c) {
        var on = res.ok && res.topCause && res.topCause.id === c.id;
        var w = Math.round(c.w[hk] * 100);
        return '<article class="excuse">' +
          '<div class="excuse__top"><h3>' + esc(c[state.lang]) + "</h3>" +
          (on ? '<span class="exTag on">' + L("Your biggest leak", "내 가장 큰 새는 곳") + "</span>" : '<span class="exTag">' + esc(c.speed[state.lang]) + "</span>") + "</div>" +
          '<p>' + esc(c.look[state.lang]) + "</p>" +
          '<span class="drill"><b>' + esc(c.drill[state.lang]) + ".</b> " + esc(c.how[state.lang]) + "</span>" +
          '<span class="speed">' + L("about " + w + "% of these marks recoverable in the time left", "남은 기간에 이 점수의 약 " + w + "%가 건질 수 있는 몫") + "</span>" +
          "</article>";
      }).join("");
    }
    var pg = $("#playGrid");
    if (pg) {
      pg.innerHTML = C.playbook(state.lang).map(function (p) {
        var on = res.ok && res.topCause && res.topCause.id === p.id;
        return '<article class="play' + (on ? " on" : "") + '"><div class="play__top"><h3>' + esc(p.name) + '</h3><span class="on-tag">' +
          L("matches your leak", "내 새는 곳과 일치") + "</span></div><p>" + esc(p.rule) + "</p></article>";
      }).join("");
    }
  }

  /* ---------- log ---------- */

  function renderLog() {
    var ul = $("#logList"), empty = $("#logEmpty");
    if (!ul) return;
    ul.innerHTML = state.log.map(function (x) {
      var meta = [];
      if (x.taken) meta.push(longDate(x.taken));
      meta.push(L("lost ", "잃음 ") + fmt(x.lost));
      if (x.topCause) meta.push(causeName(x.topCause));
      var score = (x.score !== null && x.total !== null)
        ? esc(fmt(x.score)) + " / " + esc(fmt(x.total))
        : "+" + fmt(x.recoverable);
      return '<li class="logRow"><span class="who">' + esc(x.exam || L("Untitled paper", "제목 없는 시험지")) +
        "<span>" + esc(meta.join(" · ")) + '</span></span><span class="score">' + score + "</span>" +
        '<button type="button" class="btn btn--small" data-open="' + esc(x.id) + '">' + L("Open", "열기") + "</button>" +
        '<button type="button" class="logDel" data-del="' + esc(x.id) + '" aria-label="' + esc(L("Delete", "삭제")) + '">×</button></li>';
    }).join("");
    if (empty) empty.hidden = state.log.length > 0;
  }

  function saveDebrief() {
    var res = current();
    if (!res.ok) return;
    var item = {
      id: uid(), savedAt: C.todayISO(), lang: state.lang,
      exam: res.exam, taken: res.taken || "", next: res.next || "",
      score: res.score, total: res.total, lost: res.lost, recoverable: res.recoverable,
      topCause: res.topCause ? res.topCause.id : null,
      entries: state.entries.map(function (r) {
        return { topic: String(r.topic || ""), marks: String(r.marks === null || r.marks === undefined ? "" : r.marks), cause: r.cause };
      }),
      prep: state.prep, change: state.change
    };
    state.log = [item].concat(state.log.filter(function (x) {
      return !(x.exam === item.exam && x.taken === item.taken && x.score === item.score && x.lost === item.lost);
    })).slice(0, 20);
    save();
    renderLog();
    var b = $("#saveBtn");
    if (b) { b.textContent = L("Saved to the log", "장부에 저장됨"); b.disabled = true; }
  }

  function openLog(id) {
    var item = null;
    state.log.forEach(function (x) { if (x.id === id) item = x; });
    if (!item) return;
    state.exam = item.exam; state.taken = item.taken; state.next = item.next;
    state.score = item.score === null ? "" : String(item.score);
    state.total = item.total === null ? "" : String(item.total);
    state.entries = (item.entries || []).map(function (e) { return { topic: e.topic, marks: e.marks, cause: e.cause }; });
    state.prep = item.prep || ""; state.change = item.change || "";
    state.isExample = false; state.exampleId = null;
    syncInputs(); renderRows(); renderExamples(); renderDynamic(); save();
    var desk = $("#desk");
    if (desk) desk.scrollIntoView();
  }

  /* ---------- print sheet ---------- */

  function renderSheet(res) {
    var lang = state.lang;
    var set = function (id, text) { var el = $("#" + id); if (el) el.textContent = text; };
    set("sheetTitle", L("Debrief: the one-page sheet", "Debrief: 한 장 시트"));
    set("sheetCausesHead", L("Where the marks went", "점수가 어디로 갔는지"));
    set("sheetTopicsHead", L("Topics to work on", "다음에 할 주제"));
    set("sheetPlanHead", L("The plan", "계획"));
    set("sheetRetryHead", L("Retry dates", "재시도 날짜"));
    set("sheetChangeHead", L("One change for the next paper", "다음 시험에서 바꿀 것 한 가지"));
    var lead = $("#sheetLead"), causes = $("#sheetCauses"), topics = $("#sheetTopics"),
      plan = $("#sheetPlan"), retry = $("#sheetRetry"), change = $("#sheetChange"),
      foot = $("#sheetFoot"), warn = $("#sheetWarn"), meta = $("#sheetMeta");
    if (!lead) return;
    if (!res.ok) {
      meta.textContent = L("Printed ", "인쇄 ") + longDate(C.todayISO());
      lead.innerHTML = "";
      causes.innerHTML = ""; topics.innerHTML = ""; plan.innerHTML = "";
      retry.textContent = ""; change.textContent = ""; warn.textContent = "";
      foot.textContent = L("Fill in the desk first.", "먼저 데스크를 채우세요.") + " · kmisuk9999-stack.github.io/kKk/apps/debrief/";
      return;
    }
    var metaBits = [L("Printed ", "인쇄 ") + longDate(C.todayISO())];
    if (res.exam) metaBits.push(res.exam);
    if (res.taken) metaBits.push(L("Paper: ", "시험일: ") + longDate(res.taken));
    if (res.next) metaBits.push(L("Next exam: ", "다음 시험: ") + longDate(res.next));
    meta.textContent = metaBits.join(" · ");

    var c = res.topCause ? C.causeById(res.topCause.id) : null;
    lead.innerHTML =
      "<div><b>+" + fmt(res.recoverable) + "</b><span>" + L("marks recoverable", "건질 수 있는 점수") + "</span></div>" +
      "<div><b>" + (res.score !== null && res.totalUse !== null ? esc(fmt(res.score)) + " / " + esc(fmt(res.totalUse)) : "−") + "</b><span>" +
        (res.scorePct !== null ? L("score (" + fmt(res.scorePct) + "%)", "점수 (" + fmt(res.scorePct) + "%)") : L("score", "점수")) + "</span></div>" +
      "<div><b>" + (c ? esc(c[lang]) : "−") + "</b><span>" + L("biggest leak", "가장 큰 새는 곳") + " · " + fmt(res.lost) + L(" lost", "점 잃음") + "</span></div>";

    causes.innerHTML = '<thead><tr><th>' + L("Cause", "원인") + '</th><th style="text-align:right">' + L("Marks", "점수") + "</th></tr></thead><tbody>" +
      res.byCause.map(function (x) {
        return "<tr><td>" + esc(causeName(x.id)) + '</td><td class="num">' + fmt(x.marks) + " (" + Math.round(x.share * 100) + "%)</td></tr>";
      }).join("") + "</tbody>";

    var tlist = res.byTopic.slice(0, 6);
    topics.innerHTML = '<thead><tr><th>' + L("Topic", "주제") + '</th><th style="text-align:right">' + L("Marks", "점수") + "</th></tr></thead><tbody>" +
      tlist.map(function (t) {
        return "<tr><td>" + esc(t.topic) + '</td><td class="num">' + fmt(t.marks) + " · " + esc(causeName(t.topCause) || "") + "</td></tr>";
      }).join("") + "</tbody>";

    var p = C.buildPlan(res, lang);
    plan.innerHTML = p.blocks.map(function (b) {
      return "<b>" + esc(b.label) + " · " + esc(b.title) + "</b><p>" + esc(b.items.join(" / ")) + "</p>";
    }).join("");

    retry.textContent = res.retries.map(function (r) {
      return L("Day " + r.days + " (" + shortDate(r.date) + ")", r.days + "일차 (" + shortDate(r.date) + ")");
    }).join("  ·  ");

    change.textContent = state.change ? state.change : "";
    warn.textContent = res.overBy ? L("Check: score plus marks lost is " + fmt(res.overBy) + " more than the total marks.",
      "확인: 받은 점수와 잃은 점수의 합이 만점보다 " + fmt(res.overBy) + "점 큽니다.") : "";
    foot.textContent = L("Debrief is a study-planning desk: the recoverable figure is a planning estimate, not a prediction. Nothing was uploaded.",
      "Debrief는 학습 계획 데스크입니다. 건질 수 있는 점수는 계획용 가늠값이며 점수 예측이 아닙니다. 아무것도 업로드하지 않았습니다.") +
      " · kmisuk9999-stack.github.io/kKk/apps/debrief/";
  }

  function renderDynamic() {
    var res = current();
    renderVerdict(res);
    renderPlan(res);
    renderStatic(res);
    renderSheet(res);
  }

  /* ---------- language ---------- */

  function applyLang(next) {
    state.lang = next === "ko" ? "ko" : "en";
    document.documentElement.lang = state.lang;
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute("data-" + state.lang);
      if (v !== null) el.textContent = v;
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
    document.title = TITLES[state.lang];
    if (state.isExample && state.exampleId) {
      var ex = C.examples(state.lang, C.todayISO()).filter(function (e) { return e.id === state.exampleId; })[0];
      if (ex) applyExampleToState(ex);
    }
    syncInputs();
    renderRows();
    renderExamples();
    renderLog();
    renderDynamic();
  }

  /* ---------- downloads and helpers ---------- */

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 600);
    } catch (e) { /* download blocked: the printed sheet still works */ }
  }

  function bind() {
    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); save(); });
    });

    [["exam", "exam"], ["taken", "taken"], ["next", "next"], ["score", "score"], ["total", "total"], ["prep", "prep"], ["change", "change"]].forEach(function (p) {
      var el = $("#" + p[0]);
      if (!el) return;
      var handler = function () { state[p[1]] = el.value; touched(); };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });

    var rows = $("#rows");
    if (rows) {
      rows.addEventListener("input", function (e) {
        var t = e.target;
        var row = t.closest ? t.closest(".rowEdit") : null;
        if (!row) return;
        var i = Number(row.getAttribute("data-i"));
        if (!state.entries[i]) return;
        if (t.classList.contains("rowTopic")) state.entries[i].topic = t.value;
        else if (t.classList.contains("rowMarks")) state.entries[i].marks = t.value;
        else return;
        touched();
      });
      rows.addEventListener("change", function (e) {
        var t = e.target;
        var row = t.closest ? t.closest(".rowEdit") : null;
        if (!row) return;
        var i = Number(row.getAttribute("data-i"));
        if (!state.entries[i]) return;
        if (t.classList.contains("rowCause")) { state.entries[i].cause = t.value; touched(); }
      });
      rows.addEventListener("click", function (e) {
        var btn = e.target.closest ? e.target.closest(".rowDel") : null;
        if (!btn) return;
        var i = Number(btn.getAttribute("data-del"));
        state.entries.splice(i, 1);
        state.isExample = false; state.exampleId = null;
        renderRows(); save(); renderDynamic(); renderExamples();
      });
    }

    var add = $("#addRow");
    if (add) add.addEventListener("click", function () {
      var lastCause = state.entries.length ? state.entries[state.entries.length - 1].cause : "careless";
      state.entries.push({ topic: "", marks: "", cause: lastCause });
      state.isExample = false; state.exampleId = null;
      renderRows(); save(); renderDynamic(); renderExamples();
      var inputs = $$("#rows .rowTopic");
      if (inputs.length) inputs[inputs.length - 1].focus();
    });

    var clear = $("#clearBtn");
    if (clear) clear.addEventListener("click", function () {
      state.exam = ""; state.taken = ""; state.next = ""; state.score = ""; state.total = "";
      state.entries = []; state.prep = ""; state.change = "";
      state.isExample = false; state.exampleId = null;
      syncInputs(); renderRows(); renderExamples(); renderDynamic(); save();
    });

    document.addEventListener("click", function (e) {
      var pr = e.target.closest ? e.target.closest(".js-print") : null;
      if (pr) {
        renderSheet(current());
        window.print();
        return;
      }
      var sv = e.target.closest ? e.target.closest("#saveBtn") : null;
      if (sv) { saveDebrief(); return; }
      var op = e.target.closest ? e.target.closest("[data-open]") : null;
      if (op) { openLog(op.getAttribute("data-open")); return; }
      var dl = e.target.closest ? e.target.closest("[data-del]") : null;
      if (dl && dl.closest("#logList")) {
        var id = dl.getAttribute("data-del");
        state.log = state.log.filter(function (x) { return x.id !== id; });
        save(); renderLog();
      }
    });

    var icsBtn = $("#icsBtn");
    if (icsBtn) icsBtn.addEventListener("click", function () {
      var res = current();
      if (!res.ok) return;
      download("debrief-retries.ics", C.ics(res, { lang: state.lang }), "text/calendar;charset=utf-8");
    });
    var csvBtn = $("#csvBtn");
    if (csvBtn) csvBtn.addEventListener("click", function () {
      var res = current();
      if (!res.ok) return;
      download("debrief-rows.csv", C.csv(res), "text/csv;charset=utf-8");
    });
  }

  function init() {
    if (!C) return;
    var had = load();
    if (!had) {
      var ex = C.examples(state.lang, C.todayISO())[0];
      if (ex) applyExampleToState(ex);
    }
    bind();
    applyLang(state.lang);
    if ("serviceWorker" in navigator) {
      try { navigator.serviceWorker.register("./sw.js"); } catch (e) { /* offline copy is optional */ }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
