/* Docket — the desk. Everything is local: no fetch unless a licence key is
   checked against Gumroad, and nothing is sent anywhere else. */
(function () {
  'use strict';

  var D = window.DocketCore;
  var KEY = 'docket.state.v1';
  var MEMBER_CODE = 'DOCKET-PACKET-2026';
  var GUMROAD = 'docket-kit';
  var FREE_ENTRIES = 6;

  var state = {
    name: '', role: '', target: '',
    cycle: { start: '', end: '', due: '' },
    entries: [], pro: false, sel: '', fam: 'execution'
  };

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
      state.role = s.role || '';
      state.target = s.target || '';
      state.cycle = {
        start: (s.cycle && s.cycle.start) || '',
        end: (s.cycle && s.cycle.end) || '',
        due: (s.cycle && s.cycle.due) || ''
      };
      state.entries = Array.isArray(s.entries) ? s.entries : [];
      state.pro = !!s.pro;
      state.sel = s.sel || '';
      state.fam = s.fam || 'execution';
    } catch (e) { /* a corrupt backup must not stop the desk from opening */ }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      el('saveNote').textContent = 'Saved in this browser only — ' + state.entries.length + ' of ' +
        (state.pro ? 'unlimited' : FREE_ENTRIES) + ' entries used.';
    } catch (e) {
      el('saveNote').textContent = 'This browser refused to save (private mode?). Export a backup before closing.';
    }
  }

  var timer = null;
  function toast(msg) {
    var t = el('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(function () { t.classList.remove('on'); }, 2500);
  }

  /* --------------------------------------------------------------- families */
  function buildFamilies() {
    var box = el('famBox');
    box.innerHTML = D.families().map(function (f) {
      return '<button type="button" data-fam="' + esc(f.code) + '" aria-pressed="' +
        (state.fam === f.code ? 'true' : 'false') + '">' + esc(f.name) +
        '<small>' + esc(f.kinds) + '</small></button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-fam]'), function (b) {
      b.addEventListener('click', function () {
        state.fam = b.getAttribute('data-fam');
        buildFamilies();
      });
    });
  }

  /* ------------------------------------------------------------------ rows */
  function bandClass(band) {
    return band === 'defensible' ? 'chip--def' : band === 'onefact' ? 'chip--one'
      : band === 'thin' ? 'chip--thin' : 'chip--mem';
  }

  function renderRows() {
    var box = el('rows');
    var list = D.sortEntries(state.entries);
    if (!list.length) {
      box.innerHTML = '<p class="empty">Nothing filed yet. Start with the project you would name first if someone asked in a lift — one line and one number is enough to begin.</p>';
    } else {
      box.innerHTML = list.map(function (e) {
        var g = D.grade(e);
        var m = D.metricShort(e);
        return '<div class="row' + (e.id === state.sel ? ' is-sel' : '') + '" data-id="' + esc(e.id) + '" role="button" tabindex="0">' +
          '<div class="row__top"><span class="row__fam">' + esc(D.familyName(e.family)) + '</span>' +
          '<span class="row__title">' + esc(e.title) + '</span>' +
          '<span class="chip ' + bandClass(g.band) + '">' + esc(g.word) + '</span>' +
          '<span class="row__date">' + esc(D.kDate(e.date)) + '</span></div>' +
          '<div class="row__sub">' + esc(m || 'no number on this one') + '</div>' +
          (g.missing.length ? '<div class="row__miss">Missing: ' + esc(g.missing.join(' · ')) + '</div>' : '') +
          '<div class="meter ' + (g.band === 'defensible' ? 'is-def' : g.band === 'thin' ? 'is-thin' : g.band === 'memory' ? 'is-mem' : '') + '">' +
          '<i style="width:' + g.score + '%"></i></div>' +
          '<div class="row__act"><button class="linkbtn" type="button" data-del="' + esc(e.id) + '">Remove</button></div>' +
          '</div>';
      }).join('');
    }

    Array.prototype.forEach.call(box.querySelectorAll('.row'), function (node) {
      node.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-del]')) return;
        state.sel = Number(node.getAttribute('data-id'));
        save();
        renderRows();
        renderStatements();
      });
      node.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); node.click(); }
      });
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-del]'), function (b) {
      b.addEventListener('click', function () {
        var id = Number(b.getAttribute('data-del'));
        var e = state.entries.filter(function (x) { return x.id === id; })[0];
        if (!e || !confirm('Remove "' + e.title + '" from the docket?')) return;
        state.entries = state.entries.filter(function (x) { return x.id !== id; });
        if (state.sel === id) state.sel = '';
        save();
        renderAll();
      });
    });
  }

  /* ------------------------------------------------------------ statements */
  function renderStatements() {
    var box = el('stList');
    var e = state.entries.filter(function (x) { return x.id === state.sel; })[0];
    if (!e) {
      box.innerHTML = '<p class="empty">Pick an entry above and its sentences appear here — one for the box on the form, one for the person who asks.</p>';
      el('stTitle').textContent = 'Sentences';
      return;
    }
    el('stTitle').textContent = e.title;
    var list = D.statements(e, state.pro);
    var locked = D.forms(true).filter(function (f) { return f.kit; }).map(function (f) {
      return { code: f.code, name: f.name, text: D.statement(e, f.code), kit: true };
    });
    var universal = D.allForms().filter(function (f) { return D.forms(false).map(function (x) { return x.code; }).indexOf(f.code) === -1 && f.kit; });
    var all = list.slice();
    if (!state.pro) {
      all = all.concat(locked.concat(universal.map(function (f) {
        return { code: f.code, name: f.name, text: D.statement(e, f.code), kit: true };
      })));
    }
    box.innerHTML = all.map(function (s) {
      return '<div class="st__item' + (s.kit && !state.pro ? ' is-locked' : '') + '">' +
        '<div class="st__name">' + esc(s.name) + (s.kit && !state.pro ? ' <span class="lock">· in the kit</span>' : '') +
        (s.kit && !state.pro ? '' : ' <button class="linkbtn st__copy" type="button" data-copy="' + esc(s.code) + '">Copy</button>') +
        '</div><div class="st__text">' + esc(s.text) + '</div></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-copy]'), function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        copy(D.statement(e, b.getAttribute('data-copy')));
      });
    });
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied.'); }, function () { toast('Copy failed — select the text instead.'); });
    } else {
      toast('Copy is blocked in this browser — select the text instead.');
    }
  }

  /* ------------------------------------------------------------------ paper */
  function paperHtml() {
    var s = D.sheet(state.entries, {
      name: state.name, role: state.role, target: state.target,
      cycle: state.cycle, today: today()
    });
    var st = s.stats;

    var claims = s.claims.length ? s.claims.map(function (c, i) {
      return '<p class="claim"><b>' + (i + 1) + '.</b> ' + esc(c.claim) + '</p>';
    }).join('') : '<p class="claim">No claims yet — the strongest three entries go here, one per family.</p>';

    var cover = '<table><tbody>' + s.coverage.map(function (c) {
      return '<tr><td style="width:26%">' + esc(c.name) + '</td><td class="num" style="width:14%">' +
        (c.filled ? c.count + (c.count === 1 ? ' entry' : ' entries') : '—') + '</td><td>' +
        esc(c.filled ? D.statement(c.best, 'claim') : '— ' + (D.family(c.code) || {}).askWhat) + '</td></tr>';
    }).join('') + '</tbody></table>';

    var gaps = '<ul>' + s.gaps.map(function (g) { return '<li class="gap">' + esc(g) + '</li>'; }).join('') + '</ul>';

    var backs = s.claims.filter(function (c) { return c.back; }).slice(0, 3).map(function (c) {
      return '<li>' + esc(c.back) + '</li>';
    }).join('');

    return '<div class="paper__top">' +
      '<div><div class="paper__mark">' + esc(s.name || 'A year of work') + '</div>' +
      '<div style="font-size:9.6px;color:#55534a;letter-spacing:.03em">' + esc(s.role || 'the docket for a review') + '</div></div>' +
      '<div class="paper__meta">' + esc(s.cycle) + '<br>printed ' + esc(s.printed) + '</div></div>' +
      '<p style="margin:9px 0 0;font-size:10.4px;color:#3f3d36">' + esc(s.summary) + '</p>' +
      '<h3>The three claims</h3>' + claims +
      '<h3>What I would lead with</h3>' +
      '<div class="askbox"><b>' + esc(s.headline.text) + '</b>' +
      (s.target ? '<br>Asking for: ' + esc(s.target) : '') + '</div>' +
      '<h3>All six families</h3>' + cover +
      '<h3>Where the evidence is thin</h3>' + gaps +
      (backs ? '<h3>What I will ask back</h3><ul>' + backs + '</ul>' : '') +
      '<div class="foot">Every claim on this page is something I did, written down while it was still checkable. ' +
      'A claim here is not a rating, and this page does not argue one: it puts the year in front of the person who decides, ' +
      'with the questions I would want answered either way.</div>' +
      (state.pro ? '<div class="credit">' + esc(s.name || 'Prepared') + ' · prepared with Docket</div>'
        : '<div class="credit">Made with Docket — the free desk. The kit adds the 40 statements, the review packet and the ledger.</div>');
  }

  function renderPaper() {
    var paper = el('paper');
    if (!state.entries.length) {
      paper.className = 'paper paper--empty';
      paper.innerHTML = '<div>File the first entry and this page starts writing itself —<br>three claims, one number, and what to ask back.</div>';
    } else {
      paper.className = 'paper';
      paper.innerHTML = paperHtml();
    }
    el('sumLine').textContent = D.summaryLine(state.entries);
  }

  /* ---------------------------------------------------------------- answers */
  function renderAnswers() {
    var box = el('aGrid');
    box.innerHTML = D.answers(state.entries).map(function (a) {
      return '<div class="a-item"><h3>' + esc(a.label) + '</h3>' +
        '<p class="q">' + esc(a.ask) + '</p>' +
        '<p>' + esc(a.text) + '</p>' +
        '<button class="linkbtn st__copy" type="button" data-copy-a="' + esc(a.key) + '">Copy this answer</button></div>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('[data-copy-a]'), function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-copy-a');
        var ans = D.answers(state.entries).filter(function (x) { return x.key === key; })[0];
        if (ans) copy(ans.text);
      });
    });
  }

  function renderRunway() {
    var r = D.runway(state.cycle, today());
    el('rwWeeks').textContent = r.text;
    el('rwSteps').innerHTML = r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
  }

  function renderPeer() {
    el('peerNote').textContent = D.peerEmail(state.entries, el('peerName').value);
  }

  /* ------------------------------------------------------------------ gate */
  function entryLimit() { return state.pro ? Infinity : FREE_ENTRIES; }

  /* ------------------------------------------------------------------- add */
  function addEntry(ev) {
    ev.preventDefault();
    var draft = {
      family: state.fam,
      date: el('fDate').value,
      title: el('fTitle').value,
      action: el('fAction').value,
      result: el('fResult').value,
      before: el('fBefore').value,
      after: el('fAfter').value,
      unit: el('fUnit').value,
      money: el('fMoney').value,
      witness: el('fWitness').value,
      artifact: el('fArtifact').value
    };
    var errs = D.validate(draft);
    if (!errs.length && state.entries.length >= entryLimit()) {
      errs.push('The free desk holds six entries. The kit removes the limit — or remove an entry you will not use.');
    }
    if (errs.length) {
      el('formMsg').className = 'msg bad';
      el('formMsg').textContent = errs[0];
      return;
    }
    var entry = {
      id: Date.now(),
      family: draft.family,
      date: draft.date,
      title: draft.title.trim(),
      action: draft.action.trim(),
      result: draft.result.trim(),
      before: D.isNum(draft.before) ? D.num(draft.before) : '',
      after: D.isNum(draft.after) ? D.num(draft.after) : '',
      unit: draft.unit.trim(),
      money: D.isNum(draft.money) ? D.num(draft.money) : '',
      witness: draft.witness.trim(),
      artifact: draft.artifact.trim()
    };
    state.entries.push(entry);
    state.sel = entry.id;
    var g = D.grade(entry);
    el('formMsg').className = 'msg ok';
    el('formMsg').textContent = 'Filed — ' + g.word + ' (' + g.score + '/100)' +
      (g.missing.length ? '. Add ' + g.missing[0] + ' and it survives a follow-up.' : '. Nothing to add.');
    ['fTitle', 'fAction', 'fResult', 'fBefore', 'fAfter', 'fUnit', 'fMoney', 'fWitness', 'fArtifact'].forEach(function (id) {
      el(id).value = '';
    });
    save();
    renderAll();
    toast('Entry filed.');
  }

  /* --------------------------------------------------------------- actions */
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

  function exportJson() {
    download('docket-backup-' + today() + '.json', JSON.stringify(state, null, 2), 'application/json');
  }

  function needsKit(what) {
    toast(what + ' is part of the kit.');
    el('pro').scrollIntoView({ behavior: 'smooth' });
  }

  function exportCsv() {
    if (!state.pro) { needsKit('The CSV'); return; }
    download('docket-entries-' + today() + '.csv', D.csv(state.entries), 'text/csv');
  }

  function downloadHtml() {
    if (!state.pro) { needsKit('The standalone sheet'); return; }
    var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Docket — ' +
      esc(state.name || today()) + '</title><style>' +
      'body{font:12px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1b1a15;max-width:760px;margin:34px auto;padding:0 20px}' +
      'h3{font-size:10px;font-family:ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#55534a;border-bottom:1px solid #ccc;padding-bottom:3px;margin:16px 0 6px}' +
      'table{width:100%;border-collapse:collapse;font-size:11px}th{text-align:left;font-size:8.5px;color:#55534a;border-bottom:1px solid #999;padding:0 6px 3px 0}' +
      'td{padding:4px 6px 4px 0;border-bottom:1px solid #e5e5e5;vertical-align:top}td.num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '.foot{margin-top:16px;border-top:1px solid #ccc;padding-top:7px;font-size:9px;color:#6d6a60}.askbox{border:1px solid #ccc;padding:7px 9px;margin-top:4px}' +
      '.gap{color:#8a5a1f}</style></head><body>' + paperHtml() + '</body></html>';
    download('docket-sheet-' + today() + '.html', html, 'text/html');
  }

  function demo() {
    state.name = 'Jordan Park';
    state.role = 'Support lead, 14 people';
    state.target = 'Senior lead, +12% band';
    state.cycle = { start: '2026-01-01', end: '2026-12-31', due: '2027-01-09' };
    state.entries = [
      { id: 1, family: 'impact', date: '2026-05-02', title: 'first reply time', action: 'Rewrote the triage order and wrote the routing rules the queue now follows', result: 'Median first reply fell from 41 hours to 12 across the quarter', before: 41, after: 12, unit: 'hours', money: 18000, witness: 'Priya, support', artifact: 'Ops wiki, July' },
      { id: 2, family: 'execution', date: '2026-03-18', title: 'the billing migration', action: 'Ran the migration in four cuts over six weekends with no downtime window', result: 'No invoice failed in the first month after cutover', before: '', after: '', unit: '', money: '', witness: 'Tom, finance', artifact: 'Migration log' },
      { id: 3, family: 'systems', date: '2026-09-21', title: 'the release checklist', action: 'Wrote the checklist and moved the team to Wednesday releases', result: 'Releases moved off Thursday evenings and rollbacks halved', before: 6, after: 2, unit: 'rollbacks a quarter', money: '', witness: 'Dev leads', artifact: 'Confluence page' },
      { id: 4, family: 'people', date: '2026-08-09', title: 'two interns', action: 'Mentored two interns through their first shipped project, one hour a week each', result: 'Both stayed for a second term and one now owns the queue', before: '', after: '', unit: '', money: '', witness: '', artifact: '' },
      { id: 5, family: 'risk', date: '2026-02-02', title: 'a duplicate billing run', action: 'Reconciled the invoice file the night before the run, out of turn', result: 'Caught 214 duplicate invoices before they went out', before: '', after: '', unit: '', money: 41000, witness: 'Tom, finance', artifact: 'Reconciliation sheet' }
    ];
    state.sel = 1;
    save();
    renderAll();
    toast('Example docket loaded — clear it before filing your own.');
  }

  function clearAll() {
    state.entries = [];
    state.name = '';
    state.role = '';
    state.target = '';
    state.sel = '';
    save();
    renderAll();
    toast('Started empty.');
  }

  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        if (!data || !Array.isArray(data.entries)) throw new Error('no entries');
        state.entries = data.entries.filter(function (e) { return e && D.family(e.family) && D.normDate(e.date); });
        state.name = data.name || state.name;
        state.role = data.role || '';
        state.target = data.target || '';
        state.cycle = data.cycle || state.cycle;
        state.pro = !!data.pro;
        save();
        renderAll();
        toast('Backup restored — ' + state.entries.length + ' entries.');
      } catch (e) {
        toast('That file is not a Docket backup.');
      }
    };
    reader.readAsText(file);
  }

  /* ------------------------------------------------------------------- pro */
  function applyPro(how) {
    state.pro = true;
    save();
    renderAll();
    el('licMsg').className = 'msg ok';
    el('licMsg').textContent = 'Unlocked in this browser' + (how ? ' — ' + how : '') + '. No account, no expiry.';
    el('licOff').hidden = false;
  }

  function lockPro() {
    state.pro = false;
    save();
    renderAll();
    el('licMsg').className = 'msg';
    el('licMsg').textContent = 'Locked again. Every entry stays exactly where it is.';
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
        '. A buyer can also paste the member code from the Gumroad content page.';
    }).catch(function () {
      msg.className = 'msg bad';
      msg.textContent = 'Gumroad could not be reached from this browser. Paste the member code from your Gumroad content page instead.';
    });
  }

  /* ------------------------------------------------------------------ wire */
  function renderAll() {
    el('nameInput').value = state.name;
    el('roleInput').value = state.role;
    el('targetInput').value = state.target;
    el('cStart').value = state.cycle.start;
    el('cEnd').value = state.cycle.end;
    el('cDue').value = state.cycle.due;
    el('proState').textContent = state.pro ? 'Unlocked' : 'Free desk';
    el('fLimit').textContent = state.pro ? 'unlimited entries'
      : state.entries.length + ' of ' + FREE_ENTRIES + ' entries' + (state.entries.length >= FREE_ENTRIES ? ' · kit lifts the limit' : '');
    el('licOff').hidden = !state.pro;
    renderRows();
    renderStatements();
    renderPaper();
    renderAnswers();
    renderRunway();
    renderPeer();
  }

  function init() {
    load();
    buildFamilies();
    el('fDate').value = today();

    el('addForm').addEventListener('submit', addEntry);
    el('nameInput').addEventListener('input', function () { state.name = this.value; save(); renderPaper(); });
    el('roleInput').addEventListener('input', function () { state.role = this.value; save(); renderPaper(); });
    el('targetInput').addEventListener('input', function () { state.target = this.value; save(); renderPaper(); });
    el('cStart').addEventListener('change', function () { state.cycle.start = this.value; save(); renderPaper(); renderRunway(); });
    el('cEnd').addEventListener('change', function () { state.cycle.end = this.value; save(); renderPaper(); });
    el('cDue').addEventListener('change', function () { state.cycle.due = this.value; save(); renderRunway(); });
    el('peerName').addEventListener('input', renderPeer);
    el('peerCopy').addEventListener('click', function () { copy(el('peerNote').textContent); });

    el('printBtn').addEventListener('click', function () { window.print(); });
    el('csvBtn').addEventListener('click', exportCsv);
    el('htmlBtn').addEventListener('click', downloadHtml);
    el('jsonBtn').addEventListener('click', exportJson);
    el('demoBtn').addEventListener('click', demo);
    el('clearBtn').addEventListener('click', function () {
      if (!state.entries.length || confirm('Clear every entry from this docket? Export a backup first if you want them back.')) clearAll();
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
