/* Bulletin — the page. Reads the desk, calls BulletinCore, writes the words.
   No network calls except one Gumroad licence check when the reader asks to unlock Pro. */
(function () {
  'use strict';

  var C = window.BulletinCore;
  var STORE_KEY = 'bulletin.state.v1';
  var PRO_URL = 'https://kismet43.gumroad.com/l/bulletin-pro';
  var GUMROAD_PRODUCT = 'bulletin-pro';
  var MEMBER_CODE = /^BULLETIN-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

  var state = null;
  var toastTimer = null;

  var $ = function (id) { return document.getElementById(id); };

  // ── storage ───────────────────────────────────────────────────────────────

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
    if (!raw) {
      state = C.sample();
      save();
      return;
    }
    try {
      state = C.normalize(JSON.parse(raw));
      if (!state.clients.length) state = C.sample();
    } catch (e) {
      state = C.sample();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      note('Saved in this browser at ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '.');
    } catch (e) {
      note('This browser is blocking local storage (private mode?), so nothing is being kept.');
    }
  }

  function note(text) { var el = $('saveNote'); if (el) el.textContent = text; }

  function toast(text) {
    var el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  // ── selectors ─────────────────────────────────────────────────────────────

  function client() {
    return state.clients.filter(function (c) { return c.id === state.active.client; })[0] || state.clients[0];
  }

  function report(create) {
    var c = client();
    if (!c) return null;
    state.reports[c.id] = state.reports[c.id] || {};
    var key = state.active.month;
    if (!state.reports[c.id][key] && create !== false) {
      state.reports[c.id][key] = C.emptyReport(key);
    }
    return state.reports[c.id][key] || null;
  }

  function isPro() {
    return !!(state.pro && state.pro.key && state.pro.at);
  }

  function proOpts() { return { free: !isPro() }; }

  // ── rendering: chrome ─────────────────────────────────────────────────────

  function renderChrome() {
    var chips = $('clientChips');
    chips.textContent = '';
    state.clients.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = c.name || 'Untitled client';
      b.setAttribute('aria-pressed', String(c.id === state.active.client));
      b.addEventListener('click', function () {
        state.active.client = c.id;
        save();
        renderAll();
      });
      chips.appendChild(b);
    });
    $('monthLabel').textContent = C.monthLabel(state.active.month) || '—';

    var c = client() || {};
    $('cliName').value = c.name || '';
    $('cliContact').value = c.contact || '';
    $('cliFee').value = c.fee ? String(c.fee) : '';
    $('cliHours').value = c.included ? String(c.included) : '';
    $('cliCurrency').value = c.currency || '$';

    var r = report(true) || C.emptyReport(state.active.month);
    $('hoursUsed').value = r.hours && r.hours.used !== '' ? String(r.hours.used) : '';
    $('hoursIncluded').value = r.hours && r.hours.included !== '' ? String(r.hours.included) : '';
    $('note').value = r.note || '';

    $('setStudio').value = state.studio.name || '';
    $('setOwner').value = state.studio.owner || '';
    $('setAccent').value = state.studio.accent || '#24606b';
    $('setFooter').value = state.studio.footer || '';

    var pro = isPro();
    $('setAccent').disabled = !pro;
    $('setFooter').disabled = !pro;
    $('accentPro').textContent = pro ? '' : '· Pro';
    $('footerPro').textContent = pro ? '' : '· Pro';
    $('downloadBtn').disabled = !pro;
    $('csvBtn').disabled = !pro;
    $('statusBtn').textContent = r.status === 'sent' ? 'Sent — mark as draft again' : 'Mark as sent';
    $('statusPill').hidden = r.status !== 'sent';
    $('statusPill').style.display = r.status === 'sent' ? '' : 'none';
    $('licOff').hidden = !pro;
    $('licKey').value = '';
    $('licMsg').textContent = pro ? 'Unlocked in this browser' + (state.pro.at ? ' on ' + state.pro.at.slice(0, 10) : '') + '.' : '';
    $('licMsg').className = 'msg' + (pro ? ' ok' : '');
    $('proBuy').href = PRO_URL;
    $('downloadBtn').title = pro ? '' : 'Pro: a standalone .html report file';
    $('csvBtn').title = pro ? '' : 'Pro: every client-month as a spreadsheet';
  }

  // ── rendering: rows ───────────────────────────────────────────────────────

  function lineRow(kind, item, placeholder) {
    var wrap = document.createElement('div');
    wrap.className = 'row';
    var input = document.createElement('input');
    input.type = 'text';
    input.value = item.text || '';
    input.placeholder = placeholder;
    input.setAttribute('data-k', kind);
    input.setAttribute('data-id', item.id);
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'x';
    x.textContent = '×';
    x.title = 'Remove';
    x.setAttribute('data-x', kind);
    x.setAttribute('data-id', item.id);
    wrap.appendChild(input);
    wrap.appendChild(x);
    return wrap;
  }

  function metricRow(m) {
    var wrap = document.createElement('div');
    wrap.className = 'row row--num';
    wrap.appendChild(inputEl('text', m.label, 'Sessions', 'm-label', m.id));
    wrap.appendChild(inputEl('text', m.prev, 'last', 'm-prev', m.id));
    wrap.appendChild(inputEl('text', m.now, 'this', 'm-now', m.id));
    var unit = document.createElement('select');
    unit.setAttribute('data-k', 'm-unit');
    unit.setAttribute('data-id', m.id);
    [['', 'number'], ['$', '$'], ['%', '%'], ['h', 'h']].forEach(function (o) {
      var opt = document.createElement('option');
      opt.value = o[0]; opt.textContent = o[1];
      if ((m.unit || '') === o[0]) opt.selected = true;
      unit.appendChild(opt);
    });
    wrap.appendChild(unit);
    var better = document.createElement('button');
    better.type = 'button';
    better.className = 'x';
    better.setAttribute('data-better', m.id);
    better.textContent = m.better === 'down' ? '↓' : '↑';
    better.title = m.better === 'down' ? 'Down is better — click to flip' : 'Up is better — click to flip';
    wrap.appendChild(better);
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'x';
    x.textContent = '×';
    x.title = 'Remove';
    x.setAttribute('data-x', 'metrics');
    x.setAttribute('data-id', m.id);
    wrap.appendChild(x);
    return wrap;
  }

  function extraRow(e) {
    var wrap = document.createElement('div');
    wrap.className = 'row row--pick';
    var what = inputEl('text', e.what, 'Gift-card flow (quoted 12 Nov)', 'x-what', e.id);
    var amount = inputEl('text', e.amount, '480', 'x-amount', e.id);
    wrap.appendChild(what);
    wrap.appendChild(amount);
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'x'; x.textContent = '×'; x.title = 'Remove';
    x.setAttribute('data-x', 'extras'); x.setAttribute('data-id', e.id);
    wrap.appendChild(x);
    return wrap;
  }

  function inputEl(type, value, placeholder, k, id) {
    var el = document.createElement('input');
    el.type = type;
    el.value = value === undefined || value === null ? '' : String(value);
    el.placeholder = placeholder || '';
    el.setAttribute('data-k', k);
    el.setAttribute('data-id', id);
    if (type === 'text') el.setAttribute('inputmode', /amount|now|prev/.test(k) ? 'decimal' : 'text');
    el.autocomplete = 'off';
    return el;
  }

  function renderRows() {
    var r = report(true) || C.emptyReport(state.active.month);
    fill('didRows', r.did.map(function (x) { return lineRow('did', x, 'Rebuilt the ordering page for mobile'); }), 'Work delivered');
    fill('decRows', r.decisions.map(function (x) { return lineRow('decisions', x, 'Approve one of the two button colours'); }), 'Decision waiting on the client');
    fill('nextRows', r.next.map(function (x) { return lineRow('next', x, 'Two landing pages for the winter blend'); }), 'Plan for next month');
    fill('metricRows', r.metrics.map(metricRow), 'Number');
    fill('extraRows', r.extras.map(extraRow), 'Quoted outside the retainer');
  }

  function fill(id, nodes, label) {
    var box = $(id);
    if (!box) return;
    box.textContent = '';
    nodes.forEach(function (n, i) {
      box.appendChild(n);
      var input = n.querySelector('input[type="text"]');
      if (input && label) input.setAttribute('aria-label', label + ' ' + (i + 1));
    });
  }

  // ── rendering: the paper, the email, the budget ────────────────────────────

  function fitPaper() {
    var box = document.querySelector('.preview__scroll');
    var paper = $('paper');
    if (!box || !paper) return;
    var w = box.clientWidth - 20;
    var z = Math.max(0.3, Math.min(1, w / 794));
    paper.style.zoom = String(Math.round(z * 100) / 100);
  }

  function refresh() {
    var c = client();
    var r = report(true);
    if (!c || !r) return;
    var opts = Object.assign({ client: c, report: r, studio: state.studio }, proOpts());
    var paper = $('paper');
    if (paper) paper.innerHTML = C.articleHTML(opts);
    var mail = C.email(r, c, state.studio);
    $('emailSubject').textContent = mail.subject;
    $('emailBody').textContent = mail.body;
    renderBudget(c, r);
    fitPaper();
    var pn = $('previewNote');
    if (pn) {
      pn.textContent = isPro()
        ? 'A4, one page, printed with your studio name and footer. Download .html sends the same file.'
        : 'A4, one page. Free pages carry a small credit line at the bottom — Pro puts your studio there instead.';
    }
  }

  function renderBudget(c, r) {
    var box = $('budget');
    if (!box) return;
    var b = C.burn(r, c);
    var cur = c.currency || '$';
    if (!b.hasData) {
      box.innerHTML = '<p class="budget__line">Add the retainer hours and the hours used — the page shows what percentage of their money the month consumed.</p>';
      return;
    }
    var pctTxt = b.usedPct === null ? '—' : b.usedPct + '%';
    var width = C.clamp(b.usedPct === null ? 0 : b.usedPct, 0, 100);
    var line;
    if (b.included > 0) {
      line = b.over > 0
        ? C.hoursText(b.used) + ' used of ' + C.hoursText(b.included) + ' included (<b>' + pctTxt + '</b>). ' +
          '<b>' + C.hoursText(b.over) + '</b> over, about <b>' + C.money(b.overValue, cur) + '</b> at ' + C.money(b.rate, cur) + '/h.'
        : C.hoursText(b.used) + ' used of ' + C.hoursText(b.included) + ' included (<b>' + pctTxt + '</b>). ' +
          '<b>' + C.hoursText(b.left) + '</b> left, about ' + C.money(b.leftValue, cur) + ' of paid work unused.';
    } else {
      line = C.hoursText(b.used) + ' of work this month. No included hours set, so the page reports hours without a ratio.';
    }
    box.innerHTML = '<div class="budget__bar"><span class="budget__fill' + (b.over > 0 ? ' over' : '') + '" style="width:' + width + '%"></span></div>' +
      '<p class="budget__line">' + line + '</p>';
  }

  function renderAll() {
    renderChrome();
    renderRows();
    refresh();
  }

  // ── events: fields ────────────────────────────────────────────────────────

  function setClientField(key, value) {
    var c = client();
    if (!c) return;
    c[key] = key === 'fee' || key === 'included' ? C.num(value) : value;
    save();
    refresh();
    if (key === 'name') renderClientChipsOnly();
  }

  function renderClientChipsOnly() {
    var chips = $('clientChips');
    var buttons = chips.querySelectorAll('button');
    state.clients.forEach(function (c, i) {
      if (buttons[i]) buttons[i].textContent = c.name || 'Untitled client';
    });
  }

  function onChange(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () { fn(el.value); });
    el.addEventListener('change', function () { fn(el.value); });
  }

  function bindFields() {
    onChange('cliName', function (v) { setClientField('name', v); });
    onChange('cliContact', function (v) { setClientField('contact', v); });
    onChange('cliFee', function (v) { setClientField('fee', v); });
    onChange('cliHours', function (v) { setClientField('included', v); });
    onChange('cliCurrency', function (v) { setClientField('currency', v); renderAll(); });

    onChange('hoursUsed', function (v) { var r = report(true); r.hours.used = v; save(); refresh(); });
    onChange('hoursIncluded', function (v) { var r = report(true); r.hours.included = v; save(); refresh(); });
    onChange('note', function (v) { var r = report(true); r.note = v; save(); refresh(); });

    onChange('setStudio', function (v) { state.studio.name = v; save(); refresh(); });
    onChange('setOwner', function (v) { state.studio.owner = v; save(); refresh(); });
    onChange('setAccent', function (v) {
      if (!isPro()) { toast('Your own colour is a Pro setting.'); renderChrome(); return; }
      state.studio.accent = v; save(); refresh();
    });
    onChange('setFooter', function (v) {
      if (!isPro()) return;
      state.studio.footer = v; save(); refresh();
    });
  }

  function bindRows() {
    ['didRows', 'decRows', 'nextRows', 'metricRows', 'extraRows'].forEach(function (boxId) {
      var box = $(boxId);
      box.addEventListener('input', function (ev) {
        var t = ev.target;
        var k = t.getAttribute && t.getAttribute('data-k');
        if (!k) return;
        rowUpdate(k, t.getAttribute('data-id'), t.value);
      });
      box.addEventListener('change', function (ev) {
        var t = ev.target;
        var k = t.getAttribute && t.getAttribute('data-k');
        if (!k) return;
        rowUpdate(k, t.getAttribute('data-id'), t.value);
      });
      box.addEventListener('click', function (ev) {
        var t = ev.target;
        if (!t.getAttribute) return;
        if (t.getAttribute('data-x')) {
          removeRow(t.getAttribute('data-x'), t.getAttribute('data-id'));
        } else if (t.getAttribute('data-better')) {
          flipBetter(t.getAttribute('data-better'));
        }
      });
    });
  }

  function rowUpdate(k, id, value) {
    var r = report(true);
    if (!r) return;
    var list, item;
    if (k === 'did' || k === 'decisions' || k === 'next') {
      list = r[k]; item = list.filter(function (x) { return x.id === id; })[0];
      if (item) item.text = value;
    } else if (k === 'm-label' || k === 'm-now' || k === 'm-prev' || k === 'm-unit') {
      item = r.metrics.filter(function (x) { return x.id === id; })[0];
      if (item) {
        if (k === 'm-label') item.label = value;
        else if (k === 'm-now') item.now = value;
        else if (k === 'm-prev') item.prev = value;
        else item.unit = value;
      }
    } else if (k === 'x-what' || k === 'x-amount') {
      item = r.extras.filter(function (x) { return x.id === id; })[0];
      if (item) { if (k === 'x-what') item.what = value; else item.amount = value; }
    }
    save();
    refresh();
  }

  function removeRow(kind, id) {
    var r = report(true);
    if (!r) return;
    if (kind === 'did' || kind === 'decisions' || kind === 'next' || kind === 'metrics' || kind === 'extras') {
      r[kind] = r[kind].filter(function (x) { return x.id !== id; });
    }
    save();
    renderRows();
    refresh();
  }

  function flipBetter(id) {
    var r = report(true);
    var m = r.metrics.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    m.better = m.better === 'down' ? 'up' : 'down';
    save();
    renderRows();
    refresh();
  }

  function addRow(kind) {
    var r = report(true);
    if (kind === 'metrics') r.metrics.push({ id: C.uid('m'), label: '', now: '', prev: '', unit: '', better: 'up' });
    else if (kind === 'extras') r.extras.push({ id: C.uid('e'), what: '', amount: '' });
    else r[kind].push({ id: C.uid('r'), text: '' });
    save();
    renderRows();
    refresh();
    var box = $({ did: 'didRows', decisions: 'decRows', next: 'nextRows', metrics: 'metricRows', extras: 'extraRows' }[kind]);
    var inputs = box.querySelectorAll('input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }

  // ── events: chrome ────────────────────────────────────────────────────────

  function bindChrome() {
    $('addDid').addEventListener('click', function () { addRow('did'); });
    $('addDec').addEventListener('click', function () { addRow('decisions'); });
    $('addNext').addEventListener('click', function () { addRow('next'); });
    $('addMetric').addEventListener('click', function () { addRow('metrics'); });
    $('addExtra').addEventListener('click', function () { addRow('extras'); });

    $('presets').addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-p]');
      if (!b) return;
      var parts = b.getAttribute('data-p').split('|');
      var label = parts[0].replace(/^\$\s*/, '');
      var unit = parts[1] || (parts[0].charAt(0) === '$' ? '$' : '');
      var better = parts[2] || 'up';
      var r = report(true);
      r.metrics.push({ id: C.uid('m'), label: label, now: '', prev: '', unit: unit, better: better });
      save(); renderRows(); refresh();
    });

    $('addClient').addEventListener('click', function () {
      if (!isPro() && !C.canAddClient(state)) {
        toast('The free desk holds two clients. Pro makes it unlimited.');
        $('pro').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      var c = { id: C.uid('c'), name: 'New client', contact: '', fee: 0, included: 0, currency: '$', started: state.active.month, note: '' };
      state.clients.push(c);
      state.reports[c.id] = {};
      state.active.client = c.id;
      save(); renderAll();
      var el = $('cliName');
      el.focus(); el.select();
    });

    $('removeClient').addEventListener('click', function () {
      var c = client();
      if (!c) return;
      if (!window.confirm('Remove "' + (c.name || 'this client') + '" and every report filed under it? The backup file is the way back.')) return;
      state.clients = state.clients.filter(function (x) { return x.id !== c.id; });
      delete state.reports[c.id];
      state.active.client = state.clients[0] ? state.clients[0].id : '';
      if (!state.clients.length) {
        state = C.normalize(Object.assign({}, state, { clients: [{ id: C.uid('c'), name: 'New client', fee: 0, included: 0, currency: '$' }] }));
        state.active.client = state.clients[0].id;
      }
      save(); renderAll();
    });

    $('monthPrev').addEventListener('click', function () { shiftActiveMonth(-1); });
    $('monthNext').addEventListener('click', function () { shiftActiveMonth(1); });

    $('statusBtn').addEventListener('click', function () {
      var r = report(true);
      r.status = r.status === 'sent' ? 'draft' : 'sent';
      r.sentAt = r.status === 'sent' ? new Date().toISOString().slice(0, 10) : '';
      save();
      $('statusBtn').textContent = r.status === 'sent' ? 'Sent — mark as draft again' : 'Mark as sent';
      $('statusPill').hidden = r.status !== 'sent';
    $('statusPill').style.display = r.status === 'sent' ? '' : 'none';
      toast(r.status === 'sent' ? 'Marked sent. Nothing was emailed — that is your own send.' : 'Back to draft.');
    });

    $('toggleSettings').addEventListener('click', function () {
      var s = $('settings');
      s.hidden = !s.hidden;
      $('toggleSettings').textContent = s.hidden ? 'Show' : 'Hide';
      $('toggleSettings').setAttribute('aria-expanded', String(!s.hidden));
    });

    $('printBtn').addEventListener('click', function () {
      refresh();
      window.print();
    });
    $('copyEmailBtn').addEventListener('click', copyEmail);
    $('copyEmailBtn2').addEventListener('click', copyEmail);

    $('downloadBtn').addEventListener('click', function () {
      if (!isPro()) { upgradeHint('A standalone .html report file is a Pro feature.'); return; }
      var c = client();
      var r = report(true);
      var html = C.pageHTML({ client: c, report: r, studio: state.studio, free: false });
      var name = 'bulletin-' + state.active.month + '-' + slug(c.name) + '.html';
      download(name, html, 'text/html');
    });

    $('csvBtn').addEventListener('click', function () {
      if (!isPro()) { upgradeHint('The CSV ledger is a Pro feature.'); return; }
      download('bulletin-ledger.csv', C.csv(state), 'text/csv');
    });

    $('exportBtn').addEventListener('click', function () {
      download('bulletin-backup-' + C.monthKey() + '.json', JSON.stringify(state, null, 2), 'application/json');
    });

    $('importFile').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var next = C.normalize(JSON.parse(String(reader.result)));
          if (!next.clients.length) throw new Error('no clients');
          state = next;
          save();
          renderAll();
          toast('Backup restored: ' + state.clients.length + ' clients.');
        } catch (e) {
          toast('That file is not a Bulletin backup.');
        }
      };
      reader.readAsText(f);
      ev.target.value = '';
    });

    $('demoBtn').addEventListener('click', function () {
      if (!window.confirm('Replace the desk with the example? Export a backup first if you want this one back.')) return;
      state = C.sample();
      save(); renderAll();
      toast('Example desk loaded.');
    });

    $('clearBtn').addEventListener('click', function () {
      if (!window.confirm('Start empty? Every client and month in this browser goes.')) return;
      state = C.normalize({
        studio: state.studio,
        clients: [{ id: C.uid('c'), name: 'New client', contact: '', fee: 0, included: 0, currency: '$' }],
        reports: {},
        active: { month: C.monthKey() },
        pro: state.pro
      });
      state.active.client = state.clients[0].id;
      save(); renderAll();
      toast('Empty desk. Add the client above.');
    });

    $('licBtn').addEventListener('click', unlock);
    $('licKey').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') unlock(); });
    $('licOff').addEventListener('click', function () {
      state.pro = { key: '', at: '' };
      save(); renderChrome(); refresh();
      toast('Pro locked again in this browser.');
    });
  }

  function shiftActiveMonth(n) {
    var next = C.shiftMonth(state.active.month, n);
    if (!isPro() && !C.monthAllowed(next, C.monthKey(), false)) {
      toast('Free keeps this month and last. Pro keeps every month.');
      $('pro').scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    state.active.month = next;
    save();
    renderAll();
  }

  function upgradeHint(text) {
    toast(text);
    $('pro').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function slug(s) {
    return String(s || 'client').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'client';
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('Saved ' + name);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(label); }, fallback);
    } else {
      fallback();
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(label); } catch (e) { toast('Select the text and copy it.'); }
      document.body.removeChild(ta);
    }
  }

  function copyEmail() {
    var c = client();
    var r = report(true);
    if (!c || !r) return;
    var mail = C.email(r, c, state.studio);
    copyText('Subject: ' + mail.subject + '\n\n' + mail.body, 'Email copied — paste it into your mail app.');
  }

  // ── Pro unlock ────────────────────────────────────────────────────────────

  function unlock() {
    var key = ($('licKey').value || '').trim();
    var msg = $('licMsg');
    if (!key) { msg.className = 'msg bad'; msg.textContent = 'Paste the licence key from your Gumroad receipt.'; return; }
    if (MEMBER_CODE.test(key.toUpperCase())) {
      applyPro(key.toUpperCase());
      return;
    }
    msg.className = 'msg';
    msg.textContent = 'Checking with Gumroad…';
    fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        product_permalink: GUMROAD_PRODUCT,
        license_key: key,
        increment_uses_count: 'false'
      })
    }).then(function (res) { return res.json(); }).then(function (data) {
      if (data && data.success) {
        applyPro(key);
        return;
      }
      msg.className = 'msg bad';
      msg.textContent = 'Gumroad did not accept that key' + (data && data.message ? ' — ' + data.message : '') +
        '. A monthly member can also paste the member code from the Gumroad content page.';
    }).catch(function () {
      msg.className = 'msg bad';
      msg.textContent = 'Gumroad could not be reached from this browser. Paste the member code from your Gumroad content page instead, or try again when you are online.';
    });
  }

  function applyPro(key) {
    state.pro = { key: key, at: new Date().toISOString() };
    save();
    renderChrome();
    refresh();
    $('licMsg').className = 'msg ok';
    $('licMsg').textContent = 'Unlocked in this browser. Thank you — the desk is yours.';
    toast('Pro unlocked in this browser.');
  }

  // ── boot ──────────────────────────────────────────────────────────────────

  function boot() {
    load();
    bindFields();
    bindRows();
    bindChrome();
    renderAll();
    window.addEventListener('beforeprint', refresh);
    var t;
    window.addEventListener('resize', function () {
      clearTimeout(t);
      t = setTimeout(fitPaper, 120);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
