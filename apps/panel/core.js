/* Panel — engine.
   Pure functions only: no DOM, no storage, no network. Everything the desk
   calculates is a function here, so test/run.html can check it without a browser
   event ever firing. */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ markers
     `mul` converts a value in that unit into the marker's base unit (the first
     unit listed). Rounding is per unit, because 0.1 mmol/L is a real difference
     while 0.1 mg/dL is noise. */
  var CATALOG = [
    { code: 'glucose', name: 'Fasting glucose', cat: 'Blood sugar',
      units: [{ u: 'mg/dL', mul: 1, dp: 0 }, { u: 'mmol/L', mul: 18.0182, dp: 1 }] },
    { code: 'a1c', name: 'HbA1c', cat: 'Blood sugar',
      units: [{ u: '%', dp: 1 }, { u: 'mmol/mol', dp: 0 }] },
    { code: 'insulin', name: 'Fasting insulin', cat: 'Blood sugar',
      units: [{ u: 'µIU/mL', mul: 1, dp: 1 }] },

    { code: 'tc', name: 'Total cholesterol', cat: 'Cholesterol',
      units: [{ u: 'mg/dL', mul: 1, dp: 0 }, { u: 'mmol/L', mul: 38.67, dp: 2 }] },
    { code: 'ldl', name: 'LDL cholesterol', cat: 'Cholesterol',
      units: [{ u: 'mg/dL', mul: 1, dp: 0 }, { u: 'mmol/L', mul: 38.67, dp: 2 }] },
    { code: 'hdl', name: 'HDL cholesterol', cat: 'Cholesterol',
      units: [{ u: 'mg/dL', mul: 1, dp: 0 }, { u: 'mmol/L', mul: 38.67, dp: 2 }] },
    { code: 'trig', name: 'Triglycerides', cat: 'Cholesterol',
      units: [{ u: 'mg/dL', mul: 1, dp: 0 }, { u: 'mmol/L', mul: 88.57, dp: 2 }] },

    { code: 'alt', name: 'ALT', cat: 'Liver',
      units: [{ u: 'U/L', mul: 1, dp: 0 }] },
    { code: 'ast', name: 'AST', cat: 'Liver',
      units: [{ u: 'U/L', mul: 1, dp: 0 }] },
    { code: 'ggt', name: 'GGT', cat: 'Liver',
      units: [{ u: 'U/L', mul: 1, dp: 0 }] },
    { code: 'bili', name: 'Bilirubin, total', cat: 'Liver',
      units: [{ u: 'mg/dL', mul: 1, dp: 2 }, { u: 'µmol/L', mul: 0.0585, dp: 1 }] },
    { code: 'albumin', name: 'Albumin', cat: 'Liver',
      units: [{ u: 'g/dL', mul: 1, dp: 1 }, { u: 'g/L', mul: 0.1, dp: 0 }] },

    { code: 'creat', name: 'Creatinine', cat: 'Kidney',
      units: [{ u: 'mg/dL', mul: 1, dp: 2 }, { u: 'µmol/L', mul: 0.011312, dp: 0 }] },
    { code: 'egfr', name: 'eGFR', cat: 'Kidney',
      units: [{ u: 'mL/min/1.73m²', mul: 1, dp: 0 }] },
    { code: 'bun', name: 'Urea nitrogen (BUN)', cat: 'Kidney',
      units: [{ u: 'mg/dL', mul: 1, dp: 0 }, { u: 'mmol/L', mul: 2.8, dp: 1 }] },
    { code: 'uric', name: 'Uric acid', cat: 'Kidney',
      units: [{ u: 'mg/dL', mul: 1, dp: 1 }, { u: 'µmol/L', mul: 0.0168, dp: 0 }] },

    { code: 'tsh', name: 'TSH', cat: 'Thyroid',
      units: [{ u: 'mIU/L', mul: 1, dp: 2 }] },
    { code: 'ft4', name: 'Free T4', cat: 'Thyroid',
      units: [{ u: 'ng/dL', mul: 1, dp: 2 }, { u: 'pmol/L', mul: 0.0777, dp: 1 }] },

    { code: 'hgb', name: 'Hemoglobin', cat: 'Blood count',
      units: [{ u: 'g/dL', mul: 1, dp: 1 }, { u: 'g/L', mul: 0.1, dp: 0 }] },
    { code: 'hct', name: 'Hematocrit', cat: 'Blood count',
      units: [{ u: '%', mul: 1, dp: 1 }] },
    { code: 'wbc', name: 'White cells', cat: 'Blood count',
      units: [{ u: '10³/µL', mul: 1, dp: 1 }] },
    { code: 'plt', name: 'Platelets', cat: 'Blood count',
      units: [{ u: '10³/µL', mul: 1, dp: 0 }] },

    { code: 'vitd', name: 'Vitamin D, 25-OH', cat: 'Vitamins and minerals',
      units: [{ u: 'ng/mL', mul: 1, dp: 1 }, { u: 'nmol/L', mul: 0.4006, dp: 1 }] },
    { code: 'b12', name: 'Vitamin B12', cat: 'Vitamins and minerals',
      units: [{ u: 'pg/mL', mul: 1, dp: 0 }, { u: 'pmol/L', mul: 1.355, dp: 0 }] },
    { code: 'ferritin', name: 'Ferritin', cat: 'Vitamins and minerals',
      units: [{ u: 'ng/mL', mul: 1, dp: 0 }] },
    { code: 'folate', name: 'Folate', cat: 'Vitamins and minerals',
      units: [{ u: 'ng/mL', mul: 1, dp: 1 }, { u: 'nmol/L', mul: 0.4413, dp: 1 }] },
    { code: 'calcium', name: 'Calcium', cat: 'Vitamins and minerals',
      units: [{ u: 'mg/dL', mul: 1, dp: 1 }, { u: 'mmol/L', mul: 4.008, dp: 2 }] },
    { code: 'magnesium', name: 'Magnesium', cat: 'Vitamins and minerals',
      units: [{ u: 'mg/dL', mul: 1, dp: 1 }, { u: 'mmol/L', mul: 2.4309, dp: 2 }] },

    { code: 'crp', name: 'CRP', cat: 'Inflammation',
      units: [{ u: 'mg/L', mul: 1, dp: 1 }] },
    { code: 'homocys', name: 'Homocysteine', cat: 'Inflammation',
      units: [{ u: 'µmol/L', mul: 1, dp: 1 }] },
    { code: 'psa', name: 'PSA', cat: 'Other',
      units: [{ u: 'ng/mL', mul: 1, dp: 2 }] },
    { code: 'testosterone', name: 'Testosterone, total', cat: 'Other',
      units: [{ u: 'ng/dL', mul: 1, dp: 0 }, { u: 'nmol/L', mul: 28.82, dp: 1 }] }
  ];

  var BY_CODE = {};
  for (var i = 0; i < CATALOG.length; i++) BY_CODE[CATALOG[i].code] = CATALOG[i];

  function marker(code) { return BY_CODE[code] || null; }
  function markers() { return CATALOG.slice(); }

  function cats() {
    var out = [], seen = {};
    for (var i = 0; i < CATALOG.length; i++) {
      var c = CATALOG[i].cat;
      if (!seen[c]) { seen[c] = true; out.push(c); }
    }
    return out;
  }

  function unitOf(m, u) {
    if (!m) return null;
    for (var i = 0; i < m.units.length; i++) if (m.units[i].u === u) return m.units[i];
    return null;
  }

  function unitsFor(code) {
    var m = marker(code);
    return m ? m.units.map(function (x) { return x.u; }) : [];
  }

  function defaultUnit(code) {
    var m = marker(code);
    return m ? m.units[0].u : '';
  }

  /* --------------------------------------------------------------- numbers */
  function round(v, dp) {
    var f = Math.pow(10, dp == null ? 2 : dp);
    return Math.round((v + Number.EPSILON) * f) / f;
  }

  /* "1,240", "<70", "5.6 %", " 12 " → numbers. A leading < or > is a limit the
     lab printed, not a measurement, so it is recorded as the number it bounds. */
  function num(x) {
    if (typeof x === 'number') return isFinite(x) ? x : 0;
    if (x == null) return 0;
    var s = String(x).replace(/[,\s]/g, '').replace(/^[<>≤≥]/, '').replace(/[^0-9.\-+]/g, '');
    if (s === '' || s === '-' || s === '.') return 0;
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function isLimit(x) {
    return /^\s*[<>≤≥]/.test(String(x == null ? '' : x));
  }

  /* Decimals wide enough for the unit, without trailing zeros for whole
     numbers: 5.60 → "5.6", 240 → "240". */
  function fmt(v, dp) {
    if (v == null || !isFinite(v)) return '—';
    var d = dp == null ? 1 : dp;
    var s = round(v, d).toFixed(d);
    if (d > 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  /* --------------------------------------------------------------- convert */
  /* a1c is the one marker whose units are not a ratio: DCCT % and IFCC
     mmol/mol are linked by an offset. */
  function a1cToIfcc(pct) { return (pct - 2.15) * 10.929; }
  function a1cToPct(mmol) { return mmol / 10.929 + 2.15; }

  function convert(code, value, fromU, toU) {
    var m = marker(code);
    if (!m || value == null || !isFinite(value)) return null;
    if (!fromU) fromU = defaultUnit(code);
    if (!toU) toU = defaultUnit(code);
    var t = unitOf(m, toU);
    if (!t) return null;
    if (fromU === toU) return round(value, t.dp);
    if (code === 'a1c') {
      if (fromU === '%' && toU === 'mmol/mol') return round(a1cToIfcc(value), t.dp);
      if (fromU === 'mmol/mol' && toU === '%') return round(a1cToPct(value), t.dp);
      return null;
    }
    var f = unitOf(m, fromU);
    if (!f || f.mul == null || t.mul == null) return null;
    return round(value * f.mul / t.mul, t.dp);
  }

  /* "5.6 % · 38 mmol/mol" — the second unit only when the marker has one. */
  function both(code, value, unit) {
    var m = marker(code);
    if (!m) return '';
    var u = unit || defaultUnit(code);
    var other = null;
    for (var i = 0; i < m.units.length; i++) if (m.units[i].u !== u) other = m.units[i].u;
    if (!other) return fmt(value, unitOf(m, u) ? unitOf(m, u).dp : 1) + ' ' + u;
    return fmt(value, unitOf(m, u) ? unitOf(m, u).dp : 1) + ' ' + u + ' · ' +
      fmt(convert(code, value, u, other), unitOf(m, other).dp) + ' ' + other;
  }

  /* ------------------------------------------------------------- ordering */
  function normDate(s) {
    s = String(s == null ? '' : s).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  }

  function sorted(entries) {
    return (entries || []).slice().sort(function (a, b) {
      if (a.date === b.date) return (a.id || 0) - (b.id || 0);
      return a.date < b.date ? -1 : 1;
    });
  }

  function series(entries, code) {
    return sorted(entries).filter(function (e) { return e && e.marker === code; });
  }

  function latest(entries, code) {
    var s = series(entries, code);
    return s.length ? s[s.length - 1] : null;
  }

  /* --------------------------------------------------------------- ranges */
  /* 'in' | 'low' | 'high' | '' — and '' means "the report did not print a
     range", which is not the same as normal. Nothing here decides health;
     it only reads the range the user typed off their own report. */
  function given(x) {
    if (x == null) return false;
    var s = String(x).trim();
    if (s === '') return false;
    return isFinite(Number(s));
  }

  function classify(value, low, high) {
    var hasLow = given(low);
    var hasHigh = given(high);
    if (value == null || !isFinite(value)) return '';
    if (!hasLow && !hasHigh) return '';
    var l = Number(low), h = Number(high);
    if (hasLow && value < l) return 'low';
    if (hasHigh && value > h) return 'high';
    return 'in';
  }

  function stateOf(entry) {
    return classify(entry.value, entry.low, entry.high);
  }

  function rangeText(entry) {
    var hasLow = given(entry.low);
    var hasHigh = given(entry.high);
    if (!hasLow && !hasHigh) return 'no range printed';
    if (hasLow && hasHigh) return fmt(Number(entry.low), 2) + '–' + fmt(Number(entry.high), 2);
    if (hasHigh) return 'up to ' + fmt(Number(entry.high), 2);
    return 'from ' + fmt(Number(entry.low), 2);
  }

  function stateWord(s) {
    return s === 'in' ? 'in range' : s === 'low' ? 'below' : s === 'high' ? 'above' : '—';
  }

  /* --------------------------------------------------------------- change */
  /* Percent change between two results, or null when the earlier one is zero
     (a percentage of nothing is not a percentage). */
  function pctChange(prev, cur) {
    if (prev == null || cur == null) return null;
    if (!isFinite(prev) || !isFinite(cur) || prev === 0) return null;
    return round((cur - prev) / Math.abs(prev) * 100, 1);
  }

  function delta(entries, code) {
    var s = series(entries, code);
    if (s.length < 2) return null;
    var cur = s[s.length - 1], prev = s[s.length - 2];
    /* the earlier result is read in the newest result's unit, so a lab that
       changed units between reports still compares one number to one number */
    var before = convert(code, prev.value, prev.unit, cur.unit);
    return {
      from: prev, to: cur,
      abs: round(cur.value - before, 2),
      pct: pctChange(before, cur.value),
      dir: cur.value > before ? 'up' : cur.value < before ? 'down' : 'flat',
      days: daysBetween(prev.date, cur.date)
    };
  }

  function daysBetween(a, b) {
    if (!a || !b) return null;
    var d1 = Date.parse(a + 'T00:00:00Z'), d2 = Date.parse(b + 'T00:00:00Z');
    if (isNaN(d1) || isNaN(d2)) return null;
    return Math.round((d2 - d1) / 86400000);
  }

  /* A run is the number of latest results that sit on the same side of the
     range the lab printed. One high value is a day; three are a direction. */
  function outsideRun(entries, code) {
    var s = series(entries, code);
    if (!s.length) return { count: 0, dir: '' };
    var dir = '';
    var count = 0;
    for (var i = s.length - 1; i >= 0; i--) {
      var st = stateOf(s[i]);
      if (st !== 'low' && st !== 'high') break;
      if (!dir) dir = st;
      if (st !== dir) break;
      count++;
    }
    return { count: count, dir: dir };
  }

  /* ----------------------------------------------------------------- rows */
  function rows(entries) {
    var out = [];
    var codes = [];
    var seen = {};
    for (var i = 0; i < entries.length; i++) {
      var c = entries[i].marker;
      if (!seen[c]) { seen[c] = true; codes.push(c); }
    }
    codes.sort(function (a, b) {
      var ma = marker(a), mb = marker(b);
      return ma && mb ? (ma.cat === mb.cat ? ma.name.localeCompare(mb.name) : ma.cat.localeCompare(mb.cat)) : 0;
    });
    for (var j = 0; j < codes.length; j++) {
      var code = codes[j];
      var m = marker(code);
      var s = series(entries, code);
      var last = s[s.length - 1];
      var d = delta(entries, code);
      var run = outsideRun(entries, code);
      out.push({
        code: code,
        name: m ? m.name : code,
        cat: m ? m.cat : '',
        unit: last.unit,
        latest: last,
        previous: s.length > 1 ? s[s.length - 2] : null,
        count: s.length,
        delta: d,
        run: run,
        state: stateOf(last),
        range: last,
        points: s.map(function (e) { return { date: e.date, value: convert(code, e.value, e.unit, last.unit) }; })
      });
    }
    return out;
  }

  /* -------------------------------------------------------------- summary */
  function summary(entries) {
    var r = rows(entries);
    var dates = sorted(entries).map(function (e) { return e.date; });
    var latestDate = dates.length ? dates[dates.length - 1] : '';
    var outside = 0, moved = 0, noRange = 0, runs = 0;
    for (var i = 0; i < r.length; i++) {
      if (r[i].state === 'low' || r[i].state === 'high') outside++;
      if (r[i].state === '') noRange++;
      if (r[i].run.count >= 2) runs++;
      if (r[i].delta && r[i].delta.pct !== null && Math.abs(r[i].delta.pct) >= 10) moved++;
    }
    return {
      results: entries.length,
      markers: r.length,
      latestDate: latestDate,
      outside: outside,
      moved: moved,
      noRange: noRange,
      runs: runs
    };
  }

  function summaryLine(entries) {
    var s = summary(entries);
    if (!s.results) return 'No results yet. Add the numbers from your last report and this line writes itself.';
    var bits = [s.results + (s.results === 1 ? ' result' : ' results') + ' across ' +
      s.markers + (s.markers === 1 ? ' marker' : ' markers')];
    if (s.moved) bits.push(s.moved + ' moved 10% or more since the test before');
    if (s.outside) bits.push(s.outside + ' sit outside the range your lab printed');
    if (s.noRange) bits.push(s.noRange + ' came without a range');
    bits.push('newest ' + kDate(s.latestDate));
    return bits.join(' · ');
  }

  function kDate(iso) {
    if (!iso) return '—';
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7), d = +iso.slice(8, 10);
    var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return M[m - 1] + ' ' + d + ', ' + y;
  }

  /* ------------------------------------------------------------ questions */
  /* Deterministic, data-driven, and deliberately not advice: each one is a
     question a person can read aloud, built from a number on their own sheet.
     The order is fixed so the page reads the same every visit: the tests that
     have been on one side of the range for two results or more, the one the
     report gave no range for, anything they take, the biggest single move,
     and one closing question that is always there. */
  function questions(entries, opts) {
    opts = opts || {};
    var r = rows(entries);
    var limit = opts.limit || 5;
    var picked = [];
    var seenText = {};

    function add(text) {
      if (!text || seenText[text]) return;
      if (picked.length >= Math.max(0, limit - 1)) return;
      seenText[text] = true;
      picked.push(text);
    }

    var runs = r.filter(function (x) { return x.run.count >= 2; });
    runs.sort(function (a, b) { return b.run.count - a.run.count; });
    runs.slice(0, 2).forEach(function (row) {
      add(row.name + ' has been ' + stateWord(row.run.dir) + ' the range your lab printed on each of the last ' +
        row.run.count + ' tests (newest ' + fmt(row.latest.value, dpOf(row.code, row.latest.unit)) + ' ' + row.latest.unit +
        ' on ' + kDate(row.latest.date) + '). What would you want to change before the next test, and what would you rather leave alone?');
    });

    var blank = r.filter(function (x) { return x.state === ''; })[0];
    if (blank) {
      add('My report printed no reference range for ' + blank.name + ' (' +
        fmt(blank.latest.value, dpOf(blank.code, blank.latest.unit)) + ' ' + blank.latest.unit + ' on ' +
        kDate(blank.latest.date) + '). What range should I be reading this against for me?');
    }

    if (opts.meds) {
      var off = r.filter(function (x) { return x.state === 'low' || x.state === 'high'; }).slice(0, 3);
      if (off.length) {
        add('I take ' + opts.meds + '. Could any of that be moving ' +
          off.map(function (x) { return x.name; }).join(', ') + '?');
      }
    }

    var stale = opts.today ? daysBetween(summary(entries).latestDate, opts.today) : null;
    if (stale != null && stale > 365) {
      add('My most recent result is from ' + kDate(summary(entries).latestDate) + '. Which of these tests would you repeat now, and which can wait?');
    } else {
      var moves = r.filter(function (x) { return x.delta && x.delta.pct !== null && Math.abs(x.delta.pct) >= 10; });
      moves.sort(function (a, b) { return Math.abs(b.delta.pct) - Math.abs(a.delta.pct); });
      if (moves.length) {
        var w = moves[0];
        add(w.name + ' went from ' + fmt(w.delta.from.value, dpOf(w.code, w.delta.from.unit)) + ' to ' +
          fmt(w.delta.to.value, dpOf(w.code, w.delta.to.unit)) + ' ' + w.delta.to.unit + ' between ' +
          kDate(w.delta.from.date) + ' and ' + kDate(w.delta.to.date) + ' (' +
          (w.delta.pct > 0 ? '+' : '') + fmt(w.delta.pct, 1) + '%). Is that movement worth acting on, or should we watch it at the next test?');
      }
    }

    if (limit > 5) {
      var single = r.filter(function (x) { return x.count === 1; })[0];
      if (single) {
        add(single.name + ' appears only once (' + kDate(single.latest.date) + '). Should we repeat it, so there is a direction to read?');
      }
    }

    picked.push('Of everything on this page, which two numbers matter most for me to move before the next test?');
    return picked.slice(0, Math.max(1, limit));
  }

  function dpOf(code, unit) {
    var m = marker(code);
    var u = m && unitOf(m, unit);
    return u ? u.dp : 1;
  }

  /* ---------------------------------------------------------------- sheet */
  function sheet(entries, opts) {
    opts = opts || {};
    var r = rows(entries);
    return {
      on: opts.today || '',
      name: opts.name || '',
      rows: r.map(function (x) {
        return {
          name: x.name,
          value: fmt(x.latest.value, dpOf(x.code, x.latest.unit)),
          unit: x.latest.unit,
          date: kDate(x.latest.date),
          other: otherUnitText(x.code, x.latest.value, x.latest.unit),
          range: rangeText(x.latest),
          state: stateWord(x.state),
          prev: x.previous ? fmt(x.previous.value, dpOf(x.code, x.previous.unit)) + ' (' + kDate(x.previous.date) + ')' : '—',
          change: x.delta && x.delta.pct !== null ? (x.delta.pct > 0 ? '+' : '') + fmt(x.delta.pct, 1) + '%' : '—',
          tests: x.count
        };
      }),
      flags: r.filter(function (x) { return x.run.count >= 2; }).map(function (x) {
        return x.name + ': ' + x.run.count + ' tests in a row ' + stateWord(x.run.dir) + ' your lab range.';
      }),
      questions: questions(entries, opts),
      summary: summaryLine(entries),
      meds: opts.meds || '',
      symptoms: opts.symptoms || ''
    };
  }

  function otherUnitText(code, value, unit) {
    var m = marker(code);
    if (!m || m.units.length < 2) return '';
    var other = m.units[0].u === unit ? m.units[1].u : m.units[0].u;
    var v = convert(code, value, unit, other);
    if (v == null) return '';
    return fmt(v, dpOf(code, other)) + ' ' + other;
  }

  /* -------------------------------------------------------------- validate */
  function validate(draft, opts) {
    opts = opts || {};
    var errs = [];
    if (!marker(draft.marker)) errs.push('Pick which test this number belongs to.');
    if (!normDate(draft.date)) errs.push('A date is needed — write it as YYYY-MM-DD.');
    var v = num(draft.value);
    if (!String(draft.value == null ? '' : draft.value).trim()) errs.push('The result is missing.');
    else if (!isFinite(v)) errs.push('That result is not a number.');
    else if (v < 0) errs.push('A result below zero is a typo.');
    if (draft.unit && marker(draft.marker) && !unitOf(marker(draft.marker), draft.unit)) {
      errs.push('That unit does not belong to this test.');
    }
    var lo = draft.low, hi = draft.high;
    if (String(lo == null ? '' : lo).trim() !== '' && !given(String(lo).replace(/[,\s]/g, ''))) errs.push('The low end of the range is not a number.');
    if (String(hi == null ? '' : hi).trim() !== '' && !given(String(hi).replace(/[,\s]/g, ''))) errs.push('The high end of the range is not a number.');
    if (given(lo) && given(hi) && Number(lo) > Number(hi)) errs.push('The low end of the range is above the high end.');
    return errs;
  }

  /* ------------------------------------------------------------------ csv */
  function csvCell(x) {
    var s = String(x == null ? '' : x);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function csv(entries) {
    var head = ['date', 'marker', 'name', 'value', 'unit', 'low', 'high', 'state', 'note'];
    var lines = [head.join(',')];
    var s = sorted(entries);
    for (var i = 0; i < s.length; i++) {
      var e = s[i], m = marker(e.marker);
      lines.push([
        e.date, e.marker, m ? m.name : e.marker, e.value, e.unit,
        e.low === '' || e.low == null ? '' : e.low,
        e.high === '' || e.high == null ? '' : e.high,
        stateWord(stateOf(e)), e.note || ''
      ].map(csvCell).join(','));
    }
    return lines.join('\n');
  }

  /* ---------------------------------------------------------------- chart */
  /* Points for a sparkline. The range, when given, is folded into the scale so
     a line that leaves the band is visibly outside it. */
  function spark(values, w, h, pad, low, high) {
    var vals = values.filter(function (v) { return isFinite(v); });
    if (!vals.length) return { pts: [], band: null };
    var hasLow = given(low), hasHigh = given(high);
    var lo = hasLow ? Number(low) : null, hi = hasHigh ? Number(high) : null;
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (hasLow) min = Math.min(min, lo);
    if (hasHigh) max = Math.max(max, hi);
    if (max === min) { max += 1; min -= 1; }
    var span = max - min;
    var innerW = w - pad * 2, innerH = h - pad * 2;
    var pts = vals.map(function (v, i) {
      var x = vals.length === 1 ? w / 2 : pad + innerW * (i / (vals.length - 1));
      var y = pad + innerH * (1 - (v - min) / span);
      return { x: round(x, 2), y: round(y, 2) };
    });
    var band = null;
    if (hasLow && hasHigh) {
      band = {
        y1: round(pad + innerH * (1 - (hi - min) / span), 2),
        y2: round(pad + innerH * (1 - (lo - min) / span), 2)
      };
    }
    return { pts: pts, band: band };
  }

  root.PanelCore = {
    version: '20261216a',
    CATALOG: CATALOG,
    markers: markers,
    cats: cats,
    marker: marker,
    unitsFor: unitsFor,
    defaultUnit: defaultUnit,
    unitOf: unitOf,
    num: num,
    isLimit: isLimit,
    fmt: fmt,
    round: round,
    convert: convert,
    both: both,
    a1cToIfcc: a1cToIfcc,
    a1cToPct: a1cToPct,
    normDate: normDate,
    sorted: sorted,
    series: series,
    latest: latest,
    classify: classify,
    stateOf: stateOf,
    stateWord: stateWord,
    rangeText: rangeText,
    pctChange: pctChange,
    delta: delta,
    daysBetween: daysBetween,
    outsideRun: outsideRun,
    rows: rows,
    summary: summary,
    summaryLine: summaryLine,
    kDate: kDate,
    dpOf: dpOf,
    questions: questions,
    sheet: sheet,
    given: given,
    validate: validate,
    csv: csv,
    spark: spark
  };
})(this);
