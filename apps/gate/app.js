/* ------------------------------------------------------------------
   Gate: page controller. Reads and writes localStorage only; no
   network requests, no analytics, no third-party code.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var C = window.GateCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var KEY = "gate.v1";
  var STORE_KEYS = ["from", "to", "carrier", "event", "delayH", "delayM", "notice", "rebooked", "early",
    "reason", "passengers", "carrierSize", "volunteer", "flightNo", "flightDate", "booking",
    "passengerName", "payout", "letterType", "evidence", "log"];

  var state = {
    lang: "en",
    from: "", to: "", carrier: "eu", event: "delay",
    delayH: "", delayM: "", notice: "3", rebooked: false, early: "",
    reason: "technical", passengers: 1, carrierSize: "large", volunteer: false,
    flightNo: "", flightDate: "", booking: "", passengerName: "", payout: "",
    letterType: "claim",
    evidence: {},
    log: []
  };

  function L(en, ko) { return state.lang === "ko" ? ko : en; }

  /* ---------- copy ---------- */

  var STATUS = {
    en: {
      eligible: ["Compensation due", "The arrival delay is three hours or more and the cause is not an extraordinary circumstance. The fixed amount is due for every passenger on the booking."],
      half: ["Half the amount", "A re-routed flight arrived inside the window in Article 7(2), so the amount is halved."],
      no_delay: ["Not eligible: under 3 hours", "The arrival delay is under three hours, so the fixed compensation is not due. Meals and two calls may still be."],
      no_notice: ["Not eligible: 14 days' notice", "You were told 14 days or more before departure, so the fixed compensation is not due. A refund is still due."],
      no_reroute: ["No fixed compensation: re-routed in time", "The replacement left close to the original time and arrived inside the window in Article 5(1)(c)(iii)."],
      extraordinary: ["Airline cites extraordinary circumstances", "No fixed amount unless the airline cannot prove the cause was extraordinary and that it took all reasonable measures. Claim anyway and ask for the evidence."],
      volunteer: ["You volunteered", "The fixed amount applies only to involuntary denied boarding. What you agreed with the airline is what you get."],
      no_control: ["Outside the airline's control", "Under Canada's APPR the fixed compensation applies only to disruptions within the carrier's control. Alternate travel or a refund is still required."],
      refund: ["Full refund due", "Under 14 CFR 260.6 you can reject the cancelled or significantly changed flight and get the fare, taxes and fees back, automatically."],
      no_cash: ["No federal cash compensation", "US law sets no cash compensation for a delay. A refund is due only if the change is significant: 3 h late domestically, 6 h internationally."],
      denied_cap: ["Denied boarding: capped amount", "Involuntary denied boarding on an oversold flight in the US: 200% or 400% of the fare, up to the cap."],
      denied_none: ["No compensation: arrived within 1 hour", "If the airline got you there within an hour of the original arrival, 14 CFR 250.5 requires no payment."],
      no_rule: ["No fixed rule on this route", "No EU, UK, Canadian or US fixed-compensation rule covers this journey. Airline policy and travel insurance are the routes left."]
    },
    ko: {
      eligible: ["보상 대상", "도착 지연이 3시간 이상이고 특별한 사정에 해당하지 않습니다. 예약에 있는 탑승객 전원에게 정해진 금액이 지급됩니다."],
      half: ["절반 지급", "대체편이 제7조 제2항의 구간 안에 도착했으므로 금액이 절반이 됩니다."],
      no_delay: ["대상 아님: 3시간 미만", "도착 지연이 3시간 미만이라 고정보상은 해당되지 않습니다. 식사와 통화 2회는 받을 수 있습니다."],
      no_notice: ["대상 아님: 14일 전 통보", "출발 14일 이상 전에 안내받아 고정보상은 해당되지 않습니다. 환불은 받을 수 있습니다."],
      no_reroute: ["고정보상 없음: 제때 대체편", "대체편이 원래 시각과 비슷하게 출발해 제5조 제1항 (c)(iii)의 구간 안에 도착했습니다."],
      extraordinary: ["항공사가 특별한 사정을 주장", "항공사가 원인이 특별했고 합리적인 모든 조치를 다했다는 점을 증명하지 못하면 고정보상이 지급됩니다. 증거를 요구하며 청구하세요."],
      volunteer: ["자발적 양보", "고정보상은 비자발적 탑승 거절에만 적용됩니다. 항공사와 합의한 조건이 그대로 효력이 있습니다."],
      no_control: ["항공사 통제 밖", "캐나다 APPR의 고정보상은 항공사가 통제할 수 있는 사유에만 적용됩니다. 대체 교통편이나 환불은 여전히 요구할 수 있습니다."],
      refund: ["전액 환불 대상", "14 CFR 260.6에 따라 결항되거나 크게 변경된 항공편을 거절하고 항공운임·세금·수수료를 자동으로 환불받을 수 있습니다."],
      no_cash: ["연방 현금 보상 없음", "미국 법은 지연에 대한 현금 보상이 없습니다. 국내선 3시간, 국제선 6시간 이상의 중대한 변경일 때만 환불 대상입니다."],
      denied_cap: ["탑승 거절: 상한 보상", "미국에서 초과 판매로 비자발적으로 탑승을 거절당하면 운임의 200% 또는 400%, 상한까지 지급됩니다."],
      denied_none: ["보상 없음: 1시간 안 도착", "원래 도착 시각에서 1시간 안에 데려다줬다면 14 CFR 250.5는 지급을 요구하지 않습니다."],
      no_rule: ["이 노선에 고정 규정 없음", "EU·영국·캐나다·미국 어느 고정보상 규정도 이 여정에 적용되지 않습니다. 항공사 자체 정책과 여행자 보험이 남은 길입니다."]
    }
  };

  var NOTES = {
    en: {
      extraordinary_burden: "The airline must prove the cause was extraordinary and that it took all reasonable measures (Art. 5(3)).",
      care_due: "Meals and two calls are still due, plus a hotel if you are stuck overnight.",
      five_hour_refund: "If the delay at the gate reaches 5 hours, you can choose a full refund instead of travelling.",
      long_half: "On a long-haul flight arriving 3 to 4 hours late, the amount is halved.",
      maybe_extra: "The reason you gave is borderline. Claim anyway: the airline has to prove it.",
      reroute_window: "Re-routed to leave close to the original time and arrive near schedule, so the fixed compensation is not due.",
      reroute_half: "Re-routed on a flight that arrived inside the window in Article 7(2), so the amount is halved.",
      refund_or_reroute: "You are still entitled to reimbursement or re-routing, and to meals and a hotel while you wait.",
      volunteer_first: "The airline must first ask for volunteers; if you volunteered, what you agreed is what you get.",
      ca_denied_pay48: "The airline must pay within 48 hours of the denial (APPR s. 20(2)).",
      ca_refund_comp: "Because you chose a refund instead of another flight, the fixed amount still applies (s. 19(2)).",
      ca_no_control_oblig: "Even outside its control, the airline must still offer alternate travel arrangements or a refund.",
      ca_30days: "File within 1 year; the airline has 30 days to pay or explain (s. 19(3) and (4)).",
      ca_safety: "A denial required for safety does not attract the fixed compensation, but alternate travel or a refund is still due.",
      us_refund_auto: "Automatic refund of fare, taxes and fees: 7 business days for a credit card, 20 calendar days otherwise.",
      us_significant: "Significant change: 3 h late domestically or 6 h internationally, a departure 3 h or 6 h earlier, a different airport, more connections, or a downgrade.",
      us_no_delay_comp: "US law sets no cash compensation for a delay, only the refund right for a significant change.",
      us_cap_1075: "200% of the fare or US$1,075, whichever is less.",
      us_cap_2150: "400% of the fare or US$2,150, whichever is less."
    },
    ko: {
      extraordinary_burden: "항공사가 원인이 특별했고 합리적인 모든 조치를 다했다는 점을 증명해야 합니다(제5조 제3항).",
      care_due: "식사와 통화 2회는 여전히 받을 수 있고, 밤을 새우면 호텔도 제공해야 합니다.",
      five_hour_refund: "출발 지연이 5시간에 이르면 탑승을 포기하고 전액 환불을 선택할 수 있습니다.",
      long_half: "장거리 항공편이 3~4시간 늦게 도착하면 금액이 절반이 됩니다.",
      maybe_extra: "항공사가 댄 이유는 경계선입니다. 항공사가 증명할 책임이 있으니 청구하세요.",
      reroute_window: "원래 시각과 비슷하게 출발해 예정대로 가까이 도착한 대체편이라 고정보상은 해당되지 않습니다.",
      reroute_half: "제7조 제2항의 구간 안에 도착한 대체편이라 금액이 절반이 됩니다.",
      refund_or_reroute: "환불 또는 대체편, 그리고 기다리는 동안의 식사와 호텔은 여전히 받을 권리가 있습니다.",
      volunteer_first: "항공사는 먼저 자원자를 찾아야 합니다. 자발적으로 양보했다면 합의한 조건이 그대로 효력이 있습니다.",
      ca_denied_pay48: "항공사는 탑승 거절 시점부터 48시간 안에 지급해야 합니다(APPR s.20(2)).",
      ca_refund_comp: "다른 항공편 대신 환불을 선택했어도 정해진 보상은 지급됩니다(s.19(2)).",
      ca_no_control_oblig: "항공사 통제 밖의 사유여도 대체 교통편이나 환불은 여전히 제공해야 합니다.",
      ca_30days: "1년 안에 신청하고, 항공사는 30일 안에 지급하거나 이유를 답해야 합니다(s.19(3)~(4)).",
      ca_safety: "안전상 필요한 탑승 거절은 고정보상 대상이 아니지만, 대체 교통편이나 환불은 여전히 제공해야 합니다.",
      us_refund_auto: "항공운임·세금·수수료를 자동 환불: 신용카드 7영업일, 그 밖의 결제 20일.",
      us_significant: "중대한 변경: 국내선 3시간·국제선 6시간 이상 늦은 도착, 3시간·6시간 이상 앞당긴 출발, 다른 공항, 환승 증가, 좌석 등급 하향.",
      us_no_delay_comp: "미국 법은 지연에 대한 현금 보상이 없고, 중대한 변경일 때 환불받을 권리만 있습니다.",
      us_cap_1075: "운임의 200% 또는 1,075달러 중 적은 금액.",
      us_cap_2150: "운임의 400% 또는 2,150달러 중 적은 금액."
    }
  };

  var CA_ELIGIBLE = {
    en: ["Compensation due", "The disruption was within the carrier's control and not required for safety, and you arrived three hours or more late. The fixed amount is due under the APPR."],
    ko: ["보상 대상", "항공사가 통제할 수 있는 사유이고 안전상 필요한 경우가 아니며, 3시간 이상 늦게 도착했습니다. APPR에 따라 정해진 금액이 지급됩니다."]
  };
  var REGIME_NAME = { EU: "EU261", UK: "UK261", CA: "APPR", US: "US DOT" };
  var BAND_LABEL = {
    en: { short: "short-haul · to 1,500 km", medium: "mid-haul · 1,500 to 3,500 km", long: "long-haul · over 3,500 km" },
    ko: { short: "단거리 · 1,500km 이하", medium: "중거리 · 1,500~3,500km", long: "장거리 · 3,500km 초과" }
  };
  var EX_TAG = {
    en: { yes: "Can count", no: "Doesn't count", maybe: "Depends" },
    ko: { yes: "될 수 있음", no: "해당 없음", maybe: "경우에 따라" }
  };
  var TIER_TEXT = {
    en: { yes: "Payable", half: "Half payable", no: "Not payable", refund: "Refund", cap: "Capped claim" },
    ko: { yes: "지급 대상", half: "절반 지급", no: "대상 아님", refund: "환불 대상", cap: "상한 보상" }
  };
  var LOG_STATUS = {
    en: { draft: "Draft", sent: "Sent", replied: "Replied", escalated: "Escalated", paid: "Paid" },
    ko: { draft: "초안", sent: "보냄", replied: "답변 받음", escalated: "상소함", paid: "입금됨" }
  };
  var DEADLINES_KO = {
    EU: ["EU 차원의 제소 기한은 없고 회원국 국내법이 정합니다(C-139/11). 예: 폴란드 1년, 네덜란드 2년, 독일 3년, 프랑스·스페인 5년.", "현재 법정 시한은 없고 집행위는 2개월을 권고합니다. 2027년 10월 23일부터 개정 규정이 적용되면 청구 9개월, 항공사 답변 30일."],
    UK: ["잉글랜드·웨일스 6년(1980년 시효법). 스코틀랜드 5년.", "8주, 그 뒤 항공사의 ADR 또는 CAA PACT."],
    CA: ["항공편 날짜로부터 1년 안에 항공사에 신청(APPR s.19(3)).", "30일(s.19(4))."],
    US: ["연방 보상 청구는 없음. 환불은 자동으로, 신용카드 7영업일·그 밖의 결제 20일. 카드 이의제기는 명세서 후 60일(FCBA).", "DOT 민원, 항공사 답변 의무."]
  };

  /* ---------- storage ---------- */

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object") return;
      ["from", "to", "delayH", "delayM", "early", "flightNo", "flightDate", "booking", "passengerName", "payout"].forEach(function (k) {
        if (typeof o[k] === "string" || typeof o[k] === "number") state[k] = String(o[k]).slice(0, 120);
      });
      if (o.carrier === "eu" || o.carrier === "uk" || o.carrier === "other") state.carrier = o.carrier;
      if (o.event === "delay" || o.event === "cancel" || o.event === "denied") state.event = o.event;
      if (o.notice === "3" || o.notice === "10" || o.notice === "14") state.notice = o.notice;
      if (C.reasonById(o.reason).id === o.reason) state.reason = o.reason;
      if (o.rebooked) state.rebooked = true;
      if (o.volunteer) state.volunteer = true;
      if (o.carrierSize === "small") state.carrierSize = "small";
      var p = parseInt(o.passengers, 10);
      if (p >= 1 && p <= 9) state.passengers = p;
      if (o.letterType === "escalation") state.letterType = "escalation";
      if (o.evidence && typeof o.evidence === "object") {
        C.EVIDENCE.forEach(function (e) { if (o.evidence[e.id]) state.evidence[e.id] = true; });
      }
      if (Array.isArray(o.log)) {
        state.log = o.log.filter(function (x) { return x && typeof x === "object"; }).slice(0, 60).map(function (x) {
          return {
            id: String(x.id || Math.random().toString(36).slice(2, 9)),
            saved: String(x.saved || ""),
            route: String(x.route || "").slice(0, 80),
            flight: String(x.flight || "").slice(0, 80),
            amount: Number(x.amount) || 0,
            currency: String(x.currency || "EUR"),
            regime: String(x.regime || ""),
            status: LOG_STATUS.en[x.status] ? x.status : "draft"
          };
        });
      }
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
    $$(".lang button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-lang") === state.lang ? "true" : "false");
    });
    renderStatic();
    renderDynamic();
  }

  /* ---------- inputs ---------- */

  function syncInputsFromState() {
    $("#from").value = state.from;
    $("#to").value = state.to;
    $("#carrier").value = state.carrier;
    $("#event").value = state.event;
    $("#delayH").value = state.delayH;
    $("#delayM").value = state.delayM;
    $("#notice").value = state.notice;
    $("#rebooked").checked = !!state.rebooked;
    $("#early").value = state.early;
    $("#reason").value = state.reason;
    $("#passengers").value = state.passengers;
    $("#carrierSize").value = state.carrierSize;
    $("#volunteer").checked = !!state.volunteer;
    $("#flightNo").value = state.flightNo;
    $("#flightDate").value = state.flightDate;
    $("#booking").value = state.booking;
    $("#passengerName").value = state.passengerName;
    $("#payout").value = state.payout;
    $$(".seg button").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-letter") === state.letterType ? "true" : "false");
    });
  }

  function buildInput() {
    var h = parseInt(state.delayH, 10), m = parseInt(state.delayM, 10);
    if (!isFinite(h) || h < 0) h = 0;
    if (!isFinite(m) || m < 0) m = 0;
    return {
      from: state.from, to: state.to, carrier: state.carrier, event: state.event,
      delayMin: h * 60 + m,
      noticeDays: parseInt(state.notice, 10) || 3,
      rebooked: !!state.rebooked,
      earlyMin: parseInt(state.early, 10) || 0,
      reason: state.reason,
      passengers: parseInt(state.passengers, 10) || 1,
      carrierSize: state.carrierSize,
      volunteer: !!state.volunteer,
      flightNo: state.flightNo, date: state.flightDate, booking: state.booking,
      name: state.passengerName, payout: state.payout
    };
  }

  function currentResult() {
    var inp = buildInput();
    if (!C.cleanCode(inp.from) || !C.cleanCode(inp.to)) return null;
    var res = C.assess(inp);
    return res && res.ok ? res : null;
  }

  /* ---------- conditional rows ---------- */

  function syncConditional() {
    var ev = state.event;
    var regs = C.regimesFor(state.from, state.to, state.carrier);
    $("#noticeRow").classList.toggle("show", ev === "cancel");
    $("#rebookedRow").classList.toggle("show", ev === "cancel" || ev === "denied");
    $("#volunteerRow").classList.toggle("show", ev === "denied");
    $("#carrierSizeRow").classList.toggle("show", regs.indexOf("CA") !== -1);
    $("#earlyRow").style.display = state.rebooked ? "flex" : "none";
  }

  /* ---------- route hint ---------- */

  function renderRouteHint() {
    var el = $("#routeHint");
    var a = C.lookup(state.from), b = C.lookup(state.to);
    if (!C.cleanCode(state.from) && !C.cleanCode(state.to)) { el.textContent = ""; syncConditional(); return; }
    if (!a || !b) {
      el.textContent = L("Type two airport codes from the list (three letters each), for example CDG and LIS.",
        "목록에 있는 공항 코드 세 글자를 두 개 넣으세요. 예: CDG, LIS.");
      return;
    }
    var km = C.distanceKm(a.code, b.code);
    var regs = C.regimesFor(a.code, b.code, state.carrier).map(function (r) { return REGIME_NAME[r]; });
    var names = regs.length ? regs.join(" + ") : L("no listed rule", "해당 규정 없음");
    el.textContent = a.city + " (" + a.code + ") → " + b.city + " (" + b.code + ") · " +
      km.toLocaleString("en-US") + " km · " + names;
    syncConditional();
  }

  /* ---------- verdict ---------- */

  function tierOf(p) {
    if (!p) return "no";
    if (p.perPassenger > 0) return p.status === "half" ? "half" : "yes";
    return "no";
  }

  function money(a, cur) { return C.formatMoney(a, cur); }

  function renderVerdict() {
    var el = $("#verdict");
    if (!C.cleanCode(state.from) || !C.cleanCode(state.to)) {
      el.innerHTML = '<div class="verdict__empty">' + L(
        "Enter the route and the delay. The amount, the rule and the reason test appear here.",
        "노선과 지연 시간을 넣으세요. 금액, 근거 규정, 이유 판정이 여기 나타납니다.") + "</div>";
      return;
    }
    var inp = buildInput();
    var res = C.assess(inp);
    if (!res.ok) {
      el.innerHTML = '<div class="verdict__empty">' + L(
        "Enter two airport codes from the list, for example CDG and LIS.",
        "목록에 있는 공항 코드 두 개를 넣으세요. 예: CDG, LIS.") + "</div>";
      return;
    }

    var p = res.primary, us = res.us;
    var html = "";

    if (res.mode === "US" && !p) {
      /* only the US DOT rule applies */
      var u = us;
      var tier = u.status === "refund" ? "refund" : (u.status === "denied_cap" ? "cap" : "no");
      var head = u.status === "denied_cap"
        ? L("up to ", "최대 ") + money(u.perPassenger, "USD")
        : (STATUS[state.lang][u.status] ? STATUS[state.lang][u.status][0] : "");
      html += '<div class="verdict__top"><span class="verdict__name">US DOT · ' + C.REGIMES.US.law + '</span>' +
        '<span class="tier" data-tier="' + tier + '">' + TIER_TEXT[state.lang][tier] + "</span></div>";
      html += '<div class="routeLine">' + res.from.code + " → " + res.to.code + ' · <b>' + Math.round(res.distanceKm).toLocaleString("en-US") + " km</b> · " +
        (u.domestic ? L("domestic US", "미국 국내선") : L("international", "국제선")) + "</div>";
      html += '<div class="verdict__amount" style="font-size:clamp(1.9rem,4.4vw,2.6rem)">' + head + "</div>";
      if (u.status === "denied_cap" && u.perPassenger > 0) {
        html += '<p class="verdict__sub">× ' + inp.passengers + " " + L(inp.passengers === 1 ? "passenger" : "passengers", "명") +
          " · " + (u.perPassenger === 2150 ? "400%" : "200%") + "</p>";
      }
      var st = STATUS[state.lang][u.status] || STATUS[state.lang].no_cash;
      html += '<p class="verdict__say">' + st[1] + "</p>";
      html += '<div class="verdict__rule">' + (u.article || "US DOT") + " · " + C.REGIMES.US.law + "</div>";
      if (u.notes && u.notes.length) {
        html += '<ul class="notes">' + u.notes.map(function (n) { return "<li>" + (NOTES[state.lang][n] || n) + "</li>"; }).join("") + "</ul>";
      }
      html += saveButton(res, u.currency, u.perPassenger, "US DOT");
      el.innerHTML = html;
      return;
    }

    if (!p) {
      /* no rule at all */
      html += '<div class="verdict__top"><span class="verdict__name">' + L("No listed rule", "해당 규정 없음") + '</span>' +
        '<span class="tier" data-tier="no">' + TIER_TEXT[state.lang].no + "</span></div>";
      html += '<div class="routeLine">' + res.from.code + " → " + res.to.code + ' · <b>' + Math.round(res.distanceKm).toLocaleString("en-US") + " km</b></div>";
      html += '<p class="verdict__say" style="margin-top:14px">' + STATUS[state.lang].no_rule[1] + "</p>";
      html += '<div class="verdict__rule">' + L("EU261 covers departures from the EU/EEA/Switzerland and arrivals there on an EU airline; UK261 the same for the UK; APPR any flight to, from or within Canada; the US DOT any flight to, from or within the US.",
        "EU261은 EU·EEA·스위스에서 출발하거나 EU 항공사로 도착하는 편, UK261은 영국 기준으로 같고, APPR은 캐나다로·에서·안에서 오가는 편, 미국 DOT는 미국으로·에서·안에서 오가는 편에 적용됩니다.") + "</div>";
      el.innerHTML = html;
      return;
    }

    var R = C.REGIMES[p.regime];
    var tierP = tierOf(p);
    var st2 = (p.regime === "CA" && p.status === "eligible") ? CA_ELIGIBLE[state.lang] : (STATUS[state.lang][p.status] || STATUS[state.lang].eligible);
    html += '<div class="verdict__top"><span class="verdict__name">' + p.regime + " · " + R.law + '</span>' +
      '<span class="tier" data-tier="' + tierP + '">' + TIER_TEXT[state.lang][tierP] + "</span></div>";
    html += '<div class="routeLine">' + res.from.code + " → " + res.to.code + ' · <b>' + Math.round(res.distanceKm).toLocaleString("en-US") + " km</b>" +
      (p.band ? " · " + BAND_LABEL[state.lang][p.band] : "") + "</div>";

    if (p.perPassenger > 0) {
      html += '<div class="verdict__amount">' + money(p.perPassenger, p.currency) + "<small>" + L("per passenger", "1인당") + "</small></div>";
      html += '<p class="verdict__sub">× ' + inp.passengers + " " + L(inp.passengers === 1 ? "passenger" : "passengers", "명") +
        (inp.passengers > 1 ? " = " + money(p.total, p.currency) : "") + "</p>";
    } else {
      html += '<div class="verdict__name" style="font-size:1.35rem;margin-top:12px;line-height:1.2">' + st2[0] + "</div>";
    }
    html += '<p class="verdict__say" style="margin-top:8px">' + st2[1] + "</p>";
    html += '<div class="verdict__rule">' + (p.article || "") + " · " + R.law + "</div>";

    var notesHtml = "";
    (p.notes || []).forEach(function (n) {
      if (NOTES[state.lang][n]) notesHtml += "<li>" + NOTES[state.lang][n] + "</li>";
    });
    if (notesHtml) html += '<ul class="notes">' + notesHtml + "</ul>";

    var also = "";
    (res.others || []).forEach(function (o) {
      var oR = C.REGIMES[o.regime];
      var oSt = STATUS[state.lang][o.status] || STATUS[state.lang].eligible;
      also += "<div><b>" + o.regime + " · " + oR.name + "</b> " + L("also covers this journey", "도 이 여정에 적용됩니다") + " · " +
        oSt[0] + (o.perPassenger > 0 ? " (" + money(o.perPassenger, o.currency) + " " + L("per passenger", "1인당") + ")" : "") + "</div>";
    });
    if (us && us.status !== "no_cash" && us.status !== "volunteer" && us.status !== "denied_none") {
      var usTxt = us.status === "refund"
        ? L("full refund if you reject the cancellation or significant change (14 CFR 260.6)", "결항·중대한 변경을 거절하면 전액 환불(14 CFR 260.6)")
        : L("denied boarding: up to US$" + us.perPassenger.toLocaleString("en-US"), "탑승 거절: 최대 US$" + us.perPassenger.toLocaleString("en-US"));
      also += "<div><b>US DOT</b> " + L("also applies", "도 적용") + " · " + usTxt + "</div>";
    }
    if (also) html += '<div class="alsoList">' + also + "</div>";

    html += saveButton(res, p.currency, p.perPassenger, p.regime);
    el.innerHTML = html;
  }

  function saveButton(res, currency, perPassenger, regime) {
    if (!perPassenger) return "";
    return '<div class="actions" style="margin-top:16px"><button type="button" class="btn btn--small btn--primary" id="saveLog">' +
      L("Save to the claim log", "청구 장부에 저장") + "</button></div>";
  }

  /* ---------- letter ---------- */

  function currentLetter() {
    var res = currentResult();
    if (!res) return "";
    var inp = buildInput();
    return state.letterType === "escalation" ? C.escalationLetter(inp, res) : C.claimLetter(inp, res);
  }

  function renderLetter() {
    var box = $("#letterText");
    var txt = currentLetter();
    if (!txt) {
      box.textContent = L("Check a flight above and the letter appears here, ready to copy.",
        "위에서 항공편을 확인하면 편지가 여기 나타납니다. 그대로 복사하세요.");
      return;
    }
    box.textContent = txt;
  }

  /* ---------- static: examples, excuses, evidence, deadlines, log ---------- */

  function renderExamples() {
    var wrapEl = $("#examples");
    $$("#examples .chip").forEach(function (c) { c.remove(); });
    var ex = C.examples(state.lang);
    ex.forEach(function (e) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.setAttribute("data-example", e.id);
      b.textContent = e.label;
      b.addEventListener("click", function () {
        var input = e.input;
        state.from = input.from; state.to = input.to; state.carrier = input.carrier || "eu";
        state.event = input.event; state.delayH = input.delayMin ? String(Math.floor(input.delayMin / 60)) : "";
        state.delayM = input.delayMin ? String(input.delayMin % 60) : "";
        state.notice = input.noticeDays ? String(input.noticeDays === 10 ? 10 : input.noticeDays >= 14 ? 14 : 3) : "3";
        state.rebooked = !!input.rebooked;
        state.early = input.earlyMin ? String(input.earlyMin) : "";
        state.reason = input.reason || "other";
        state.passengers = input.passengers || 1;
        state.carrierSize = input.carrierSize || "large";
        state.volunteer = !!input.volunteer;
        state.flightNo = input.flightNo || "";
        state.flightDate = input.date || "";
        state.booking = input.booking || "";
        syncInputsFromState();
        syncConditional();
        save();
        renderDynamic();
      });
      wrapEl.appendChild(b);
    });
  }

  function renderReasonOptions() {
    var sel = $("#reason");
    var cur = state.reason;
    sel.innerHTML = "";
    C.REASONS.forEach(function (r) {
      var o = document.createElement("option");
      o.value = r.id;
      o.textContent = state.lang === "ko" ? r.ko : r.en;
      sel.appendChild(o);
    });
    sel.value = cur;
  }

  function renderExcuses() {
    var grid = $("#excuseGrid");
    grid.innerHTML = C.REASONS.map(function (r) {
      var tag = EX_TAG[state.lang][r.eu];
      return '<article class="excuse"><div class="excuse__top"><h3>' + (state.lang === "ko" ? r.ko : r.en) +
        '</h3><span class="exTag ' + r.eu + '">' + tag + "</span></div><p>" +
        (state.lang === "ko" ? r.noteKo : r.note) + '<span class="case">' + r.case + "</span></p></article>";
    }).join("");
  }

  function renderEvidence() {
    var ul = $("#evList");
    var items = C.evidence(state.lang);
    var done = items.filter(function (e) { return state.evidence[e.id]; }).length;
    $("#evCount").textContent = done + " / " + items.length;
    ul.innerHTML = items.map(function (e) {
      return '<li><label class="check"><input type="checkbox" data-ev="' + e.id + '"' + (state.evidence[e.id] ? " checked" : "") +
        " /> <span>" + e.text + "</span></label></li>";
    }).join("");
  }

  function renderDeadlines() {
    var tb = $("#deadlineBody");
    tb.innerHTML = C.DEADLINES.map(function (d) {
      var claim = state.lang === "ko" ? DEADLINES_KO[d.regime][0] : d.claim;
      var reply = state.lang === "ko" ? DEADLINES_KO[d.regime][1] : d.reply;
      return "<tr><td>" + d.regime + "</td><td>" + claim + "</td><td>" + reply + "</td></tr>";
    }).join("");
  }

  function renderLog() {
    var ul = $("#logList");
    $("#logEmpty").style.display = state.log.length ? "none" : "";
    ul.innerHTML = state.log.map(function (x) {
      var opts = Object.keys(LOG_STATUS.en).map(function (k) {
        return '<option value="' + k + '"' + (x.status === k ? " selected" : "") + ">" + LOG_STATUS[state.lang][k] + "</option>";
      }).join("");
      return '<li class="logRow" data-id="' + x.id + '"><div class="who">' + x.route + (x.flight ? " · " + x.flight : "") +
        "<span>" + x.regime + " · " + (x.saved || "") + "</span></div>" +
        '<span class="amt">' + C.formatMoney(x.amount, x.currency) + "</span>" +
        '<select aria-label="Status" data-log-status="' + x.id + '">' + opts + "</select>" +
        '<button type="button" data-log-del="' + x.id + '" aria-label="Remove">×</button></li>';
    }).join("");
  }

  /* ---------- dynamic ---------- */

  function renderDynamic() {
    renderRouteHint();
    renderVerdict();
    renderLetter();
  }

  function renderStatic() {
    renderReasonOptions();
    renderExamples();
    renderExcuses();
    renderEvidence();
    renderDeadlines();
    renderLog();
  }

  /* ---------- sheet ---------- */

  function renderSheet() {
    var res = currentResult();
    $("#sheetMeta").textContent = L("Printed ", "인쇄 ") + today() +
      L(" from the free Gate desk · nothing was uploaded", " · 무료 Gate 데스크 · 아무것도 업로드하지 않음");
    if (!res) {
      $("#sheetCase").innerHTML = "";
      $("#sheetLetter").textContent = "";
      $("#sheetEvidence").innerHTML = "";
      $("#sheetFoot").textContent = "";
      return;
    }
    var inp = buildInput();
    var p = res.primary, us = res.us;
    var band = res.band ? BAND_LABEL.en[res.band] : "";
    var st = p ? (STATUS.en[p.status] || STATUS.en.eligible) : (us ? (STATUS.en[us.status] || STATUS.en.no_cash) : STATUS.en.no_rule);
    var amt = p && p.perPassenger > 0 ? C.formatMoney(p.perPassenger, p.currency) + " × " + inp.passengers
      : (us && us.perPassenger > 0 ? "up to " + C.formatMoney(us.perPassenger, "USD")
        : (us && us.status === "refund" ? "full refund of fare, taxes and fees (14 CFR 260.6)" : "-"));
    var rows = [
      ["Route", res.from.city + " (" + res.from.code + ") → " + res.to.city + " (" + res.to.code + ")"],
      ["Flight", [inp.flightNo || "-", inp.date || "-", inp.booking ? "booking " + inp.booking : ""].join(" · ")],
      ["Distance", Math.round(res.distanceKm).toLocaleString("en-US") + " km · " + band],
      ["What happened", inp.event + " · " + C.hhmm(inp.delayMin) + " late"],
      ["Rule", (p ? p.regime + " " + p.article : "US DOT") + " · " + st[0]],
      ["Amount", amt + (p && p.perPassenger > 0 ? " · total " + C.formatMoney(p.total, p.currency) : "")]
    ];
    $("#sheetCase").innerHTML = rows.map(function (r) { return "<tr><td>" + r[0] + "</td><td>" + r[1] + "</td></tr>"; }).join("");
    $("#sheetLetter").textContent = currentLetter();
    $("#sheetEvidence").innerHTML = C.evidence("en").map(function (e) {
      return "<li>" + (state.evidence[e.id] ? "☑" : "☐") + " " + e.text + "</li>";
    }).join("");
    $("#sheetFoot").textContent = L(
      "Gate is a rule desk, not legal advice. Check the terms of the rule as it applies to your flight; the enforcement body and the courts of the country you flew from decide the final outcome.",
      "");
  }

  /* ---------- copy ---------- */

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  function flash(btn, text) {
    var old = btn.textContent;
    btn.textContent = text;
    setTimeout(function () { btn.textContent = old; }, 1200);
  }

  /* ---------- log actions ---------- */

  function today() {
    var d = new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
  }

  function saveCase() {
    var res = currentResult();
    if (!res) return;
    var inp = buildInput();
    var p = res.primary, us = res.us;
    var amount = p && p.perPassenger > 0 ? p.total : (us && us.perPassenger > 0 ? us.perPassenger * inp.passengers : 0);
    if (!amount) return;
    var cur = p && p.perPassenger > 0 ? p.currency : "USD";
    var regime = p ? p.regime : "US DOT";
    var route = res.from.code + " → " + res.to.code;
    var flight = [inp.flightNo, inp.date].filter(Boolean).join(" · ");
    var exists = state.log.some(function (x) { return x.route === route && x.flight === flight && x.amount === amount && x.currency === cur; });
    if (exists) return;
    state.log.unshift({
      id: Math.random().toString(36).slice(2, 9),
      saved: today(),
      route: route, flight: flight, amount: amount, currency: cur, regime: regime, status: "draft"
    });
    state.log = state.log.slice(0, 60);
    save();
    renderLog();
  }

  /* ---------- events ---------- */

  function bind() {
    $$(".lang button").forEach(function (b) {
      b.addEventListener("click", function () { applyLang(b.getAttribute("data-lang")); save(); });
    });

    function onField(id, prop, after) {
      var el = $(id);
      if (!el) return;
      var evt = el.type === "checkbox" ? "change" : "input";
      el.addEventListener(evt, function () {
        state[prop] = el.type === "checkbox" ? el.checked : el.value;
        save();
        if (after) after();
        renderDynamic();
      });
    }

    onField("#from", "from");
    onField("#to", "to");
    onField("#delayH", "delayH");
    onField("#delayM", "delayM");
    onField("#early", "early");
    onField("#passengers", "passengers");
    onField("#flightNo", "flightNo");
    onField("#flightDate", "flightDate");
    onField("#booking", "booking");
    onField("#passengerName", "passengerName");
    onField("#payout", "payout");

    $("#carrier").addEventListener("change", function () { state.carrier = this.value; save(); renderDynamic(); });
    $("#event").addEventListener("change", function () { state.event = this.value; save(); syncConditional(); renderDynamic(); });
    $("#notice").addEventListener("change", function () { state.notice = this.value; save(); renderDynamic(); });
    $("#reason").addEventListener("change", function () { state.reason = this.value; save(); renderDynamic(); });
    $("#carrierSize").addEventListener("change", function () { state.carrierSize = this.value; save(); renderDynamic(); });
    $("#rebooked").addEventListener("change", function () { state.rebooked = this.checked; save(); syncConditional(); renderDynamic(); });
    $("#volunteer").addEventListener("change", function () { state.volunteer = this.checked; save(); renderDynamic(); });

    $("#clearBtn").addEventListener("click", function () {
      ["from", "to", "delayH", "delayM", "early", "flightNo", "flightDate", "booking", "passengerName", "payout"].forEach(function (k) { state[k] = ""; });
      state.carrier = "eu"; state.event = "delay"; state.notice = "3"; state.rebooked = false; state.reason = "technical";
      state.passengers = 1; state.carrierSize = "large"; state.volunteer = false;
      syncInputsFromState(); syncConditional(); save(); renderDynamic();
    });

    $$(".seg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.letterType = b.getAttribute("data-letter") === "escalation" ? "escalation" : "claim";
        $$(".seg button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        save(); renderLetter();
      });
    });

    $("#copyLetter").addEventListener("click", function () {
      var txt = $("#letterText").textContent;
      copyText(txt);
      flash(this, L("Copied", "복사됨"));
    });

    $("#evList").addEventListener("change", function (e) {
      var id = e.target && e.target.getAttribute("data-ev");
      if (!id) return;
      if (e.target.checked) state.evidence[id] = true; else delete state.evidence[id];
      save();
      var items = C.evidence(state.lang);
      $("#evCount").textContent = items.filter(function (x) { return state.evidence[x.id]; }).length + " / " + items.length;
    });

    $("#logList").addEventListener("change", function (e) {
      var id = e.target && e.target.getAttribute("data-log-status");
      if (!id) return;
      state.log.forEach(function (x) { if (x.id === id) x.status = e.target.value; });
      save();
    });
    $("#logList").addEventListener("click", function (e) {
      var id = e.target && e.target.getAttribute ? e.target.getAttribute("data-log-del") : null;
      if (!id) return;
      state.log = state.log.filter(function (x) { return x.id !== id; });
      save(); renderLog();
    });

    $("#verdict").addEventListener("click", function (e) {
      if (e.target && e.target.id === "saveLog") {
        saveCase();
        flash(e.target, L("Saved", "저장됨"));
      }
    });

    document.addEventListener("click", function (e) {
      var pr = e.target.closest ? e.target.closest(".js-print") : null;
      if (pr) { renderSheet(); window.print(); }
    });
  }

  function fillAirportList() {
    var dl = $("#airports");
    dl.innerHTML = C.airportList().map(function (a) {
      return '<option value="' + a.code + '">' + a.city + " · " + a.country + "</option>";
    }).join("");
  }

  function init() {
    load();
    fillAirportList();
    syncInputsFromState();
    syncConditional();
    bind();
    applyLang(state.lang);
    if ("serviceWorker" in navigator) {
      try { navigator.serviceWorker.register("./sw.js"); } catch (e) { /* offline copy is optional */ }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
