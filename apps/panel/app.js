/* Panel — the desk. Everything above the fold is local: no fetch except the
   optional licence check against Gumroad. */
(function () {
  'use strict';

  var C = window.PanelCore;
  var KEY = 'panel.state.v1';
  var MEMBER_CODE = 'PANEL-SHEET-2026';
  var GUMROAD = 'panel-kit';

  var state = { name: '', meds: '', symptoms: '', entries: [], pro: false, sel: '' };

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ------------------------------------------------------------- storage */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return;
      state.name = s.name || '';
      state.meds = s.meds || '';
      state.symptoms = s.symptoms || '';
      state.entries = Array.isArray(s.entries) ? s.entries : [];
      state.pro = !!s.pro;
      state.sel = s.sel || '';
    } catch (e) { /* a broken backup must not stop the desk from opening */ }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      note('Saved in this browser only.');
    } catch (e) {
      note('This browser refused to save — private mode? Export a backup before closing.');
    }
  }

  var toastTimer = null;
  function toast(msg) {
    var t = el('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function note(msg) { el('saveNote').textContent = msg; }

  /* -------------------------------------------------------------- markers */
  function buildMarkerSelect() {
    var sel = el('fMarker');
    var cats = C.cats();
    var html = '';
    for (var i = 0; i < cats.length; i++) {
      html += '<optgroup label="' + esc(cats[i]) + '">';
      var ms = C.markers().filter(function (m) { return m.cat === cats[i]; });
      for (var j = 0; j < ms.length; j++) {
        html += '<option value="' + esc(ms[j].code) + '">' + esc(ms[j].name) + '</option>';
      }
      html += '</optgroup>';
    }
    sel.innerHTML = html;
  }

  function buildUnitSelect(code) {
    var units = C.unitsFor(code);
    var sel = el('fUnit');
    sel.innerHTML = units.map(function (u) { return '<option value="' + esc(u) + '">' + esc(u) + '</option>'; }).join('');
    syncRangeHints();
  }

  function syncRangeHints() {
    var u = el('fUnit').value || '';
    el('lowUnit').textContent = u;
    el('highUnit').textContent = u;
  }

  /* ---------------------------------------------------------------- rows */
  function stateChip(row) {
    if (!row.state) return '<span class="chip">no range</span>';
    var cls = row.state === 'in' ? 'chip chip--in' : row.state === 'high' ? 'chip chip--above' : 'chip chip--below';
    var extra = row.run.count >= 2 ? ' <span class="chip chip--run">' + row.run.count + ' in a row</span>' : '';
    return '<span class="' + cls + '">' + C.stateWord(row.state) + '</span>' + extra;
  }

  function sparkSvg(points, low, high) {
    var w = 132, h = 30, pad = 4;
    var vals = points.map(function (p) { return p.value; });
    var g = C.spark(vals, w, h, pad, low, high);
    if (!g.pts.length) return '';
    var path = g.pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x + ' ' + p.y; }).join(' ');
    var band = g.band
      ? '<rect x="0" y="' + g.band.y1 + '" width="' + w + '" height="' + Math.max(0, g.band.y2 - g.band.y1) +
        '" fill="var(--band)" />'
      : '';
    var dots = g.pts.map(function (p, i) {
      return '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (i === g.pts.length - 1 ? 2.6 : 1.7) + '" fill="var(--accent)" />';
    }).join('');
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true">' +
      band + '<path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-linejoin="round" />' +
      dots + '</svg>';
  }

  function renderRows() {
    var box = el('rowsBox');
    var rows = C.rows(state.entries);
    if (!rows.length) {
      box.innerHTML = '<p class="empty">Nothing here yet. Add the numbers from one report — the date, the test and the value; the range is what your lab printed beside it.</p>';
      return;
    }
    if (!state.sel || !rows.some(function (r) { return r.code === state.sel; })) state.sel = rows[0].code;

    box.innerHTML = rows.map(function (r) {
      var unit = r.unit;
      var val = C.fmt(r.latest.value, C.dpOf(r.code, unit));
      var d = r.delta;
      var dTxt = d && d.pct !== null
        ? '<span class="' + (d.dir === 'up' ? 'delta-up' : 'delta-down') + '">' +
          (d.pct > 0 ? '+' : '') + C.fmt(d.pct, 1) + '%</span> since ' + C.kDate(d.from.date)
        : '<span style="color:var(--ink3)">first result</span>';
      return '<div class="mk' + (r.code === state.sel ? ' is-sel' : '') + '" data-code="' + esc(r.code) + '" role="button" tabindex="0">' +
        '<div><div class="mk__name">' + esc(r.name) + '</div>' +
        '<div class="mk__sub">' + esc(C.kDate(r.latest.date)) + ' · ' + r.count + (r.count === 1 ? ' test' : ' tests') +
        ' · range ' + esc(C.rangeText(r.latest)) + '</div></div>' +
        '<div class="mk__val">' + esc(val) + ' <small>' + esc(unit) + '</small></div>' +
        '<div class="mk__row2">' +
        '<span class="mk__spark">' + sparkSvg(r.points, r.latest.low, r.latest.high) + '</span>' +
        stateChip(r) + '<span class="mk__sub">' + dTxt + '</span>' +
        '<button class="linkbtn" data-del="' + esc(r.code) + '" type="button" style="margin-left:auto">Remove test</button>' +
        '</div></div>';
    }).join('');

    Array.prototype.forEach.call(box.querySelectorAll('.mk'), function (node) {
      node.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-del]')) return;
        state.sel = node.getAttribute('data-code');
        renderAll();
      });
      node.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); node.click(); }
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-del]'), function (btn) {
      btn.addEventListener('click', function () {
        var code = btn.getAttribute('data-del');
        var m = C.marker(code);
        if (!confirm('Remove every ' + (m ? m.name : code) + ' result from this desk?')) return;
        state.entries = state.entries.filter(function (e) { return e.marker !== code; });
        if (state.sel === code) state.sel = '';
        save(); renderAll();
      });
    });
  }

  /* --------------------------------------------------------------- trend */
  function renderTrend() {
    var box = el('trendCard');
    var row = C.rows(state.entries).filter(function (r) { return r.code === state.sel; })[0];
    if (!row) { box.hidden = true; return; }
    box.hidden = false;
    var w = 640, h = 190, pad = 26;
    var vals = row.points.map(function (p) { return p.value; });
    var g = C.spark(vals, w, h, pad, row.latest.low, row.latest.high);
    var path = g.pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x + ' ' + p.y; }).join(' ');
    var band = g.band
      ? '<rect x="' + pad + '" y="' + g.band.y1 + '" width="' + (w - pad * 2) + '" height="' + Math.max(0, g.band.y2 - g.band.y1) +
        '" fill="var(--band)" />' +
        '<text x="' + (w - pad) + '" y="' + (g.band.y1 - 4) + '" text-anchor="end" font-family="ui-monospace, monospace" font-size="10" fill="var(--ink3)">lab high ' + esc(C.fmt(row.latest.high, 2)) + '</text>' +
        '<text x="' + (w - pad) + '" y="' + (g.band.y2 + 12) + '" text-anchor="end" font-family="ui-monospace, monospace" font-size="10" fill="var(--ink3)">lab low ' + esc(C.fmt(row.latest.low, 2)) + '</text>'
      : '';
    var dots = g.pts.map(function (p, i) {
      return '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (i === g.pts.length - 1 ? 4.4 : 3) + '" fill="var(--accent)" />';
    }).join('');
    var labels = row.points.map(function (p, i) {
      if (row.points.length > 6 && i % Math.ceil(row.points.length / 5) !== 0 && i !== row.points.length - 1) return '';
      return '<text x="' + g.pts[i].x + '" y="' + (h - 6) + '" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" fill="var(--ink3)">' +
        esc(p.date.slice(2)) + '</text>';
    }).join('');
    var values = row.points.map(function (p, i) {
      return '<text x="' + g.pts[i].x + '" y="' + (g.pts[i].y - 9) + '" text-anchor="middle" font-family="ui-monospace, monospace" font-size="10.5" fill="var(--ink)">' +
        esc(C.fmt(p.value, C.dpOf(row.code, row.unit))) + '</text>';
    }).join('');

    el('trendTitle').textContent = row.name;
    el('trendStats').innerHTML =
      '<span>newest <b>' + esc(C.fmt(row.latest.value, C.dpOf(row.code, row.unit))) + ' ' + esc(row.unit) + '</b> on ' + esc(C.kDate(row.latest.date)) + '</span>' +
      (row.delta && row.delta.pct !== null ? '<span>change <b>' + (row.delta.pct > 0 ? '+' : '') + C.fmt(row.delta.pct, 1) + '%</b> over ' + row.delta.days + ' days</span>' : '') +
      '<span>range <b>' + esc(C.rangeText(row.latest)) + '</b> ' + esc(row.unit) + '</span>' +
      (row.run.count >= 2 ? '<span><b>' + row.run.count + '</b> tests in a row ' + C.stateWord(row.run.dir) + '</span>' : '');
    el('trendChart').innerHTML = '<svg class="chart-svg" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' +
      esc(row.name) + ' over ' + row.points.length + ' tests">' + band +
      '<path d="' + path + '" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" />' +
      dots + values + labels + '</svg>';
  }

  /* --------------------------------------------------------------- paper */
  function paperHtml() {
    var s = C.sheet(state.entries, { today: today(), name: state.name, meds: state.meds, symptoms: state.symptoms });
    var rows = s.rows.map(function (r) {
      var cls = r.state === 'above' ? 'st-above' : r.state === 'below' ? 'st-below' : r.state === 'in range' ? 'st-in' : '';
      return '<tr><td class="name">' + esc(r.name) + '</td>' +
        '<td class="num">' + esc(r.value) + ' ' + esc(r.unit) + '</td>' +
        '<td class="num" style="white-space:normal;color:#52625f">' + esc(r.other || '') + '</td>' +
        '<td class="num">' + esc(r.prev) + '</td>' +
        '<td class="num">' + esc(r.change) + '</td>' +
        '<td class="num">' + esc(r.range) + '</td>' +
        '<td class="' + cls + '">' + esc(r.state) + '</td></tr>';
    }).join('');

    var flags = s.flags.length
      ? '<h3>Worth raising first</h3><ul class="flags">' + s.flags.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>'
      : '';

    var qs = '<h3>Questions for the visit</h3><ol>' + s.questions.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ol>';

    var extras = '';
    if (s.meds) extras += '<h3>What I take</h3><p class="note-line">' + esc(s.meds) + '</p>';
    if (s.symptoms) extras += '<h3>What changed since the last test</h3><p class="note-line">' + esc(s.symptoms) + '</p>';

    return '<div class="paper__top">' +
      '<div><div class="paper__mark">' + (state.name ? esc(state.name) : 'Results sheet') + '</div>' +
      '<div style="font-size:10px;color:#52625f;letter-spacing:.04em">Lab results, one page, for the visit</div></div>' +
      '<div class="paper__meta">printed ' + esc(C.kDate(today())) + '<br>' + s.rows.length + ' tests · ' + s.summary.split(' · ')[0] + '</div>' +
      '</div>' +
      '<p class="note-line" style="margin-top:10px;color:#3c4a48">' + esc(s.summary) + '</p>' +
      '<h3>Results, newest first</h3>' +
      '<table><thead><tr><th>Test</th><th>Newest</th><th>Other unit</th><th>Before</th><th>Change</th><th>Lab range</th><th>Read</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      flags + qs + extras +
      '<div class="foot">The ranges on this page are the ones printed on the reports these numbers came from. ' +
      'A number outside them is not a diagnosis, and a number inside them is not an all-clear — only the clinician reading it can say what it means for you. ' +
      'Bring the original report as well; labs recalculate, and their own copy wins.</div>' +
      (state.pro ? '<div class="credit">' + esc(state.name || 'Panel') + ' · prepared with Panel</div>'
        : '<div class="credit">Made with Panel — the free desk. The kit adds the glossary, the 12-month tracker and the letterhead.</div>');
  }

  function renderPaper() {
    var paper = el('paper');
    if (!state.entries.length) {
      paper.className = 'paper paper--empty';
      paper.innerHTML = '<div>Add the first result and this page starts writing itself —<br>one page, newest first, with the questions underneath.</div>';
      return;
    }
    paper.className = 'paper';
    paper.innerHTML = paperHtml();
  }

  function renderSummary() {
    el('sumLine').textContent = C.summaryLine(state.entries);
  }

  /* ------------------------------------------------------------- the gate */
  function markerCount() {
    var seen = {};
    state.entries.forEach(function (e) { seen[e.marker] = 1; });
    return Object.keys(seen).length;
  }

  function freeLimit() { return state.pro ? Infinity : 5; }

  /* ----------------------------------------------------------------- add */
  function addEntry(ev) {
    ev.preventDefault();
    var draft = {
      marker: el('fMarker').value,
      date: el('fDate').value,
      value: el('fValue').value,
      unit: el('fUnit').value,
      low: el('fLow').value,
      high: el('fHigh').value,
      note: el('fNote').value
    };
    var errs = C.validate(draft);
    var known = state.entries.some(function (e) { return e.marker === draft.marker; });
    if (!errs.length && !known && markerCount() >= freeLimit()) {
      errs.push('The free desk tracks five tests. The kit lifts the limit — or remove a test you no longer follow.');
    }
    if (errs.length) {
      el('formMsg').className = 'msg bad';
      el('formMsg').textContent = errs[0];
      return;
    }
    var entry = {
      id: Date.now(),
      marker: draft.marker,
      date: draft.date,
      value: C.num(draft.value),
      limit: C.isLimit(draft.value),
      unit: draft.unit || C.defaultUnit(draft.marker),
      low: draft.low === '' ? '' : C.num(draft.low),
      high: draft.high === '' ? '' : C.num(draft.high),
      note: draft.note.trim()
    };
    state.entries.push(entry);
    state.sel = draft.marker;
    el('formMsg').className = 'msg ok';
    el('formMsg').textContent = 'Added. ' + (C.marker(draft.marker) || {}).name + ', ' + C.kDate(entry.date) + '.';
    el('fValue').value = '';
    el('fNote').value = '';
    save(); renderAll();
    toast('Result added.');
  }

  /* -------------------------------------------------------------- actions */
  function exportJson() {
    download('panel-backup-' + today() + '.json', JSON.stringify(state, null, 2), 'application/json');
  }

  function exportCsv() {
    if (!state.pro) { toast('CSV export is part of the kit.'); el('pro').scrollIntoView({ behavior: 'smooth' }); return; }
    download('panel-results-' + today() + '.csv', C.csv(state.entries), 'text/csv');
  }

  function downloadHtml() {
    if (!state.pro) { toast('The standalone sheet is part of the kit.'); el('pro').scrollIntoView({ behavior: 'smooth' }); return; }
    var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Results sheet — ' + esc(state.name || today()) +
      '</title><style>body{font:13px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#14201f;max-width:760px;margin:34px auto;padding:0 20px}' +
      'h3{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:3px}table{width:100%;border-collapse:collapse;font-size:11.5px}' +
      'th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.06em;color:#52625f;border-bottom:1px solid #999;padding:0 6px 4px 0}' +
      'td{padding:5px 6px 5px 0;border-bottom:1px solid #e5e5e5;vertical-align:top}td.num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '.st-above,.st-below{color:#a4552b;font-weight:600}.st-in{color:#2c6b4f}.foot{margin-top:18px;border-top:1px solid #ccc;padding-top:8px;font-size:9.5px;color:#6d7a77}</style></head><body>' +
      paperHtml() + '</body></html>';
    download('results-sheet-' + today() + '.html', html, 'text/html');
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
    toast('Downloaded ' + name);
  }

  function exportPdf() { window.print(); }

  function demo() {
    state.name = 'Jordan Park';
    state.meds = 'Vitamin D 1,000 IU daily; metformin 500 mg twice daily';
    state.symptoms = 'Tired by mid-afternoon since about March. Sleep 6h on weekdays. Walk 30 min most days.';
    state.entries = [
      { id: 1, marker: 'ldl', date: '2024-04-08', value: 118, unit: 'mg/dL', low: 0, high: 99 },
      { id: 2, marker: 'ldl', date: '2025-04-02', value: 131, unit: 'mg/dL', low: 0, high: 99 },
      { id: 3, marker: 'ldl', date: '2026-03-14', value: 147, unit: 'mg/dL', low: 0, high: 99 },
      { id: 4, marker: 'vitd', date: '2025-04-02', value: 21, unit: 'ng/mL', low: 30, high: 100 },
      { id: 5, marker: 'vitd', date: '2026-03-14', value: 18, unit: 'ng/mL', low: 30, high: 100 },
      { id: 6, marker: 'a1c', date: '2024-04-08', value: 5.4, unit: '%', low: 4, high: 5.6 },
      { id: 7, marker: 'a1c', date: '2025-04-02', value: 5.7, unit: '%', low: 4, high: 5.6 },
      { id: 8, marker: 'a1c', date: '2026-03-14', value: 6.0, unit: '%', low: 4, high: 5.6 },
      { id: 9, marker: 'alt', date: '2025-04-02', value: 24, unit: 'U/L', low: 7, high: 35 },
      { id: 10, marker: 'alt', date: '2026-03-14', value: 31, unit: 'U/L', low: 7, high: 35 },
      { id: 11, marker: 'tsh', date: '2026-03-14', value: 2.1, unit: 'mIU/L', low: 0.4, high: 4.0 },
      { id: 12, marker: 'ferritin', date: '2026-03-14', value: 42, unit: 'ng/mL', low: 30, high: 300 }
    ];
    state.sel = 'ldl';
    save(); renderAll();
    toast('Example desk loaded — clear it before entering your own.');
  }

  function clearAll(keepSettings) {
    state.entries = [];
    if (!keepSettings) { state.name = ''; state.meds = ''; state.symptoms = ''; }
    state.sel = '';
    save(); renderAll();
    toast('Started empty.');
  }

  /* -------------------------------------------------------------- import */
  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        if (!data || !Array.isArray(data.entries)) throw new Error('no entries');
        state.entries = data.entries.filter(function (e) { return e && C.marker(e.marker) && C.normDate(e.date); });
        state.name = data.name || state.name;
        state.meds = data.meds || '';
        state.symptoms = data.symptoms || '';
        state.pro = !!data.pro;
        save(); renderAll();
        toast('Backup restored — ' + state.entries.length + ' results.');
      } catch (e) {
        toast('That file is not a Panel backup.');
      }
    };
    reader.readAsText(file);
  }

  /* ----------------------------------------------------------------- pro */
  function applyPro(how) {
    state.pro = true;
    save(); renderAll();
    el('licMsg').className = 'msg ok';
    el('licMsg').textContent = 'Unlocked in this browser' + (how ? ' — ' + how : '') + '. No account, no expiry.';
    el('licOff').hidden = false;
  }

  function lockPro() {
    state.pro = false;
    save(); renderAll();
    el('licMsg').className = 'msg';
    el('licMsg').textContent = 'Locked again. Your results stay exactly where they are.';
    el('licOff').hidden = true;
  }

  function unlock() {
    var key = el('licKey').value.trim();
    var msg = el('licMsg');
    if (!key) { msg.className = 'msg bad'; msg.textContent = 'Paste the Gumroad licence key from your receipt.'; return; }
    if (key.toUpperCase() === MEMBER_CODE) { applyPro('member code'); return; }
    msg.className = 'msg';
    msg.textContent = 'Asking Gumroad…';
    fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ product_permalink: GUMROAD, license_key: key, increment_uses_count: 'false' })
    }).then(function (r) { return r.json(); }).then(function (data) {
      if (data && data.success) { applyPro('licence key'); return; }
      msg.className = 'msg bad';
      msg.textContent = 'Gumroad did not accept that key' + (data && data.message ? ' — ' + data.message : '') +
        '. A member can also paste the code from the Gumroad content page.';
    }).catch(function () {
      msg.className = 'msg bad';
      msg.textContent = 'Gumroad could not be reached from this browser. Paste the member code from your Gumroad content page instead.';
    });
  }

  /* ---------------------------------------------------------------- wire */
  function renderAll() {
    renderRows();
    renderTrend();
    renderPaper();
    renderSummary();
    el('proState').textContent = state.pro ? 'Unlocked' : 'Free desk';
    el('licOff').hidden = !state.pro;
    el('fLimit').textContent = state.pro ? 'unlimited tests'
      : Math.min(markerCount(), 5) + ' of 5 tests' + (markerCount() >= 5 ? ' · kit lifts the limit' : '');
    el('nameInput').value = state.name;
    el('medsInput').value = state.meds;
    el('symptomInput').value = state.symptoms;
  }

  function init() {
    load();
    buildMarkerSelect();
    buildUnitSelect(el('fMarker').value);
    el('fDate').value = today();

    el('fMarker').addEventListener('change', function () {
      buildUnitSelect(el('fMarker').value);
    });
    el('fUnit').addEventListener('change', syncRangeHints);
    el('addForm').addEventListener('submit', addEntry);

    el('nameInput').addEventListener('input', function () { state.name = this.value; save(); renderPaper(); });
    el('medsInput').addEventListener('input', function () { state.meds = this.value; save(); renderPaper(); });
    el('symptomInput').addEventListener('input', function () { state.symptoms = this.value; save(); renderPaper(); });

    el('printBtn').addEventListener('click', exportPdf);
    el('csvBtn').addEventListener('click', exportCsv);
    el('htmlBtn').addEventListener('click', downloadHtml);
    el('jsonBtn').addEventListener('click', exportJson);
    el('demoBtn').addEventListener('click', demo);
    el('clearBtn').addEventListener('click', function () {
      if (!state.entries.length || confirm('Clear every result from this desk? Export a backup first if you want them back.')) clearAll(false);
    });
    el('importFile').addEventListener('change', function () {
      if (this.files && this.files[0]) importFile(this.files[0]);
      this.value = '';
    });
    el('licBtn').addEventListener('click', unlock);
    el('licOff').addEventListener('click', lockPro);
    el('licKey').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') unlock(); });

    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
