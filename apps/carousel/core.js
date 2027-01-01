/* ------------------------------------------------------------------
   Carousel: core engine (original, dependency-free, no network).

   The baggage claim desk. A checked bag that is late, lost, damaged
   or missing its contents is answered by a rule book most passengers
   never read: the Montreal Convention (7 days for damage, 21 days for
   delay, 21 days before a missing bag is treated as lost, 2 years to
   sue, 1,519 SDR per passenger from 28 December 2024), the EU rule
   that applies it to domestic flights, Canada's APPR s.23, and the
   US domestic limits at 14 CFR 254.4 and 260.5.

   Everything here is date arithmetic, depreciation arithmetic and a
   handful of published texts. Nothing is uploaded and no airline or
   authority is contacted.

   Exported as `CarouselCore` in the browser and CommonJS in tests.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CarouselCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var RULES_CHECKED = "December 2026";
  var SDR_CAP = 1519;            /* Montreal Convention Art. 22(2), from 28 Dec 2024 */
  var US_CAP = 4700;             /* 14 CFR 254.4, from 22 Jan 2025 */
  var DAMAGE_DAYS = 7;           /* Art. 31(2): damage in writing, from receipt */
  var DELAY_DAYS = 21;           /* Art. 31(2): delay in writing, from delivery */
  var LOST_AFTER_DAYS = 21;      /* a bag still missing after 21 days is treated as lost */
  var SUE_YEARS = 2;             /* Art. 35: two years from arrival */
  var VALUE_FLOOR = 0.10;        /* a used thing is never written down below 10 percent */
  var DEP_RATES = [10, 20, 30];
  var MAX_EXPENSES = 40;
  var MAX_CONTENTS = 80;

  /* ---------- the rule books ---------- */

  var REGIMES = [
    {
      id: "montreal",
      short: { en: "International", ko: "국제선" },
      name: { en: "International flight, Montreal Convention", ko: "국제선, 몬트리올 협약" },
      cap: { kind: "sdr", sdr: SDR_CAP },
      damageDays: DAMAGE_DAYS, delayDays: DELAY_DAYS, lostAfterDays: LOST_AFTER_DAYS,
      sueYears: SUE_YEARS, ackDays: null, feeRefund: "claim",
      table: {
        en: "1,519 SDR", ko: "1,519 SDR"
      },
      note: {
        en: "131 states are party to the Montreal Convention. It applies when the place of departure and the place of destination are in two different states. It also applies to a round trip that starts and ends in the same state if there is a stop in another state.",
        ko: "몬트리올 협약에는 131개국이 가입해 있습니다. 출발지와 도착지가 서로 다른 나라일 때 적용되고, 같은 나라를 오가는 왕복이라도 다른 나라에 경유지가 있으면 적용됩니다."
      },
      source: "Montreal Convention 1999, Arts. 17, 19, 22(2), 31, 35; liability limit 1,519 SDR from 28 December 2024 (ICAO review)"
    },
    {
      id: "eu-uk",
      short: { en: "Domestic EU or UK", ko: "EU·영국 국내선" },
      name: { en: "Domestic flight in the EU or UK, EC 889/2002", ko: "EU·영국 국내선, EC 889/2002" },
      cap: { kind: "sdr", sdr: SDR_CAP },
      damageDays: DAMAGE_DAYS, delayDays: DELAY_DAYS, lostAfterDays: LOST_AFTER_DAYS,
      sueYears: SUE_YEARS, ackDays: null, feeRefund: "claim",
      table: { en: "1,519 SDR; higher by special declaration at check-in", ko: "1,519 SDR, 체크인 때 특별 신고로 올릴 수 있음" },
      note: {
        en: "Regulation (EC) 2027/97, as amended by Regulation (EC) 889/2002, extends the Montreal Convention to carriage by EU air carriers inside one Member State, and the UK keeps the same rules. The cap is 1,519 SDR per passenger. Under Article 3a a passenger may declare a special interest in delivery at check-in and pay a supplementary fee to raise it, and Article 6(2) requires the carrier to point this out at check-in. The Annex notice sets 7 days to complain in writing about damage and 21 days for delay, counted from the date the bag was placed at your disposal, and 2 years for court. A stalled claim can go to the national enforcement body (NEB) of the Member State or to the European Consumer Centre.",
        ko: "규정 (EC) 2027/97(규정 (EC) 889/2002로 개정)은 EU 항공사의 한 회원국 내 운송에도 몬트리올 협약을 적용하고, 영국도 같은 규칙을 유지합니다. 배상 한도는 승객 1인당 1,519 SDR입니다. 제3a조에 따라 체크인 때 수하물의 특별 가치 신고를 하고 추가 요금을 내면 한도를 높일 수 있고, 제6조제2항은 항공사가 체크인 때 그 사실을 안내하도록 정합니다. 같은 규정 부속 공지는 가방을 인도받은 날부터 파손은 7일, 지연은 21일 안에 서면으로 이의를 내고, 소송은 2년 안에 제기하도록 정합니다. 처리가 막힌 청구는 그 회원국의 국가집행기관(NEB)이나 유럽소비자센터에 도움을 요청할 수 있습니다."
      },
      source: "Regulation (EC) No 2027/97 as amended by Regulation (EC) No 889/2002, Arts. 1, 3(1), 3a, 6(2) and Annex notice (7 days, 21 days, 2 years); Montreal Convention Arts. 19, 22, 31, 35; UK retained the same rules"
    },
    {
      id: "canada",
      short: { en: "Domestic Canada", ko: "캐나다 국내선" },
      name: { en: "Domestic flight in Canada, APPR s.23", ko: "캐나다 국내선, APPR 제23조" },
      cap: { kind: "sdr", sdr: SDR_CAP },
      damageDays: DAMAGE_DAYS, delayDays: DELAY_DAYS, lostAfterDays: LOST_AFTER_DAYS,
      sueYears: SUE_YEARS, ackDays: null, feeRefund: "always",
      table: { en: "1,519 SDR; the bag fee comes back", ko: "1,519 SDR, 수하물 요금 환급" },
      delayHint: {
        en: "For a domestic delay in Canada the airline's tariff sets the written claim window. Claim in writing as soon as the bag is back.",
        ko: "캐나다 국내선 지연은 항공사 약관이 서면 청구 기한을 정합니다. 가방을 돌려받는 대로 서면 청구를 보내세요."
      },
      note: {
        en: "The Air Passenger Protection Regulations (SOR/2019-150, s.23) hold a domestic carrier liable for lost or damaged baggage on the same terms as the Montreal Convention, and require the fees paid for that baggage to be refunded as well. Delayed baggage follows the airline's domestic tariff.",
        ko: "항공여객보호규정(SOR/2019-150 제23조)은 캐나다 국내선에서 분실·손상 수하물에 몬트리올 협약과 같은 기준을 적용하고, 그 수하물에 낸 요금도 환급하라고 정합니다. 지연 수하물은 항공사 국내 약관을 따릅니다."
      },
      source: "Air Passenger Protection Regulations SOR/2019-150 s.23; Canadian Transportation Agency baggage guidance (2026)"
    },
    {
      id: "us",
      short: { en: "Domestic US", ko: "미국 국내선" },
      name: { en: "Domestic flight in the United States, 14 CFR 254 and 260", ko: "미국 국내선, 14 CFR 254·260" },
      cap: { kind: "fixed", amount: US_CAP, currency: "USD" },
      damageDays: null, delayDays: null, lostAfterDays: null,
      sueYears: null, ackDays: null, feeRefund: "us-auto",
      table: { en: "US$4,700; bag fee refunded when the bag is significantly delayed or lost", ko: "US$4,700, 크게 지연·분실되면 수하물 요금 환급" },
      delayHint: {
        en: "US domestic flights have no fixed federal written-claim deadline: the airline's contract of carriage sets it. File the Mishandled Baggage Report at the airport and put the claim in writing now. A bag fee must be refunded automatically when the bag is lost or significantly delayed: not back within 12 hours for a domestic itinerary (15 hours or 30 hours on an international itinerary, by flight length).",
        ko: "미국 국내선에는 연방이 정한 서면 청구 기한이 없고 항공사 운송약관이 정합니다. 공항에서 수하물 이상 신고(Mishandled Baggage Report)를 하고 곧바로 서면 청구를 보내세요. 가방이 분실되거나 크게 지연되면 수하물 요금은 자동으로 환급되어야 합니다. 국내선은 12시간, 국제선은 직항 비행 시간에 따라 15시간 또는 30시간 안에 돌아오지 않으면 해당됩니다."
      },
      note: {
        en: "14 CFR 254.4: a US carrier may not limit its liability for provable direct or consequential damages from mishandled baggage below US$4,700 per passenger (from 22 January 2025). 14 CFR 259.5 requires carriers to cover reasonable expenses caused by a delay in delivery. 14 CFR 260.5 requires a prompt refund of the checked bag fee for a lost or significantly delayed bag once a Mishandled Baggage Report is filed.",
        ko: "14 CFR 254.4: 미국 항공사는 수하물 사고로 인한 입증 가능한 직접·간접 손해 배상 책임을 승객 1인당 US$4,700 아래로 제한할 수 없습니다(2025년 1월 22일부터). 14 CFR 259.5는 인도 지연으로 생긴 합리적 비용을 부담하라고 정하고, 14 CFR 260.5는 분실되거나 크게 지연된 가방의 수하물 요금을 신고 후 즉시 환급하라고 정합니다."
      },
      source: "14 CFR 254.4 (89 FR 84819, effective 22 January 2025); 14 CFR 259.5; 14 CFR 260.2, 260.5 (2024)"
    },
    {
      id: "other",
      short: { en: "Domestic elsewhere", ko: "그 밖의 국내선" },
      name: { en: "Domestic flight elsewhere, the airline's conditions of carriage", ko: "그 밖의 국내선, 항공사 운송약관" },
      cap: { kind: "none" },
      damageDays: null, delayDays: null, lostAfterDays: null,
      sueYears: null, ackDays: null, feeRefund: "claim",
      table: { en: "Set by the airline's conditions of carriage", ko: "항공사 운송약관이 정함" },
      delayHint: {
        en: "For a domestic flight outside the EU, UK, Canada and the United States the airline's conditions of carriage and your country's consumer law decide the deadline. Many airlines still write the Montreal limits into their contract. Put the claim in writing now and quote the clause they sent you.",
        ko: "EU·영국·캐나다·미국 밖의 국내선은 항공사 운송약관과 그 나라 소비자법이 기한을 정합니다. 많은 항공사가 약관에 몬트리올 협약 기준을 그대로 적어 둡니다. 지금 서면으로 청구하고, 항공사가 보낸 약관 조항을 인용하세요."
      },
      note: {
        en: "This desk does not hold a rule book for that country's domestic flights. Read the conditions of carriage on your ticket or the airline's site: look for baggage liability, the claim window and the limit. If they quote the Montreal Convention, the international numbers here are the ones to use.",
        ko: "이 데스크는 그 나라 국내선의 규정집을 갖고 있지 않습니다. 항공권이나 항공사 홈페이지의 운송약관에서 수하물 배상 책임, 청구 기한, 한도를 확인하세요. 몬트리올 협약을 인용하고 있다면 여기의 국제선 숫자를 그대로 쓰면 됩니다."
      },
      source: "Airline conditions of carriage; national consumer law"
    }
  ];

  var EVENTS = [
    { id: "delayed", en: "The bag was late", ko: "가방이 늦게 도착", longEn: "delayed checked baggage", longKo: "지연된 위탁 수하물" },
    { id: "lost", en: "The bag is lost", ko: "가방이 분실됨", longEn: "lost checked baggage", longKo: "분실된 위탁 수하물" },
    { id: "damaged", en: "The bag or what was in it is damaged", ko: "가방이나 내용물이 파손됨", longEn: "damaged checked baggage", longKo: "파손된 위탁 수하물" },
    { id: "pilfered", en: "Something was taken from the bag", ko: "가방에서 물건이 없어짐", longEn: "items missing from checked baggage", longKo: "위탁 수하물에서 없어진 물건" }
  ];

  var EXPENSE_CATS = [
    { id: "hygiene", en: "Toiletries", ko: "세면용품" },
    { id: "clothing", en: "Clothing", ko: "의류" },
    { id: "transport", en: "Transport", ko: "교통" },
    { id: "calls", en: "Calls", ko: "통화" },
    { id: "meals", en: "Meals", ko: "식사" },
    { id: "other", en: "Other", ko: "기타" }
  ];

  var CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "JPY", "KRW", "SGD", "INR"];
  var ZERO_DECIMAL = { KRW: true, JPY: true };

  /* ---------- small helpers ---------- */

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function round2(v) { return Math.round(v * 100) / 100; }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  function validDate(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var p = iso.split("-");
    var y = +p[0], m = +p[1], d = +p[2];
    if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function parseISO(iso) {
    var p = String(iso).split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  function isoFromUTC(dt) {
    return dt.getUTCFullYear() + "-" + pad2(dt.getUTCMonth() + 1) + "-" + pad2(dt.getUTCDate());
  }

  function addDays(iso, days) {
    if (!validDate(iso)) return "";
    var p = parseISO(iso);
    var dt = new Date(Date.UTC(p.y, p.m - 1, p.d) + days * 86400000);
    return isoFromUTC(dt);
  }

  function addYears(iso, years) {
    if (!validDate(iso)) return "";
    var p = parseISO(iso);
    var y = p.y + years;
    var last = new Date(Date.UTC(y, p.m, 0)).getUTCDate();
    var dt = new Date(Date.UTC(y, p.m - 1, Math.min(p.d, last)));
    return isoFromUTC(dt);
  }

  function daysBetween(fromISO, toISO) {
    if (!validDate(fromISO) || !validDate(toISO)) return null;
    var a = parseISO(fromISO), b = parseISO(toISO);
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  }

  function todayISO() { return isoFromUTC(new Date()); }

  function num(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v === null || v === undefined ? "" : v).replace(/[^0-9.\-]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function positive(v) {
    var n = num(v);
    return n > 0 ? n : 0;
  }

  function fmtMoney(amount, currency) {
    var cur = String(currency || "USD").toUpperCase();
    var n = round2(num(amount));
    var zero = ZERO_DECIMAL[cur];
    var parts = (zero ? Math.round(n).toString() : n.toFixed(2)).split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".") + " " + cur;
  }

  function fmtNumber(n, decimals) {
    var v = decimals === undefined ? round2(num(n)) : round2(num(n));
    var s = decimals === 0 ? String(Math.round(v)) : v.toFixed(2);
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  /* ---------- lookups ---------- */

  function regimeById(id) {
    for (var i = 0; i < REGIMES.length; i++) if (REGIMES[i].id === id) return REGIMES[i];
    return REGIMES[0];
  }
  function eventById(id) {
    for (var i = 0; i < EVENTS.length; i++) if (EVENTS[i].id === id) return EVENTS[i];
    return EVENTS[0];
  }
  function catById(id) {
    for (var i = 0; i < EXPENSE_CATS.length; i++) if (EXPENSE_CATS[i].id === id) return EXPENSE_CATS[i];
    return EXPENSE_CATS[EXPENSE_CATS.length - 1];
  }

  /* ---------- input shape ---------- */

  function emptyInput() {
    return {
      lang: "en", regime: "montreal", event: "delayed",
      airline: "", flight: "", from: "", to: "",
      flightDate: "", arrivalDate: "", returnDate: "", pir: "",
      bagFee: 0, currency: "USD", sdrRate: "", depRate: 20,
      passenger: "", contact: "",
      expenses: [], contents: []
    };
  }

  function cleanText(v, max) {
    return String(v === null || v === undefined ? "" : v)
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max || 80);
  }

  function sanitizeInput(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var out = emptyInput();
    out.lang = src.lang === "ko" ? "ko" : "en";
    out.regime = regimeById(src.regime).id;
    out.event = eventById(src.event).id;
    ["airline", "flight", "from", "to", "pir"].forEach(function (k) { out[k] = cleanText(src[k], k === "pir" ? 40 : 60); });
    out.passenger = cleanText(src.passenger, 80);
    out.contact = cleanText(src.contact, 80);
    ["flightDate", "arrivalDate", "returnDate"].forEach(function (k) {
      out[k] = validDate(src[k]) ? src[k] : "";
    });
    var fee = num(src.bagFee);
    out.bagFee = fee > 0 ? clamp(round2(fee), 0, 100000) : 0;
    var cur = cleanText(src.currency, 8).toUpperCase();
    out.currency = /^[A-Z]{3}$/.test(cur) ? cur : "USD";
    var rate = num(src.sdrRate);
    out.sdrRate = rate > 0 && rate < 1000000 ? Math.round(rate * 10000) / 10000 : "";
    out.depRate = DEP_RATES.indexOf(+src.depRate) !== -1 ? +src.depRate : 20;
    var ex = Array.isArray(src.expenses) ? src.expenses.slice(0, MAX_EXPENSES) : [];
    out.expenses = ex.map(function (r) {
      r = r && typeof r === "object" ? r : {};
      return {
        label: cleanText(r.label, 80),
        cat: catById(r.cat).id,
        amount: positive(r.amount) ? clamp(round2(positive(r.amount)), 0, 1000000) : 0,
        receipt: r.receipt !== false
      };
    });
    var ct = Array.isArray(src.contents) ? src.contents.slice(0, MAX_CONTENTS) : [];
    out.contents = ct.map(function (r) {
      r = r && typeof r === "object" ? r : {};
      var age = num(r.age);
      return {
        label: cleanText(r.label, 80),
        price: positive(r.price) ? clamp(round2(positive(r.price)), 0, 1000000) : 0,
        age: age > 0 ? clamp(round2(age), 0, 80) : 0,
        proof: r.proof !== false
      };
    });
    return out;
  }

  function sampleInput() {
    var s = emptyInput();
    s.regime = "montreal";
    s.event = "delayed";
    s.airline = "Northwind Air";
    s.flight = "NW 218";
    s.from = "London (LHR)";
    s.to = "New York (JFK)";
    s.flightDate = "2026-12-18";
    s.arrivalDate = "2026-12-18";
    s.returnDate = "2026-12-21";
    s.pir = "JFK44127";
    s.bagFee = 70;
    s.currency = "USD";
    s.sdrRate = 1.33;
    s.depRate = 20;
    s.passenger = "Alex Morgan";
    s.contact = "alex.morgan@example.com";
    s.expenses = [
      { label: "Toothbrush, deodorant, phone charger", cat: "hygiene", amount: 34.5, receipt: true },
      { label: "Shirt and socks", cat: "clothing", amount: 48, receipt: true },
      { label: "Train to the airport to collect the bag", cat: "transport", amount: 12, receipt: false }
    ];
    return s;
  }

  function sampleLostInput() {
    var s = emptyInput();
    s.regime = "montreal";
    s.event = "lost";
    s.airline = "Northwind Air";
    s.flight = "NW 903";
    s.from = "Seoul (ICN)";
    s.to = "Frankfurt (FRA)";
    s.flightDate = "2026-11-28";
    s.arrivalDate = "2026-11-28";
    s.pir = "FRA77104";
    s.bagFee = 90;
    s.currency = "USD";
    s.sdrRate = 1.33;
    s.depRate = 20;
    s.passenger = "Alex Morgan";
    s.contact = "alex.morgan@example.com";
    s.contents = [
      { label: "Hard shell suitcase, 61 cm", price: 180, age: 2, proof: true },
      { label: "Winter coat", price: 240, age: 1.5, proof: true },
      { label: "Camera, compact", price: 420, age: 3, proof: false },
      { label: "Shoes, running", price: 95, age: 1, proof: true }
    ];
    return s;
  }

  /* ---------- the case: which rule, which clock ---------- */

  function deadlineState(dateISO, today) {
    var left = daysBetween(today, dateISO);
    var state = left < 0 ? "passed" : (left === 0 ? "today" : (left <= 7 ? "soon" : "ok"));
    return { dateISO: dateISO, daysLeft: left, state: state };
  }

  function evaluate(input, today) {
    var inp = input || emptyInput();
    var t = validDate(today) ? today : todayISO();
    var regime = regimeById(inp.regime);
    var ev = eventById(inp.event);
    var hasArrival = validDate(inp.arrivalDate);
    var hasReturn = hasArrival && validDate(inp.returnDate) && inp.returnDate >= inp.arrivalDate;

    /* what a delayed bag has turned into */
    var phase = "";
    var effective = inp.event;
    var daysSinceArrival = hasArrival ? daysBetween(inp.arrivalDate, t) : null;
    if (inp.event === "delayed") {
      if (hasReturn) phase = "returned";
      else if (hasArrival && daysSinceArrival >= LOST_AFTER_DAYS) { phase = "deemed-lost"; effective = "lost"; }
      else phase = "waiting";
    } else if (inp.event === "lost") phase = "reported-lost";
    else phase = inp.event;

    var deadlines = [];
    var deemedLostDate = hasArrival && regime.lostAfterDays ? addDays(inp.arrivalDate, regime.lostAfterDays) : "";
    var sueBy = hasArrival && regime.sueYears ? addYears(inp.arrivalDate, regime.sueYears) : "";
    var damageBy = hasArrival && regime.damageDays ? addDays(inp.arrivalDate, regime.damageDays) : "";
    var delayClaimBy = hasReturn && regime.delayDays ? addDays(inp.returnDate, regime.delayDays) : "";

    function push(id, dateISO, labelEn, labelKo) {
      if (!dateISO) return null;
      var d = deadlineState(dateISO, t);
      d.id = id;
      d.labelEn = labelEn;
      d.labelKo = labelKo;
      deadlines.push(d);
      return d;
    }

    var dDamage = null, dDelay = null, dLost = null, dSue = null;
    if (effective === "damaged" || effective === "pilfered") {
      dDamage = push("damage", damageBy, "Written complaint for damage (7 days from receipt)", "파손 서면 이의 (인도일부터 7일)");
      dSue = push("sue", sueBy, "Court time limit (2 years)", "소송 제척기간 (2년)");
    } else if (phase === "returned") {
      dDelay = push("delay-claim", delayClaimBy, "Written claim for delay expenses (21 days from delivery)", "지연 비용 서면 청구 (인도일부터 21일)");
      dSue = push("sue", sueBy, "Court time limit (2 years)", "소송 제척기간 (2년)");
    } else if (phase === "waiting") {
      dLost = push("lost-on", deemedLostDate, "Bag treated as lost (21 days after arrival)", "분실로 보는 날 (도착 21일 후)");
      dSue = push("sue", sueBy, "Court time limit (2 years from arrival)", "소송 제척기간 (도착일부터 2년)");
    } else {
      /* reported lost, or deemed lost after 21 days */
      dLost = push("lost-on", deemedLostDate, "Bag treated as lost (21 days after arrival)", "분실로 보는 날 (도착 21일 후)");
      dSue = push("sue", sueBy, "Court time limit (2 years from arrival)", "소송 제척기간 (도착일부터 2년)");
    }

    /* the deadline the desk puts on the front page */
    var primary = null;
    if (!hasArrival) primary = null;
    else if (dDamage) primary = dDamage;
    else if (dDelay) primary = dDelay;
    else if (phase === "waiting") primary = dLost;
    else if (dSue) primary = dSue;
    else primary = null;

    /* the verdict */
    var code;
    if (!hasArrival) code = "empty";
    else if (!primary) code = "open";
    else if (primary.state === "passed") code = "passed";
    else if (primary.state === "today") code = "today";
    else if (phase === "waiting") code = "waiting";
    else if (primary.state === "soon" && (dDamage || dDelay)) code = "soon";
    else if (phase === "deemed-lost" || phase === "reported-lost") code = "lost";
    else code = "onclock";

    /* what the cap is worth in the user's currency */
    var cap = regime.cap;
    var capLocal = null;
    var rate = num(inp.sdrRate);
    if (cap.kind === "sdr" && rate > 0) capLocal = round2(cap.sdr * rate);
    if (cap.kind === "fixed" && String(inp.currency).toUpperCase() === cap.currency) capLocal = cap.amount;

    var feeRefund = false;
    if (regime.feeRefund === "always") feeRefund = true;
    else if (regime.feeRefund === "claim") feeRefund = true;
    else if (regime.feeRefund === "us-auto") feeRefund = (effective === "lost") || (inp.event === "delayed") || (phase === "deemed-lost");
    if (effective === "damaged" || effective === "pilfered") {
      if (regime.feeRefund === "us-auto") feeRefund = false; /* 260.5 covers lost or significantly delayed */
    }

    return {
      today: t,
      regime: regime,
      event: ev,
      effectiveEvent: effective,
      phase: phase,
      hasArrival: hasArrival,
      hasReturn: hasReturn,
      daysSinceArrival: daysSinceArrival,
      daysDelayed: hasReturn ? daysBetween(inp.arrivalDate, inp.returnDate) : null,
      deemedLostDate: deemedLostDate,
      deadlines: deadlines,
      damageBy: damageBy,
      delayClaimBy: delayClaimBy,
      sueBy: sueBy,
      primary: primary,
      code: code,
      cap: { kind: cap.kind, sdr: cap.sdr || null, amount: cap.amount || null, currency: cap.currency || null, capLocal: capLocal, rate: rate > 0 ? rate : null },
      feeRefund: feeRefund,
      ackDays: regime.ackDays
    };
  }

  /* ---------- the claim: what adds up ---------- */

  function computeClaim(input, ev, today) {
    var inp = input || emptyInput();
    var e = ev || evaluate(inp, today);
    var currency = String(inp.currency || "USD").toUpperCase();
    var depRate = DEP_RATES.indexOf(+inp.depRate) !== -1 ? +inp.depRate : 20;

    var expenseRows = (inp.expenses || []).filter(function (r) { return r && (num(r.amount) > 0 || cleanText(r.label, 80)); }).map(function (r) {
      return { label: cleanText(r.label, 80), cat: catById(r.cat).id, amount: round2(positive(r.amount)), receipt: r.receipt !== false };
    });
    var expenseTotal = 0, withoutReceipt = 0;
    expenseRows.forEach(function (r) { expenseTotal += r.amount; if (!r.receipt) withoutReceipt += 1; });
    expenseTotal = round2(expenseTotal);

    var contentRows = (inp.contents || []).filter(function (r) { return r && (num(r.price) > 0 || cleanText(r.label, 80)); }).map(function (r) {
      var price = round2(positive(r.price));
      var age = clamp(num(r.age), 0, 80);
      var keep = Math.max(VALUE_FLOOR, 1 - (depRate / 100) * age);
      return { label: cleanText(r.label, 80), price: price, age: age, worth: round2(price * keep), proof: r.proof !== false };
    });
    var contentsPaid = 0, contentsWorth = 0, contentNoProof = 0;
    contentRows.forEach(function (r) { contentsPaid += r.price; contentsWorth += r.worth; if (!r.proof) contentNoProof += 1; });
    contentsPaid = round2(contentsPaid);
    contentsWorth = round2(contentsWorth);

    var bagFee = round2(positive(inp.bagFee));
    var feeLine = e.feeRefund ? bagFee : 0;

    /* a bag still on its way back has no loss to value yet */
    var lostNow = e.effectiveEvent === "lost" || e.effectiveEvent === "damaged" || e.effectiveEvent === "pilfered";
    var contentsLine = lostNow ? contentsWorth : 0;
    var expensesLine = (e.effectiveEvent === "delayed" || e.effectiveEvent === "lost") ? expenseTotal : 0;

    var total = round2(feeLine + expensesLine + contentsLine);
    var capLocal = e.cap.capLocal;
    var capped = capLocal !== null && total > capLocal ? capLocal : total;
    var overCap = capLocal !== null && total > capLocal;

    return {
      currency: currency,
      depRate: depRate,
      bagFee: bagFee,
      feeLine: feeLine,
      expenseRows: expenseRows,
      expenseTotal: expenseTotal,
      withoutReceipt: withoutReceipt,
      expensesLine: expensesLine,
      contentRows: contentRows,
      contentsPaid: contentsPaid,
      contentsWorth: contentsWorth,
      contentNoProof: contentNoProof,
      contentsLine: contentsLine,
      total: total,
      capped: round2(capped),
      overCap: overCap,
      capLocal: capLocal,
      lostNow: lostNow
    };
  }

  /* ---------- date and money wording ---------- */

  function fmtDate(iso, lang) {
    if (!validDate(iso)) return "";
    var p = parseISO(iso);
    if (lang === "ko") return p.y + "년 " + p.m + "월 " + p.d + "일";
    var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return p.d + " " + months[p.m - 1] + " " + p.y;
  }

  function fmtDateShort(iso, lang) {
    if (!validDate(iso)) return "";
    var p = parseISO(iso);
    if (lang === "ko") return p.y + ". " + p.m + ". " + p.d + ".";
    return p.d + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][p.m - 1] + " " + p.y;
  }

  /* ---------- the letters ---------- */

  function orPlaceholder(v, fallback, lang) {
    var s = cleanText(v, 80);
    if (s) return s;
    return lang === "ko" ? fallback : fallback;
  }

  function ruleLines(regime, eff, lang) {
    var L = [];
    if (lang === "ko") {
      if (regime.id === "montreal") {
        L.push("이 여정은 몬트리올 협약이 적용되는 국제 운송입니다. 협약 제17조제2항, 제19조, 제22조제2항에 따라 운송인은 위탁 수하물의 파손·분실·인도 지연으로 생긴 손해를 승객 1인당 1,519 SDR 한도로 배상할 책임이 있습니다.");
      } else if (regime.id === "eu-uk") {
        L.push("이 항공편은 EU(또는 영국) 역내 운송입니다. 규정 (EC) 2027/97(규정 (EC) 889/2002로 개정) 제1조와 제3조제1항에 따라 몬트리올 협약의 모든 조항이 적용되므로, 배상 한도는 승객 1인당 1,519 SDR입니다. 같은 규정 제3a조에 따라 체크인 때 특별 가치 신고를 하고 추가 요금을 내면 한도를 높일 수 있고, 제6조제2항에 따라 항공사는 체크인 때 그 사실을 안내해야 합니다. 같은 규정 부속 공지에 따라 파손은 가방을 인도받은 날부터 7일, 지연은 인도일부터 21일 안에 서면으로 이의를 내고, 소송은 도착일부터 2년 안에 제기할 수 있습니다.");
      } else if (regime.id === "canada") {
        L.push("이 항공편은 캐나다 국내선입니다. 항공여객보호규정(SOR/2019-150) 제23조에 따라 항공사는 분실·손상 수하물에 대해 몬트리올 협약과 같은 기준(승객 1인당 1,519 SDR)으로 배상하고, 그 수하물에 낸 요금도 환급해야 합니다.");
      } else if (regime.id === "us") {
        L.push("이 항공편은 미국 국내선입니다. 14 CFR 254.4에 따라 항공사는 수하물 사고로 인한 입증 가능한 직접·간접 손해에 대해 승객 1인당 US$4,700 아래로 배상 책임을 제한할 수 없습니다. 14 CFR 260.5는 분실되거나 크게 지연된 가방의 수하물 요금을 환급하도록 정합니다.");
      } else {
        L.push("이 항공편은 국내선입니다. 항공권 운송약관과 해당 국가 소비자법에 따른 배상 기준을 적용해 주시고, 적용되는 책임 한도와 청구 기한을 서면으로 알려 주시기 바랍니다.");
      }
    } else {
      if (regime.id === "montreal") {
        L.push("This journey is international carriage governed by the Montreal Convention. Under Articles 17(2), 19 and 22(2) of the Convention the carrier is liable for damage caused by the loss, damage or delay of checked baggage, up to 1,519 Special Drawing Rights per passenger.");
      } else if (regime.id === "eu-uk") {
        L.push("This was carriage within the EU (or the UK). Regulation (EC) 2027/97, as amended by Regulation (EC) 889/2002, applies all provisions of the Montreal Convention to it, with a limit of 1,519 Special Drawing Rights per passenger. Under Article 3a you may raise the limit by making a special declaration of interest in delivery at check-in and paying a supplementary fee, and Article 6(2) requires you to point this out at check-in. The Annex notice requires a written complaint about damage within 7 days of receipt and about delay within 21 days of the date the baggage was placed at my disposal, and allows an action in court within two years of arrival.");
      } else if (regime.id === "canada") {
        L.push("This was a domestic flight in Canada. Section 23 of the Air Passenger Protection Regulations (SOR/2019-150) requires you to compensate lost or damaged baggage on the Montreal Convention terms, 1,519 Special Drawing Rights per passenger, and to refund the fees paid for that baggage.");
      } else if (regime.id === "us") {
        L.push("This was a domestic flight in the United States. Under 14 CFR 254.4 you may not limit your liability for provable direct or consequential damages from mishandled baggage below US$4,700 per passenger, and 14 CFR 260.5 requires a refund of the checked bag fee for a lost or significantly delayed bag.");
      } else {
        L.push("This was a domestic flight. I rely on your conditions of carriage and on the consumer law of the country concerned. Please tell me in writing which liability limit and claim window you apply.");
      }
    }
    return L;
  }

  function rowLine(label, amountTxt, noteEn, noteKo, lang) {
    var note = lang === "ko" ? noteKo : noteEn;
    return "  " + (label || (lang === "ko" ? "(품목)" : "(item)")) + "  " + amountTxt + (note ? "  (" + note + ")" : "");
  }

  function buildClaimLetter(input, today, lang) {
    var inp = sanitizeInput(input);
    var L = lang === "ko" ? "ko" : "en";
    var e = evaluate(inp, today);
    var c = computeClaim(inp, e);
    var cur = c.currency;
    var lines = [];
    var airline = orPlaceholder(inp.airline, L === "ko" ? "[항공사]" : "[airline]", L);
    var flight = orPlaceholder(inp.flight, L === "ko" ? "[편명]" : "[flight number]", L);
    var from = orPlaceholder(inp.from, L === "ko" ? "[출발지]" : "[departure]", L);
    var to = orPlaceholder(inp.to, L === "ko" ? "[도착지]" : "[destination]", L);
    var name = orPlaceholder(inp.passenger, L === "ko" ? "[이름]" : "[your name]", L);
    var contact = orPlaceholder(inp.contact, L === "ko" ? "[연락처]" : "[your email or phone]", L);
    var fdate = inp.flightDate ? fmtDate(inp.flightDate, L) : (L === "ko" ? "[탑승일]" : "[flight date]");
    var adate = inp.arrivalDate ? fmtDate(inp.arrivalDate, L) : (L === "ko" ? "[도착일]" : "[arrival date]");
    var rdate = inp.returnDate ? fmtDate(inp.returnDate, L) : "";
    var pir = cleanText(inp.pir, 40);
    var subject = "", opening = "", claimRows = [], attachments = [];

    if (L === "ko") {
      if (e.effectiveEvent === "delayed" && e.phase === "returned") {
        subject = "위탁 수하물 인도 지연으로 생긴 비용 청구: " + fdate + " " + flight + ", " + from + " -> " + to;
        opening = fdate + " 저는 " + airline + " " + flight + "편으로 " + from + "에서 " + to + "까지 여행했습니다. 위탁한 가방이 도착지에 함께 오지 않아 공항 수하물 데스크에 신고했습니다." + (pir ? " 수하물 이상 신고서(PIR) 번호는 " + pir + "입니다." : "");
        if (rdate) opening += " 가방은 " + rdate + " 제게 인도되었습니다.";
      } else if (e.effectiveEvent === "delayed") {
        subject = "위탁 수하물 지연 비용 청구: " + fdate + " " + flight + ", " + from + " -> " + to;
        opening = fdate + " 저는 " + airline + " " + flight + "편으로 " + from + "에서 " + to + "까지 여행했습니다. 위탁한 가방이 도착지에 함께 오지 않아 공항 수하물 데스크에 신고했습니다." + (pir ? " 수하물 이상 신고서(PIR) 번호는 " + pir + "입니다." : "") + " 가방은 아직 돌아오지 않았습니다.";
      } else if (e.effectiveEvent === "lost") {
        subject = "위탁 수하물 분실 청구: " + fdate + " " + flight + ", " + from + " -> " + to;
        opening = fdate + " 저는 " + airline + " " + flight + "편으로 " + from + "에서 " + to + "까지 여행했습니다. 위탁한 가방이 도착지에 함께 오지 않아 공항 수하물 데스크에 신고했습니다." + (pir ? " 수하물 이상 신고서(PIR) 번호는 " + pir + "입니다." : "") + " 21일이 지나도록 가방이 돌아오지 않아 분실로 보아 청구합니다.";
      } else if (e.effectiveEvent === "pilfered") {
        subject = "위탁 수하물 안에서 없어진 물건 청구: " + fdate + " " + flight + ", " + from + " -> " + to;
        opening = fdate + " 저는 " + airline + " " + flight + "편으로 " + from + "에서 " + to + "까지 여행했습니다. " + adate + " 가방을 받았을 때 안에 있던 물건 일부가 없어져 공항 수하물 데스크에 신고했습니다." + (pir ? " 수하물 이상 신고서(PIR) 번호는 " + pir + "입니다." : "");
      } else {
        subject = "위탁 수하물 파손 청구: " + fdate + " " + flight + ", " + from + " -> " + to;
        opening = fdate + " 저는 " + airline + " " + flight + "편으로 " + from + "에서 " + to + "까지 여행했습니다. " + adate + " 받은 가방이 파손된 것을 확인하고 공항 수하물 데스크에 신고했습니다." + (pir ? " 수하물 이상 신고서(PIR) 번호는 " + pir + "입니다." : "");
      }
      lines.push("제목: " + subject); lines.push("");
      lines.push("받는 곳: " + airline + " 수하물 청구 담당");
      lines.push("보내는 사람: " + name);
      lines.push("연락처: " + contact);
      lines.push("");
      lines.push(opening);
      lines.push("");
      lines = lines.concat(ruleLines(e.regime, e.effectiveEvent, "ko"));
      lines.push("");
      lines.push("청구 내역은 다음과 같습니다.");
      if (c.expensesLine > 0 || (c.expenseRows.length && e.effectiveEvent === "delayed")) {
        c.expenseRows.forEach(function (r) {
          if (r.amount <= 0) return;
          claimRows.push(rowLine(r.label, fmtMoney(r.amount, cur), r.receipt ? "영수증 첨부" : "영수증 없음", r.receipt ? "영수증 첨부" : "영수증 없음", "ko"));
        });
      }
      if (c.contentsLine > 0) {
        c.contentRows.forEach(function (r) {
          if (r.price <= 0) return;
          claimRows.push(rowLine(r.label + " (" + (r.age > 0 ? r.age + "년 사용" : "새 것") + ")", fmtMoney(r.worth, cur), "지불 " + fmtMoney(r.price, cur), "지불 " + fmtMoney(r.price, cur), "ko"));
        });
      }
      if (c.feeLine > 0) claimRows.push(rowLine("수하물 요금 환급", fmtMoney(c.feeLine, cur), "", "", "ko"));
      lines = lines.concat(claimRows);
      lines.push("  합계 청구액: " + fmtMoney(c.total, cur));
      if (c.overCap) {
        lines.push("  배상 한도(1,519 SDR)를 넘는 부분이 있어, 한도에 해당하는 금액을 청구합니다.");
      }
      lines.push("");
      if (e.effectiveEvent === "damaged" || e.effectiveEvent === "pilfered") {
        lines.push("첨부: 수하물 이상 신고서 사본, 탑승권과 수하물 태그 사본, 파손 또는 없어진 물건의 사진, 가격 증빙(영수증 또는 카드 명세서).");
      } else if (e.effectiveEvent === "lost") {
        lines.push("첨부: 수하물 이상 신고서 사본, 탑승권과 수하물 태그 사본, 분실 물품 가격 증빙(영수증 또는 카드 명세서).");
      } else {
        lines.push("첨부: 수하물 이상 신고서 사본, 탑승권과 수하물 태그 사본, 나열한 구매의 영수증 사본.");
      }
      lines.push("");
      lines.push("이 서신을 받은 날부터 14일 안에 " + fmtMoney(c.total, cur) + "를 지급해 주시고, 위 연락처로 서면 회신해 주시기 바랍니다.");
      if (e.regime.id === "eu-uk") lines.push("규정 (EC) 2027/97(규정 (EC) 889/2002로 개정) 부속 공지에 따라 파손은 가방을 인도받은 날부터 7일, 지연은 인도일부터 21일 안에 서면으로 이의를 내고, 소송은 도착일부터 2년 안에 제기할 수 있습니다. 같은 규정 제3a조에 따라 체크인 때 특별 가치 신고를 하고 추가 요금을 내면 배상 한도를 높일 수 있습니다.");
      lines.push("");
      lines.push(name);
      lines.push(contact);
    } else {
      if (e.effectiveEvent === "delayed" && e.phase === "returned") {
        subject = "Written claim for expenses caused by delayed checked baggage: flight " + flight + ", " + from + " to " + to + ", " + fdate;
        opening = "On " + fdate + " I travelled with " + airline + ", flight " + flight + ", from " + from + " to " + to + ". My checked bag did not arrive with me and I reported it at the baggage desk." + (pir ? " The Property Irregularity Report (PIR) number is " + pir + "." : "");
        if (rdate) opening += " The bag was handed back to me on " + rdate + ".";
      } else if (e.effectiveEvent === "delayed") {
        subject = "Written claim for expenses caused by delayed checked baggage: flight " + flight + ", " + from + " to " + to + ", " + fdate;
        opening = "On " + fdate + " I travelled with " + airline + ", flight " + flight + ", from " + from + " to " + to + ". My checked bag did not arrive with me and I reported it at the baggage desk." + (pir ? " The Property Irregularity Report (PIR) number is " + pir + "." : "") + " The bag has not come back to me.";
      } else if (e.effectiveEvent === "lost") {
        subject = "Written claim for lost checked baggage: flight " + flight + ", " + from + " to " + to + ", " + fdate;
        opening = "On " + fdate + " I travelled with " + airline + ", flight " + flight + ", from " + from + " to " + to + ". My checked bag did not arrive with me and I reported it at the baggage desk." + (pir ? " The Property Irregularity Report (PIR) number is " + pir + "." : "") + " The bag has not been delivered after 21 days and is treated as lost.";
      } else if (e.effectiveEvent === "pilfered") {
        subject = "Written claim for items missing from checked baggage: flight " + flight + ", " + from + " to " + to + ", " + fdate;
        opening = "On " + fdate + " I travelled with " + airline + ", flight " + flight + ", from " + from + " to " + to + ". When I received the bag on " + adate + " some of the items inside were missing, and I reported it at the baggage desk." + (pir ? " The Property Irregularity Report (PIR) number is " + pir + "." : "");
      } else {
        subject = "Written claim for damaged checked baggage: flight " + flight + ", " + from + " to " + to + ", " + fdate;
        opening = "On " + fdate + " I travelled with " + airline + ", flight " + flight + ", from " + from + " to " + to + ". When I received the bag on " + adate + " it was damaged, and I reported it at the baggage desk." + (pir ? " The Property Irregularity Report (PIR) number is " + pir + "." : "");
      }
      lines.push("Subject: " + subject); lines.push("");
      lines.push("To: " + airline + ", Baggage Claims");
      lines.push("From: " + name);
      lines.push("Contact: " + contact);
      lines.push("");
      lines.push(opening);
      lines.push("");
      lines = lines.concat(ruleLines(e.regime, e.effectiveEvent, "en"));
      lines.push("");
      lines.push("I claim the following:");
      if (c.expensesLine > 0 || (c.expenseRows.length && e.effectiveEvent === "delayed")) {
        c.expenseRows.forEach(function (r) {
          if (r.amount <= 0) return;
          claimRows.push(rowLine((catById(r.cat).en + ": " + (r.label || "purchases")), fmtMoney(r.amount, cur), r.receipt ? "receipt attached" : "no receipt", "", "en"));
        });
      }
      if (c.contentsLine > 0) {
        c.contentRows.forEach(function (r) {
          if (r.price <= 0) return;
          claimRows.push(rowLine(r.label + " (" + (r.age > 0 ? (r.age === 1 ? "1 year old" : fmtNumber(r.age, 2).replace(/\.00$/, "") + " years old") : "new") + ")", fmtMoney(r.worth, cur), "paid " + fmtMoney(r.price, cur), "", "en"));
        });
      }
      if (c.feeLine > 0) claimRows.push(rowLine("Baggage fee paid, refund", fmtMoney(c.feeLine, cur), "", "", "en"));
      lines = lines.concat(claimRows);
      lines.push("  Total claimed: " + fmtMoney(c.total, cur));
      if (c.overCap) lines.push("  The value claimed is above the liability limit; I claim the limit, 1,519 Special Drawing Rights, converted at the rate for the date of payment.");
      lines.push("");
      if (e.effectiveEvent === "damaged" || e.effectiveEvent === "pilfered") {
        lines.push("Attached: a copy of the baggage report, the boarding pass and the bag tag, photographs of the damage or of the item, and proof of price (receipt or card statement).");
      } else if (e.effectiveEvent === "lost") {
        lines.push("Attached: a copy of the baggage report, the boarding pass and the bag tag, and proof of price for the contents (receipts or card statements).");
      } else {
        lines.push("Attached: a copy of the baggage report, the boarding pass and the bag tag, and receipts for the purchases listed.");
      }
      lines.push("");
      lines.push("I ask you to pay " + fmtMoney(c.total, cur) + " within 14 days of this letter and to reply in writing to the contact above.");
      if (e.regime.id === "eu-uk") lines.push("Under the Annex notice to Regulation (EC) 2027/97 as amended by Regulation (EC) 889/2002, a written complaint about damage is due within 7 days of receipt and about delay within 21 days of the date the baggage was placed at my disposal, and an action in court within two years of arrival. Article 3a of that Regulation lets a passenger raise the limit by a special declaration of interest in delivery at check-in and a supplementary fee.");
      if ((e.effectiveEvent === "delayed" && e.phase === "returned") && e.primary && e.primary.state !== "passed") {
        lines.push("Under Article 31(2) of the Montreal Convention a written complaint about delay must reach the carrier within 21 days of the date the baggage was placed at my disposal; this letter is sent within that period.");
      }
      if ((e.effectiveEvent === "damaged" || e.effectiveEvent === "pilfered") && e.primary && e.primary.state !== "passed" && e.regime.damageDays) {
        lines.push("Under Article 31(2) of the Montreal Convention a written complaint about damage must reach the carrier within 7 days of receipt; this letter is sent within that period.");
      }
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
      lines.push(contact);
    }
    return lines.join("\n");
  }

  function buildFollowupLetter(input, today, lang) {
    var inp = sanitizeInput(input);
    var L = lang === "ko" ? "ko" : "en";
    var e = evaluate(inp, today);
    var c = computeClaim(inp, e);
    var cur = c.currency;
    var airline = orPlaceholder(inp.airline, L === "ko" ? "[항공사]" : "[airline]", L);
    var flight = orPlaceholder(inp.flight, L === "ko" ? "[편명]" : "[flight number]", L);
    var name = orPlaceholder(inp.passenger, L === "ko" ? "[이름]" : "[your name]", L);
    var contact = orPlaceholder(inp.contact, L === "ko" ? "[연락처]" : "[your email or phone]", L);
    var sentOn = fmtDate(today, L);
    var pir = cleanText(inp.pir, 40);
    var lines = [];
    if (L === "ko") {
      lines.push("제목: 독촉: " + sentOn + " 보낸 수하물 청구(" + flight + "편)에 대한 회신 요청");
      lines.push("");
      lines.push("받는 곳: " + airline + " 수하물 청구 담당");
      lines.push("보내는 사람: " + name);
      lines.push("연락처: " + contact);
      lines.push("");
      lines.push(sentOn + " 저는 " + airline + " " + flight + "편의 위탁 수하물 청구서를 보냈습니다" + (pir ? " (PIR " + pir + ")" : "") + ". 청구액은 " + fmtMoney(c.total, cur) + "입니다. 아직 실질적인 회신을 받지 못했습니다.");
      lines.push("");
      lines.push("이 서신을 받은 날부터 14일 안에 서면으로 회신해 주시기 바랍니다. 회신이 없으면 해당 국가의 항공 소비자기관(또는 EU의 국가집행기관)에 도움을 요청하고, 필요하면 법원에 청구하겠습니다. 몬트리올 협약 제35조에 따라 도착일부터 2년 안에는 소송을 제기할 수 있습니다.");
      lines.push("");
      lines.push(name);
      lines.push(contact);
    } else {
      lines.push("Subject: Follow-up: written baggage claim of " + sentOn + ", flight " + flight);
      lines.push("");
      lines.push("To: " + airline + ", Baggage Claims");
      lines.push("From: " + name);
      lines.push("Contact: " + contact);
      lines.push("");
      lines.push("On " + sentOn + " I sent you a written claim for my checked baggage on flight " + flight + (pir ? " (PIR " + pir + ")" : "") + ", for " + fmtMoney(c.total, cur) + ". I have not had a substantive reply.");
      lines.push("");
      lines.push("Please reply in writing within 14 days of this letter. If I do not hear from you I will ask the aviation consumer body (or the national enforcement body in the EU) for help and, if needed, bring the claim to court. The Montreal Convention allows an action to be brought within two years of the date of arrival.");
      lines.push("");
      lines.push("Yours faithfully,");
      lines.push(name);
      lines.push(contact);
    }
    return lines.join("\n");
  }

  /* ---------- the calendar file ---------- */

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

  function buildIcs(input, today, lang) {
    var inp = sanitizeInput(input);
    var L = lang === "ko" ? "ko" : "en";
    var e = evaluate(inp, today);
    var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Carousel//Baggage claim desk//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH"
    ];
    var flight = cleanText(inp.flight, 40);
    e.deadlines.forEach(function (d) {
      var date = String(d.dateISO).replace(/-/g, "");
      var title = L === "ko" ? ("수하물: " + d.labelKo) : ("Baggage: " + d.labelEn);
      var descCore = L === "ko" ? (flight ? flight + "편. " : "") + "Carousel 수하물 청구 데스크" : (flight ? "Flight " + flight + ". " : "") + "Carousel baggage claim desk";
      lines.push("BEGIN:VEVENT");
      lines.push("UID:carousel-" + d.id + "-" + date + "@carousel.local");
      lines.push("DTSTAMP:" + stamp);
      lines.push("DTSTART;VALUE=DATE:" + date);
      lines.push("DTEND;VALUE=DATE:" + addDays(d.dateISO, 1).replace(/-/g, ""));
      lines.push("SUMMARY:" + icsEscape(title));
      lines.push("DESCRIPTION:" + icsEscape(descCore));
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push("TRIGGER:-P1D");
      lines.push("DESCRIPTION:" + icsEscape(title));
      lines.push("END:VALARM");
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(foldLine).join("\r\n") + "\r\n";
  }

  /* ---------- the one-page sheet ---------- */

  function summaryLines(input, today, lang) {
    var inp = sanitizeInput(input);
    var L = lang === "ko" ? "ko" : "en";
    var e = evaluate(inp, today);
    var c = computeClaim(inp, e);
    var cur = c.currency;
    var out = [];
    var sep = L === "ko" ? ": " : ": ";
    if (L === "ko") {
      out.push("항공편" + sep + (inp.airline || "-") + " " + (inp.flight || "-") + ", " + (inp.from || "-") + " -> " + (inp.to || "-") + ", " + (inp.flightDate ? fmtDate(inp.flightDate, "ko") : "-"));
      out.push("도착" + sep + (inp.arrivalDate ? fmtDate(inp.arrivalDate, "ko") : "-") + (inp.returnDate ? " / 가방 인도 " + fmtDate(inp.returnDate, "ko") : "") + (inp.pir ? " / PIR " + inp.pir : ""));
      out.push("적용 규칙" + sep + e.regime.name.ko + " / " + e.event.longKo);
      out.push("배상 한도" + sep + (e.cap.kind === "sdr" ? "1,519 SDR" + (e.cap.capLocal !== null ? " = " + fmtMoney(e.cap.capLocal, cur) : "") : (e.cap.kind === "fixed" ? "US$4,700" : "항공사 약관")));
      e.deadlines.forEach(function (d) {
        out.push(d.labelKo + sep + fmtDate(d.dateISO, "ko") + " (" + (d.daysLeft < 0 ? Math.abs(d.daysLeft) + "일 지남" : d.daysLeft === 0 ? "오늘" : d.daysLeft + "일 남음") + ")");
      });
      out.push("청구 합계" + sep + fmtMoney(c.total, cur) + (c.overCap ? " (한도 적용: " + fmtMoney(c.capped, cur) + ")" : ""));
    } else {
      out.push("Flight: " + (inp.airline || "-") + " " + (inp.flight || "-") + ", " + (inp.from || "-") + " -> " + (inp.to || "-") + ", " + (inp.flightDate ? fmtDate(inp.flightDate, "en") : "-"));
      out.push("Arrived: " + (inp.arrivalDate ? fmtDate(inp.arrivalDate, "en") : "-") + (inp.returnDate ? " / bag handed back " + fmtDate(inp.returnDate, "en") : "") + (inp.pir ? " / PIR " + inp.pir : ""));
      out.push("Rule that applies: " + e.regime.name.en + " / " + e.event.longEn);
      out.push("Liability limit: " + (e.cap.kind === "sdr" ? "1,519 SDR" + (e.cap.capLocal !== null ? " = " + fmtMoney(e.cap.capLocal, cur) : "") : (e.cap.kind === "fixed" ? "US$4,700" : "airline conditions of carriage")));
      e.deadlines.forEach(function (d) {
        out.push(d.labelEn + ": " + fmtDate(d.dateISO, "en") + " (" + (d.daysLeft < 0 ? Math.abs(d.daysLeft) + " days ago" : d.daysLeft === 0 ? "today" : d.daysLeft + " days left") + ")");
      });
      out.push("Total claimed: " + fmtMoney(c.total, cur) + (c.overCap ? " (limited to " + fmtMoney(c.capped, cur) + ")" : ""));
    }
    return out;
  }

  return {
    RULES_CHECKED: RULES_CHECKED, SDR_CAP: SDR_CAP, US_CAP: US_CAP,
    DAMAGE_DAYS: DAMAGE_DAYS, DELAY_DAYS: DELAY_DAYS, LOST_AFTER_DAYS: LOST_AFTER_DAYS,
    SUE_YEARS: SUE_YEARS, VALUE_FLOOR: VALUE_FLOOR, DEP_RATES: DEP_RATES,
    MAX_EXPENSES: MAX_EXPENSES, MAX_CONTENTS: MAX_CONTENTS,
    REGIMES: REGIMES, EVENTS: EVENTS, EXPENSE_CATS: EXPENSE_CATS, CURRENCIES: CURRENCIES,
    regimeById: regimeById, eventById: eventById, catById: catById,
    emptyInput: emptyInput, sanitizeInput: sanitizeInput, sampleInput: sampleInput, sampleLostInput: sampleLostInput,
    validDate: validDate, parseISO: parseISO, addDays: addDays, addYears: addYears,
    daysBetween: daysBetween, todayISO: todayISO,
    num: num, round2: round2, clamp: clamp, fmtMoney: fmtMoney, fmtNumber: fmtNumber,
    fmtDate: fmtDate, fmtDateShort: fmtDateShort,
    evaluate: evaluate, computeClaim: computeClaim,
    buildClaimLetter: buildClaimLetter, buildFollowupLetter: buildFollowupLetter,
    buildIcs: buildIcs, summaryLines: summaryLines,
    icsEscape: icsEscape, foldLine: foldLine
  };
});
