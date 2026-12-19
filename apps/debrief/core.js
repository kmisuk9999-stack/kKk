/* ------------------------------------------------------------------
   Debrief: core engine (original, dependency-free, no network).

   A returned exam paper is a list of lost marks with two labels: the
   topic it came from and the reason it slipped away. Debrief sorts the
   lost marks by cause and by topic, estimates what is still recoverable
   before the next paper, builds a study plan for the days that remain,
   and sets the spaced retry dates for the questions that were missed.

   The recoverability weights are planning priors, not a prediction of a
   score. The engine is a rule desk on the facts the student enters: it
   does not read the paper, mark anything, or contact anyone. Nothing
   leaves the tab.

   Exported as `DebriefCore` in the browser and as a CommonJS module for
   the test runner in node.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DebriefCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- the seven causes ---------- */

  var CAUSES = [
    {
      id: "careless", order: 0, en: "Careless slip", ko: "실수",
      look: {
        en: "The method was right and the answer is wrong: a sign dropped, a number copied wrong, a unit missing, 7 read as 1.",
        ko: "방법은 맞았는데 답만 틀림: 부호를 빼먹음, 숫자를 잘못 옮겨 적음, 단위 누락, 7을 1로 읽음."
      },
      drill: { en: "The last-line routine", ko: "마지막 줄 점검" },
      how: {
        en: "On every question, spend the final 15 seconds re-reading the last line and the units, and redoing the one calculation the answer depends on.",
        ko: "모든 문제에서 마지막 15초 동안 마지막 줄과 단위를 다시 읽고, 답을 가르는 계산 한 번을 다시 합니다."
      },
      speed: { en: "moves in days", ko: "며칠 안에 움직임" },
      play: {
        en: "Reserve the last 5 minutes for slips: re-check the questions you were sure of, not only the ones you marked.",
        ko: "마지막 5분은 실수 점검에 씁니다. 표시한 문제만이 아니라 확실하다고 느낀 문제도 다시 봅니다."
      },
      w: { "7": 0.70, "21": 0.85, "35": 0.90 }
    },
    {
      id: "misread", order: 1, en: "Misread the question", ko: "문제를 잘못 읽음",
      look: {
        en: "The working answers a different question: the command word (explain, evaluate, find), a condition, or the word not was missed.",
        ko: "무엇을 묻는지 놓침: 서술어(설명하라, 평가하라, 구하라), 조건, 또는 '아닌 것'을 놓침."
      },
      drill: { en: "Underline and restate", ko: "밑줄 긋고 다시 쓰기" },
      how: {
        en: "Underline the command word and every condition, then write the question in one short sentence in the margin before you start.",
        ko: "서술어와 조건에 밑줄을 긋고, 문제를 한 문장으로 바꿔 여백에 먼저 적습니다."
      },
      speed: { en: "moves in days", ko: "며칠 안에 움직임" },
      play: {
        en: "Read the last line first, then the stem. Underline the command word before you look at the data.",
        ko: "마지막 줄을 먼저 읽고, 그다음 지문을 읽습니다. 자료를 보기 전에 서술어에 밑줄을 긋습니다."
      },
      w: { "7": 0.70, "21": 0.85, "35": 0.90 }
    },
    {
      id: "method", order: 2, en: "Wrong method", ko: "방법을 잘못 고름",
      look: {
        en: "You knew the topic but chose the wrong route, formula or case. Part marks may have come, but the answer did not.",
        ko: "주제는 알았지만 공식·접근·경우를 잘못 골랐음. 부분 점수는 받았어도 답은 틀림."
      },
      drill: { en: "Two routes, one answer", ko: "두 가지 풀이, 한 답" },
      how: {
        en: "For each missed question, write the route you took and the route the mark scheme used side by side, then redo the question from a blank page.",
        ko: "놓친 문제마다 내가 간 길과 채점 기준이 간 길을 나란히 적고, 빈 종이에서 문제를 다시 풉니다."
      },
      speed: { en: "moves in weeks", ko: "몇 주에 걸쳐 움직임" },
      play: {
        en: "Write the first method line within 30 seconds, even if you cannot finish. Method marks are often half the paper.",
        ko: "30초 안에 첫 풀이 줄을 적습니다. 끝까지 못 풀어도 방법 점수가 논문의 절반인 경우가 많습니다."
      },
      w: { "7": 0.35, "21": 0.60, "35": 0.75 }
    },
    {
      id: "memory", order: 3, en: "Forgot a fact or formula", ko: "공식·사실을 잊음",
      look: {
        en: "The question asked for a fact, formula, definition or date you had seen but could not bring back under pressure.",
        ko: "본 적은 있는데 시험장에서 떠오르지 않은 사실·공식·정의·연도."
      },
      drill: { en: "Blank-page recall", ko: "백지 인출" },
      how: {
        en: "Close the book and write every formula or fact in the topic from memory, then check against the page and retry only what you missed.",
        ko: "책을 덮고 그 단원의 공식·사실을 기억나는 대로 다 적은 뒤, 책과 대조해 빠뜨린 것만 다시 인출합니다."
      },
      speed: { en: "moves in weeks", ko: "몇 주에 걸쳐 움직임" },
      play: {
        en: "In the first two minutes, write your formulas and key facts in the margin before you read question one.",
        ko: "시작 후 2분 동안 공식과 핵심 사실을 여백에 먼저 적습니다."
      },
      w: { "7": 0.45, "21": 0.60, "35": 0.75 }
    },
    {
      id: "time", order: 4, en: "Ran out of time", ko: "시간이 모자람",
      look: {
        en: "You ran out of time, rushed the last questions, or gave a long question the same time as a short one.",
        ko: "시간이 모자라 마지막 문제를 급하게 풀었거나, 배점이 큰 문제와 작은 문제에 같은 시간을 썼음."
      },
      drill: { en: "Time per mark", ko: "배점당 시간" },
      how: {
        en: "Work out your minutes per mark (total minutes divided by total marks, times 1.1) and practise stopping any question at 1.5 times its share.",
        ko: "배점당 시간(시험 시간 나누기 총점, 곱하기 1.1)을 구하고, 배점 몫의 1.5배가 지나면 그 문제를 멈추는 연습을 합니다."
      },
      speed: { en: "moves in weeks", ko: "몇 주에 걸쳐 움직임" },
      play: {
        en: "Write the time each question deserves from its marks on the paper before you start, and park anything past 1.5 times that.",
        ko: "시작 전에 배점으로 문제마다 걸릴 시간을 적고, 1.5배를 넘긴 문제는 표시하고 넘어갑니다."
      },
      w: { "7": 0.35, "21": 0.50, "35": 0.65 }
    },
    {
      id: "concept", order: 5, en: "Concept not understood", ko: "개념을 이해하지 못함",
      look: {
        en: "You could not start the question: the idea behind it was never really understood, not merely forgotten.",
        ko: "손을 못 댄 문제: 잊은 것이 아니라 그 아이디어를 제대로 이해하지 못했음."
      },
      drill: { en: "Explain it in five lines", ko: "다섯 줄로 설명하기" },
      how: {
        en: "Write the concept in five lines as if teaching someone who has not seen it, then prove it on two fresh questions without notes.",
        ko: "처음 보는 사람에게 설명하듯 개념을 다섯 줄로 쓰고, 노트 없이 새 문제 두 개로 증명합니다."
      },
      speed: { en: "weeks to a term", ko: "몇 주에서 한 학기" },
      play: {
        en: "Name the unit the question comes from and the one rule it is testing before you write anything.",
        ko: "답을 쓰기 전에 이 문제가 어느 단원에서 왔는지, 어떤 규칙 하나를 묻는지 먼저 적습니다."
      },
      w: { "7": 0.15, "21": 0.40, "35": 0.60 }
    },
    {
      id: "blank", order: 6, en: "Left blank", ko: "손대지 않음",
      look: {
        en: "The question was left empty, even though a first line or a definition would have earned something.",
        ko: "비워 둔 문제: 첫 줄이나 정의라도 쓰면 점수가 들어갔을 문제."
      },
      drill: { en: "The first-line rule", ko: "첫 줄 규칙" },
      how: {
        en: "Never leave a question blank. Start every one with the definition, the formula or the first step, and use the remaining time to extend from there.",
        ko: "절대 비워 두지 않습니다. 모든 문제를 정의·공식·첫 단계로 시작하고, 남는 시간에 이어서 씁니다."
      },
      speed: { en: "moves in days", ko: "며칠 안에 움직임" },
      play: {
        en: "First pass: write one line on every question you can start. No blank on the paper when time ends.",
        ko: "첫 번째 훑기에서 시작할 수 있는 모든 문제에 한 줄을 씁니다. 시간이 끝날 때 빈칸을 남기지 않습니다."
      },
      w: { "7": 0.15, "21": 0.30, "35": 0.45 }
    }
  ];

  var CAUSE_BY_ID = {};
  CAUSES.forEach(function (c) { CAUSE_BY_ID[c.id] = c; });

  var RETRY_OFFSETS = [1, 3, 7, 16, 35];

  /* ---------- small date and number helpers ---------- */

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function isoToUTC(s) {
    if (typeof s !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt.getTime();
  }

  function utcToISO(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
  }

  function addDays(iso, n) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    return utcToISO(t + n * 86400000);
  }

  function daysBetween(a, b) {
    var ta = isoToUTC(a), tb = isoToUTC(b);
    if (ta === null || tb === null) return null;
    return Math.round((tb - ta) / 86400000);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function num(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "string") {
      v = v.replace(/,/g, ".").trim();
      if (v === "") return null;
    }
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function round1(x) { return Math.round(x * 10) / 10; }
  function round2(x) { return Math.round(x * 100) / 100; }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function roundHalf(x) { return Math.round(x * 2) / 2; }

  function fmtNum(n) {
    if (n === null || n === undefined) return "";
    var r = Math.round(n * 100) / 100;
    return String(r);
  }

  /* ---------- reference lookups ---------- */

  function causeById(id) { return CAUSE_BY_ID[id] || null; }

  function horizonKey(days) {
    if (days === null || days === undefined) return "35";
    if (days <= 7) return "7";
    if (days <= 21) return "21";
    return "35";
  }

  function weightsFor(days) {
    var hk = horizonKey(days);
    var out = {};
    CAUSES.forEach(function (c) { out[c.id] = c.w[hk]; });
    return out;
  }

  /* ---------- the assessment ---------- */

  function assess(input) {
    input = input || {};
    var lang = input.lang === "ko" ? "ko" : "en";
    var today = isoToUTC(input.today) !== null ? input.today : todayISO();
    var exam = input.exam === null || input.exam === undefined ? "" : String(input.exam).replace(/\s+/g, " ").trim();
    if (exam.length > 80) exam = exam.slice(0, 80);
    var taken = isoToUTC(input.taken) !== null ? input.taken : null;
    var next = isoToUTC(input.next) !== null ? input.next : null;
    var score = num(input.score);
    var total = num(input.total);
    if (score !== null && score < 0) score = null;
    if (total !== null && total <= 0) total = null;

    var raw = Array.isArray(input.entries) ? input.entries : [];
    var entries = [];
    for (var i = 0; i < raw.length; i++) {
      var e = raw[i] || {};
      var m = num(e.marks);
      var cid = e.cause;
      if (!CAUSE_BY_ID[cid]) continue;
      if (m === null || m <= 0) continue;
      m = round2(m);
      var t = e.topic === null || e.topic === undefined ? "" : String(e.topic).replace(/\s+/g, " ").trim();
      if (t.length > 60) t = t.slice(0, 60);
      entries.push({ topic: t, key: t.toLowerCase(), marks: m, cause: cid });
    }

    var lost = 0;
    entries.forEach(function (x) { lost = round2(lost + x.marks); });

    var res = {
      ok: false, lang: lang, today: today, exam: exam, taken: taken, next: next,
      score: score, total: total, entries: entries, lost: lost,
      overBy: null, impliedTotal: false, totalUse: total, scorePct: null,
      daysLeft: null, planDays: 28, horizon: "35",
      byCause: [], byTopic: [], topCause: null, topTopics: [],
      recoverable: 0, projected: null, retries: []
    };

    if (entries.length === 0 && score === null) return res;
    res.ok = true;

    if (res.totalUse === null && score !== null && lost > 0) {
      res.totalUse = round2(score + lost);
      res.impliedTotal = true;
    }
    if (res.totalUse !== null && score !== null && lost > 0) {
      var over = round2(score + lost - res.totalUse);
      if (over > 0.005) res.overBy = over;
    }
    if (score !== null && res.totalUse !== null && res.totalUse > 0) {
      res.scorePct = round1(score / res.totalUse * 100);
    }

    var daysLeft = next ? daysBetween(today, next) : null;
    res.daysLeft = daysLeft;
    res.planDays = daysLeft === null ? 28 : Math.max(0, daysLeft);
    res.horizon = horizonKey(res.planDays);

    var cmap = {};
    entries.forEach(function (x) {
      if (!cmap[x.cause]) cmap[x.cause] = { id: x.cause, marks: 0, count: 0 };
      cmap[x.cause].marks = round2(cmap[x.cause].marks + x.marks);
      cmap[x.cause].count += 1;
    });
    res.byCause = Object.keys(cmap).map(function (id) {
      var c = CAUSE_BY_ID[id];
      var marks = cmap[id].marks;
      return {
        id: id, marks: marks, count: cmap[id].count,
        share: lost > 0 ? round3(marks / lost) : 0,
        rec: roundHalf(marks * c.w[res.horizon])
      };
    });
    res.byCause.sort(function (a, b) {
      if (b.marks !== a.marks) return b.marks - a.marks;
      var wa = CAUSE_BY_ID[a.id].w[res.horizon], wb = CAUSE_BY_ID[b.id].w[res.horizon];
      if (wb !== wa) return wb - wa;
      return CAUSE_BY_ID[a.id].order - CAUSE_BY_ID[b.id].order;
    });

    var tmap = {};
    entries.forEach(function (x) {
      var k = x.key || "\u0000";
      if (!tmap[k]) {
        tmap[k] = {
          key: k, topic: x.topic || (lang === "ko" ? "주제 없음" : "Untitled topic"),
          marks: 0, count: 0, causes: {}
        };
      }
      var tt = tmap[k];
      tt.marks = round2(tt.marks + x.marks);
      tt.count += 1;
      tt.causes[x.cause] = round2((tt.causes[x.cause] || 0) + x.marks);
    });
    res.byTopic = Object.keys(tmap).map(function (k) {
      var tt = tmap[k];
      var topCause = null, best = -1;
      Object.keys(tt.causes).forEach(function (cid) {
        if (tt.causes[cid] > best) { best = tt.causes[cid]; topCause = cid; }
      });
      return {
        topic: tt.topic, key: tt.key, marks: tt.marks, count: tt.count,
        share: lost > 0 ? round3(tt.marks / lost) : 0,
        topCause: topCause, causes: tt.causes
      };
    });
    res.byTopic.sort(function (a, b) {
      if (b.marks !== a.marks) return b.marks - a.marks;
      var wa = a.topCause ? CAUSE_BY_ID[a.topCause].w[res.horizon] : 0;
      var wb = b.topCause ? CAUSE_BY_ID[b.topCause].w[res.horizon] : 0;
      if (wb !== wa) return wb - wa;
      return a.topic < b.topic ? -1 : a.topic > b.topic ? 1 : 0;
    });

    var recSum = 0;
    res.byCause.forEach(function (c) { recSum += c.marks * CAUSE_BY_ID[c.id].w[res.horizon]; });
    res.recoverable = Math.min(lost, roundHalf(recSum));

    if (score !== null && res.totalUse !== null && res.totalUse > 0) {
      var ps = round2(Math.min(res.totalUse, score + res.recoverable));
      res.projected = { score: ps, pct: round1(ps / res.totalUse * 100) };
    }

    res.retries = RETRY_OFFSETS.map(function (d) {
      return { days: d, date: addDays(today, d) };
    }).filter(function (r) {
      if (next && daysLeft !== null && daysLeft > 0 && r.date > next) return false;
      return true;
    });

    res.topCause = res.byCause[0] || null;
    res.topTopics = res.byTopic.slice(0, 3);
    return res;
  }

  /* ---------- the plan ---------- */

  function L(lang, en, ko) { return lang === "ko" ? ko : en; }

  function buildPlan(res, lang) {
    lang = lang === "ko" ? "ko" : "en";
    var d = res.planDays;
    var note = null;
    var windows;
    if (res.daysLeft !== null && res.daysLeft <= 0) {
      windows = [[1, 7]];
      note = L(lang, "The exam date is today or already past. This plan is for the next paper.", "시험일이 오늘이거나 이미 지났습니다. 다음 시험지를 위한 계획입니다.");
      d = 7;
    } else if (d <= 3) {
      windows = [[1, Math.max(1, d)]];
    } else if (d <= 7) {
      windows = [[1, 3], [4, d]];
    } else if (d <= 21) {
      var b1 = Math.ceil(d / 3), b2 = Math.ceil(2 * d / 3);
      windows = [[1, b1], [b1 + 1, b2], [b2 + 1, d]];
    } else {
      windows = [[1, 7], [8, 14], [15, 21], [22, d]];
    }
    var n = windows.length;

    var t1 = res.byTopic[0] ? res.byTopic[0].topic : L(lang, "a topic you missed", "놓친 주제");
    var t2 = res.byTopic[1] ? res.byTopic[1].topic : t1;
    var t3 = res.byTopic[2] ? res.byTopic[2].topic : t2;
    var c1 = res.byCause[0] ? causeById(res.byCause[0].id) : CAUSES[0];
    var c2 = res.byCause[1] ? causeById(res.byCause[1].id) : c1;

    function drillItem(c, times, mins) {
      var nm = L(lang, c.en, c.ko);
      var dr = c.drill[lang];
      if (lang === "ko") return dr + " (" + nm + " 대책): " + mins + "분씩 " + times + "번.";
      return dr + " (" + nm + "): " + mins + " min, " + times + " " + (times === 1 ? "session" : "sessions") + ".";
    }
    function redoItem(topic, count, mins) {
      if (lang === "ko") return topic + "에서 놓친 문제 " + count + "개를 빈 종이에서 다시 풀기, " + mins + "분씩.";
      return "Redo " + count + " missed " + topic + " question" + (count === 1 ? "" : "s") + " from a blank page, " + mins + " min each.";
    }
    function mixedItem(topics, count, mins) {
      if (lang === "ko") return "섞어 풀기: " + topics.join(", ") + "에서 고른 문제 " + count + "개, " + mins + "분. 주제별로 몰아 풀지 않습니다.";
      return "Mixed set: " + count + " questions drawn from " + topics.join(", ") + ", " + mins + " min. Do not block by topic.";
    }
    function timedItem() {
      return L(lang, "Timed section: a past-paper section or 20 questions in exam time, no pauses.", "시계 재고 풀기: 기출 한 구간 또는 20문항을 실제 시간에, 멈추지 않고.");
    }
    function finalItem() {
      return L(lang, "In the last 48 hours: no new topics, one pass over the retry list, and sleep.", "마지막 48시간: 새 주제는 넣지 않고, 재시도 목록 한 번, 그리고 잠.");
    }
    function retryItem(from, to) {
      var days = res.retries.filter(function (r) { return r.days >= from && r.days <= to; }).map(function (r) { return r.days; });
      if (!days.length) return null;
      if (lang === "ko") return "재시도: " + days.join(", ") + "일차에 놓친 문제 다시 풀기, 문제당 15분.";
      return "Retry: redo the missed questions on day" + (days.length === 1 ? " " : "s ") + days.join(", ") + ", 15 min each.";
    }
    function checkItem(topic, day) {
      if (lang === "ko") return "점검: " + day + "일차에 노트 없이 " + topic + " 새 문제 하나.";
      return "Check: one fresh " + topic + " question with no notes, on day " + day + ".";
    }

    var blocks = [];
    windows.forEach(function (w, i) {
      var from = w[0], to = w[1];
      var title, items = [];
      if (n === 1) {
        title = L(lang, "The final days", "마지막 며칠");
        items.push(drillItem(c1, 1, 20));
        items.push(redoItem(t1, 2, 15));
        items.push(retryItem(from, to));
        items.push(L(lang, "No new topics. Only the retry list and one light pass.", "새 주제는 넣지 않습니다. 재시도 목록과 가벼운 복습만."));
      } else if (i === 0) {
        title = L(lang, "Stop the biggest leak", "가장 큰 새는 곳부터 막기");
        items.push(drillItem(c1, n === 2 ? 2 : 3, 25));
        items.push(redoItem(t1, n === 2 ? 2 : 3, 20));
        items.push(retryItem(from, to));
        items.push(checkItem(t1, to));
      } else if (i === 1) {
        if (n === 2) {
          title = L(lang, "Dress rehearsal", "실전 연습");
          items.push(mixedItem([t1, t2], 5, 25));
          items.push(timedItem());
          items.push(redoItem(t1, 1, 20));
          items.push(retryItem(from, to));
          items.push(finalItem());
        } else {
          title = L(lang, "Second cause, second topic", "두 번째 원인, 두 번째 주제");
          items.push(drillItem(c2, 2, 20));
          items.push(redoItem(t2, 3, 20));
          items.push(retryItem(from, to));
          items.push(checkItem(t2, to));
        }
      } else if (i === 2) {
        if (n === 3) {
          title = L(lang, "Mixed practice under the clock", "시계 재고 섞어 풀기");
          items.push(mixedItem([t1, t2, t3], 6, 30));
          items.push(timedItem());
          items.push(retryItem(from, to));
          items.push(finalItem());
        } else {
          title = L(lang, "Mixed practice", "섞어 풀기");
          items.push(mixedItem([t1, t2, t3], 6, 30));
          items.push(redoItem(t2, 2, 20));
          items.push(retryItem(from, to));
          items.push(checkItem(t2, to));
        }
      } else {
        title = L(lang, "Under the clock", "시계 재고 풀기");
        items.push(timedItem());
        items.push(redoItem(t1, 2, 25));
        items.push(retryItem(from, to));
        items.push(finalItem());
      }
      blocks.push({
        from: from, to: to,
        label: L(lang, "Days " + from + " to " + to, from + "~" + to + "일차"),
        title: title,
        items: items.filter(Boolean)
      });
    });

    return { days: res.planDays, note: note, blocks: blocks };
  }

  /* ---------- the exam-day playbook ---------- */

  function playbook(lang) {
    return CAUSES.map(function (c) {
      return { id: c.id, name: L(lang, c.en, c.ko), rule: c.play[lang] };
    });
  }

  /* ---------- iCalendar export ---------- */

  function icsEscape(s) {
    return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }

  function utf8Len(str) {
    var n = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.codePointAt(i);
      if (c > 0xFFFF) i++;
      n += c <= 0x7F ? 1 : c <= 0x7FF ? 2 : c <= 0xFFFF ? 3 : 4;
    }
    return n;
  }

  function foldLine(line) {
    var out = [];
    var cur = "";
    var curBytes = 0;
    var limit = 73;
    for (var i = 0; i < line.length; i++) {
      var cp = line.codePointAt(i);
      var ch = String.fromCodePoint(cp);
      if (cp > 0xFFFF) i++;
      var b = cp <= 0x7F ? 1 : cp <= 0x7FF ? 2 : cp <= 0xFFFF ? 3 : 4;
      if (curBytes + b > limit) {
        out.push(cur);
        cur = " " + ch;
        curBytes = 1 + b;
        limit = 73;
      } else {
        cur += ch;
        curBytes += b;
      }
    }
    out.push(cur);
    return out.join("\r\n");
  }

  function compactDate(iso) { return iso.replace(/-/g, ""); }

  function ics(res, opts) {
    opts = opts || {};
    var lang = opts.lang === "ko" ? "ko" : "en";
    var stamp = opts.now || (res.today.replace(/-/g, "") + "T000000Z");
    var exam = res.exam || L(lang, "exam", "시험");
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Debrief//Exam debrief desk//" + lang.toUpperCase(),
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(L(lang, "Debrief retries", "Debrief 재시도")),
      "BEGIN:VTIMEZONE",
      "TZID:Asia/Seoul",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0900",
      "TZOFFSETTO:+0900",
      "TZNAME:KST",
      "END:STANDARD",
      "END:VTIMEZONE"
    ];
    var topicLines = res.byTopic.slice(0, 5).map(function (t) {
      return "- " + t.topic + " (" + fmtNum(t.marks) + ")";
    }).join("\n");
    res.retries.forEach(function (r, i) {
      var end = addDays(r.date, 1);
      var summary = L(lang, "Debrief retry: " + res.byTopic.length + " topics", "Debrief 재시도: 주제 " + res.byTopic.length + "개");
      if (res.exam) summary += " (" + res.exam + ")";
      var desc = L(lang, "Redo the missed questions from a blank page, without notes.", "놓친 문제를 노트 없이 빈 종이에서 다시 풉니다.") + "\n" + topicLines;
      lines.push("BEGIN:VEVENT");
      lines.push("UID:debrief-retry-" + compactDate(r.date) + "-" + i + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + compactDate(r.date));
      lines.push("DTEND;VALUE=DATE:" + compactDate(end));
      lines.push("SUMMARY:" + icsEscape(summary));
      lines.push("DESCRIPTION:" + icsEscape(desc));
      lines.push("END:VEVENT");
    });
    if (res.next) {
      var nextEnd = addDays(res.next, 1);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:debrief-exam-" + compactDate(res.next) + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + compactDate(res.next));
      lines.push("DTEND;VALUE=DATE:" + compactDate(nextEnd));
      lines.push("SUMMARY:" + icsEscape(L(lang, "Exam: ", "시험: ") + exam));
      lines.push("DESCRIPTION:" + icsEscape(L(lang, "Last day: the retry list and sleep. No new topics.", "마지막 날: 재시도 목록과 잠. 새 주제는 넣지 않습니다.")));
      lines.push("END:VEVENT");
    }
    lines.push("END:VCALENDAR");
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  /* ---------- CSV export ---------- */

  function csvCell(v) {
    var s = v === null || v === undefined ? "" : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csv(res) {
    var rows = [["topic", "marks_lost", "cause", "share"]];
    res.entries.forEach(function (e) {
      var share = res.lost > 0 ? round3(e.marks / res.lost) : 0;
      rows.push([e.topic || (res.lang === "ko" ? "주제 없음" : "Untitled topic"), fmtNum(e.marks), e.cause, String(share)]);
    });
    return "\ufeff" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  /* ---------- worked examples ---------- */

  var EXAMPLE_DEFS = [
    {
      id: "maths", name: { en: "Maths mock", ko: "수학 모의고사" },
      exam: { en: "Maths mock, Paper 1", ko: "수학 모의고사 1교시" },
      score: 52, total: 80, takenAgo: 2, nextIn: 21,
      entries: [
        { topic: { en: "Algebra", ko: "대수" }, marks: 6, cause: "careless" },
        { topic: { en: "Algebra", ko: "대수" }, marks: 3, cause: "misread" },
        { topic: { en: "Trigonometry", ko: "삼각함수" }, marks: 4, cause: "method" },
        { topic: { en: "Probability", ko: "확률" }, marks: 4, cause: "concept" },
        { topic: { en: "Graphs", ko: "그래프" }, marks: 4, cause: "time" },
        { topic: { en: "Angles", ko: "각도" }, marks: 3, cause: "method" },
        { topic: { en: "Ratio", ko: "비율" }, marks: 2, cause: "careless" },
        { topic: { en: "Statistics", ko: "통계" }, marks: 2, cause: "misread" }
      ]
    },
    {
      id: "sat", name: { en: "SAT Math section", ko: "SAT 수학 섹션" },
      exam: { en: "SAT practice test, Math section", ko: "SAT 실전 모의고사 수학 섹션" },
      score: 38, total: 44, takenAgo: 1, nextIn: 13,
      entries: [
        { topic: { en: "Linear equations", ko: "일차방정식" }, marks: 2, cause: "careless" },
        { topic: { en: "Geometry", ko: "도형" }, marks: 2, cause: "memory" },
        { topic: { en: "Data analysis", ko: "자료 분석" }, marks: 1, cause: "misread" },
        { topic: { en: "Advanced math", ko: "고급 수학" }, marks: 1, cause: "time" }
      ]
    },
    {
      id: "med", name: { en: "Med school mock", ko: "의대 모의고사" },
      exam: { en: "Med school mock, cardiology block", ko: "의대 모의고사 순환기 블록" },
      score: 61, total: 100, takenAgo: 3, nextIn: 35,
      entries: [
        { topic: { en: "Pharmacology", ko: "약리학" }, marks: 9, cause: "memory" },
        { topic: { en: "Cardiac physiology", ko: "심장 생리" }, marks: 8, cause: "concept" },
        { topic: { en: "ECG interpretation", ko: "심전도 판독" }, marks: 6, cause: "method" },
        { topic: { en: "Statistics", ko: "통계" }, marks: 5, cause: "method" },
        { topic: { en: "Respiratory", ko: "호흡기" }, marks: 7, cause: "concept" },
        { topic: { en: "Ethics", ko: "윤리" }, marks: 3, cause: "misread" }
      ]
    },
    {
      id: "midterm", name: { en: "Midterm maths", ko: "중간고사 수학" },
      exam: { en: "Midterm maths", ko: "중간고사 수학" },
      score: 64, total: 100, takenAgo: 1, nextIn: 18,
      entries: [
        { topic: { en: "Calculus", ko: "미적분" }, marks: 10, cause: "concept" },
        { topic: { en: "Probability and statistics", ko: "확률과 통계" }, marks: 5, cause: "careless" },
        { topic: { en: "Sequences", ko: "수열" }, marks: 7, cause: "method" },
        { topic: { en: "Functions", ko: "함수" }, marks: 4, cause: "time" },
        { topic: { en: "Geometry", ko: "도형" }, marks: 2, cause: "misread" },
        { topic: { en: "Equations", ko: "방정식" }, marks: 3, cause: "careless" },
        { topic: { en: "Exponents and logs", ko: "지수와 로그" }, marks: 5, cause: "concept" }
      ]
    }
  ];

  function examples(lang, today) {
    lang = lang === "ko" ? "ko" : "en";
    var base = isoToUTC(today) !== null ? today : todayISO();
    return EXAMPLE_DEFS.map(function (ex) {
      return {
        id: ex.id,
        name: ex.name[lang],
        input: {
          lang: lang, today: base, exam: ex.exam[lang],
          taken: addDays(base, -ex.takenAgo), next: addDays(base, ex.nextIn),
          score: ex.score, total: ex.total,
          entries: ex.entries.map(function (e) {
            return { topic: e.topic[lang], marks: e.marks, cause: e.cause };
          })
        }
      };
    });
  }

  return {
    CAUSES: CAUSES,
    RETRY_OFFSETS: RETRY_OFFSETS,
    EXAMPLE_DEFS: EXAMPLE_DEFS,
    causeById: causeById,
    horizonKey: horizonKey,
    weightsFor: weightsFor,
    isoToUTC: isoToUTC,
    addDays: addDays,
    daysBetween: daysBetween,
    todayISO: todayISO,
    assess: assess,
    buildPlan: buildPlan,
    playbook: playbook,
    ics: ics,
    icsEscape: icsEscape,
    foldLine: foldLine,
    utf8Len: utf8Len,
    csv: csv,
    examples: examples,
    fmtNum: fmtNum,
    round1: round1,
    round2: round2
  };
});
