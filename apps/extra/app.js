/* Extra — the page. Reads the form, calls ExtraCore, writes the words.
   No network calls anywhere in this file: the whole tool works with the cable out. */
(function () {
  'use strict';

  const C = window.ExtraCore;
  const STORE_KEY = 'extra.state.v1';
  const NOTES = {
    warm: 'Warm: for a client you want to keep. It says yes to the work and no to the price.',
    firm: 'Firm: for the third ask, or a client who already had one free one.',
    short: 'Two lines: for the channel where nobody reads a paragraph.',
    waive: 'Give it once: you absorb it on purpose, and it goes on the record so it does not become the habit.',
  };
  const FIELDS = ['client', 'project', 'includes', 'fee', 'hours', 'rateOverride', 'currency',
    'incrementMin', 'rushFactor', 'roundTo', 'projectsPerYear', 'provider', 'number', 'timelineDays', 'payOn'];

  const $ = (id) => document.getElementById(id);
  const state = Object.assign({}, C.DEFAULTS, { requests: [] });
  let tone = 'warm';

  // ── state ──────────────────────────────────────────────────────────────────
  function read() {
    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      if (el.type === 'checkbox') state[k] = el.checked;
      else if (el.tagName === 'SELECT') state[k] = el.value;
      else state[k] = el.value;
    });
    state.requests = Array.from(document.querySelectorAll('#rows .row')).map((row, i) => ({
      id: 'r' + (i + 1),
      text: row.querySelector('.row__text').value,
      hours: row.querySelector('.row__h').value,
      rush: row.querySelector('.row__rush').checked,
    }));
  }

  function write() {
    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      if (el.tagName === 'SELECT' || el.type === 'text') el.value = state[k] === undefined || state[k] === null ? '' : String(state[k]);
    });
    renderRows();
  }

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode: fine */ }
  }

  function restore() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { saved = null; }
    if (saved && typeof saved === 'object') {
      FIELDS.forEach((k) => { if (saved[k] !== undefined) state[k] = saved[k]; });
      if (Array.isArray(saved.requests)) state.requests = saved.requests;
    }
    write();
  }

  // ── rows ───────────────────────────────────────────────────────────────────
  function renderRows() {
    const host = $('rows');
    host.innerHTML = '';
    const list = state.requests.length ? state.requests : [blank()];
    list.forEach((r, i) => host.appendChild(rowEl(r, i)));
    if (!state.requests.length) state.requests = list;
  }

  function blank(hours) {
    return { id: '', text: '', hours: hours === undefined ? '' : hours, rush: false };
  }

  function rowEl(r, i) {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.i = String(i);

    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'row__text';
    text.placeholder = i === 0 ? 'A blog section with three posts' : 'Another request';
    text.value = r.text || '';
    text.setAttribute('aria-label', 'Request ' + (i + 1));

    const hoursWrap = document.createElement('div');
    hoursWrap.className = 'row__hours';
    const hours = document.createElement('input');
    hours.type = 'number';
    hours.className = 'row__h';
    hours.min = '0';
    hours.step = '0.25';
    hours.inputMode = 'decimal';
    hours.placeholder = '2';
    hours.value = r.hours === '' || r.hours === undefined ? '' : r.hours;
    hours.setAttribute('aria-label', 'Hours for request ' + (i + 1));
    const unit = document.createElement('span');
    unit.textContent = 'h';
    hoursWrap.appendChild(hours);
    hoursWrap.appendChild(unit);

    const rushLabel = document.createElement('label');
    rushLabel.className = 'rush-label';
    const rush = document.createElement('input');
    rush.type = 'checkbox';
    rush.className = 'row__rush';
    rush.checked = !!r.rush;
    rushLabel.appendChild(rush);
    rushLabel.appendChild(document.createTextNode('rush'));

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'row__del';
    del.setAttribute('aria-label', 'Remove request ' + (i + 1));
    del.textContent = '×';

    row.appendChild(text);
    row.appendChild(hoursWrap);
    row.appendChild(rushLabel);
    row.appendChild(del);

    const onChange = () => {
      state.requests[i] = {
        id: 'r' + (i + 1),
        text: text.value,
        hours: hours.value,
        rush: rush.checked,
      };
      renderOutput();
      save();
    };
    [text, hours, rush].forEach((el) => el.addEventListener('input', onChange));

    del.addEventListener('click', () => {
      state.requests.splice(i, 1);
      if (!state.requests.length) state.requests = [blank()];
      renderRows();
      renderOutput();
      save();
    });

    return row;
  }

  function addRow(hours, label, rush) {
    read();
    if (state.requests.length === 1 && !String(state.requests[0].text || '').trim() && !state.requests[0].hours) state.requests = [];
    state.requests.push({ id: '', text: label || '', hours: hours || '', rush: !!rush });
    renderRows();
    renderOutput();
    save();
    const rows = document.querySelectorAll('#rows .row');
    const last = rows[rows.length - 1];
    if (last) last.querySelector('.row__text').focus();
  }

  // ── output ─────────────────────────────────────────────────────────────────
  function today() {
    const d = new Date();
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
      'August', 'September', 'October', 'November', 'December'];
    return d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  function renderOutput() {
    const cur = state.currency || '$';
    const c = C.compute(state);
    document.querySelectorAll('[data-cur]').forEach((el) => { el.textContent = cur; });

    $('v-amount').textContent = c.canPrice ? C.money(c.extraAmount, cur) : '—';
    $('v-line').textContent = c.canPrice
      ? C.hoursText(c.extraHours) + ' of work. Bill it and the fee goes to ' + C.money(c.newTotal, cur) + '; absorb it and it comes out of your own rate.'
      : 'Add the fee, the hours it was priced at, and one request.';
    $('v-hours').textContent = c.extraHours > 0 ? C.hoursText(c.extraHours) : '—';
    $('v-rate').textContent = c.canPrice ? C.money(c.absorbedRate, cur) + '/h' : '—';
    $('v-drop').textContent = c.canPrice ? C.pct(c.dropPct) + ' down' : '—';
    $('v-year').textContent = c.canPrice ? C.money(c.projection, cur) : '—';
    $('v-total').textContent = c.canPrice
      ? 'New fee ' + C.money(c.newTotal, cur) + ' · ' + c.projectsPerYear + ' projects a year like this = ' + C.money(c.projection, cur) + ' of unpaid work.'
      : '';

    const lines = $('v-lines');
    const body = lines.querySelector('tbody');
    body.innerHTML = '';
    c.requests.filter((r) => r.billable > 0).forEach((r) => {
      const tr = document.createElement('tr');
      const a = document.createElement('td');
      a.textContent = (r.text || 'Request') + (r.rush ? ' (rush)' : '');
      const b = document.createElement('td');
      b.textContent = C.money(r.amount, cur);
      tr.appendChild(a);
      tr.appendChild(b);
      body.appendChild(tr);
    });
    lines.hidden = !c.requests.some((r) => r.billable > 0);

    renderScript(c);
    renderSheet(c);

    $('kit-proof').textContent = c.canPrice ? C.money(c.extraAmount, cur) : '$1,054';
    document.querySelector('.proof__cap').textContent = c.canPrice
      ? 'is what one absorbed request costs at the numbers you just entered. The kit is $19 once.'
      : 'is the average unpaid work on a freelancer’s last project: 12.4 hours at $85 (Freelancers Union, 2025). The kit is $19 once.';
  }

  function renderScript(c) {
    const body = $('script-body');
    $('script-note').textContent = NOTES[tone];
    if (!state.client && !state.project && !state.fee && !state.hours) {
      body.textContent = 'Fill in the agreement and one request, and the reply writes itself with your numbers.\n\nThere is no generic template here on purpose: the sentence that changes a client’s mind is the one with their number in it.';
      return;
    }
    if (!c.canPrice) {
      body.textContent = 'Almost there. Two things are still missing to make this reply specific:\n\n' +
        (c.rate <= 0 ? '· the agreed fee and the hours it was priced at (or your hourly rate)\n' : '') +
        (c.extraHours <= 0 ? '· the hours the extra request is worth\n' : '') +
        '\nWith those, the reply names the work, the hours, the price and the new total — which is the whole argument.';
      return;
    }
    body.textContent = C.scripts(state)[tone];
  }

  function renderSheet(c) {
    const cur = state.currency || '$';
    const reqs = c.requests.filter((r) => r.text || r.billable > 0);
    $('s-project').textContent = state.project || 'Project';
    $('s-client').textContent = state.client || '—';
    $('s-provider').textContent = state.provider || '—';
    $('s-date').textContent = today();
    $('s-original').textContent = (state.includes ? (/([.!?])$/.test(String(state.includes).trim()) ? state.includes.trim() + ' ' : String(state.includes).trim() + '. ') : '') +
      'Fixed fee ' + C.money(c.fee, cur) + ' for about ' + C.hoursText(c.hours) + ' of work.';
    const change = $('s-change');
    change.innerHTML = '';
    if (reqs.length) {
      const ol = document.createElement('ol');
      reqs.forEach((r) => {
        const li = document.createElement('li');
        const b = document.createElement('b');
        b.textContent = r.text || 'Additional work';
        const meta = document.createElement('span');
        meta.textContent = ' — ' + C.hoursText(r.billable) + (r.rush ? ' (rush)' : '');
        li.appendChild(b);
        li.appendChild(meta);
        ol.appendChild(li);
      });
      change.appendChild(ol);
    } else {
      change.textContent = '—';
    }
    $('s-number').textContent = state.number || '01';
    $('s-work').textContent = C.hoursText(c.extraHours) + ' at ' + C.money(c.rate, cur) + ' an hour, the rate this project was priced at.';
    $('s-fee').textContent = C.money(c.extraAmount, cur);
    $('s-total').textContent = C.money(c.newTotal, cur) + ' (was ' + C.money(c.fee, cur) + ')';
    const days = C.toNum(state.timelineDays);
    $('s-delivery').textContent = days > 0 ? 'Adds about ' + Math.round(days) + ' working day(s).' : 'No change to the delivery date.';
    $('s-payment').textContent = state.payOn === 'invoice'
      ? 'The additional fee is due with the final invoice.'
      : 'The additional fee is due on approval of this change order.';
    $('order-body').textContent = C.changeOrder(state);
  }

  // ── actions ────────────────────────────────────────────────────────────────
  function copyText(text, btn) {
    const done = () => {
      if (!btn) return;
      const old = btn.textContent;
      btn.textContent = 'Copied';
      btn.classList.add('done');
      setTimeout(() => { btn.textContent = old; btn.classList.remove('done'); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallback());
    } else {
      fallback();
    }
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { /* nothing else to try */ }
      document.body.removeChild(ta);
    }
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function example() {
    state.client = 'Northline Studio';
    state.project = 'Website rebuild';
    state.includes = '6 pages, 2 revision rounds, CMS setup';
    state.fee = '4800';
    state.hours = '60';
    state.rateOverride = '';
    state.provider = 'J. Park Studio';
    state.projectsPerYear = '12';
    state.timelineDays = '3';
    state.requests = [
      { text: 'Add a blog section with 3 posts', hours: '9', rush: false },
      { text: 'Make the hero animation loop', hours: '2.5', rush: false },
      { text: 'Same landing page, needed Friday', hours: '2', rush: true },
    ];
    write();
    renderOutput();
    save();
  }

  // ── wiring ─────────────────────────────────────────────────────────────────
  function init() {
    FIELDS.forEach((k) => {
      const el = $(k);
      if (!el) return;
      el.addEventListener('input', () => { read(); renderOutput(); save(); });
      el.addEventListener('change', () => { read(); renderOutput(); save(); });
    });

    $('add-row').addEventListener('click', () => addRow());
    $('load-example').addEventListener('click', example);
    $('to-reply').addEventListener('click', () => {
      document.getElementById('scripts').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('print-order').addEventListener('click', () => window.print());
    $('download-log').addEventListener('click', () => {
      read();
      const name = (state.project || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
      download('extras-log-' + name + '.csv', C.ledger(state));
    });

    document.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const minutes = C.toNum(chip.dataset.add);
        const hours = Math.round((minutes / 60) * 100) / 100;
        addRow(hours, chip.dataset.label, chip.dataset.rush === '1');
      });
    });

    document.querySelectorAll('.tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        tone = btn.dataset.tab;
        document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
        const c = C.compute(state);
        renderScript(c);
      });
    });

    document.querySelectorAll('.copy').forEach((btn) => {
      btn.addEventListener('click', () => {
        read();
        renderSheet(C.compute(state));
        const el = $(btn.dataset.copy);
        if (el) copyText(el.textContent, btn);
      });
    });

    $('kit-link').addEventListener('click', () => { /* commerce link: no tracking, opens in a new tab by browser default */ });

    restore();
    if (!state.requests.length) state.requests = [blank()];
    renderOutput();

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => undefined);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
