/* Unsent — the desk. Local only; the one network call is the optional licence
   check against Gumroad. */
(function () {
  'use strict';

  var C = window.UnsentCore;
  var KEY = 'unsent.state.v1';
  var MEMBER_CODE = 'UNSENT-KIT-2026';
  var GUMROAD = 'unsent-kit';
  var FREE_DRAFTS = 3;

  var state = {
    who: 'partner',
    goal: 'heard',
    draft: '',
    parts: { when: '', impact: '', need: '', offer: '', ask: '' },
    name: '',
    saved: [],
    pro: false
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

  var WHO = [
    ['partner', 'My partner'], ['parent', 'A parent'], ['sibling', 'A sibling'],
    ['friend', 'A friend'], ['coworker', 'A coworker'], ['child', 'My adult child'],
    ['other', 'Someone else']
  ];
  var GOAL = [
    ['heard', 'Be heard'], ['change', 'Change one thing'], ['repair', 'Repair after a fight'], ['decide', 'Decide something']
  ];

  /* --------------------------------------------------------------- storage */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return;
      state.who = s.who || 'partner';
      state.goal = s.goal || 'heard';
      state.draft = s.draft || '';
      state.parts = Object.assign({ when: '', impact: '', need: '', offer: '', ask: '' }, s.parts || {});
      state.name = s.name || '';
      state.saved = Array.isArray(s.saved) ? s.saved : [];
      state.pro = !!s.pro;
    } catch (e) { /* a broken save must not stop the desk opening */ }
  }

  function save(silent) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      if (!silent) note('Saved in this browser only.');
    } catch (e) {
      note('This browser refused to save — private mode? Copy the message out before closing.');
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

  /* ----------------------------------------------------------------- chips */
  function renderChips() {
    el('whoChips').innerHTML = WHO.map(function (w) {
      return '<button type="button" class="chipbtn" data-who="' + w[0] + '" aria-pressed="' +
        (state.who === w[0]) + '">' + esc(w[1]) + '</button>';
    }).join('');
    el('goalChips').innerHTML = GOAL.map(function (g) {
      return '<button type="button" class="chipbtn" data-goal="' + g[0] + '" aria-pressed="' +
        (state.goal === g[0]) + '">' + esc(g[1]) + '</button>';
    }).join('');
    Array.prototype.forEach.call(el('whoChips').children, function (b) {
      b.addEventListener('click', function () {
        state.who = b.getAttribute('data-who'); save(true); renderChips(); renderAll();
      });
    });
    Array.prototype.forEach.call(el('goalChips').children, function (b) {
      b.addEventListener('click', function () {
        state.goal = b.getAttribute('data-goal'); save(true); renderChips(); renderAll();
      });
    });
  }

  /* ----------------------------------------------------------------- meter */
  function bandClass(verdict) {
    return 'meter__band band-' + verdict;
  }
  function bandLabel(verdict) {
    return verdict === 'send' ? 'send it' : verdict === 'pass' ? 'one more pass' :
      verdict === 'attack' ? 'lands as an attack' : 'not tonight';
  }

  function renderMirror() {
    var text = state.draft;
    var a = C.analyse(text);
    var has = text.trim().length > 0;

    el('meterNum').textContent = has ? a.total : '—';
    el('meterBand').className = has ? bandClass(a.verdict) : 'meter__band';
    el('meterBand').textContent = has ? bandLabel(a.verdict) : 'empty';
    el('meterPin').style.left = has ? Math.max(0, Math.min(99, a.total)) + '%' : '0%';
    el('verdictLine').textContent = has ? a.verdictLine : 'Write the version you would never send. The reading starts as soon as there is a sentence.';

    var labels = [['facts', 'Facts, not verdicts'], ['ownership', 'Your side of it'], ['ask', 'A clear ask'], ['room', 'Room for them'], ['temperature', 'Temperature']];
    el('scoreList').innerHTML = labels.map(function (l) {
      var v = has ? a.scores[l[0]] : 0;
      return '<div class="score"><span>' + esc(l[1]) + '</span>' +
        '<span class="score__bar"><span class="score__fill' + (v < 45 ? ' low' : '') + '" style="width:' + v + '%"></span></span>' +
        '<span class="score__n">' + (has ? v : '–') + '</span></div>';
    }).join('');

    /* flags */
    if (!has) {
      el('flagList').innerHTML = '<li class="flag"><b>Nothing read yet</b><span class="hint">Nine patterns are checked: absolute words, mind-reading, labels, blame, contempt, shoulds, why-questions, ultimatums, sarcasm.</span></li>';
    } else if (!a.flags.length) {
      el('flagList').innerHTML = '<li class="flag" style="border-left-color:var(--good)"><b>No pattern found</b><span class="hint">Nothing in this draft trips the nine rules. That does not make it easy to say — but it will be heard as written.</span></li>';
    } else {
      el('flagList').innerHTML = a.flags.map(function (f) {
        return '<li class="flag"><b>' + esc(f.label) + ' · ' + f.hits + '</b><span class="hint">' + esc(f.hint) + '</span></li>';
      }).join('');
    }

    /* the line they will quote back */
    var rb = has ? C.readback(text) : null;
    if (rb) {
      el('readbackBox').hidden = false;
      el('readbackQuote').textContent = '“' + rb.sentence + '”';
      el('readbackWhy').textContent = rb.why;
    } else {
      el('readbackBox').hidden = has ? false : true;
      if (has) {
        el('readbackQuote').textContent = 'No line stands out as an attack.';
        el('readbackWhy').textContent = 'The draft is doing the harder thing: describing a moment instead of a person.';
      }
    }
    el('swapBtn').hidden = !has;

    /* three replies */
    var reps = C.predict(text, { scores: a });
    el('replyList').innerHTML = reps.map(function (r) {
      return '<div class="reply"><b>' + esc(r.title) + '</b>' +
        '<p class="sounds">' + esc(r.sounds) + '</p>' +
        '<p class="because">' + esc(r.because) + '</p>' +
        '<p class="next"><span>Your next line</span>' + esc(r.next) + '</p></div>';
    }).join('');

    /* where to have it */
    var m = C.medium({ intensity: a.scores.temperature, goal: state.goal, who: state.who });
    el('whereBox').innerHTML = '<b>' + esc(m.where) + '</b><span>' + esc(m.why) + '</span>';

    el('wordCount').textContent = has ? a.words + ' words · ' + a.sentences + ' sentences' : '0 words';
  }

  /* ------------------------------------------------------------------ plan */
  function planHtml() {
    var p = C.plan({ draft: state.draft, parts: state.parts, who: state.who, goal: state.goal });
    var whoLabel = (WHO.filter(function (w) { return w[0] === state.who; })[0] || WHO[0])[1];
    var goalLabel = (GOAL.filter(function (g) { return g[0] === state.goal; })[0] || GOAL[0])[1];

    var body = '<div class="paper__top"><div><div class="paper__mark">' + esc(state.name || 'Conversation plan') + '</div>' +
      '<div style="font-size:10px;color:#5d514a">One page: the opening, the words, the replies, the exit</div></div>' +
      '<div class="paper__meta">printed ' + esc(today()) + '<br>' + esc(whoLabel) + ' · ' + esc(goalLabel) + '</div></div>';

    body += '<h3>The opening line</h3><p class="msg-big">' + esc(p.opener) + '</p>';

    if (state.draft.trim()) {
      body += '<h3>What I will say</h3><p class="msg-big">' + esc(state.draft.trim()) + '</p>';
    } else {
      body += '<h3>What I will say</h3><p style="color:#6d5f57">Nothing written yet — the desk above writes this block as you type.</p>';
    }

    body += '<h3>If they answer with…</h3><ol>' + p.replies.map(function (r) {
      return '<li><b>' + esc(r.title) + ':</b> ' + esc(r.sounds) + '<br><span style="color:#5d514a">Then say: ' + esc(r.next) + '</span></li>';
    }).join('') + '</ol>';

    body += '<h3>Where, and why there</h3><p><b>' + esc(p.where) + '</b> — ' + esc(p.why) + '</p>';

    body += '<h3>Not bringing</h3><ul>' + p.notToBring.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';

    body += '<h3>How to end it if it circles</h3><p>' + esc(p.exit) + '</p>';

    body += '<div class="foot">A writing plan, not therapy and not a script for winning. If someone in this conversation frightens you, or you are not safe saying any of this out loud, the plan is not the thing to use — a person you trust is, and a local support line can tell you who. Nothing you typed here left this browser.</div>';
    return body;
  }

  function renderPlan() {
    el('paper').innerHTML = planHtml();
    el('planState').textContent = state.pro ? 'Kit unlocked' : 'Free desk';
  }

  /* ---------------------------------------------------------------- saved */
  function renderSaved() {
    var list = el('savedList');
    if (!state.saved.length) {
      list.innerHTML = '<li><span style="color:var(--ink3)">No drafts kept. "Keep this one" saves it in this browser — useful for the message you write tonight and send on Thursday.</span></li>';
    } else {
      list.innerHTML = state.saved.map(function (d) {
        return '<li><button class="open" data-open="' + d.id + '" type="button">' + esc(d.title) + '</button>' +
          '<span class="when">' + esc(d.at) + '</span></li>';
      }).join('');
      Array.prototype.forEach.call(list.querySelectorAll('[data-open]'), function (b) {
        b.addEventListener('click', function () {
          var d = state.saved.filter(function (x) { return String(x.id) === b.getAttribute('data-open'); })[0];
          if (!d) return;
          state.draft = d.text; state.who = d.who || state.who; state.goal = d.goal || state.goal;
          save(); renderChips(); renderAll();
          toast('Draft restored.');
          el('draft').focus();
        });
      });
    }
    el('savedCount').textContent = state.pro ? state.saved.length + ' kept · no limit'
      : state.saved.length + ' of ' + FREE_DRAFTS + ' kept';
  }

  function keepDraft() {
    if (!state.draft.trim()) { toast('There is nothing to keep yet.'); return; }
    if (!state.pro && state.saved.length >= FREE_DRAFTS) {
      toast('The free desk keeps three drafts. The kit keeps every one.');
      el('pro').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    state.saved.unshift({
      id: Date.now(),
      title: C.draftTitle(state.draft),
      text: state.draft,
      who: state.who,
      goal: state.goal,
      at: today()
    });
    if (!state.pro) state.saved = state.saved.slice(0, FREE_DRAFTS);
    save(); renderSaved();
    toast('Kept in this browser.');
  }

  /* -------------------------------------------------------------- actions */
  function buildMessage() {
    var parts = {
      when: el('pWhen').value, impact: el('pImpact').value, need: el('pNeed').value,
      offer: el('pOffer').value, askThem: el('pAsk').value
    };
    state.parts = { when: parts.when, impact: parts.impact, need: parts.need, offer: parts.offer, ask: parts.askThem };
    var msg = C.rebuild(parts);
    if (!msg) { toast('Fill at least "what happened" or "how it landed".'); return; }
    state.draft = msg;
    el('draft').value = msg;
    save(); renderAll();
    toast('Built from your words, in the order they can be heard.');
  }

  function cleanDraft() {
    if (!state.draft.trim()) { toast('Write something first.'); return; }
    var before = C.analyse(state.draft).words;
    state.draft = C.tighten(state.draft);
    el('draft').value = state.draft;
    save(); renderAll();
    var after = C.analyse(state.draft).words;
    toast('Cut ' + Math.max(0, before - after) + ' filler words.');
  }

  function soften() {
    if (!state.draft.trim()) return;
    var s = C.swap(state.draft);
    if (!s.applied.length) { toast('No hard words to swap — this draft is already plain.'); return; }
    state.draft = s.text;
    el('draft').value = s.text;
    save(); renderAll();
    toast('Swapped ' + s.applied.length + ' line' + (s.applied.length > 1 ? 's' : '') + ' for the plainer version.');
  }

  function copyPlan() {
    var p = C.plan({ draft: state.draft, parts: state.parts, who: state.who, goal: state.goal });
    var text = 'OPENING\n' + p.opener + '\n\nWHAT I WILL SAY\n' + (state.draft.trim() || '(nothing yet)') +
      '\n\nIF THEY ANSWER\n' + p.replies.map(function (r) { return '- ' + r.title + ': ' + r.sounds + '\n  Then: ' + r.next; }).join('\n') +
      '\n\nWHERE\n' + p.where + ' — ' + p.why +
      '\n\nNOT BRINGING\n' + p.notToBring.map(function (t) { return '- ' + t; }).join('\n') +
      '\n\nIF IT CIRCLES\n' + p.exit;
    clipboard(text);
  }

  function clipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied.'); },
        function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-9999px';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copied.'); } catch (e) { toast('Select the text and copy it by hand.'); }
    ta.remove();
  }

  function downloadHtml() {
    if (!state.pro) { toast('The standalone plan sheet is part of the kit.'); el('pro').scrollIntoView({ behavior: 'smooth' }); return; }
    var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Conversation plan — ' + esc(today()) + '</title>' +
      '<style>body{font:13px/1.55 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1c1613;max-width:720px;margin:34px auto;padding:0 20px}' +
      '.paper__top{display:flex;justify-content:space-between;border-bottom:2px solid #1c1613;padding-bottom:8px}' +
      '.paper__mark{font-size:17px;font-weight:700}.paper__meta{font-size:10px;color:#5d514a;text-align:right}' +
      'h3{font-size:13.5px;margin:16px 0 5px}.msg-big{background:rgba(150,75,50,.06);border-left:3px solid #964b32;padding:8px 10px}' +
      '.foot{margin-top:16px;border-top:1px solid #ccc;padding-top:7px;font-size:9.5px;color:#6d5f57}</style></head><body>' +
      planHtml() + '</body></html>';
    var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'conversation-plan-' + today() + '.html';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
    toast('Downloaded the plan.');
  }

  function exportJson() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'unsent-backup-' + today() + '.json';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
  }

  function importFile(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = JSON.parse(String(r.result));
        if (!d || typeof d !== 'object') throw new Error('not a backup');
        state.draft = d.draft || '';
        state.who = d.who || 'partner';
        state.goal = d.goal || 'heard';
        state.parts = Object.assign({ when: '', impact: '', need: '', offer: '', ask: '' }, d.parts || {});
        state.name = d.name || '';
        state.saved = Array.isArray(d.saved) ? d.saved : [];
        state.pro = !!d.pro;
        fillForm(); save(); renderChips(); renderAll();
        toast('Backup restored.');
      } catch (e) { toast('That file is not an Unsent backup.'); }
    };
    r.readAsText(file);
  }

  function demo() {
    state.who = 'partner';
    state.goal = 'change';
    state.draft = 'You always leave the kitchen until I do it, and you never notice how tired I am. You just sit there ' +
      'while I clean up after dinner, every single night, and you don\'t care that I have work in the morning. ' +
      'I\'m done doing all of it alone.';
    el('draft').value = state.draft;
    save(); renderChips(); renderAll();
    toast('An example draft — the mirror reads it as it would be heard.');
  }

  /* ------------------------------------------------------------------ pro */
  function applyPro(how) {
    state.pro = true;
    save(); renderAll();
    el('licMsg').className = 'msg ok';
    el('licMsg').textContent = 'Unlocked in this browser' + (how ? ' — ' + how : '') + '. No account, no expiry.';
    el('licOff').hidden = false;
  }
  function lockPro() {
    state.pro = false; save(); renderAll();
    el('licMsg').className = 'msg';
    el('licMsg').textContent = 'Locked again. Your drafts stay exactly where they are.';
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

  /* ----------------------------------------------------------------- wire */
  function fillForm() {
    el('draft').value = state.draft;
    el('nameInput').value = state.name;
    el('pWhen').value = state.parts.when || '';
    el('pImpact').value = state.parts.impact || '';
    el('pNeed').value = state.parts.need || '';
    el('pOffer').value = state.parts.offer || '';
    el('pAsk').value = state.parts.ask || '';
  }

  function renderAll() {
    renderMirror();
    renderPlan();
    renderSaved();
  }

  var timer = null;
  function init() {
    load();
    renderChips();
    fillForm();

    el('draft').addEventListener('input', function () {
      state.draft = this.value;
      clearTimeout(timer);
      timer = setTimeout(function () { save(true); renderMirror(); renderPlan(); }, 220);
    });
    el('buildBtn').addEventListener('click', buildMessage);
    el('cleanBtn').addEventListener('click', cleanDraft);
    el('swapBtn').addEventListener('click', soften);
    el('demoBtn').addEventListener('click', demo);
    el('keepBtn').addEventListener('click', keepDraft);
    el('copyBtn').addEventListener('click', copyPlan);
    el('printBtn').addEventListener('click', function () { window.print(); });
    el('htmlBtn').addEventListener('click', downloadHtml);
    el('jsonBtn').addEventListener('click', exportJson);
    el('importFile').addEventListener('change', function () {
      if (this.files && this.files[0]) importFile(this.files[0]);
      this.value = '';
    });
    el('clearBtn').addEventListener('click', function () {
      if (!confirm('Clear the draft and the kept drafts from this browser?')) return;
      state.draft = ''; state.saved = [];
      state.parts = { when: '', impact: '', need: '', offer: '', ask: '' };
      fillForm(); save(); renderAll(); toast('Started empty.');
    });
    el('nameInput').addEventListener('input', function () { state.name = this.value; save(true); renderPlan(); });
    el('licBtn').addEventListener('click', unlock);
    el('licOff').addEventListener('click', lockPro);
    el('licKey').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') unlock(); });

    /* the four-part builder writes into the same draft box, so the mirror
       reads the built message too — one draft, one reading. */
    ['pWhen', 'pImpact', 'pNeed', 'pOffer', 'pAsk'].forEach(function (id) {
      el(id).addEventListener('input', function () {
        state.parts = {
          when: el('pWhen').value, impact: el('pImpact').value, need: el('pNeed').value,
          offer: el('pOffer').value, ask: el('pAsk').value
        };
        save(true);
      });
    });

    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
