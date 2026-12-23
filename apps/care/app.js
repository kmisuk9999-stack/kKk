/* ------------------------------------------------------------------
   Care: page controller. Reads and writes localStorage only; no
   network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.CareCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var KEY = "care.v1";
  var TITLES = {
    en: "Care: at 2 a.m. they will ask you everything.",
    ko: "Care: 새벽 2시, 응급실에서 전부 물어봅니다."
  };

  var state = {
    lang: "en",
    input: C.emptyInput(),
    exampleId: null,
    tab: "person"
  };

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function uid() {
    return "r" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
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

  function shortDate(iso) {
    if (!iso) return "";
    try {
      var d = new Date(iso + "T00:00:00Z");
      return new Intl.DateTimeFormat(state.lang === "ko" ? "ko-KR" : "en-GB",
        { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
    } catch (e) { return iso; }
  }

  function relDays(n) {
    if (n === null || n === undefined) return "";
    if (state.lang === "ko") {
      if (n < 0) return Math.abs(n) + "일 지남";
      if (n === 0) return "오늘";
      if (n === 1) return "내일";
      return n + "일 뒤";
    }
    if (n < 0) return Math.abs(n) + (Math.abs(n) === 1 ? " day ago" : " days ago");
    if (n === 0) return "today";
    if (n === 1) return "tomorrow";
    return "in " + n + " days";
  }

  /* ---------- storage ---------- */

  function sanitize(raw) {
    var base = C.emptyInput(today());
    if (!raw || typeof raw !== "object") return base;
    var lang = raw.lang === "ko" ? "ko" : "en";
    var p = raw.person || {}, ins = raw.insurance || {};
    base.lang = lang;
    base.currency = C.CURRENCIES[raw.currency] ? raw.currency : "USD";
    ["name", "relation", "dob", "blood", "allergies", "conditions", "notes", "doctor", "doctorPhone"].forEach(function (k) {
      if (p[k] !== null && p[k] !== undefined) base.person[k] = String(p[k]);
    });
    if (!C.validDate(base.person.dob)) base.person.dob = "";
    base.person.noAllergies = p.noAllergies === true;
    base.person.noConditions = p.noConditions === true;
    base.person.noMeds = p.noMeds === true;
    ["plan", "memberId", "phone", "pharmacy", "pharmacyPhone"].forEach(function (k) {
      if (ins[k] !== null && ins[k] !== undefined) base.insurance[k] = String(ins[k]);
    });
    base.meds = C.capArray(raw.meds).map(function (m) {
      return {
        id: String(m.id || uid()), name: String(m.name || ""), dose: String(m.dose || ""),
        times: String(m.times || ""), purpose: String(m.purpose || ""), prescriber: String(m.prescriber || ""),
        refillDate: C.validDate(m.refillDate) ? m.refillDate : "", active: m.active !== false
      };
    });
    base.visits = C.capArray(raw.visits).map(function (v) {
      return {
        id: String(v.id || uid()), date: C.validDate(v.date) ? v.date : "", time: String(v.time || ""),
        provider: String(v.provider || ""), place: String(v.place || ""), reason: String(v.reason || ""), companion: String(v.companion || "")
      };
    });
    base.questions = C.capArray(raw.questions).map(function (q) {
      return { id: String(q.id || uid()), text: String(q.text || ""), who: String(q.who || ""), asked: q.asked === true };
    });
    base.team = C.capArray(raw.team).map(function (t) {
      return {
        id: String(t.id || uid()), name: String(t.name || ""), relation: String(t.relation || ""),
        phone: String(t.phone || ""), role: C.roleById(t.role) ? t.role : "backup", days: String(t.days || "")
      };
    });
    base.docs = C.capArray(raw.docs).map(function (d) {
      return {
        id: String(d.id || uid()), type: C.docTypeById(d.type) ? d.type : "other",
        name: String(d.name || ""), where: String(d.where || ""), holder: String(d.holder || "")
      };
    });
    base.expenses = C.capArray(raw.expenses).map(function (e) {
      return {
        id: String(e.id || uid()), date: C.validDate(e.date) ? e.date : "",
        category: C.categoryById(e.category) ? e.category : "other", amount: C.num(e.amount),
        paidBy: String(e.paidBy || ""), note: String(e.note || ""), reimbursed: e.reimbursed === true
      };
    });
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
      return true;
    } catch (e) { return false; }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ lang: state.lang, input: state.input, exampleId: state.exampleId }));
    } catch (e) { /* private mode: the desk still works for the session */ }
  }

  /* ---------- input helpers ---------- */

  function buildInput() {
    var out = JSON.parse(JSON.stringify(state.input));
    out.lang = state.lang;
    out.today = today();
    return out;
  }

  function current() { return C.assess(buildInput()); }

  function pathSet(path, val) {
    var parts = path.split(".");
    var o = state.input;
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = val;
  }

  function pathGet(path) {
    var parts = path.split(".");
    var o = state.input;
    for (var i = 0; i < parts.length; i++) { o = o[parts[i]]; if (o === undefined || o === null) return ""; }
    return o;
  }

  /* ---------- examples ---------- */

  function renderExamples() {
    var box = $("#examples");
    if (!box) return;
    $$(".chip", box).forEach(function (b) { b.remove(); });
    C.examples(state.lang, today()).forEach(function (ex) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = ex.name;
      b.setAttribute("aria-pressed", state.exampleId === ex.id ? "true" : "false");
      b.addEventListener("click", function () { loadExample(ex.id); });
      box.appendChild(b);
    });
  }

  function loadExample(id) {
    var ex = C.examples(state.lang, today()).filter(function (e) { return e.id === id; })[0];
    if (!ex) return;
    var keepLang = state.lang;
    state.input = sanitize(JSON.parse(JSON.stringify(ex.input)));
    state.input.lang = keepLang;
    state.exampleId = ex.id;
    syncInputs();
    renderRows();
    renderExamples();
    renderAll();
    save();
  }

  /* ---------- static fields ---------- */

  function syncInputs() {
    $$("[data-bind]").forEach(function (el) {
      var v = pathGet(el.getAttribute("data-bind"));
      if (el.type === "checkbox") el.checked = v === true;
      else el.value = v === null || v === undefined ? "" : String(v);
    });
  }

  /* ---------- rows ---------- */

  function selOptions(list, cur) {
    return list.map(function (o) {
      return '<option value="' + esc(o.id) + '"' + (o.id === cur ? " selected" : "") + ">" + esc(o[state.lang]) + "</option>";
    }).join("");
  }

  function delBtn(kind, i) {
    return '<button type="button" class="rowDel" data-del="' + kind + '" data-idx="' + i + '" aria-label="' + esc(L("Remove row", "줄 삭제")) + '">×</button>';
  }

  function rowMeds(m, i) {
    return '<div class="row row--med">' +
      '<input type="text" data-row="meds" data-idx="' + i + '" data-field="name" maxlength="80" placeholder="' + esc(L("Apixaban", "아픽사반")) + '" value="' + esc(m.name) + '" aria-label="' + esc(L("Medicine", "약 이름")) + '" />' +
      '<input type="text" data-row="meds" data-idx="' + i + '" data-field="dose" maxlength="30" placeholder="' + esc(L("5 mg", "5 mg")) + '" value="' + esc(m.dose) + '" aria-label="' + esc(L("Dose", "용량")) + '" />' +
      '<input type="text" data-row="meds" data-idx="' + i + '" data-field="times" maxlength="60" placeholder="8:00, 20:00" value="' + esc(m.times) + '" aria-label="' + esc(L("Times", "복용 시간")) + '" />' +
      '<input type="text" data-row="meds" data-idx="' + i + '" data-field="purpose" maxlength="60" placeholder="' + esc(L("Blood thinner", "혈전 예방")) + '" value="' + esc(m.purpose) + '" aria-label="' + esc(L("Purpose", "목적")) + '" />' +
      '<input type="date" data-row="meds" data-idx="' + i + '" data-field="refillDate" value="' + esc(m.refillDate) + '" aria-label="' + esc(L("Refill date", "처방 재발급일")) + '" />' +
      '<label class="check"><input type="checkbox" data-row="meds" data-idx="' + i + '" data-field="active"' + (m.active !== false ? " checked" : "") + ' /><span>' + esc(L("On", "복용")) + '</span></label>' +
      delBtn("meds", i) + '</div>';
  }

  function rowVisit(v, i) {
    return '<div class="row row--visit">' +
      '<input type="date" data-row="visits" data-idx="' + i + '" data-field="date" value="' + esc(v.date) + '" aria-label="' + esc(L("Date", "날짜")) + '" />' +
      '<input type="time" data-row="visits" data-idx="' + i + '" data-field="time" value="' + esc(v.time) + '" aria-label="' + esc(L("Time", "시간")) + '" />' +
      '<input type="text" data-row="visits" data-idx="' + i + '" data-field="provider" maxlength="80" placeholder="' + esc(L("Dr. Priya Nair", "프리야 나이어")) + '" value="' + esc(v.provider) + '" aria-label="' + esc(L("Doctor or clinic", "의사·기관")) + '" />' +
      '<input type="text" data-row="visits" data-idx="' + i + '" data-field="place" maxlength="100" placeholder="' + esc(L("Riverbend Heart Clinic", "리버벤드 심장 클리닉")) + '" value="' + esc(v.place) + '" aria-label="' + esc(L("Place", "장소")) + '" />' +
      '<input type="text" data-row="visits" data-idx="' + i + '" data-field="reason" maxlength="120" placeholder="' + esc(L("Reason for the visit", "진료 이유")) + '" value="' + esc(v.reason) + '" aria-label="' + esc(L("Reason", "이유")) + '" />' +
      '<input type="text" data-row="visits" data-idx="' + i + '" data-field="companion" maxlength="60" placeholder="' + esc(L("Who goes with them", "함께 갈 사람")) + '" value="' + esc(v.companion) + '" aria-label="' + esc(L("Going with them", "동행")) + '" />' +
      delBtn("visits", i) + '</div>';
  }

  function rowQ(q, i) {
    return '<div class="row row--q">' +
      '<input type="text" data-row="questions" data-idx="' + i + '" data-field="text" maxlength="240" placeholder="' + esc(L("Is the blood thinner dose still right after the fall?", "낙상 뒤로 혈전약 용량이 그대로 맞나요?")) + '" value="' + esc(q.text) + '" aria-label="' + esc(L("Question", "질문")) + '" />' +
      '<input type="text" data-row="questions" data-idx="' + i + '" data-field="who" maxlength="60" placeholder="' + esc(L("Ask whom", "누구에게")) + '" value="' + esc(q.who) + '" aria-label="' + esc(L("Ask whom", "누구에게")) + '" />' +
      '<label class="check"><input type="checkbox" data-row="questions" data-idx="' + i + '" data-field="asked"' + (q.asked ? " checked" : "") + ' /><span>' + esc(L("Asked", "물어봄")) + '</span></label>' +
      delBtn("questions", i) + '</div>';
  }

  function rowTeam(t, i) {
    return '<div class="row row--team">' +
      '<input type="text" data-row="team" data-idx="' + i + '" data-field="name" maxlength="80" placeholder="' + esc(L("Daniel Ellis", "대니얼 엘리스")) + '" value="' + esc(t.name) + '" aria-label="' + esc(L("Name", "이름")) + '" />' +
      '<input type="text" data-row="team" data-idx="' + i + '" data-field="relation" maxlength="40" placeholder="' + esc(L("Son", "아들")) + '" value="' + esc(t.relation) + '" aria-label="' + esc(L("Relationship", "관계")) + '" />' +
      '<input type="tel" data-row="team" data-idx="' + i + '" data-field="phone" maxlength="30" placeholder="(555) 010-4471" value="' + esc(t.phone) + '" aria-label="' + esc(L("Phone", "전화")) + '" />' +
      '<select data-row="team" data-idx="' + i + '" data-field="role" aria-label="' + esc(L("Role", "역할")) + '">' + selOptions(C.ROLES, t.role) + '</select>' +
      '<input type="text" data-row="team" data-idx="' + i + '" data-field="days" maxlength="60" placeholder="' + esc(L("Weekends", "주말")) + '" value="' + esc(t.days) + '" aria-label="' + esc(L("When", "언제")) + '" />' +
      delBtn("team", i) + '</div>';
  }

  function rowDoc(d, i) {
    return '<div class="row row--doc">' +
      '<select data-row="docs" data-idx="' + i + '" data-field="type" aria-label="' + esc(L("Document type", "서류 종류")) + '">' + selOptions(C.DOC_TYPES, d.type) + '</select>' +
      '<input type="text" data-row="docs" data-idx="' + i + '" data-field="name" maxlength="80" placeholder="' + esc(L("Medicare card", "메디케어 카드")) + '" value="' + esc(d.name) + '" aria-label="' + esc(L("Document", "서류")) + '" />' +
      '<input type="text" data-row="docs" data-idx="' + i + '" data-field="where" maxlength="140" placeholder="' + esc(L("Top drawer, kitchen cabinet", "부엌 서랍 맨 위 칸")) + '" value="' + esc(d.where) + '" aria-label="' + esc(L("Where it is kept", "보관 장소")) + '" />' +
      '<input type="text" data-row="docs" data-idx="' + i + '" data-field="holder" maxlength="80" placeholder="' + esc(L("Who holds it", "누가 가지고 있음")) + '" value="' + esc(d.holder) + '" aria-label="' + esc(L("Who holds it", "보관한 사람")) + '" />' +
      delBtn("docs", i) + '</div>';
  }

  function rowCost(e, i) {
    return '<div class="row row--cost">' +
      '<input type="date" data-row="expenses" data-idx="' + i + '" data-field="date" value="' + esc(e.date) + '" aria-label="' + esc(L("Date", "날짜")) + '" />' +
      '<select data-row="expenses" data-idx="' + i + '" data-field="category" aria-label="' + esc(L("Category", "항목")) + '">' + selOptions(C.CATEGORIES, e.category) + '</select>' +
      '<input type="number" step="0.01" min="0" inputmode="decimal" data-row="expenses" data-idx="' + i + '" data-field="amount" placeholder="0.00" value="' + (e.amount ? String(e.amount) : "") + '" aria-label="' + esc(L("Amount", "금액")) + '" />' +
      '<input type="text" data-row="expenses" data-idx="' + i + '" data-field="paidBy" maxlength="40" placeholder="' + esc(L("Paid by", "결제한 사람")) + '" value="' + esc(e.paidBy) + '" aria-label="' + esc(L("Paid by", "결제한 사람")) + '" />' +
      '<input type="text" data-row="expenses" data-idx="' + i + '" data-field="note" maxlength="100" placeholder="' + esc(L("Apixaban, taxi", "아픽사반, 택시")) + '" value="' + esc(e.note) + '" aria-label="' + esc(L("Note", "메모")) + '" />' +
      '<label class="check"><input type="checkbox" data-row="expenses" data-idx="' + i + '" data-field="reimbursed"' + (e.reimbursed ? " checked" : "") + ' /><span>' + esc(L("Claimed", "돌려받음")) + '</span></label>' +
      delBtn("expenses", i) + '</div>';
  }

  function renderRows() {
    var inp = state.input;
    function fill(id, html, emptyId) {
      var box = $(id);
      if (box) box.innerHTML = html;
      var empty = $(emptyId);
      if (empty) empty.hidden = html !== "";
    }
    fill("#medRows", inp.meds.map(rowMeds).join(""), "#medEmpty");
    fill("#visitRows", inp.visits.map(rowVisit).join(""), "#visitEmpty");
    fill("#qRows", inp.questions.map(rowQ).join(""), "#qEmpty");
    fill("#teamRows", inp.team.map(rowTeam).join(""), "#teamEmpty");
    fill("#docRows", inp.docs.map(rowDoc).join(""), "#docEmpty");
    fill("#costRows", inp.expenses.map(rowCost).join(""), "#costEmpty");
  }

  /* ---------- verdict ---------- */

  function verdictHtml(res) {
    var lang = state.lang;
    var name = res.person.name || L("No name yet", "아직 이름 없음");
    var what = res.person.relation ? " · " + esc(res.person.relation) : "";
    var gradeLabel = esc(res.grade[lang]);
    var html = "";
    html += '<div class="verdict__top"><span class="verdict__name">' + esc(name) + what + '</span>' +
      '<span class="grade" data-grade="' + res.grade.id + '">' + gradeLabel + '</span></div>';
    html += '<div class="scoreRow"><span class="verdict__score">' + res.score + '<small> / 100</small></span></div>';
    html += '<div class="meter" role="img" aria-label="' + esc(L("Readiness", "준비도")) + " " + res.score + '"><i style="width:' + res.score + '%"></i></div>';
    html += '<p class="verdict__line">' + esc(res.grade.line[lang]) + '</p>';

    var nextTxt = res.nextVisit ? (res.nextVisit.days === 0 ? L("today", "오늘") : res.nextVisit.days === 1 ? L("tomorrow", "내일") : L("in " + res.nextVisit.days + " days", res.nextVisit.days + "일 뒤")) : "–";
    var due = res.refillOverdue.length + res.refillSoon.length;
    html += '<div class="statRow">' +
      '<div><b>' + res.dosesToday + '</b><span>' + esc(L("doses today", "오늘 복용")) + '</span></div>' +
      '<div><b>' + esc(nextTxt) + '</b><span>' + esc(L("next visit", "다음 진료")) + '</span></div>' +
      '<div><b>' + due + '</b><span>' + esc(L("refills due", "처방 임박")) + '</span></div>' +
      '</div>';

    html += '<p class="verdict__label">' + esc(L("Needs attention", "먼저 볼 것")) + '</p>';
    if (res.flags.length) {
      html += '<ul class="flagList">';
      res.flags.slice(0, 5).forEach(function (f) {
        html += '<li class="flag" data-sev="' + f.sev + '">' + esc(lang === "ko" ? f.ko : f.en) + '</li>';
      });
      html += '</ul>';
      if (res.flags.length > 5) html += '<p class="rowsHint" style="margin:6px 0 0;font-size:12px;color:var(--ink-3)">' + esc(L("and " + (res.flags.length - 5) + " more in the brief", "그 밖에 " + (res.flags.length - 5) + "건")) + '</p>';
    } else {
      html += '<p class="allClear">' + esc(L("No urgent flags. The sheet is complete enough to hand over.", "급한 항목이 없습니다. 시트를 바로 건넬 수 있을 만큼 갖춰졌습니다.")) + '</p>';
    }

    html += '<p class="verdict__label">' + esc(L("Still missing", "아직 비어 있는 것")) + '</p>';
    if (res.gaps.length) {
      html += '<ul class="gapList">';
      res.gaps.forEach(function (g) {
        html += '<li class="gap"><div><b>' + esc(g.label[lang]) + '</b><span>' + esc(g.fix[lang]) + '</span></div><em>−' + g.weight + '</em></li>';
      });
      html += '</ul>';
    } else {
      html += '<p class="allClear">' + esc(L("All ten checks pass. Print the sheet and keep it on the fridge.", "체크 열 가지가 모두 통과했습니다. 시트를 인쇄해 냉장고에 붙여 두세요.")) + '</p>';
    }

    html += '<div class="actions"><button type="button" class="btn btn--accent" data-act="print">' + esc(L("Print the emergency sheet", "응급 시트 인쇄")) + '</button>' +
      '<button type="button" class="btn" data-act="ics">' + esc(L("Calendar (.ics)", "캘린더 (.ics)")) + '</button></div>';
    return html;
  }

  /* ---------- week panels ---------- */

  function renderSchedule(res) {
    var out = $("#schedOut"), sub = $("#schedSub");
    if (res.schedule.length) {
      out.innerHTML = res.schedule.map(function (s) {
        return '<li><time>' + esc(C.timeLabel(s.time, state.lang)) + '</time><span><span class="medName">' + esc(s.med || L("Medicine", "약")) +
          '</span>' + (s.purpose ? ' <span class="dose">' + esc(s.purpose) + '</span>' : "") + '</span><span class="dose">' + esc(s.dose) + '</span></li>';
      }).join("");
      sub.textContent = L(res.dosesToday + " doses a day across " + res.activeMeds.length + (res.activeMeds.length === 1 ? " medicine" : " medicines"),
        "하루 " + res.dosesToday + "회, 약 " + res.activeMeds.length + "종");
    } else {
      out.innerHTML = '<li><p class="emptyNote">' + esc(L(res.noMeds ? "No regular medicines." : "No medicine times yet. Add a medicine in the Medicines tab.", res.noMeds ? "정기 복용 약이 없습니다." : "아직 복용 시간이 없습니다. 약 탭에서 약을 추가하세요.")) + '</p></li>';
      sub.textContent = "";
    }
  }

  function renderVisits(res) {
    var out = $("#visitOut"), sub = $("#visitSub");
    if (res.upcoming.length) {
      out.innerHTML = res.upcoming.slice(0, 5).map(function (v) {
        var title = [v.provider, v.reason].filter(Boolean).join(" · ") || L("Appointment", "예약");
        var s = [v.date ? shortDate(v.date) : "", v.time ? C.timeLabel(v.time, state.lang) : "", v.place].filter(Boolean).join(" · ");
        if (v.companion) s += " · " + L("with ", "동행 ") + v.companion;
        return '<li><div><span class="t">' + esc(title) + '</span><span class="s">' + esc(s) + '</span></div><span class="r' + (v.soon ? " due" : "") + '">' + esc(relDays(v.days)) + '</span></li>';
      }).join("");
      var nx = res.nextVisit;
      sub.textContent = nx ? L("Next " + relDays(nx.days) + (res.upcoming.length > 1 ? " · " + (res.upcoming.length - 1) + " more" : ""), "다음 진료 " + relDays(nx.days) + (res.upcoming.length > 1 ? " · 그 밖에 " + (res.upcoming.length - 1) + "건" : "")) : "";
    } else {
      out.innerHTML = '<li><p class="emptyNote">' + esc(L("No upcoming appointment. Add the next visit in the Visits tab.", "예정된 진료가 없습니다. 진료 탭에서 다음 예약을 넣으세요.")) + '</p></li>';
      sub.textContent = "";
    }
  }

  function renderRefills(res) {
    var out = $("#refillOut"), sub = $("#refillSub");
    if (res.refills.length) {
      out.innerHTML = res.refills.map(function (m) {
        var cls = m.status === "overdue" || m.status === "soon" ? " due" : " ok";
        var right = relDays(m.days);
        return '<li><div><span class="t">' + esc(m.name || L("Medicine", "약")) + (m.dose ? " " + esc(m.dose) : "") + '</span><span class="s">' + esc(shortDate(m.refillDate)) + '</span></div><span class="r' + cls + '">' + esc(right) + '</span></li>';
      }).join("");
      sub.textContent = L(res.refillOverdue.length + " overdue · " + res.refillSoon.length + " due within " + C.REFILL_WINDOW + " days",
        res.refillOverdue.length + "건 지남 · " + C.REFILL_WINDOW + "일 안에 " + res.refillSoon.length + "건");
    } else {
      out.innerHTML = '<li><p class="emptyNote">' + esc(L("No refill dates set. Add one to each medicine that runs out.", "처방일이 없습니다. 떨어지는 약마다 날짜를 넣으세요.")) + '</p></li>';
      sub.textContent = "";
    }
  }

  function renderRoles(res) {
    var out = $("#rolesOut"), sub = $("#rolesSub");
    var byRole = {};
    res.team.forEach(function (t) { if (t.name || t.phone) (byRole[t.role] = byRole[t.role] || []).push(t); });
    out.innerHTML = C.ROLES.map(function (r) {
      var list = byRole[r.id] || [];
      var names = [];
      list.forEach(function (t) {
        var s = t.name || t.phone;
        if (t.name && t.phone) s += " · " + t.phone;
        if (t.days) s += " · " + t.days;
        names.push(s);
      });
      return '<div class="role' + (list.length ? "" : " empty") + '"><b>' + esc(r[state.lang]) + '</b><span>' +
        esc(list.length ? names.join(" / ") : L("nobody yet", "아직 없음")) + '</span></div>';
    }).join("");
    sub.textContent = L(res.rolesCovered.length + " of " + C.ROLES.length + " roles covered", C.ROLES.length + "개 역할 중 " + res.rolesCovered.length + "개 정해짐");
  }

  function renderCosts(res) {
    var kv = $("#costKv"), bars = $("#costOut"), sub = $("#costSub");
    var cur = res.currency;
    kv.innerHTML =
      '<dt>' + esc(L("Total so far", "지금까지 합계")) + '</dt><dd>' + esc(C.money(res.costs.total, cur)) + '</dd>' +
      '<dt>' + esc(L("This month", "이번 달")) + '</dt><dd>' + esc(C.money(res.costs.month, cur)) + '</dd>' +
      '<dt>' + esc(L("Not claimed back", "아직 돌려받지 못함")) + '</dt><dd>' + esc(C.money(res.costs.unreimbursed, cur)) + '</dd>' +
      '<dt>' + esc(L("Entries", "기록")) + '</dt><dd>' + res.expenses.length + '</dd>';
    if (res.costs.byCategory.length) {
      var max = res.costs.byCategory[0].amount || 1;
      bars.innerHTML = res.costs.byCategory.map(function (c) {
        var cat = C.categoryById(c.id);
        return '<div class="costBar"><span>' + esc(cat ? cat[state.lang] : c.id) + '</span><span class="bar"><i style="width:' + Math.max(4, Math.round(c.amount / max * 100)) + '%"></i></span><b>' + esc(C.money(c.amount, cur)) + '</b></div>';
      }).join("");
      sub.textContent = L(res.expenses.length + " entries · " + cur, res.expenses.length + "건 · " + cur);
    } else {
      bars.innerHTML = '<p class="emptyNote">' + esc(L("No costs recorded yet.", "아직 기록한 비용이 없습니다.")) + '</p>';
      sub.textContent = L("Currency " + cur, "통화 " + cur);
    }
  }

  /* ---------- the sheet ---------- */

  function buildSheetHtml(res) {
    var lang = state.lang;
    var p = res.person, ins = res.insurance;
    function none(t) { return '<span class="none">' + esc(t) + '</span>'; }
    var h = "";
    h += '<h1>' + esc(L("Emergency care sheet", "응급 돌봄 한 장")) + '</h1>';
    h += '<div class="topline">';
    h += '<div class="who"><b>' + esc(p.name || L("Name not filled in", "이름 미입력")) + '</b><span>' +
      esc([p.relation, p.dob ? L("Born ", "생년월일 ") + p.dob : "", p.blood ? L("Blood ", "혈액형 ") + p.blood : ""].filter(Boolean).join(" · ")) + '</span></div>';
    h += '<div class="stamp">' + esc(L("First call", "첫 연락")) + '<b>' +
      esc(res.firstCall ? res.firstCall.name + " " + res.firstCall.phone : L("not recorded", "미기록")) + '</b>' +
      esc(res.firstCall ? (res.firstCall.relation || "") + (res.firstCall.days ? " · " + res.firstCall.days : "") : "") +
      '</div>';
    h += '</div>';

    h += '<div class="grid2">';
    h += '<div class="block">';
    h += '<h2>' + esc(L("Allergies", "알레르기")) + '</h2>';
    h += '<div class="allergy">' + (p.noAllergies ? esc(L("No known allergies", "알레르기 없음")) : (p.allergies ? '<span class="none">' + esc(p.allergies) + '</span>' : none(L("NOT RECORDED", "기록 안 됨")))) + '</div>';
    h += '<h2>' + esc(L("Ongoing conditions", "지병")) + '</h2>';
    h += '<div>' + (p.noConditions ? esc(L("None", "없음")) : (p.conditions ? esc(p.conditions) : none(L("Not recorded", "기록 없음")))) + '</div>';
    if (p.notes) {
      h += '<h2>' + esc(L("What to know", "꼭 알아야 할 점")) + '</h2><div>' + esc(p.notes) + '</div>';
    }
    h += '</div>';

    h += '<div class="block">';
    h += '<h2>' + esc(L("Insurance & doctors", "보험과 의료진")) + '</h2>';
    h += '<div class="lineRow"><span>' + esc(L("Plan", "보험")) + '</span><div>' + esc(ins.plan || "—") + (ins.memberId ? " · " + esc(ins.memberId) : "") + '</div></div>';
    if (ins.phone) h += '<div class="lineRow"><span>' + esc(L("Insurer", "보험사")) + '</span><div class="phone">' + esc(ins.phone) + '</div></div>';
    h += '<div class="lineRow"><span>' + esc(L("Pharmacy", "약국")) + '</span><div>' + esc(ins.pharmacy || "—") + (ins.pharmacyPhone ? ' · <span class="phone">' + esc(ins.pharmacyPhone) + '</span>' : "") + '</div></div>';
    h += '<div class="lineRow"><span>' + esc(L("Doctor", "주치의")) + '</span><div>' + esc(p.doctor || "—") + (p.doctorPhone ? ' · <span class="phone">' + esc(p.doctorPhone) + '</span>' : "") + '</div></div>';
    h += '</div></div>';

    h += '<h2>' + esc(L("Medicines · dose · times · refill", "약 · 용량 · 시간 · 처방일")) + '</h2>';
    if (res.activeMeds.length) {
      h += '<table><thead><tr><th>' + esc(L("Medicine", "약")) + '</th><th>' + esc(L("Dose", "용량")) + '</th><th>' + esc(L("Times", "복용 시간")) + '</th><th>' + esc(L("For", "목적")) + '</th><th>' + esc(L("Refill", "처방일")) + '</th></tr></thead><tbody>';
      res.activeMeds.forEach(function (m) {
        h += '<tr><td>' + esc(m.name || "—") + '</td><td>' + esc(m.dose || none(L("missing", "미기록"))) + '</td><td>' +
          esc(m.times.length ? m.times.map(function (t) { return C.timeLabel(t, lang); }).join(", ") : L("missing", "미기록")) + '</td><td>' +
          esc(m.purpose || "") + '</td><td>' + esc(m.refillDate ? shortDate(m.refillDate) : "") + '</td></tr>';
      });
      h += '</tbody></table>';
    } else {
      h += '<div>' + none(res.noMeds ? L("No regular medicines.", "정기 복용 약 없음.") : L("No medicines recorded.", "기록된 약 없음.")) + '</div>';
    }

    h += '<div class="grid2">';
    h += '<div>';
    h += '<h2>' + esc(L("Who to call", "연락할 사람")) + '</h2>';
    if (res.team.length) {
      h += '<table><tbody>';
      res.team.forEach(function (t) {
        var r = C.roleById(t.role);
        h += '<tr><td>' + esc(r ? r[lang] : "") + '</td><td>' + esc(t.name + (t.relation ? " (" + t.relation + ")" : "")) + (t.days ? "<br />" + esc(t.days) : "") + '</td><td class="num phone">' + esc(t.phone || "") + '</td></tr>';
      });
      h += '</tbody></table>';
    } else { h += '<div>' + none(L("No one recorded.", "기록 없음.")) + '</div>'; }

    h += '<h2>' + esc(L("Where the papers are", "서류가 있는 곳")) + '</h2>';
    if (res.docs.length) {
      h += '<table><tbody>';
      res.docs.forEach(function (d) {
        var dt = C.docTypeById(d.type);
        h += '<tr><td>' + esc(dt ? dt[lang] : "") + '<br /><span style="color:#6b665f">' + esc(d.name || "") + '</span></td><td>' + esc(d.where || "—") + (d.holder ? '<br /><span style="color:#6b665f">' + esc(L("held by ", "보관 ")) + esc(d.holder) + '</span>' : "") + '</td></tr>';
      });
      h += '</tbody></table>';
    } else { h += '<div>' + none(L("No documents recorded.", "기록 없음.")) + '</div>'; }
    h += '</div>';

    h += '<div>';
    h += '<h2>' + esc(L("Next visits", "다음 진료")) + '</h2>';
    if (res.upcoming.length) {
      h += '<table><tbody>';
      res.upcoming.slice(0, 4).forEach(function (v) {
        h += '<tr><td class="phone">' + esc(shortDate(v.date)) + (v.time ? "<br />" + esc(C.timeLabel(v.time, lang)) : "") + '</td><td>' +
          esc([v.provider, v.reason].filter(Boolean).join(" · ")) + (v.place ? '<br /><span style="color:#6b665f">' + esc(v.place) + '</span>' : "") +
          (v.companion ? '<br /><span style="color:#6b665f">' + esc(L("With ", "동행 ")) + esc(v.companion) + '</span>' : "") + '</td></tr>';
      });
      h += '</tbody></table>';
    } else { h += '<div>' + none(L("No upcoming appointment.", "예정된 진료 없음.")) + '</div>'; }

    h += '<h2>' + esc(L("Questions to ask", "물어볼 질문")) + '</h2>';
    if (res.openQuestions.length) {
      h += '<ol class="qs">';
      res.openQuestions.slice(0, 8).forEach(function (q) { h += '<li>' + esc(q.text) + (q.who ? ' <span style="color:#6b665f">(' + esc(q.who) + ')</span>' : "") + '</li>'; });
      h += '</ol>';
    } else { h += '<div>' + none(L("No open questions.", "아직 질문 없음.")) + '</div>'; }
    h += '</div></div>';

    h += '<p class="foot">' + esc(L("Built by Care on " + longDate(res.today) + " from facts typed by hand. Carry the insurance card and photo ID as well. Care is a record desk, not medical advice; in an emergency call your local emergency number.",
      longDate(res.today) + "에 직접 적은 내용으로 Care가 만들었습니다. 보험증과 신분증도 함께 챙기세요. Care는 기록 데스크이며 의학적 조언이 아닙니다. 응급 상황이면 지역 응급 번호로 전화하세요.")) + '</p>';
    return h;
  }

  function renderSheet(res) {
    var html = buildSheetHtml(res);
    var prev = $("#sheetPreview");
    if (prev) prev.innerHTML = html;
    var ps = $("#printSheet");
    if (ps) ps.innerHTML = html;
  }

  /* ---------- render all ---------- */

  function renderAll() {
    var res = current();
    $("#verdict").innerHTML = verdictHtml(res);
    renderSchedule(res);
    renderVisits(res);
    renderRefills(res);
    renderRoles(res);
    renderCosts(res);
    renderSheet(res);

    $("#tabN-meds").textContent = res.meds.length;
    $("#tabN-visits").textContent = res.upcoming.length + (res.openQuestions.length ? "+" + res.openQuestions.length : "");
    $("#tabN-team").textContent = res.team.length + "/" + res.docs.length;
    $("#tabN-costs").textContent = res.expenses.length;
    $("#medCount").textContent = L(res.activeMeds.length + " active", res.activeMeds.length + "종 복용");
    $("#visitCount").textContent = L(res.upcoming.length + " upcoming", "예정 " + res.upcoming.length + "건");
    $("#qCount").textContent = L(res.openQuestions.length + " open", "아직 " + res.questions.length + "개 중 " + res.openQuestions.length + "개");
    $("#teamCount").textContent = L(res.team.length + " people", res.team.length + "명");
    $("#docCount").textContent = L(res.docs.length + " documents", res.docs.length + "건");
    $("#costCount").textContent = L(res.expenses.length + " entries", res.expenses.length + "건");
  }

  /* ---------- language + tabs ---------- */

  function applyLang(next) {
    state.lang = next === "ko" ? "ko" : "en";
    state.input.lang = state.lang;
    document.documentElement.lang = state.lang;
    $$("[data-en]").forEach(function (el) {
      var v = el.getAttribute("data-" + state.lang);
      if (v !== null) el.textContent = v;
    });
    $$("[data-ph-en]").forEach(function (el) {
      var v = el.getAttribute("data-ph-" + state.lang);
      if (v !== null) el.setAttribute("placeholder", v);
    });
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
    document.title = TITLES[state.lang];
    if (state.exampleId) {
      var ex = C.examples(state.lang, today()).filter(function (e) { return e.id === state.exampleId; })[0];
      if (ex) {
        var keep = state.lang;
        state.input = sanitize(JSON.parse(JSON.stringify(ex.input)));
        state.input.lang = keep;
      }
    }
    syncInputs();
    renderRows();
    renderExamples();
    renderAll();
  }

  function setTab(name) {
    state.tab = name;
    $$(".tab").forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.setAttribute("tabindex", on ? "0" : "-1");
    });
    $$(".tabpane").forEach(function (p) { p.hidden = p.id !== "pane-" + name; });
  }

  /* ---------- downloads ---------- */

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
      return true;
    } catch (e) { return false; }
  }

  function doIcs() {
    var out = C.ics(buildInput());
    download("care-calendar.ics", out.text, "text/calendar;charset=utf-8");
  }

  function doPrint() {
    renderSheet(current());
    try { window.print(); } catch (e) { /* ignore */ }
  }

  /* ---------- rows: add, delete, edit ---------- */

  function addRow(kind) {
    var inp = state.input;
    if (kind === "meds") {
      if (inp.meds.length >= 60) return;
      inp.meds.push({ id: uid(), name: "", dose: "", times: "", purpose: "", prescriber: "", refillDate: "", active: true });
    } else if (kind === "visits") {
      if (inp.visits.length >= 60) return;
      inp.visits.push({ id: uid(), date: "", time: "", provider: "", place: "", reason: "", companion: "" });
    } else if (kind === "questions") {
      if (inp.questions.length >= 80) return;
      inp.questions.push({ id: uid(), text: "", who: "", asked: false });
    } else if (kind === "team") {
      if (inp.team.length >= 40) return;
      inp.team.push({ id: uid(), name: "", relation: "", phone: "", role: inp.team.length === 0 ? "emergency" : "backup", days: "" });
    } else if (kind === "docs") {
      if (inp.docs.length >= 60) return;
      inp.docs.push({ id: uid(), type: "other", name: "", where: "", holder: "" });
    } else if (kind === "expenses") {
      if (inp.expenses.length >= 200) return;
      inp.expenses.push({ id: uid(), date: today(), category: "medication", amount: 0, paidBy: "", note: "", reimbursed: false });
    }
    state.exampleId = null;
    renderRows();
    renderExamples();
    renderAll();
    save();
    var box = $("#" + (kind === "expenses" ? "costRows" : kind === "questions" ? "qRows" : kind === "team" ? "teamRows" : kind === "docs" ? "docRows" : kind + "Rows"));
    if (box) {
      var rows = box.querySelectorAll(".row");
      var last = rows[rows.length - 1];
      if (last) { var first = last.querySelector("input, select"); if (first) first.focus(); }
    }
  }

  function delRow(kind, idx) {
    var arr = state.input[kind];
    if (!arr || idx < 0 || idx >= arr.length) return;
    arr.splice(idx, 1);
    state.exampleId = null;
    renderRows();
    renderExamples();
    renderAll();
    save();
  }

  function onFieldEdit(el) {
    var rowKind = el.getAttribute("data-row");
    var idx = Number(el.getAttribute("data-idx"));
    var field = el.getAttribute("data-field");
    var arr = state.input[rowKind];
    if (!arr || !arr[idx]) return;
    if (el.type === "checkbox") arr[idx][field] = el.checked;
    else if (el.type === "number") arr[idx][field] = C.num(el.value);
    else arr[idx][field] = el.value;
    state.exampleId = null;
    renderAll();
    save();
  }

  /* ---------- import ---------- */

  function importFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        var raw = parsed && parsed.data ? parsed.data : parsed;
        if (!raw || typeof raw !== "object") throw new Error("bad");
        state.input = sanitize(raw);
        state.input.lang = state.lang;
        state.exampleId = null;
        syncInputs();
        renderRows();
        renderExamples();
        renderAll();
        save();
      } catch (e) {
        try { window.alert(L("That file could not be read as a Care backup.", "Care 백업 파일로 읽을 수 없습니다.")); } catch (e2) {}
      }
    };
    reader.readAsText(file);
  }

  /* ---------- events ---------- */

  function bind() {
    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); save(); });
    });

    $$(".tab").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
      b.addEventListener("keydown", function (e) {
        var keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
        if (keys.indexOf(e.key) === -1) return;
        e.preventDefault();
        var tabs = $$(".tab");
        var i = tabs.indexOf(b);
        if (e.key === "ArrowRight") i = (i + 1) % tabs.length;
        if (e.key === "ArrowLeft") i = (i - 1 + tabs.length) % tabs.length;
        if (e.key === "Home") i = 0;
        if (e.key === "End") i = tabs.length - 1;
        tabs[i].focus(); setTab(tabs[i].getAttribute("data-tab"));
      });
    });

    document.addEventListener("input", function (e) {
      var el = e.target;
      if (!el || !el.getAttribute) return;
      if (el.getAttribute("data-bind")) {
        var path = el.getAttribute("data-bind");
        pathSet(path, el.type === "checkbox" ? el.checked : el.value);
        state.exampleId = null;
        renderExamples();
        if (path === "currency") { renderAll(); }
        else renderAll();
        save();
        return;
      }
      if (el.getAttribute("data-row")) onFieldEdit(el);
    });

    document.addEventListener("change", function (e) {
      var el = e.target;
      if (!el || !el.getAttribute) return;
      if (el.getAttribute("data-row")) { onFieldEdit(el); return; }
      if (el.getAttribute("data-bind")) {
        pathSet(el.getAttribute("data-bind"), el.type === "checkbox" ? el.checked : el.value);
        state.exampleId = null;
        renderExamples();
        renderAll();
        save();
      }
    });

    document.addEventListener("click", function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var del = t.closest("[data-del]");
      if (del) { delRow(del.getAttribute("data-del"), Number(del.getAttribute("data-idx"))); return; }
      var act = t.closest("[data-act]");
      if (act) {
        if (act.getAttribute("data-act") === "print") doPrint();
        if (act.getAttribute("data-act") === "ics") doIcs();
      }
    });

    ["meds", "visits", "questions", "team", "docs", "expenses"].forEach(function (k) {
      var id = k === "meds" ? "#addMed" : k === "visits" ? "#addVisit" : k === "questions" ? "#addQ" : k === "team" ? "#addTeam" : k === "docs" ? "#addDoc" : "#addCost";
      var btn = $(id);
      if (btn) btn.addEventListener("click", function () { addRow(k); });
    });

    $("#printBtn").addEventListener("click", doPrint);
    $("#printBtn2").addEventListener("click", doPrint);
    $("#icsBtn").addEventListener("click", doIcs);
    $("#medsCsvBtn").addEventListener("click", function () { download("care-medicines.csv", C.csvMeds(buildInput()), "text/csv;charset=utf-8"); });
    $("#visitsCsvBtn").addEventListener("click", function () { download("care-visits.csv", C.csvVisits(buildInput()), "text/csv;charset=utf-8"); });
    $("#costsCsvBtn").addEventListener("click", function () { download("care-costs.csv", C.csvCosts(buildInput()), "text/csv;charset=utf-8"); });
    $("#jsonBtn").addEventListener("click", function () {
      var payload = { app: "Care", version: 1, exportedAt: new Date().toISOString(), data: buildInput() };
      download("care-backup.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
    });
    $("#importFile").addEventListener("change", function (e) {
      importFile(e.target.files && e.target.files[0]);
      e.target.value = "";
    });
    $("#clearBtn").addEventListener("click", function () {
      var ok = true;
      try { ok = window.confirm(L("Clear the whole brief from this browser? Export a backup first if you want to keep it.", "이 브라우저에서 브리프 전체를 지울까요? 보관하려면 먼저 백업을 내려받으세요.")); } catch (e) {}
      if (!ok) return;
      state.input = C.emptyInput(today());
      state.input.lang = state.lang;
      state.exampleId = null;
      syncInputs();
      renderRows();
      renderExamples();
      renderAll();
      save();
    });

    if ("serviceWorker" in navigator) {
      try {
        navigator.serviceWorker.register("./sw.js").catch(function () {});
      } catch (e) {}
    }
  }

  /* ---------- start ---------- */

  function init() {
    var loaded = load();
    if (!loaded) {
      var ex = C.examples(state.lang, today())[0];
      if (ex) {
        state.input = sanitize(JSON.parse(JSON.stringify(ex.input)));
        state.exampleId = ex.id;
      }
    }
    if (state.input.lang) state.lang = state.input.lang;
    applyLang(state.lang);
    setTab(state.tab);
    bind();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
