/* ------------------------------------------------------------------
   Notice — core engine (original, dependency-free, no network).

   Everything here is plain date arithmetic on contract terms the person
   typed in. It does not read a contract, does not know your local law,
   and never claims a payment can be escaped: it answers one question —
   "given the notice rule I was given, on what day is the last safe day
   to give notice before the next charge?"

   Exported as `NoticeCore` in the browser and as a CommonJS module for
   the test runner in node.
   ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NoticeCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------- dates: all UTC, no time zone in the model ---------- */

  function pad(n, w) {
    var s = String(Math.abs(n));
    while (s.length < (w || 2)) s = "0" + s;
    return (n < 0 ? "-" : "") + s;
  }

  function daysInMonth(y, m) { // m: 1-12
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function parseISO(s) {
    if (typeof s !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12) return null;
    if (d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }

  function isISO(s) { return !!parseISO(s); }

  function toISO(o) {
    if (!o) return null;
    return pad(o.y, 4) + "-" + pad(o.m) + "-" + pad(o.d);
  }

  function fromParts(y, m, d) {
    // normalise an overflowed month/day (used by addMonths)
    while (m > 12) { m -= 12; y += 1; }
    while (m < 1) { m += 12; y -= 1; }
    var dim = daysInMonth(y, m);
    if (d > dim) d = dim;
    return { y: y, m: m, d: d };
  }

  function dayNumber(iso) {
    var o = parseISO(iso);
    if (!o) return NaN;
    return Math.round(Date.UTC(o.y, o.m - 1, o.d) / 86400000);
  }

  function fromDayNumber(n) {
    var dt = new Date(n * 86400000);
    return toISO({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
  }

  function addDays(iso, n) {
    var o = parseISO(iso);
    if (!o) return null;
    return fromDayNumber(dayNumber(iso) + (n | 0));
  }

  function addMonths(iso, n) {
    var o = parseISO(iso);
    if (!o) return null;
    return toISO(fromParts(o.y, o.m + (n | 0), o.d));
  }

  function addYears(iso, n) {
    var o = parseISO(iso);
    if (!o) return null;
    return toISO(fromParts(o.y + (n | 0), o.m, o.d));
  }

  function monthStart(iso) {
    var o = parseISO(iso);
    if (!o) return null;
    return toISO({ y: o.y, m: o.m, d: 1 });
  }

  function endOfMonth(iso) {
    var o = parseISO(iso);
    if (!o) return null;
    return toISO({ y: o.y, m: o.m, d: daysInMonth(o.y, o.m) });
  }

  function diffDays(a, b) { // a - b, in whole days
    return dayNumber(a) - dayNumber(b);
  }

  function todayISO(d) {
    var x = d || new Date();
    return toISO({ y: x.getFullYear(), m: x.getMonth() + 1, d: x.getDate() });
  }

  /* ---------- billing periods ---------- */

  var PERIODS = {
    week: { days: 7, months: 0, perYear: 52 },
    month: { days: 0, months: 1, perYear: 12 },
    quarter: { days: 0, months: 3, perYear: 4 },
    year: { days: 0, months: 12, perYear: 1 },
    custom: { days: 0, months: 0, perYear: 0 }
  };

  function periodInfo(period, customDays) {
    if (period === "custom") {
      var n = Math.max(1, Math.round(+customDays || 30));
      return { days: n, months: 0, perYear: 365 / n };
    }
    var p = PERIODS[period] || PERIODS.month;
    return { days: p.days, months: p.months, perYear: p.perYear };
  }

  /* The k-th charge after the one typed in. Anchored on the original day,
     so a 31st-of-the-month contract stays on the 31st wherever it exists. */
  function advanceCharge(baseISO, period, k, customDays) {
    if (!isISO(baseISO)) return null;
    var p = periodInfo(period, customDays);
    if (p.days) return addDays(baseISO, p.days * k);
    return addMonths(baseISO, p.months * k);
  }

  /* ---------- the notice clock ---------- */

  var CHANNELS = {
    email: { buffer: 1, key: "email" },
    portal: { buffer: 0, key: "portal" },
    post: { buffer: 5, key: "post" },
    phone: { buffer: 0, key: "phone" },
    inperson: { buffer: 0, key: "inperson" }
  };

  function channelBuffer(channel) {
    var c = CHANNELS[channel] || CHANNELS.portal;
    return c.buffer;
  }

  /* The day the notice has to *arrive* by, before any delivery buffer. */
  function noticeDay(chargeISO, notice, fullMonths) {
    if (!isISO(chargeISO)) return null;
    var n = notice && notice.value != null ? +notice.value : 0;
    var unit = (notice && notice.unit) || "days";
    if (!(n >= 0)) return null;

    if (unit === "months") {
      if (fullMonths) {
        // "three full calendar months": a notice served on any day of month M
        // ends the contract at the end of month M+N. The last month you can
        // still act in is the one whose M+N end lands before the charge.
        var before = addDays(chargeISO, -1);
        var startMonth = monthStart(before);
        var shift = Math.round(n) + (endOfMonth(before) > before ? 1 : 0);
        return endOfMonth(addMonths(startMonth, -shift));
      }
      return addMonths(chargeISO, -Math.round(n));
    }
    if (unit === "weeks") return addDays(chargeISO, -7 * Math.round(n));
    return addDays(chargeISO, -Math.round(n));
  }

  /* The last day *you* can act (send, post, submit) and still be in time. */
  function requiredBy(chargeISO, notice, channel, fullMonths) {
    var d = noticeDay(chargeISO, notice, fullMonths);
    if (!d) return null;
    return addDays(d, -channelBuffer(channel));
  }

  /* ---------- statutory withdrawal (a hint, not a promise) ---------- */

  var EU = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU",
    "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];
  var WITHDRAWAL_DAYS = 14;

  function withdrawal(country, startISO) {
    if (!isISO(startISO)) return null;
    var c = String(country || "").toUpperCase();
    var applies = c === "UK" || c === "GB" || EU.indexOf(c) !== -1 || c === "EU";
    if (!applies) return null;
    return { applies: true, days: WITHDRAWAL_DAYS, by: addDays(startISO, WITHDRAWAL_DAYS) };
  }

  /* ---------- assessment ---------- */

  function tierOf(daysLeft) {
    if (daysLeft == null) return "none";
    if (daysLeft < 0) return "missed";
    if (daysLeft === 0) return "today";
    if (daysLeft <= 7) return "week";
    if (daysLeft <= 30) return "month";
    return "safe";
  }

  function normalise(c) {
    c = c || {};
    return {
      id: c.id || "",
      name: String(c.name || "").trim(),
      provider: String(c.provider || "").trim(),
      ref: String(c.ref || "").trim(),
      amount: Math.max(0, +c.amount || 0),
      currency: String(c.currency || "USD").toUpperCase(),
      period: c.period || "month",
      customDays: +c.customDays || 0,
      nextCharge: c.nextCharge || "",
      notice: {
        value: c.notice && c.notice.value != null ? Math.max(0, +c.notice.value || 0) : 0,
        unit: (c.notice && c.notice.unit) || "days"
      },
      fullMonths: !!c.fullMonths,
      channel: c.channel || "portal",
      minTermEnd: c.minTermEnd || "",
      start: c.start || "",
      country: String(c.country || "").toUpperCase(),
      autoRenew: c.autoRenew !== false,
      note: String(c.note || ""),
      sent: Array.isArray(c.sent) ? c.sent.slice() : []
    };
  }

  function yearCost(c) {
    return Math.round(c.amount * periodInfo(c.period, c.customDays).perYear * 100) / 100;
  }

  /* Up to `count` future renewal windows, skipping anything the minimum
     term already commits you to. */
  function windows(c, today, count) {
    count = count || 3;
    var out = [];
    var horizon = 60;
    for (var k = 0; k < horizon && out.length < count; k++) {
      var charge = advanceCharge(c.nextCharge, c.period, k, c.customDays);
      if (!isISO(charge)) break;
      if (isISO(c.minTermEnd) && diffDays(charge, c.minTermEnd) < 0) continue;
      var by = requiredBy(charge, c.notice, c.channel, c.fullMonths);
      if (!isISO(by)) break;
      out.push({ k: k, charge: charge, by: by, missed: diffDays(by, today) < 0 });
    }
    return out;
  }

  function assess(input, today) {
    var c = normalise(input);
    today = isISO(today) ? today : todayISO();
    var out = {
      ok: true, error: null, contract: c, today: today,
      windows: [], window: null, tier: "none", daysLeft: null,
      missedCount: 0, atRisk: 0, yearCost: yearCost(c),
      effectiveEnd: null, exit: null, minTermDays: null,
      withdrawal: null, flags: []
    };

    if (!c.name) { out.ok = false; out.error = "name"; }
    if (!isISO(c.nextCharge)) { out.ok = false; out.error = "nextCharge"; }
    if (out.error) return out;

    var w = windows(c, today, 3);
    out.windows = w;
    out.missedCount = w.filter(function (x) { return x.missed; }).length;
    out.atRisk = Math.round(c.amount * out.missedCount * 100) / 100;

    var live = null;
    for (var i = 0; i < w.length; i++) {
      if (!w[i].missed) { live = w[i]; break; }
    }
    out.window = live;
    out.missed = !!(w.length && w.every(function (x) { return x.missed; }));
    if (w.length && w[0].missed) {
      // The next renewal is already past its notice date: that payment happens.
      out.missed = true;
      out.tier = "missed";
      out.daysLeft = live ? diffDays(live.by, today) : null;
      out.effectiveEnd = live ? live.charge : null;
      if (live) out.serviceEnds = addDays(live.charge, -1);
    } else if (live) {
      out.daysLeft = diffDays(live.by, today);
      out.tier = tierOf(out.daysLeft);
      out.effectiveEnd = live.charge;
      // service usually runs to the day before the next charge; keep both
      out.serviceEnds = addDays(live.charge, -1);
    } else {
      out.tier = "missed";
      out.daysLeft = null;
    }

    if (isISO(c.minTermEnd)) {
      out.minTermDays = diffDays(c.minTermEnd, today);
      out.exit = diffDays(c.minTermEnd, today) > 0 ? c.minTermEnd : (out.effectiveEnd || null);
      if (out.minTermDays > 0) out.flags.push("minTerm");
    }

    out.withdrawal = withdrawal(c.country, c.start);
    if (out.withdrawal) {
      var left = diffDays(out.withdrawal.by, today);
      out.withdrawal.left = left;
      out.withdrawal.open = left >= 0;
      if (left >= 0) {
        out.tier = "withdraw";
        out.withdrawBy = out.withdrawal.by;
      }
    }

    if (!c.autoRenew) out.flags.push("noAutoRenew");
    if (c.notice.value === 0) out.flags.push("noNotice");
    if (c.fullMonths) out.flags.push("fullMonths");
    if (out.missedCount > 0) out.flags.push("missedWindow");
    return out;
  }

  function portfolio(list, today) {
    var rows = (list || []).map(function (c) { return assess(c, today); })
      .filter(function (r) { return r.ok; });
    rows.sort(function (a, b) {
      var A = a.tier === "withdraw" ? a.withdrawBy : (a.window ? a.window.by : null);
      var B = b.tier === "withdraw" ? b.withdrawBy : (b.window ? b.window.by : null);
      if (A && !B) return -1;
      if (!A && B) return 1;
      if (!A && !B) return 0;
      return A < B ? -1 : A > B ? 1 : 0;
    });
    var total = { count: rows.length, urgent: 0, missed: 0, atRisk: 0, yearly: 0 };
    rows.forEach(function (r) {
      total.yearly += r.yearCost;
      total.atRisk += r.atRisk;
      if (r.tier === "missed") total.missed += 1;
      else if (r.tier === "withdraw" || r.tier === "today" || r.tier === "week") total.urgent += 1;
    });
    total.yearly = Math.round(total.yearly * 100) / 100;
    total.atRisk = Math.round(total.atRisk * 100) / 100;
    return { rows: rows, total: total };
  }

  /* ---------- money ---------- */

  var ZERO_DECIMAL = ["KRW", "JPY", "CLP", "VND", "ISK", "HUF"];

  function money(amount, currency, lang) {
    var cur = String(currency || "USD").toUpperCase();
    var zero = ZERO_DECIMAL.indexOf(cur) !== -1;
    var n = +amount || 0;
    var frac = zero ? 0 : 2;
    var s = Math.abs(n).toFixed(frac);
    var parts = s.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    s = parts.join(zero ? "" : ".");
    var sign = n < 0 ? "-" : "";
    try {
      return sign + new Intl.NumberFormat(lang === "ko" ? "ko-KR" : "en-US", {
        style: "currency", currency: cur,
        minimumFractionDigits: frac, maximumFractionDigits: frac
      }).format(Math.abs(n));
    } catch (e) {
      return sign + cur + " " + s;
    }
  }

  /* ---------- the notice letter ---------- */

  function letter(contract, assessed, opts) {
    opts = opts || {};
    var lang = opts.lang === "ko" ? "ko" : "en";
    var name = String(opts.name || "").trim();
    var today = opts.today || assessed.today;
    var c = contract;
    var end = assessed.serviceEnds || assessed.effectiveEnd || (assessed.window && assessed.window.charge) || "";
    var fdate = typeof opts.date === "function" ? opts.date : function (s) { return s; };
    var todayW = fdate(today);
    var endW = fdate(end);
    var ref = c.ref ? " (" + c.ref + ")" : "";
    var lines;

    if (lang === "ko") {
      lines = [
        "제목: " + c.name + " 계약 해지 통보" + ref,
        "",
        "안녕하세요, " + (c.provider || c.name) + " 담당자님.",
        "",
        "본인은 " + todayW + " 자로 " + c.name + " 계약의 해지를 통보합니다.",
        "계약 조건에 따른 통보 기간(" + noticeText(c.notice, c.fullMonths, "ko") + ")을 지켜 통보하며,",
        "해지 효력일은 " + endW + " 입니다.",
        "",
        "해지 처리 결과와 최종 청구 금액, 남은 결제 일정을 서면(이메일)으로 회신해 주시기 바랍니다.",
        "본 통보는 " + channelText(c.channel, "ko") + "로 발송되었으며, 발송 기록은 별도로 보관하고 있습니다.",
        "",
        "감사합니다.",
        name || "(이름)",
        todayW
      ];
    } else {
      lines = [
        "Subject: Notice of termination — " + c.name + ref,
        "",
        "Dear " + (c.provider || c.name) + ",",
        "",
        "I am writing to give notice to end my " + c.name + " agreement as of " + todayW + ".",
        "I am giving notice within the period your terms require (" +
        noticeText(c.notice, c.fullMonths, "en") + "), so the agreement should end on " + endW + ".",
        "",
        "Please confirm in writing that the agreement has been closed, the final amount billed, " +
        "and that no further payment will be taken after that date.",
        "This notice was sent by " + channelText(c.channel, "en") +
        "; I am keeping a copy of it and of the sending record.",
        "",
        "Kind regards,",
        name || "(your name)",
        todayW
      ];
    }
    return lines.join("\n");
  }

  function noticeText(n, fullMonths, lang) {
    var v = n && n.value != null ? n.value : 0;
    var unit = (n && n.unit) || "days";
    if (lang === "ko") {
      if (v === 0) return "통보 기간 없음";
      var ku = unit === "months" ? "개월" : unit === "weeks" ? "주" : "일";
      return v + ku + (unit === "months" && fullMonths ? " (만월 기준)" : "");
    }
    if (v === 0) return "no notice period";
    var u = unit === "months" ? (v === 1 ? "month" : "months")
      : unit === "weeks" ? (v === 1 ? "week" : "weeks")
        : (v === 1 ? "day" : "days");
    return v + " " + u + (unit === "months" && fullMonths ? " of full calendar months" : "");
  }

  function channelText(ch, lang) {
    var map = {
      email: ["이메일", "email"], portal: ["웹사이트/앱의 해지 화면", "the cancellation form on your website"],
      post: ["등기 우편", "registered post"], phone: ["전화", "telephone"],
      inperson: ["방문", "in person"]
    };
    var m = map[ch] || map.portal;
    return lang === "ko" ? m[0] : m[1];
  }

  /* ---------- calendar file ---------- */

  function icsEscape(s) {
    return String(s == null ? "" : s)
      .replace(/\\/g, "\\\\")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }

  function ics(events, nowStamp) {
    var stamp = nowStamp || "20260101T000000Z";
    var out = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Halftone Studio//Notice//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH"
    ];
    (events || []).forEach(function (e, i) {
      var day = String(e.date || "").replace(/-/g, "");
      if (day.length !== 8) return;
      var endDate = addDays(e.date, 1).replace(/-/g, "");
      out.push("BEGIN:VEVENT");
      out.push("UID:" + (e.uid || "notice-" + i + "-" + day) + "@kmisuk9999-stack.github.io");
      out.push("DTSTAMP:" + stamp);
      out.push("DTSTART;VALUE=DATE:" + day);
      out.push("DTEND;VALUE=DATE:" + endDate);
      out.push("SUMMARY:" + icsEscape(e.title || "Notice deadline"));
      if (e.description) out.push("DESCRIPTION:" + icsEscape(e.description));
      out.push("TRANSP:TRANSPARENT");
      out.push("BEGIN:VALARM");
      out.push("TRIGGER:-P" + (e.alarmDays == null ? 1 : Math.max(0, e.alarmDays | 0)) + "D");
      out.push("ACTION:DISPLAY");
      out.push("DESCRIPTION:" + icsEscape(e.title || "Notice deadline"));
      out.push("END:VALARM");
      out.push("END:VEVENT");
    });
    out.push("END:VCALENDAR");
    return out.join("\r\n") + "\r\n";
  }

  /* ---------- csv ---------- */

  function csvCell(v) {
    var s = v == null ? "" : String(v);
    if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function csv(rows, header) {
    var out = [];
    if (header && header.length) out.push(header.map(csvCell).join(","));
    (rows || []).forEach(function (r) { out.push(r.map(csvCell).join(",")); });
    return "\ufeff" + out.join("\r\n") + "\r\n";
  }

  return {
    // dates
    parseISO: parseISO, isISO: isISO, toISO: toISO, addDays: addDays,
    addMonths: addMonths, addYears: addYears, endOfMonth: endOfMonth,
    monthStart: monthStart, diffDays: diffDays, dayNumber: dayNumber,
    daysInMonth: daysInMonth, todayISO: todayISO,
    // periods and clock
    PERIODS: PERIODS, periodInfo: periodInfo, advanceCharge: advanceCharge,
    CHANNELS: CHANNELS, channelBuffer: channelBuffer, noticeDay: noticeDay,
    requiredBy: requiredBy, withdrawal: withdrawal, windows: windows,
    // assessment
    normalise: normalise, assess: assess, portfolio: portfolio, tierOf: tierOf,
    yearCost: yearCost,
    // output
    money: money, letter: letter, noticeText: noticeText, channelText: channelText,
    ics: ics, icsEscape: icsEscape, csv: csv, csvCell: csvCell,
    WITHDRAWAL_DAYS: WITHDRAWAL_DAYS, EU: EU
  };
});
