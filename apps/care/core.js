/* ------------------------------------------------------------------
   Care: core engine (original, dependency-free, no network).

   A family care brief is one person's medical and daily-life facts,
   kept in one place: allergies, conditions, medicines and their times,
   refills, appointments, the questions for the next visit, who does
   which job, where the papers are, and what it has cost so far.

   Care runs a rule desk on the facts that are typed in. It does not read
   a record, does not diagnose anything and does not contact anyone.
   The readiness score is a checklist score, not a medical judgement.
   Nothing leaves the tab.

   Exported as `CareCore` in the browser and as a CommonJS module for
   the test runner.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CareCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- constants ---------- */

  var REFILL_WINDOW = 14;   /* days before a refill date that count as due soon */
  var VISIT_SOON = 7;       /* days before a visit that count as soon */
  var QS_BEFORE_VISIT = 3;  /* questions we want written before a visit */
  var ARRAY_CAP = 80;       /* rows kept per list on import */

  var ROLES = [
    { id: "emergency", en: "First call", ko: "첫 연락" },
    { id: "meds", en: "Medications", ko: "복약" },
    { id: "visits", en: "Appointments", ko: "예약·동행" },
    { id: "transport", en: "Transport", ko: "이동" },
    { id: "bills", en: "Bills & insurance", ko: "비용·보험" },
    { id: "errands", en: "Errands & meals", ko: "심부름·식사" },
    { id: "backup", en: "Backup", ko: "예비" }
  ];

  var CATEGORIES = [
    { id: "medication", en: "Medication", ko: "약값" },
    { id: "clinic", en: "Clinic & hospital", ko: "병원·진료" },
    { id: "dental", en: "Dental & vision", ko: "치과·안과" },
    { id: "homecare", en: "Home care & help", ko: "재가 돌봄" },
    { id: "transport", en: "Transport", ko: "이동" },
    { id: "equipment", en: "Equipment", ko: "기구·용품" },
    { id: "insurance", en: "Insurance", ko: "보험" },
    { id: "other", en: "Other", ko: "기타" }
  ];

  var DOC_TYPES = [
    { id: "insurance", en: "Insurance card", ko: "보험증" },
    { id: "id", en: "Photo ID", ko: "신분증" },
    { id: "medlist", en: "Medication list", ko: "복약 목록" },
    { id: "directive", en: "Advance directive", ko: "사전연명의료의향서" },
    { id: "poa", en: "Power of attorney", ko: "위임장" },
    { id: "will", en: "Will", ko: "유언장" },
    { id: "deeds", en: "Deeds & policies", ko: "계약서·증권" },
    { id: "other", en: "Other", ko: "기타" }
  ];

  var CURRENCIES = {
    USD: { symbol: "$", decimals: 2 },
    GBP: { symbol: "£", decimals: 2 },
    EUR: { symbol: "€", decimals: 2 },
    CAD: { symbol: "C$", decimals: 2 },
    AUD: { symbol: "A$", decimals: 2 },
    KRW: { symbol: "₩", decimals: 0 }
  };

  var GRADES = [
    { id: "er", min: 90, en: "ER ready", ko: "응급실 준비 완료", line: { en: "One page, and it answers what they will ask.", ko: "한 장이면 응급실에서 묻는 것에 답할 수 있습니다." } },
    { id: "almost", min: 65, en: "Almost there", ko: "거의 다 됨", line: { en: "The frame is there. A few lines are still blank.", ko: "틀은 갖춰졌습니다. 몇 줄만 비어 있습니다." } },
    { id: "thin", min: 35, en: "A thin file", ko: "빈약한 파일", line: { en: "The important half is still missing.", ko: "중요한 절반이 아직 비어 있습니다." } },
    { id: "start", min: 0, en: "Start here", ko: "여기서 시작", line: { en: "Three answers get you started today.", ko: "오늘 세 가지만 적으면 시작됩니다." } }
  ];

  function L(lang, en, ko) { return lang === "ko" ? ko : en; }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function trim(v) { return v === null || v === undefined ? "" : String(v).replace(/^\s+|\s+$/g, ""); }

  /* ---------- dates ---------- */

  function isoToUTC(iso) {
    var p = String(iso || "").split("-");
    if (p.length !== 3) return null;
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    if (!(y > 1900 && y < 2200 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    var t = Date.UTC(y, m - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return t;
  }

  function validDate(iso) { return isoToUTC(iso) !== null; }

  function addDays(iso, n) {
    var t = isoToUTC(iso);
    if (t === null) return null;
    return new Date(t + Math.round(Number(n) || 0) * 86400000).toISOString().slice(0, 10);
  }

  function daysBetween(a, b) {
    var A = isoToUTC(a), B = isoToUTC(b);
    if (A === null || B === null) return null;
    return Math.round((B - A) / 86400000);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  /* ---------- numbers, money, times ---------- */

  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v === null || v === undefined ? "" : v).replace(/[^0-9.\-]/g, "");
    if (!s) return 0;
    var n = parseFloat(s);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function fmtNumber(n, decimals) {
    var d = decimals === undefined ? 2 : decimals;
    var s = (Math.round((Number(n) || 0) * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d);
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  function money(n, cur) {
    var c = CURRENCIES[cur] || CURRENCIES.USD;
    return c.symbol + fmtNumber(n, c.decimals);
  }

  function parseTimes(str) {
    var out = [], seen = {};
    String(str || "").split(/[,;\/\s]+/).forEach(function (tok) {
      if (!tok) return;
      var m = /^(\d{1,2})(?:[:.h](\d{2}))?\s*(am|pm|a|p)?$/i.exec(tok);
      if (!m) return;
      var h = Number(m[1]), mi = m[2] ? Number(m[2]) : 0;
      var ap = (m[3] || "").toLowerCase();
      if (mi > 59) return;
      if (ap) {
        if (h < 1 || h > 12) return;
        if (h === 12) h = 0;
        if (ap.charAt(0) === "p") h += 12;
      } else if (h > 23) return;
      var s = pad2(h) + ":" + pad2(mi);
      if (!seen[s]) { seen[s] = 1; out.push(s); }
    });
    out.sort();
    return out;
  }

  function timeLabel(t, lang) {
    var p = String(t || "").split(":");
    var h = Number(p[0]), m = Number(p[1]) || 0;
    if (lang === "ko") return pad2(h) + ":" + pad2(m);
    var ap = h >= 12 ? "PM" : "AM";
    var hh = h % 12; if (hh === 0) hh = 12;
    return hh + ":" + pad2(m) + " " + ap;
  }

  /* ---------- lookups ---------- */

  function roleById(id) { for (var i = 0; i < ROLES.length; i++) if (ROLES[i].id === id) return ROLES[i]; return null; }
  function categoryById(id) { for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i]; return null; }
  function docTypeById(id) { for (var i = 0; i < DOC_TYPES.length; i++) if (DOC_TYPES[i].id === id) return DOC_TYPES[i]; return null; }
  function gradeFor(score) {
    for (var i = 0; i < GRADES.length; i++) if (score >= GRADES[i].min) return GRADES[i];
    return GRADES[GRADES.length - 1];
  }

  /* ---------- blank input ---------- */

  function emptyInput(today) {
    return {
      lang: "en",
      today: today || todayISO(),
      currency: "USD",
      person: {
        name: "", relation: "", dob: "", blood: "",
        allergies: "", noAllergies: false,
        conditions: "", noConditions: false,
        notes: "", doctor: "", doctorPhone: "", noMeds: false
      },
      insurance: { plan: "", memberId: "", phone: "", pharmacy: "", pharmacyPhone: "" },
      meds: [], visits: [], questions: [], team: [], docs: [], expenses: []
    };
  }

  function arr(v) { return Array.isArray(v) ? v : []; }

  /* ---------- row readers ---------- */

  function medInfo(m, today) {
    m = m || {};
    var times = parseTimes(m.times);
    var refillDate = validDate(m.refillDate) ? m.refillDate : "";
    var days = refillDate ? daysBetween(today, refillDate) : null;
    var status = days === null ? "none" : days < 0 ? "overdue" : days <= REFILL_WINDOW ? "soon" : "ok";
    var doseOk = !!trim(m.dose);
    var timeOk = times.length > 0;
    return {
      id: trim(m.id), name: trim(m.name), dose: trim(m.dose), purpose: trim(m.purpose),
      prescriber: trim(m.prescriber), times: times, refillDate: refillDate, days: days, status: status,
      doseOk: doseOk, timeOk: timeOk, complete: doseOk && timeOk, active: m.active !== false
    };
  }

  function visitInfo(v, today) {
    v = v || {};
    var date = validDate(v.date) ? v.date : "";
    var days = date ? daysBetween(today, date) : null;
    return {
      id: trim(v.id), date: date, time: trim(v.time), provider: trim(v.provider), place: trim(v.place),
      reason: trim(v.reason), companion: trim(v.companion),
      days: days, upcoming: days !== null && days >= 0, soon: days !== null && days >= 0 && days <= VISIT_SOON
    };
  }

  function teamInfo(t) {
    t = t || {};
    var role = roleById(t.role) ? t.role : "backup";
    return {
      id: trim(t.id), name: trim(t.name), relation: trim(t.relation), phone: trim(t.phone),
      role: role, days: trim(t.days)
    };
  }

  function docInfo(d) {
    d = d || {};
    return {
      id: trim(d.id), type: docTypeById(d.type) ? d.type : "other", name: trim(d.name),
      where: trim(d.where), holder: trim(d.holder)
    };
  }

  function expenseInfo(e, today) {
    e = e || {};
    var date = validDate(e.date) ? e.date : "";
    return {
      id: trim(e.id), date: date, category: categoryById(e.category) ? e.category : "other",
      amount: num(e.amount), paidBy: trim(e.paidBy), note: trim(e.note), reimbursed: e.reimbursed === true,
      inMonth: date !== "" && date.slice(0, 7) === today.slice(0, 7)
    };
  }

  /* ---------- the assessment ---------- */

  function assess(input) {
    input = input || {};
    var today = validDate(input.today) ? input.today : todayISO();
    var lang = input.lang === "ko" ? "ko" : "en";
    var cur = CURRENCIES[input.currency] ? input.currency : "USD";

    var p = input.person || {};
    var ins = input.insurance || {};
    var person = {
      name: trim(p.name), relation: trim(p.relation), dob: validDate(p.dob) ? p.dob : "", blood: trim(p.blood),
      allergies: trim(p.allergies), noAllergies: p.noAllergies === true,
      conditions: trim(p.conditions), noConditions: p.noConditions === true,
      notes: trim(p.notes), doctor: trim(p.doctor), doctorPhone: trim(p.doctorPhone)
    };
    var insurance = {
      plan: trim(ins.plan), memberId: trim(ins.memberId), phone: trim(ins.phone),
      pharmacy: trim(ins.pharmacy), pharmacyPhone: trim(ins.pharmacyPhone)
    };

    var meds = arr(input.meds).map(function (m) { return medInfo(m, today); });
    var activeMeds = meds.filter(function (m) { return m.active && (m.name || m.dose || m.times); });
    var medsIncomplete = activeMeds.filter(function (m) { return !m.complete; });
    var dosesToday = activeMeds.reduce(function (s, m) { return s + m.times.length; }, 0);
    var refills = activeMeds.filter(function (m) { return m.refillDate; }).slice().sort(function (a, b) { return a.days - b.days; });
    var refillSoon = refills.filter(function (m) { return m.status === "soon"; });
    var refillOverdue = refills.filter(function (m) { return m.status === "overdue"; });

    var visits = arr(input.visits).map(function (v) { return visitInfo(v, today); });
    var upcoming = visits.filter(function (v) { return v.upcoming; }).slice().sort(function (a, b) {
      var ka = a.date + " " + (a.time || "99:99"), kb = b.date + " " + (b.time || "99:99");
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    var nextVisit = upcoming.length ? upcoming[0] : null;

    var questions = arr(input.questions).map(function (q) {
      q = q || {};
      return { id: trim(q.id), text: trim(q.text), who: trim(q.who), asked: q.asked === true };
    }).filter(function (q) { return q.text; });
    var openQuestions = questions.filter(function (q) { return !q.asked; });
    var askedQuestions = questions.filter(function (q) { return q.asked; });

    var team = arr(input.team).map(teamInfo).filter(function (t) { return t.name || t.phone; });
    var withPhone = team.filter(function (t) { return t.name && t.phone; });
    var firstCall = null;
    for (var i = 0; i < team.length; i++) {
      if (team[i].role === "emergency" && team[i].name && team[i].phone) { firstCall = team[i]; break; }
    }
    var roleMap = {};
    team.forEach(function (t) { if (t.role && (t.name || t.phone)) roleMap[t.role] = true; });
    var rolesCovered = ROLES.filter(function (r) { return roleMap[r.id]; }).map(function (r) { return r.id; });
    var uncovered = ROLES.filter(function (r) { return !roleMap[r.id]; }).map(function (r) { return r.id; });
    var secondRole = team.filter(function (t) { return (t.name || t.phone) && t.role !== "emergency"; }).length > 0;

    var docs = arr(input.docs).map(docInfo).filter(function (d) { return d.name || d.where || d.type; });
    var hasInsuranceDoc = docs.some(function (d) { return d.type === "insurance" && d.where; });
    var hasIdDoc = docs.some(function (d) { return d.type === "id" && d.where; });

    var expenses = arr(input.expenses).map(function (e) { return expenseInfo(e, today); }).filter(function (e) { return e.amount > 0 || e.note; });
    var total = round2(expenses.reduce(function (s, e) { return s + e.amount; }, 0));
    var monthTotal = round2(expenses.reduce(function (s, e) { return s + (e.inMonth ? e.amount : 0); }, 0));
    var unreimbursed = round2(expenses.reduce(function (s, e) { return s + (!e.reimbursed ? e.amount : 0); }, 0));
    var unreimbursedCount = expenses.filter(function (e) { return !e.reimbursed && e.amount > 0; }).length;
    var catMap = {};
    expenses.forEach(function (e) {
      if (!(e.amount > 0)) return;
      if (!catMap[e.category]) catMap[e.category] = { id: e.category, amount: 0, count: 0 };
      catMap[e.category].amount = round2(catMap[e.category].amount + e.amount);
      catMap[e.category].count += 1;
    });
    var byCategory = Object.keys(catMap).map(function (k) { return catMap[k]; }).sort(function (a, b) { return b.amount - a.amount; });

    /* ---------- the checklist ---------- */

    var noMeds = p.noMeds === true || (input.person && input.person.noMeds === true) || (p.medsNone === true);
    var checks = [];
    function add(id, ok, weight, en, ko, fixEn, fixKo) {
      checks.push({
        id: id, ok: !!ok, weight: weight,
        label: { en: en, ko: ko }, fix: { en: fixEn, ko: fixKo }
      });
    }
    add("allergies", person.noAllergies || !!person.allergies, 15,
      "Allergies recorded", "알레르기 기록",
      "Write the allergies, or tick “No known allergies”.", "알레르기를 적거나 ‘알레르기 없음’에 체크하세요.");
    add("firstcall", !!firstCall, 15,
      "First person to call", "첫 번째 연락처",
      "Give one person a name, a role of First call and a phone number.", "한 사람에게 이름·첫 연락 역할·전화번호를 넣으세요.");
    add("insurance", !!(insurance.plan && insurance.memberId), 10,
      "Insurance plan and member ID", "보험과 회원 번호",
      "Add the plan name and the member or policy number.", "보험 이름과 회원·정책 번호를 넣으세요.");
    add("conditions", person.noConditions || !!person.conditions, 10,
      "Ongoing conditions recorded", "지병 기록",
      "List the main conditions, or tick “No ongoing conditions”.", "주요 지병을 적거나 ‘지병 없음’에 체크하세요.");
    add("meds", activeMeds.length === 0 ? noMeds : medsIncomplete.length === 0, 15,
      "Every medicine has a dose and a time", "모든 약에 용량과 시간",
      activeMeds.length === 0 ? "Tick “No regular medicines” under Person, or add each medicine with its dose and times." : "Fill in the dose and at least one time for every active medicine.",
      activeMeds.length === 0 ? "Person에서 ‘정기 복용 약 없음’에 체크하거나, 약마다 용량과 시간을 넣으세요." : "복용 중인 모든 약에 용량과 시간을 하나 이상 넣으세요.");
    add("pharmacy", !!(insurance.pharmacy && insurance.pharmacyPhone), 5,
      "Pharmacy with a phone number", "약국 이름과 전화번호",
      "Add the pharmacy and its number, so a refill can be called in.", "약국 이름과 번호를 넣어야 처방전을 다시 받을 수 있습니다.");
    add("clinician", !!person.doctor, 5,
      "Main clinician named", "주치의 이름",
      "Add the name of the doctor or clinic that knows them best.", "가장 잘 아는 의사·진료소 이름을 넣으세요.");
    add("team", secondRole, 10,
      "A second pair of hands", "두 번째 사람",
      "Give someone other than the first call a role, such as Medications or Transport.", "첫 연락처와 다른 사람에게 복약·이동 같은 역할을 맡기세요.");
    add("docs", hasInsuranceDoc && hasIdDoc, 5,
      "Insurance card and photo ID located", "보험증과 신분증 위치",
      "Add both documents with the place they are kept.", "두 서류를 어디에 두었는지 적으세요.");
    add("nextvisit", upcoming.length > 0, 10,
      "Next appointment on the calendar", "다음 예약 날짜",
      "Add the next visit, or the next review date, with its date.", "다음 진료나 정기 확인 날짜를 넣으세요.");

    var score = checks.reduce(function (s, c) { return s + (c.ok ? c.weight : 0); }, 0);
    var grade = gradeFor(score);
    var gaps = checks.filter(function (c) { return !c.ok; }).slice().sort(function (a, b) { return b.weight - a.weight; });

    /* ---------- flags ---------- */

    var flags = [];
    function flag(sev, en, ko, kind) { flags.push({ sev: sev, en: en, ko: ko, kind: kind || "" }); }

    if (!(person.noAllergies || person.allergies)) {
      flag("high", "No allergy record. Triage asks this first.", "알레르기 기록이 없습니다. 응급실에서 가장 먼저 묻는 항목입니다.", "allergies");
    }
    if (!firstCall) {
      flag("high", "No first call. One name and number to ring.", "첫 연락처가 없습니다. 가장 먼저 전화할 이름과 번호를 넣으세요.", "firstcall");
    }
    refillOverdue.forEach(function (m) {
      flag("high", m.name + " ran out " + Math.abs(m.days) + (Math.abs(m.days) === 1 ? " day" : " days") + " ago.",
        m.name + "이(가) " + Math.abs(m.days) + "일 전에 떨어졌습니다.", "refill");
    });
    refillSoon.forEach(function (m) {
      flag("med", m.name + " runs out in " + m.days + (m.days === 1 ? " day" : " days") + ".",
        m.name + "이(가) " + m.days + "일 뒤 떨어집니다.", "refill");
    });
    medsIncomplete.forEach(function (m) {
      if (!m.doseOk && !m.timeOk) flag("med", (m.name || "A medicine") + " has no dose and no time.", (m.name || "약") + "에 용량과 시간이 없습니다.", "meds");
      else if (!m.doseOk) flag("med", (m.name || "A medicine") + " has no dose.", (m.name || "약") + "에 용량이 없습니다.", "meds");
      else flag("med", (m.name || "A medicine") + " has no time of day.", (m.name || "약") + "에 복용 시간이 없습니다.", "meds");
    });
    if (nextVisit && nextVisit.soon && openQuestions.length < QS_BEFORE_VISIT) {
      var dn = nextVisit.days === 0 ? "today" : nextVisit.days === 1 ? "tomorrow" : "in " + nextVisit.days + " days";
      flag("med", "Visit " + dn + " with " + openQuestions.length + " question" + (openQuestions.length === 1 ? "" : "s") + " written.",
        (nextVisit.days === 0 ? "오늘" : nextVisit.days === 1 ? "내일" : nextVisit.days + "일 뒤") + " 진료인데 적어 둔 질문이 " + openQuestions.length + "개뿐입니다.", "visit");
    }
    if (nextVisit && nextVisit.soon && !nextVisit.companion) {
      flag("low", "Visit " + (nextVisit.days === 0 ? "today" : nextVisit.days === 1 ? "tomorrow" : "in " + nextVisit.days + " days") + " has no one named to go with them.",
        (nextVisit.days === 0 ? "오늘" : nextVisit.days === 1 ? "내일" : nextVisit.days + "일 뒤") + " 진료에 함께 갈 사람이 정해지지 않았습니다.", "visit");
    }
    if (unreimbursedCount > 0) {
      flag("low", unreimbursedCount + " cost" + (unreimbursedCount === 1 ? "" : "s") + " not yet claimed back, " + money(unreimbursed, cur) + ".",
        "아직 돌려받지 못한 비용 " + unreimbursedCount + "건, " + money(unreimbursed, cur) + ".", "cost");
    }
    var sevRank = { high: 0, med: 1, low: 2 };
    flags.sort(function (a, b) { return sevRank[a.sev] - sevRank[b.sev]; });

    /* ---------- today's schedule ---------- */

    var schedule = [];
    activeMeds.forEach(function (m) {
      m.times.forEach(function (t) {
        schedule.push({ time: t, med: m.name, dose: m.dose, purpose: m.purpose });
      });
    });
    schedule.sort(function (a, b) {
      var ka = a.time + " " + a.med, kb = b.time + " " + b.med;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });

    return {
      ok: true,
      lang: lang, today: today, currency: cur,
      person: person, insurance: insurance,
      meds: meds, activeMeds: activeMeds, medsIncomplete: medsIncomplete, noMeds: noMeds,
      dosesToday: dosesToday, refills: refills, refillSoon: refillSoon, refillOverdue: refillOverdue,
      schedule: schedule,
      visits: visits, upcoming: upcoming, nextVisit: nextVisit, pastVisits: visits.filter(function (v) { return v.days !== null && v.days < 0; }).length,
      questions: questions, openQuestions: openQuestions, askedQuestions: askedQuestions,
      team: team, firstCall: firstCall, rolesCovered: rolesCovered, uncovered: uncovered, secondRole: secondRole,
      docs: docs, hasInsuranceDoc: hasInsuranceDoc, hasIdDoc: hasIdDoc,
      expenses: expenses, costs: { total: total, month: monthTotal, unreimbursed: unreimbursed, unreimbursedCount: unreimbursedCount, byCategory: byCategory },
      checks: checks, score: score, grade: grade, gaps: gaps, flags: flags
    };
  }

  /* ---------- the one-page sheet text ---------- */

  function sheetData(res) {
    var lang = res.lang;
    var p = res.person;
    var who = p.name || L(lang, "Name not filled in", "이름 미입력");
    var relation = p.relation ? " (" + p.relation + ")" : "";
    var lines = {
      title: L(lang, "Emergency care sheet", "응급 돌봄 한 장"),
      who: who + relation,
      dob: p.dob ? L(lang, "Date of birth", "생년월일") + " " + p.dob : "",
      blood: p.blood ? L(lang, "Blood type", "혈액형") + " " + p.blood : "",
      allergies: p.noAllergies ? L(lang, "No known allergies", "알레르기 없음") : (p.allergies || L(lang, "Not recorded", "기록 없음")),
      conditions: p.noConditions ? L(lang, "No ongoing conditions", "지병 없음") : (p.conditions || L(lang, "Not recorded", "기록 없음")),
      notes: p.notes,
      firstCall: res.firstCall ? res.firstCall.name + (res.firstCall.relation ? " (" + res.firstCall.relation + ")" : "") + " " + res.firstCall.phone : L(lang, "Not recorded", "기록 없음")
    };
    return lines;
  }

  /* ---------- iCalendar ---------- */

  function icsEscape(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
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
    var out = [], cur = "", curBytes = 0;
    for (var i = 0; i < line.length; i++) {
      var cp = line.codePointAt(i);
      var ch = String.fromCodePoint(cp);
      if (cp > 0xFFFF) i++;
      var b = cp <= 0x7F ? 1 : cp <= 0x7FF ? 2 : cp <= 0xFFFF ? 3 : 4;
      if (curBytes + b > 73) { out.push(cur); cur = " " + ch; curBytes = 1 + b; }
      else { cur += ch; curBytes += b; }
    }
    out.push(cur);
    return out.join("\r\n");
  }

  function compactDate(iso) { return String(iso || "").replace(/-/g, ""); }

  function ics(input) {
    var res = assess(input);
    var lang = res.lang;
    var stamp = compactDate(res.today) + "T000000Z";
    var who = res.person.name || L(lang, "Care", "돌봄");
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Care//Family care desk//" + lang.toUpperCase(),
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEscape(L(lang, "Care: " + who, "돌봄: " + who))
    ];
    var count = 0;

    res.upcoming.forEach(function (v) {
      var d = compactDate(v.date);
      var hh = "09", mm = "00";
      var m = /^(\d{1,2}):(\d{2})/.exec(v.time || "");
      if (m) { hh = pad2(Number(m[1])); mm = m[2]; }
      var start = d + "T" + hh + mm + "00";
      var endH = Number(hh), endM = Number(mm) + 45;
      if (endM >= 60) { endH += 1; endM -= 60; }
      var end = d + "T" + pad2(endH) + pad2(endM) + "00";
      var summary = L(lang, "Visit: ", "진료: ") + (v.provider || v.reason || L(lang, "appointment", "예약"));
      if (v.provider && v.reason) summary += ", " + v.reason;
      var descParts = [];
      if (v.place) descParts.push(v.place);
      if (v.companion) descParts.push(L(lang, "Going with them: ", "동행: ") + v.companion);
      if (res.openQuestions.length) {
        descParts.push(L(lang, "Questions to ask:", "물어볼 질문:"));
        res.openQuestions.slice(0, 10).forEach(function (q) { descParts.push("- " + q.text); });
      }
      lines.push("BEGIN:VEVENT");
      lines.push("UID:care-visit-" + (v.id || d) + "-" + d + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART:" + start);
      lines.push("DTEND:" + end);
      lines.push("SUMMARY:" + icsEscape(summary));
      if (descParts.length) lines.push("DESCRIPTION:" + icsEscape(descParts.join("\n")));
      lines.push("BEGIN:VALARM");
      lines.push("TRIGGER:-P1D");
      lines.push("ACTION:DISPLAY");
      lines.push("DESCRIPTION:" + icsEscape(L(lang, "Visit tomorrow: ", "내일 진료: ") + (v.provider || v.reason || "")));
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
      count++;
    });

    res.refills.forEach(function (m) {
      var d = compactDate(m.refillDate);
      var summary = L(lang, "Refill: ", "처방 재발급: ") + (m.name || "medicine") + (m.dose ? " " + m.dose : "");
      var desc = L(lang, "Call the pharmacy today: ", "오늘 약국에 전화하세요: ") + (res.insurance.pharmacy || "") +
        (res.insurance.pharmacyPhone ? " " + res.insurance.pharmacyPhone : "");
      lines.push("BEGIN:VEVENT");
      lines.push("UID:care-refill-" + (m.id || d) + "-" + d + "@kmisuk9999-stack.github.io");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + d);
      lines.push("DTEND;VALUE=DATE:" + compactDate(addDays(m.refillDate, 1)));
      lines.push("SUMMARY:" + icsEscape(summary));
      lines.push("DESCRIPTION:" + icsEscape(desc));
      lines.push("BEGIN:VALARM");
      lines.push("TRIGGER:-P3D");
      lines.push("ACTION:DISPLAY");
      lines.push("DESCRIPTION:" + icsEscape(L(lang, "Refill in 3 days: ", "3일 뒤 처방 재발급: ") + (m.name || "")));
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
      count++;
    });

    lines.push("END:VCALENDAR");
    var out = lines.map(foldLine).join("\r\n") + "\r\n";
    return { text: out, events: count, bytes: utf8Len(out) };
  }

  /* ---------- CSV ---------- */

  function csvCell(v) {
    var s = v === null || v === undefined ? "" : String(v);
    if (/[",\r\n]/.test(s)) return "\"" + s.replace(/"/g, "\"\"") + "\"";
    return s;
  }

  function csvFrom(rows) {
    return "\uFEFF" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n") + "\r\n";
  }

  function csvMeds(input) {
    var res = assess(input);
    var lang = res.lang;
    var head = lang === "ko"
      ? ["약 이름", "용량", "시간", "목적", "처방의", "재발급일", "상태", "복용 중"]
      : ["Medicine", "Dose", "Times", "Purpose", "Prescriber", "Refill date", "Status", "Active"];
    var rows = [head];
    res.meds.forEach(function (m) {
      rows.push([m.name, m.dose, m.times.map(function (t) { return timeLabel(t, lang); }).join(" / "),
        m.purpose, m.prescriber, m.refillDate, m.active ? (m.status === "none" ? "" : m.status) : "stopped", m.active ? "yes" : "no"]);
    });
    return csvFrom(rows);
  }

  function csvCosts(input) {
    var res = assess(input);
    var lang = res.lang;
    var head = lang === "ko"
      ? ["날짜", "항목", "금액", "결제한 사람", "돌려받음", "메모"]
      : ["Date", "Category", "Amount", "Paid by", "Reimbursed", "Note"];
    var rows = [head];
    res.expenses.forEach(function (e) {
      var c = categoryById(e.category);
      rows.push([e.date, c ? c[lang] : e.category, e.amount, e.paidBy, e.reimbursed ? "yes" : "no", e.note]);
    });
    return csvFrom(rows);
  }

  function csvVisits(input) {
    var res = assess(input);
    var lang = res.lang;
    var head = lang === "ko"
      ? ["날짜", "시간", "의사·기관", "장소", "이유", "동행"]
      : ["Date", "Time", "Provider", "Place", "Reason", "Going with them"];
    var rows = [head];
    res.visits.slice().sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; }).forEach(function (v) {
      rows.push([v.date, v.time, v.provider, v.place, v.reason, v.companion]);
    });
    return csvFrom(rows);
  }

  /* ---------- worked examples ---------- */

  function exampleDefs(lang, today) {
    today = validDate(today) ? today : todayISO();
    var ko = lang === "ko";
    var d = function (n) { return addDays(today, n); };

    var fall = {
      id: "fall",
      name: ko ? "마가렛, 78세 · 낙상 뒤" : "Margaret, 78 · after the fall",
      input: {
        lang: lang, today: today, currency: "USD",
        person: {
          name: ko ? "마가렛 엘리스" : "Margaret Ellis", relation: ko ? "어머니" : "Mom",
          dob: "1947-03-12", blood: "O+",
          allergies: ko ? "페니실린(발진)" : "Penicillin (rash)", noAllergies: false,
          conditions: ko ? "심방세동, 고혈압" : "Atrial fibrillation, high blood pressure", noConditions: false,
          notes: ko ? "오른쪽 귀가 잘 안 들림. 보행기 사용. 러시아워 이후에는 두통을 가끔 호소함."
            : "Hard of hearing on the right. Walks with a frame. Gets headaches in the late afternoon.",
          doctor: ko ? "프리야 나이어" : "Dr. Priya Nair", doctorPhone: "(555) 010-3300",
          noMeds: false
        },
        insurance: {
          plan: "Medicare Advantage (Aetna)", memberId: "H123456789", phone: "1-800-555-0142",
          pharmacy: ko ? "코너 약국" : "Corner Pharmacy", pharmacyPhone: "(555) 010-2233"
        },
        meds: [
          { id: "m1", name: "Apixaban", dose: "5 mg", times: "8:00, 20:00", purpose: ko ? "혈전 예방" : "Blood thinner", prescriber: "Dr. Nair", refillDate: d(5), active: true },
          { id: "m2", name: "Metoprolol", dose: "25 mg", times: "8:00", purpose: ko ? "심박수·혈압" : "Heart rate and blood pressure", prescriber: "Dr. Nair", refillDate: d(19), active: true },
          { id: "m3", name: "Atorvastatin", dose: "20 mg", times: "20:00", purpose: ko ? "콜레스테롤" : "Cholesterol", prescriber: "Dr. Nair", refillDate: d(-2), active: true },
          { id: "m4", name: "Vitamin D", dose: "1000 IU", times: "9:00", purpose: ko ? "뼈 건강" : "Bone health", prescriber: "", refillDate: d(40), active: true }
        ],
        visits: [
          { id: "v1", date: d(4), time: "10:30", provider: ko ? "프리야 나이어" : "Dr. Priya Nair", place: ko ? "리버벤드 심장 클리닉" : "Riverbend Heart Clinic", reason: ko ? "낙상 후 경과와 혈전약 점검" : "Post-fall review and blood thinner", companion: ko ? "대니얼" : "Daniel" },
          { id: "v2", date: d(24), time: "14:00", provider: ko ? "김 소피아 위생사" : "Sophia Kim, dental hygienist", place: ko ? "리버벤드 치과" : "Riverbend Dental", reason: ko ? "6개월 정기 검진" : "Six-month check", companion: "" }
        ],
        questions: [
          { id: "q1", text: ko ? "낙상 뒤에 혈압약이나 다른 약을 바꿔야 하나요?" : "Did the fall mean changing her blood pressure medicine or anything else?", who: "Dr. Nair", asked: false },
          { id: "q2", text: ko ? "보행기 말고 집 안에 손잡이를 더 달아야 할까요?" : "Should we add rails at home, or is the frame enough?", who: "Dr. Nair", asked: false },
          { id: "q3", text: ko ? "응급실 영상 뒤로 혈전약 용량이 그대로 맞나요?" : "Is the blood thinner dose still right after the ER scan?", who: "Dr. Nair", asked: false },
          { id: "q4", text: ko ? "다음 신장 수치 검사는 언제 하나요?" : "When is her next kidney blood test due?", who: "Dr. Nair", asked: false }
        ],
        team: [
          { id: "t1", name: ko ? "대니얼 엘리스" : "Daniel Ellis", relation: ko ? "아들" : "Son", phone: "(555) 010-4471", role: "emergency", days: ko ? "항상" : "Always" },
          { id: "t2", name: ko ? "해나 엘리스" : "Hannah Ellis", relation: ko ? "딸" : "Daughter", phone: "(555) 010-5520", role: "meds", days: ko ? "평일 저녁" : "Weekday evenings" },
          { id: "t3", name: ko ? "대니얼 엘리스" : "Daniel Ellis", relation: ko ? "아들" : "Son", phone: "(555) 010-4471", role: "transport", days: ko ? "주말" : "Weekends" },
          { id: "t4", name: ko ? "그레이스 무어" : "Grace Moore", relation: ko ? "이웃" : "Neighbour", phone: "(555) 010-8819", role: "errands", days: ko ? "화·목" : "Tue, Thu" },
          { id: "t5", name: ko ? "해나 엘리스" : "Hannah Ellis", relation: ko ? "딸" : "Daughter", phone: "(555) 010-5520", role: "backup", days: ko ? "대니얼이 연락 안 될 때" : "If Daniel cannot be reached" },
          { id: "t6", name: ko ? "해나 엘리스" : "Hannah Ellis", relation: ko ? "딸" : "Daughter", phone: "(555) 010-5520", role: "visits", days: ko ? "진료 예약과 동행" : "Books and joins visits" },
          { id: "t7", name: ko ? "대니얼 엘리스" : "Daniel Ellis", relation: ko ? "아들" : "Son", phone: "(555) 010-4471", role: "bills", days: ko ? "보험과 청구" : "Insurance and claims" }
        ],
        docs: [
          { id: "d1", type: "insurance", name: ko ? "메디케어 카드" : "Medicare card", where: ko ? "부엌 서랍 맨 위 칸" : "Top drawer, kitchen cabinet", holder: ko ? "마가렛" : "Margaret" },
          { id: "d2", type: "id", name: ko ? "운전면허증" : "Driver licence", where: ko ? "부엌 서랍 맨 위 칸" : "Top drawer, kitchen cabinet", holder: ko ? "마가렛" : "Margaret" },
          { id: "d3", type: "medlist", name: ko ? "복약 목록" : "Medication list", where: ko ? "냉장고 문" : "On the fridge", holder: "" },
          { id: "d4", type: "directive", name: ko ? "사전연명의료의향서" : "Advance directive", where: ko ? "파란 폴더, 해나 집" : "Blue folder, Hannah's house", holder: ko ? "해나" : "Hannah" },
          { id: "d5", type: "poa", name: ko ? "의료 위임장" : "Health care power of attorney", where: ko ? "파란 폴더, 해나 집" : "Blue folder, Hannah's house", holder: ko ? "해나" : "Hannah" }
        ],
        expenses: [
          { id: "e1", date: d(-9), category: "clinic", amount: 40, paidBy: ko ? "본인" : "Me", note: ko ? "응급실 본인부담" : "ER copay", reimbursed: false },
          { id: "e2", date: d(-7), category: "medication", amount: 32.5, paidBy: ko ? "본인" : "Me", note: "Apixaban", reimbursed: false },
          { id: "e3", date: d(-6), category: "equipment", amount: 65, paidBy: ko ? "해나" : "Hannah", note: ko ? "보행기" : "Walking frame", reimbursed: true },
          { id: "e4", date: d(-3), category: "transport", amount: 18.2, paidBy: ko ? "본인" : "Me", note: ko ? "택시" : "Taxi to clinic", reimbursed: false },
          { id: "e5", date: d(-2), category: "homecare", amount: 120, paidBy: ko ? "본인" : "Me", note: ko ? "2시간 돌봄 방문" : "Two-hour care visit", reimbursed: false }
        ]
      }
    };

    var chemo = {
      id: "chemo",
      name: ko ? "샘, 44세 · 항암 중" : "Sam, 44 · in treatment",
      input: {
        lang: lang, today: today, currency: "USD",
        person: {
          name: ko ? "샘 리베라" : "Sam Rivera", relation: ko ? "배우자" : "Partner",
          dob: "1981-06-30", blood: "A-",
          allergies: ko ? "설파계 약물(두드러기)" : "Sulfa drugs (hives)", noAllergies: false,
          conditions: ko ? "유방암 2기(HER2 양성), 항암 치료 중" : "Stage II breast cancer (HER2 positive), having chemotherapy", noConditions: false,
          notes: ko ? "왼쪽 가슴에 포트. 손이 차가움을 잘 견디지 못함. 구역은 보통 3일째 심함."
            : "Port in the left chest. Cannot stand the cold in the hands. Nausea is worst on day three.",
          doctor: ko ? "아마라 오카포" : "Dr. Amara Okafor", doctorPhone: "(555) 010-7712",
          noMeds: false
        },
        insurance: {
          plan: "Blue Shield PPO", memberId: "BS-88412037", phone: "1-800-555-0190",
          pharmacy: ko ? "웨스트사이드 병원 약국" : "Westside hospital pharmacy", pharmacyPhone: "(555) 010-6650"
        },
        meds: [
          { id: "m1", name: "Ondansetron", dose: "8 mg", times: "7:00, 19:00", purpose: ko ? "구역" : "Nausea", prescriber: "Dr. Okafor", refillDate: d(8), active: true },
          { id: "m2", name: "Dexamethasone", dose: "4 mg", times: "8:00, 20:00", purpose: ko ? "부기·구역" : "Swelling and nausea", prescriber: "Dr. Okafor", refillDate: d(8), active: true },
          { id: "m3", name: "Calcium + Vitamin D", dose: "1 tablet", times: "12:00", purpose: ko ? "뼈" : "Bone", prescriber: "Dr. Okafor", refillDate: d(30), active: true }
        ],
        visits: [
          { id: "v1", date: d(2), time: "08:30", provider: ko ? "아마라 오카포" : "Dr. Amara Okafor", place: ko ? "웨스트사이드 암센터" : "Westside Cancer Centre", reason: ko ? "항암 3주기" : "Chemotherapy, cycle 3", companion: ko ? "앨릭스" : "Alex" },
          { id: "v2", date: d(9), time: "11:00", provider: ko ? "아마라 오카포" : "Dr. Amara Okafor", place: ko ? "웨스트사이드 암센터" : "Westside Cancer Centre", reason: ko ? "종양내과 경과" : "Oncology review", companion: "" }
        ],
        questions: [
          { id: "q1", text: ko ? "3일째 구역이 심한데 약을 바꿀 수 있나요?" : "Nausea is worst on day three. Can the anti-sickness medicine change?", who: "Dr. Okafor", asked: false },
          { id: "q2", text: ko ? "손 저림이 다음 주기 전에 나아질까요?" : "Will the tingling in the hands ease before the next cycle?", who: "Dr. Okafor", asked: false },
          { id: "q3", text: ko ? "3주기 전에 피검사는 언제 해야 하나요?" : "When should the blood test be done before cycle 3?", who: "", asked: false },
          { id: "q4", text: ko ? "포트 부위가 빨개지면 바로 와야 하나요?" : "If the port area turns red, should we come in straight away?", who: "", asked: false },
          { id: "q5", text: ko ? "차가운 음료를 피해야 하나요?" : "Should Sam avoid cold drinks?", who: "", asked: false }
        ],
        team: [
          { id: "t1", name: ko ? "앨릭스 리베라" : "Alex Rivera", relation: ko ? "배우자" : "Partner", phone: "(555) 010-9914", role: "emergency", days: ko ? "항상" : "Always" }
        ],
        docs: [
          { id: "d1", type: "insurance", name: ko ? "보험 카드" : "Insurance card", where: ko ? "지갑" : "Wallet", holder: ko ? "샘" : "Sam" },
          { id: "d2", type: "medlist", name: ko ? "복약 목록" : "Medication list", where: ko ? "병원 앱과 냉장고" : "Hospital app and the fridge", holder: "" }
        ],
        expenses: [
          { id: "e1", date: d(-12), category: "clinic", amount: 250, paidBy: ko ? "본인" : "Me", note: ko ? "주기 2 본인부담" : "Cycle 2 copay", reimbursed: false },
          { id: "e2", date: d(-10), category: "medication", amount: 47.8, paidBy: ko ? "본인" : "Me", note: ko ? "구역약" : "Anti-sickness medicine", reimbursed: false },
          { id: "e3", date: d(-4), category: "transport", amount: 36, paidBy: ko ? "앨릭스" : "Alex", note: ko ? "왕복 택시" : "Taxi both ways", reimbursed: false }
        ]
      }
    };

    var dad = {
      id: "dad",
      name: ko ? "로버트, 71세 · 새 진단" : "Robert, 71 · new diagnosis",
      input: {
        lang: lang, today: today, currency: "USD",
        person: {
          name: ko ? "로버트 첸" : "Robert Chen", relation: ko ? "아버지" : "Dad",
          dob: "1955-08-02", blood: "",
          allergies: "", noAllergies: false,
          conditions: ko ? "2형 당뇨" : "Type 2 diabetes", noConditions: false,
          notes: "", doctor: ko ? "에밀리 첸" : "Dr. Emily Chen", doctorPhone: "",
          noMeds: false
        },
        insurance: {
          plan: "Kaiser Permanente", memberId: "", phone: "",
          pharmacy: "", pharmacyPhone: ""
        },
        meds: [
          { id: "m1", name: "Metformin", dose: "500 mg", times: "8:00, 20:00", purpose: ko ? "혈당" : "Blood sugar", prescriber: "Dr. Chen", refillDate: d(3), active: true },
          { id: "m2", name: "Insulin glargine", dose: "", times: "", purpose: ko ? "혈당" : "Blood sugar", prescriber: "Dr. Chen", refillDate: "", active: true }
        ],
        visits: [
          { id: "v1", date: d(12), time: "09:15", provider: ko ? "에밀리 첸" : "Dr. Emily Chen", place: ko ? "노스사이드 클리닉" : "Northside Clinic", reason: ko ? "당뇨 첫 경과" : "First diabetes review", companion: "" }
        ],
        questions: [
          { id: "q1", text: ko ? "인슐린은 언제, 얼마나 맞나요?" : "When and how much insulin should he take?", who: "Dr. Chen", asked: false }
        ],
        team: [
          { id: "t1", name: ko ? "수잔 첸" : "Susan Chen", relation: ko ? "아내" : "Wife", phone: "(555) 010-3048", role: "emergency", days: ko ? "항상" : "Always" }
        ],
        docs: [
          { id: "d1", type: "medlist", name: ko ? "복약 목록" : "Medication list", where: ko ? "지갑" : "Wallet", holder: "" }
        ],
        expenses: [
          { id: "e1", date: d(-1), category: "medication", amount: 15, paidBy: ko ? "본인" : "Me", note: "Metformin", reimbursed: false }
        ]
      }
    };

    return [fall, chemo, dad];
  }

  function examples(lang, today) {
    return exampleDefs(lang === "ko" ? "ko" : "en", today).map(function (e) {
      var res = assess(e.input);
      return { id: e.id, name: e.name, input: e.input, score: res.score, grade: res.grade.id };
    });
  }

  /* ---------- import guard ---------- */

  function capArray(v) { return Array.isArray(v) ? v.slice(0, ARRAY_CAP) : []; }

  return {
    REFILL_WINDOW: REFILL_WINDOW,
    VISIT_SOON: VISIT_SOON,
    QS_BEFORE_VISIT: QS_BEFORE_VISIT,
    ROLES: ROLES,
    CATEGORIES: CATEGORIES,
    DOC_TYPES: DOC_TYPES,
    CURRENCIES: CURRENCIES,
    GRADES: GRADES,
    isoToUTC: isoToUTC,
    validDate: validDate,
    addDays: addDays,
    daysBetween: daysBetween,
    todayISO: todayISO,
    num: num,
    round2: round2,
    fmtNumber: fmtNumber,
    money: money,
    parseTimes: parseTimes,
    timeLabel: timeLabel,
    roleById: roleById,
    categoryById: categoryById,
    docTypeById: docTypeById,
    gradeFor: gradeFor,
    emptyInput: emptyInput,
    medInfo: medInfo,
    visitInfo: visitInfo,
    assess: assess,
    sheetData: sheetData,
    icsEscape: icsEscape,
    utf8Len: utf8Len,
    foldLine: foldLine,
    ics: ics,
    csvCell: csvCell,
    csvMeds: csvMeds,
    csvCosts: csvCosts,
    csvVisits: csvVisits,
    examples: examples,
    capArray: capArray
  };
});
