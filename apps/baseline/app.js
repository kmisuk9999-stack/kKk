/* Baseline — screen wiring. No framework, no dependencies. */
(function () {
  'use strict';

  var C = window.BaselineCore;
  var SAMPLES = window.BaselineSamples;
  var DB_KEY = 'baseline.v1';
  var LANG_KEY = 'baseline.lang';
  var THEME_KEY = 'baseline.theme';

  var state = { projects: [], active: null, lang: 'ko', editing: null };

  /* ---------- language ---------- */
  var STR = {
    ko: {
      compareN: '비교 중', quotesUnit: '장',
      lowestStated: '가장 낮은 표시가',
      lowestTotal: '같은 기준 최저',
      gap: '표시가와 실제의 차이',
      gapSub: '표시가가 가장 낮은 곳이 실제로는 더 비쌉니다',
      noGap: '표시가 순서와 실제 순서가 같습니다',
      spread: '가장 비싼 곳과의 차이',
      sampleBasis: '예시 데이터로 계산한 값입니다. 금액과 업체 이름은 모두 가상입니다.',
      ownBasis: '입력한 견적',
      noneYet: '견적을 넣으면 여기에 숫자가 나옵니다.',
      tabSample: '예시',
      newTab: '＋ 새 비교',
      market: '항목 틀',
      titleLabel: '무엇을 고르는 중인가요',
      marketMoving: '이사', marketClinic: '성형·시술', marketInterior: '인테리어', marketCustom: '직접',
      sampleNote: '예시 데이터입니다 — 업체 이름과 금액은 모두 가상입니다. 그대로 둔 채 금액만 바꿔 보거나, ＋ 새 비교로 내 견적을 넣으세요.',
      quoteTotal: '같은 기준',
      stated: '표시가',
      extras: '별도',
      vat: '부가세',
      discount: '할인',
      conditional: '조건부',
      riskItems: '물어볼 항목',
      badgeBest: '실제로 가장 낮음',
      badgeLooked: '표시가는 가장 낮음',
      editQuote: '견적 고치기',
      noQuotes: '아직 견적이 없습니다. ＋ 견적 추가로 첫 견적을 넣으세요.',
      matrixHead: '항목',
      rowTotal: '같은 기준 합계',
      rowWorst: '조건이 생기면',
      rowRisk: '물어볼 항목 수',
      inWord: '포함',
      extraWord: '별도',
      unknownWord: '미정',
      missingWord: '없음',
      noPrice: '—',
      qMissingTag: '빠짐',
      qUnknownTag: '미정',
      qConditionTag: '조건',
      qPresetTag: '기본',
      qValidityTag: '기간',
      emptyQuestions: '견적을 넣으면 빠진 항목과 미정 금액에서 질문이 만들어집니다.',
      copyOk: '복사했습니다.',
      copyFail: '복사할 수 없습니다. 직접 선택해 주세요.',
      decidePick: '고른 업체',
      decideNone: '아직 고르지 않음',
      decideReason: '왜 이 업체인가요',
      decideDeposit: '계약금',
      decideBalance: '잔금 날짜',
      decideCancel: '취소·변경 규정',
      decidePlaceholder: '예: 같은 조건에서 6만 원 낮고, 재수술 비용이 계약서에 적혀 있어서',
      storageSaved: '이 브라우저에만 저장됩니다 · 마지막 저장',
      storageEmpty: '이 브라우저에만 저장됩니다.',
      csvName: 'baseline', jsonName: 'baseline-backup',
      confirmDelete: '이 비교를 지울까요? 되돌릴 수 없습니다.',
      confirmClear: '이 기기에 저장된 비교를 모두 지울까요? 되돌릴 수 없습니다.',
      restoreOk: '백업을 불러왔습니다.',
      restoreFail: '이 파일은 Baseline 백업이 아닙니다.',
      oneQuoteOnly: '견적 한 장만으로는 비교가 되지 않습니다. 두 장 이상 넣어 보세요.',
      addQuoteLimit: '견적은 6장까지 넣을 수 있습니다.',
      printTable: '같은 기준 비교표',
      printFoot: 'Baseline으로 만든 비교표입니다. 금액은 입력한 견적을 같은 기준으로 다시 계산한 값이며, 실제 계약 금액은 업체와 확인해야 합니다.',
      printQuestions: '계약 전에 물어볼 것',
      printDecision: '결정',
      printChosen: '고른 업체',
      printReason: '이유',
      printDeposit: '계약금',
      printBalance: '잔금',
      printCancel: '취소·변경',
      printNotChosen: '아직 고르지 않음',
      generated: '만든 날',
      itemStatusIn: '포함', itemStatusExtra: '별도', itemStatusNone: '없음',
      amount: '금액',
      vendorPlaceholder: '업체 이름',
      unnamed: '(이름 없음)',
      conditionLabel: '조건 (예: 재수술 시 50%)',
      conditionAmount: '금액',
      deleteCond: '조건 삭제',
      newItemPrompt: '비교할 항목 이름을 적어 주세요. 모든 견적에 같은 줄로 생깁니다.',
      addItem: '＋ 항목 추가',
      confirmDeleteQuote: '이 견적을 지울까요? 되돌릴 수 없습니다.'
    },
    en: {
      compareN: 'Quotes', quotesUnit: '',
      lowestStated: 'Lowest headline',
      lowestTotal: 'Lowest same-basis',
      gap: 'Headline vs reality',
      gapSub: 'The lowest headline is actually the dearer quote',
      noGap: 'Headline order and real order agree',
      spread: 'Gap to the dearest',
      sampleBasis: 'Calculated from the example data. Every vendor and amount is made up.',
      ownBasis: 'Your quotes',
      noneYet: 'Add a quote and the numbers appear here.',
      tabSample: 'Example',
      newTab: '+ New',
      market: 'Checklist',
      titleLabel: 'What are you choosing',
      marketMoving: 'Moving', marketClinic: 'Clinic', marketInterior: 'Interior', marketCustom: 'Custom',
      sampleNote: 'This is example data — the vendors and amounts are invented. Edit the amounts, or use + New to start your own.',
      quoteTotal: 'Same basis',
      stated: 'Headline',
      extras: 'Extra',
      vat: 'VAT',
      discount: 'Discount',
      conditional: 'Conditional',
      riskItems: 'Open items',
      badgeBest: 'Cheapest for real',
      badgeLooked: 'Cheapest headline',
      editQuote: 'Edit quote',
      noQuotes: 'No quotes yet. Use + Add a quote.',
      matrixHead: 'Line',
      rowTotal: 'Same-basis total',
      rowWorst: 'If conditions hit',
      rowRisk: 'Open items',
      inWord: 'included',
      extraWord: 'extra',
      unknownWord: 'no amount',
      missingWord: 'missing',
      noPrice: '—',
      qMissingTag: 'Gap',
      qUnknownTag: 'No price',
      qConditionTag: 'Terms',
      qPresetTag: 'Basic',
      qValidityTag: 'Validity',
      emptyQuestions: 'Questions appear here from the gaps and the blank amounts.',
      copyOk: 'Copied.',
      copyFail: 'Could not copy. Select the text instead.',
      decidePick: 'Chosen vendor',
      decideNone: 'Not chosen yet',
      decideReason: 'Why this one',
      decideDeposit: 'Deposit',
      decideBalance: 'Balance date',
      decideCancel: 'Cancellation terms',
      decidePlaceholder: 'e.g. 60,000 lower on the same conditions, and the revision cost is in writing',
      storageSaved: 'Stored in this browser only · last saved',
      storageEmpty: 'Stored in this browser only.',
      csvName: 'baseline', jsonName: 'baseline-backup',
      confirmDelete: 'Delete this comparison? This cannot be undone.',
      confirmClear: 'Erase every comparison stored on this device? This cannot be undone.',
      restoreOk: 'Backup restored.',
      restoreFail: 'That file is not a Baseline backup.',
      oneQuoteOnly: 'One quote cannot be compared. Add a second.',
      addQuoteLimit: 'Up to six quotes.',
      printTable: 'Same-basis comparison',
      printFoot: 'Made with Baseline. Amounts are your quotes recalculated on one basis; the real contract price is what the vendor confirms.',
      printQuestions: 'Ask before signing',
      printDecision: 'Decision',
      printChosen: 'Chosen vendor',
      printReason: 'Reason',
      printDeposit: 'Deposit',
      printBalance: 'Balance',
      printCancel: 'Cancellation',
      printNotChosen: 'Not chosen yet',
      generated: 'Made',
      itemStatusIn: 'Included', itemStatusExtra: 'Extra', itemStatusNone: 'Missing',
      amount: 'Amount',
      vendorPlaceholder: 'Vendor name',
      unnamed: '(no name)',
      conditionLabel: 'Condition (e.g. 50% on a revision)',
      conditionAmount: 'Amount',
      deleteCond: 'Delete condition',
      newItemPrompt: 'Name the line you want to compare. It is added to every quote.',
      addItem: '+ Add a line',
      confirmDeleteQuote: 'Delete this quote? This cannot be undone.'
    }
  };

  function t(key) {
    var d = STR[state.lang] || STR.ko;
    return d[key] !== undefined ? d[key] : (STR.ko[key] || key);
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function money(n) {
    var v = Math.round(C.num(n));
    if (state.lang === 'en') return '₩' + C.won(v);
    return C.won(v) + '원';
  }
  /* item labels follow the current language; custom items carry both */
  function itemLabel(it) {
    if (!it) return '';
    if (it.custom) return state.lang === 'ko' ? (it.ko || it.en) : (it.en || it.ko);
    var base = C.MARKETS[state.active.market];
    var preset = base && base.items.filter(function (x) { return x.key === it.key; })[0];
    if (preset) return state.lang === 'ko' ? preset.ko : preset.en;
    return state.lang === 'ko' ? (it.ko || it.en) : (it.en || it.ko);
  }

  /* ---------- storage ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && Array.isArray(data.projects) && data.projects.length) {
          state.projects = data.projects;
          var found = state.projects.filter(function (p) { return p.id === data.active; })[0];
          state.active = found || state.projects[0];
          state.savedAt = data.savedAt || '';
          return;
        }
      }
    } catch (e) { /* corrupted store: fall through to samples */ }
    seed();
  }

  function seed() {
    state.projects = [SAMPLES.moving(), SAMPLES.clinic()];
    state.active = state.projects[0];
    save();
  }

  function save() {
    try {
      state.savedAt = new Date().toISOString();
      localStorage.setItem(DB_KEY, JSON.stringify({
        v: 1,
        active: state.active ? state.active.id : '',
        savedAt: state.savedAt,
        projects: state.projects
      }));
    } catch (e) { /* storage full or blocked: the app still works in memory */ }
  }

  /* ---------- language / theme ---------- */
  function applyLang(l, rerender) {
    state.lang = l === 'en' ? 'en' : 'ko';
    document.documentElement.lang = state.lang;
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (e) {}
    var nodes = document.querySelectorAll('[data-ko]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var val = el.getAttribute('data-' + state.lang);
      if (val !== null) el.textContent = val;
    }
    var phs = document.querySelectorAll('[data-ko-placeholder]');
    for (var j = 0; j < phs.length; j++) {
      var p = phs[j];
      var pv = p.getAttribute('data-' + state.lang + '-placeholder');
      if (pv !== null) p.setAttribute('placeholder', pv);
    }
    document.getElementById('lang').textContent = state.lang === 'ko' ? 'EN' : '한국어';
    if (rerender !== false) renderAll();
  }

  function applyTheme(mode) {
    if (mode) {
      document.documentElement.setAttribute('data-theme', mode);
      try { localStorage.setItem(THEME_KEY, mode); } catch (e) {}
    }
  }

  /* ---------- render: hero numbers ---------- */
  function renderStats() {
    var box = document.getElementById('stats');
    var note = document.getElementById('statNote');
    var p = state.active;
    if (!p) { box.innerHTML = ''; note.textContent = ''; return; }
    var s = C.summary(p);
    var has = s.priced > 0;

    var tiles = [];
    tiles.push({
      label: t('compareN'),
      value: String(p.quotes.length),
      sub: has ? marketName(p) : t('noneYet'),
      cls: ''
    });
    if (has) {
      tiles.push({
        label: t('lowestStated'),
        value: money(s.byStated.calc.stated),
        sub: s.byStated.vendor || t('unnamed'),
        cls: ''
      });
      tiles.push({
        label: t('lowestTotal'),
        value: money(s.byTotal.calc.total),
        sub: s.byTotal.vendor || t('unnamed'),
        cls: 'is-accent'
      });
      if (s.flip) {
        var vName = s.flip.lookedCheap.vendor || t('unnamed');
        tiles.push({
          label: t('gap'),
          value: '+' + money(s.flip.gap),
          sub: (state.lang === 'ko' ? '「' + vName + '」 · ' : '"' + vName + '" · ') + t('gapSub'),
          cls: 'is-warn'
        });
      } else {
        tiles.push({
          label: t('spread'),
          value: money(s.spread),
          sub: t('noGap'),
          cls: ''
        });
      }
    } else {
      tiles.push({ label: t('lowestStated'), value: '—', sub: t('noneYet'), cls: '' });
      tiles.push({ label: t('lowestTotal'), value: '—', sub: t('noneYet'), cls: 'is-accent' });
      tiles.push({ label: t('gap'), value: '—', sub: t('noneYet'), cls: '' });
    }

    box.innerHTML = tiles.map(function (x) {
      return '<div class="stat ' + x.cls + '">' +
        '<div class="stat-label">' + esc(x.label) + '</div>' +
        '<div class="stat-value">' + esc(x.value) + '</div>' +
        '<div class="stat-sub">' + esc(x.sub) + '</div>' +
        '</div>';
    }).join('');

    note.textContent = p.sample ? t('sampleBasis') : (state.lang === 'ko' ? t('ownBasis') + ' · ' + (p.title || '') : t('ownBasis'));
  }

  /* ---------- render: tabs, project bar ---------- */
  function marketName(p) {
    if (C.MARKETS[p.market]) return state.lang === 'ko' ? C.MARKETS[p.market].ko : C.MARKETS[p.market].en;
    return t('marketCustom');
  }

  function renderTabs() {
    var box = document.getElementById('projectTabs');
    box.innerHTML = state.projects.map(function (p) {
      var label = p.title || marketName(p);
      var text = p.sample ? t('tabSample') + ' · ' + marketName(p) : label;
      return '<button class="tab" role="tab" type="button" data-id="' + esc(p.id) + '" aria-selected="' + (p === state.active) + '" title="' + esc(label) + '">' +
        esc(text) + '</button>';
    }).join('');
  }

  function renderProjectBar() {
    var p = state.active;
    document.getElementById('projectTitle').value = p.title || '';
    var box = document.getElementById('marketChips');
    var keys = Object.keys(C.MARKETS).concat(['custom']);
    box.innerHTML = keys.map(function (k) {
      var label = k === 'custom' ? t('marketCustom') : (state.lang === 'ko' ? C.MARKETS[k].ko : C.MARKETS[k].en);
      return '<button class="chip" type="button" data-market="' + k + '" aria-pressed="' + (p.market === k) + '">' + esc(label) + '</button>';
    }).join('');
    var note = document.getElementById('sampleNote');
    if (p.sample) {
      note.hidden = false;
      note.textContent = t('sampleNote');
    } else {
      note.hidden = true;
      note.textContent = '';
    }
    document.getElementById('deleteProject').disabled = state.projects.length < 2;
  }

  /* ---------- render: quote cards ---------- */
  function renderQuotes() {
    var p = state.active;
    var box = document.getElementById('quotes');
    var s = C.summary(p);
    if (!p.quotes.length) {
      box.innerHTML = '<div class="empty">' + esc(t('noQuotes')) + '</div>';
      return;
    }
    box.innerHTML = p.quotes.map(function (q) {
      var calc = C.computeQuote(p, q);
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0] || { riskCount: 0, missing: [], unknown: [] };
      var isBest = s.byTotal && s.byTotal.quoteId === q.id && s.priced > 1;
      var isLooked = !!s.flip && s.flip.lookedCheap.quoteId === q.id && s.byTotal.quoteId !== q.id;
      var lines = [];
      lines.push('<span class="pill">' + esc(t('stated')) + ' ' + money(calc.stated) + '</span>');
      if (calc.extrasSum) lines.push('<span class="pill pill-extra">' + esc(t('extras')) + ' +' + money(calc.extrasSum) + '</span>');
      if (calc.vat) lines.push('<span class="pill pill-extra">' + esc(t('vat')) + ' +' + money(calc.vat) + '</span>');
      if (calc.discount) lines.push('<span class="pill pill-ok">' + esc(t('discount')) + ' −' + money(calc.discount) + '</span>');
      if (calc.conditional) lines.push('<span class="pill pill-risk">' + esc(t('conditional')) + ' +' + money(calc.conditional) + '</span>');
      if (calc.conditionalUnknown) lines.push('<span class="pill pill-risk">' + esc(t('conditional')) + ' · ' + esc(t('unknownWord')) + '</span>');
      if (per.riskCount) lines.push('<span class="pill pill-risk">' + esc(t('riskItems')) + ' ' + per.riskCount + '</span>');

      var badge = '';
      if (isBest) badge = '<span class="badge badge-best">' + esc(t('badgeBest')) + '</span>';
      else if (isLooked) badge = '<span class="badge badge-looked">' + esc(t('badgeLooked')) + '</span>';

      var cls = 'qcard' + (isBest ? ' is-best' : '') + (isLooked ? ' is-looked' : '');

      return '<article class="' + cls + '">' +
        '<div class="qcard-head">' +
          '<div>' +
            '<div class="qcard-vendor">' + esc(q.vendor || t('unnamed')) + '</div>' +
            '<div class="qcard-date">' + esc(q.date || '') + '</div>' +
          '</div>' +
          '<div style="margin-left:auto;display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end">' + badge +
            '<button class="qcard-edit" type="button" data-edit="' + esc(q.id) + '" aria-label="' + esc(t('editQuote')) + '" title="' + esc(t('editQuote')) + '">' +
              '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="qcard-total">' + money(calc.total) + ' <small>' + esc(t('quoteTotal')) + '</small></div>' +
        '<div class="qcard-lines">' + lines.join('') + '</div>' +
        (q.memo ? '<div class="qcard-basis">' + esc(q.memo) + '</div>' : '') +
        '</article>';
    }).join('');
  }

  /* ---------- render: matrix ---------- */
  function renderMatrix() {
    var p = state.active;
    var wrap = document.getElementById('matrixWrap');
    var s = C.summary(p);
    if (!p.quotes.length) {
      wrap.innerHTML = '<div class="empty">' + esc(t('noQuotes')) + '</div>';
      return;
    }

    var rows = s.rows;

    var head = '<tr><th scope="col">' + esc(t('matrixHead')) + '</th>' +
      p.quotes.map(function (q) { return '<th scope="col">' + esc(q.vendor || t('unnamed')) + '</th>'; }).join('') + '</tr>';

    var body = rows.map(function (r) {
      var tds = r.cells.map(function (c) {
        if (c.status === 'in') {
          return '<td class="cell-in">' + (c.amount !== null ? money(c.amount) : esc(t('inWord'))) + '</td>';
        }
        if (c.status === 'extra') {
          if (c.amount === null) return '<td class="cell-unknown">' + esc(t('extraWord')) + ' · ' + esc(t('unknownWord')) + '</td>';
          return '<td class="cell-extra">+' + money(c.amount) + '</td>';
        }
        if (c.missing) return '<td class="cell-missing"><span>' + esc(t('missingWord')) + '</span></td>';
        return '<td class="cell-none">' + esc(t('noPrice')) + '</td>';
      }).join('');
      return '<tr><th scope="row" style="font-weight:500">' + esc(itemLabel(r.item)) + '</th>' + tds + '</tr>';
    }).join('');

    var totalCells = p.quotes.map(function (q) {
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return '<td>' + money(per ? per.calc.total : 0) + '</td>';
    }).join('');

    var worstCells = p.quotes.map(function (q) {
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return '<td>' + money(per ? per.calc.worst : 0) + '</td>';
    }).join('');

    var riskCells = p.quotes.map(function (q) {
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return '<td>' + (per ? per.riskCount : 0) + '</td>';
    }).join('');

    wrap.innerHTML = '<table class="matrix"><thead>' + head + '</thead><tbody>' + body +
      '<tr class="is-total"><th scope="row">' + esc(t('rowTotal')) + '</th>' + totalCells + '</tr>' +
      '<tr class="is-worst"><th scope="row" style="font-weight:400">' + esc(t('rowWorst')) + '</th>' + worstCells + '</tr>' +
      '<tr class="is-worst"><th scope="row" style="font-weight:400">' + esc(t('rowRisk')) + '</th>' + riskCells + '</tr>' +
      '</tbody></table>';

    updateScrollHint();
  }

  function updateScrollHint() {
    var wrap = document.getElementById('matrixWrap');
    var hint = document.getElementById('scrollHint');
    if (!wrap || !hint) return;
    hint.classList.toggle('is-on', wrap.scrollWidth > wrap.clientWidth + 2);
  }

  /* ---------- render: questions ---------- */
  var currentQuestions = [];

  function qid(q) { return q.type + '|' + (q.vendor || '') + '|' + (q.key || ''); }

  function renderQuestions() {
    var p = state.active;
    var list = document.getElementById('qlist');
    currentQuestions = C.questions(p);
    if (!currentQuestions.length || !p.quotes.length) {
      list.innerHTML = '<li class="empty">' + esc(t('emptyQuestions')) + '</li>';
      return;
    }
    if (!p.asked) p.asked = {};
    list.innerHTML = currentQuestions.map(function (q, i) {
      var id = qid(q);
      var done = !!p.asked[id];
      var tag = q.type === 'missing' ? t('qMissingTag') : q.type === 'unknown' ? t('qUnknownTag') :
        q.type === 'condition' ? t('qConditionTag') : q.type === 'validity' ? t('qValidityTag') : t('qPresetTag');
      var tagCls = (q.type === 'missing' || q.type === 'unknown') ? ' qtag-warn' : '';
      return '<li class="qitem' + (done ? ' done' : '') + '">' +
        '<input type="checkbox" id="q' + i + '" data-qid="' + esc(id) + '"' + (done ? ' checked' : '') + '>' +
        '<label for="q' + i + '"><span class="qtag' + tagCls + '">' + esc(tag) + '</span>' + esc(q.text[state.lang] || q.text.ko) + '</label>' +
        '</li>';
    }).join('');
  }

  /* ---------- render: decision ---------- */
  function renderDecision() {
    var p = state.active;
    var box = document.getElementById('decide');
    if (!p.decision) p.decision = { quoteId: '', reason: '', deposit: '', balanceDate: '', cancel: '' };
    var d = p.decision;
    var picks = p.quotes.map(function (q) {
      var calc = C.computeQuote(p, q);
      return '<label class="pick"><input type="radio" name="chosen" value="' + esc(q.id) + '"' + (d.quoteId === q.id ? ' checked' : '') + '>' +
        esc(q.vendor || t('unnamed')) + ' · ' + money(calc.total) + '</label>';
    }).join('');

    box.innerHTML =
      '<div>' +
        '<div class="field" style="margin-bottom:6px"><span>' + esc(t('decidePick')) + '</span>' +
        '<div class="decide-pick">' + (picks || '<span class="hint">' + esc(t('decideNone')) + '</span>') +
        (d.quoteId ? '' : '') + '</div></div>' +
      '</div>' +
      '<label class="field"><span>' + esc(t('decideReason')) + '</span>' +
        '<textarea id="decReason" maxlength="400" placeholder="' + esc(t('decidePlaceholder')) + '">' + esc(d.reason || '') + '</textarea></label>' +
      '<div class="grid2">' +
        '<label class="field"><span>' + esc(t('decideDeposit')) + '</span><input id="decDeposit" type="text" inputmode="numeric" value="' + esc(d.deposit || '') + '"></label>' +
        '<label class="field"><span>' + esc(t('decideBalance')) + '</span><input id="decBalance" type="date" value="' + esc(d.balanceDate || '') + '"></label>' +
      '</div>' +
      '<label class="field"><span>' + esc(t('decideCancel')) + '</span><input id="decCancel" type="text" maxlength="160" value="' + esc(d.cancel || '') + '"></label>';
  }

  function renderStorage() {
    var el = document.getElementById('storageNote');
    if (!state.savedAt) { el.textContent = t('storageEmpty'); return; }
    var d = new Date(state.savedAt);
    var stamp = state.lang === 'ko'
      ? d.toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    el.textContent = t('storageSaved') + ' ' + stamp;
  }

  function renderAll() {
    if (!state.active) return;
    renderStats();
    renderTabs();
    renderProjectBar();
    renderQuotes();
    renderMatrix();
    renderQuestions();
    renderDecision();
    renderStorage();
  }

  /* ---------- quote dialog ---------- */
  var dialog = document.getElementById('quoteDialog');
  var draft = null;

  function openQuote(id) {
    var p = state.active;
    var q = id ? p.quotes.filter(function (x) { return x.id === id; })[0] : null;
    if (!q) {
      q = C.emptyQuote('');
      q.isNew = true;
    }
    state.editing = q;
    draft = JSON.parse(JSON.stringify(q));

    document.getElementById('quoteDialogTitle').textContent = t('editQuote');
    document.getElementById('qVendor').value = draft.vendor || '';
    document.getElementById('qDate').value = draft.date || '';
    document.getElementById('qStated').value = draft.stated === '' ? '' : String(draft.stated);
    document.getElementById('qValidity').value = draft.validity || '';
    document.getElementById('qVat').checked = draft.vatIncluded !== false;
    document.getElementById('qDiscount').value = draft.discount === '' ? '' : String(draft.discount);
    document.getElementById('qDiscountNote').value = draft.discountNote || '';
    document.getElementById('qDiscountOn').checked = !!draft.discountOn;
    document.getElementById('qDeposit').value = draft.deposit === '' ? '' : String(draft.deposit);
    document.getElementById('qMemo').value = draft.memo || '';
    document.getElementById('deleteQuote').hidden = !!q.isNew;

    renderItemRows();
    renderConditionRows();
    dialog.showModal();
    document.getElementById('qVendor').focus();
  }

  function renderItemRows() {
    var p = state.active;
    var box = document.getElementById('qItems');
    box.innerHTML = p.items.map(function (it) {
      var c = C.cell(draft, it.key);
      var opts = [
        { v: 'in', label: t('itemStatusIn') },
        { v: 'extra', label: t('itemStatusExtra') },
        { v: 'none', label: t('itemStatusNone') }
      ].map(function (o) {
        return '<option value="' + o.v + '"' + (c.status === o.v ? ' selected' : '') + '>' + esc(o.label) + '</option>';
      }).join('');
      var disabled = c.status === 'none' ? ' disabled' : '';
      return '<div class="item-row" data-key="' + esc(it.key) + '">' +
        '<div class="item-name">' + esc(itemLabel(it)) + '</div>' +
        '<select aria-label="' + esc(itemLabel(it)) + '">' + opts + '</select>' +
        '<input type="text" inputmode="numeric" aria-label="' + esc(t('amount')) + ' ' + esc(itemLabel(it)) + '" placeholder="' + esc(t('amount')) + '" value="' + (c.amount === null || c.amount === undefined ? '' : esc(String(c.amount))) + '"' + disabled + '>' +
        '</div>';
    }).join('');
  }

  function renderConditionRows() {
    var box = document.getElementById('qConditions');
    var conds = draft.conditions || [];
    if (!conds.length) {
      box.innerHTML = '<p class="hint">—</p>';
      return;
    }
    box.innerHTML = conds.map(function (c, i) {
      return '<div class="cond-row" data-i="' + i + '">' +
        '<input type="text" maxlength="60" aria-label="' + esc(t('conditionLabel')) + '" placeholder="' + esc(t('conditionLabel')) + '" value="' + esc(c.label || '') + '">' +
        '<input type="text" inputmode="numeric" aria-label="' + esc(t('conditionAmount')) + '" placeholder="' + esc(t('conditionAmount')) + '" value="' + (c.amount === null || c.amount === undefined || c.amount === '' ? '' : esc(String(c.amount))) + '">' +
        '<button class="cond-del" type="button" data-del="' + i + '" aria-label="' + esc(t('deleteCond')) + '">' +
        '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
        '</div>';
    }).join('');
  }

  function collectDraft() {
    draft.vendor = document.getElementById('qVendor').value.trim();
    draft.date = document.getElementById('qDate').value;
    draft.stated = C.num(document.getElementById('qStated').value);
    draft.validity = document.getElementById('qValidity').value.trim();
    draft.vatIncluded = document.getElementById('qVat').checked;
    draft.discount = C.num(document.getElementById('qDiscount').value);
    draft.discountNote = document.getElementById('qDiscountNote').value.trim();
    draft.discountOn = document.getElementById('qDiscountOn').checked;
    draft.deposit = C.num(document.getElementById('qDeposit').value);
    draft.memo = document.getElementById('qMemo').value.trim();

    var rows = document.querySelectorAll('#qItems .item-row');
    var items = {};
    for (var i = 0; i < rows.length; i++) {
      var key = rows[i].getAttribute('data-key');
      var status = rows[i].querySelector('select').value;
      var raw = rows[i].querySelector('input').value;
      items[key] = {
        status: status,
        amount: raw === '' ? null : C.num(raw)
      };
    }
    draft.items = items;

    var crows = document.querySelectorAll('#qConditions .cond-row');
    var conds = [];
    for (var j = 0; j < crows.length; j++) {
      var label = crows[j].querySelectorAll('input')[0].value.trim();
      var amt = crows[j].querySelectorAll('input')[1].value;
      if (!label && amt === '') continue;
      conds.push({ label: label, amount: amt === '' ? null : C.num(amt) });
    }
    draft.conditions = conds;
    return draft;
  }

  function saveDraft() {
    var p = state.active;
    var data = collectDraft();
    var q = state.editing;
    if (q.isNew) {
      delete data.isNew;
      data.id = C.uid('v');
      p.quotes.push(data);
    } else {
      var idx = p.quotes.map(function (x) { return x.id; }).indexOf(q.id);
      data.id = q.id;
      if (idx >= 0) p.quotes[idx] = data;
    }
    save();
    renderAll();
    dialog.close();
  }

  /* ---------- exports ---------- */
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function stamp() {
    var d = new Date();
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function csvText() {
    var p = state.active;
    var body = C.csv(p);
    return '\ufeff' + body;
  }

  function buildPrint() {
    var p = state.active;
    var s = C.summary(p);
    var rows = s.rows;
    var head = '<tr><th>' + esc(t('matrixHead')) + '</th>' + p.quotes.map(function (q) {
      return '<th>' + esc(q.vendor || t('unnamed')) + '</th>';
    }).join('') + '</tr>';

    var body = rows.map(function (r) {
      return '<tr><td>' + esc(itemLabel(r.item)) + '</td>' + r.cells.map(function (c) {
        if (c.status === 'in') return '<td>' + (c.amount !== null ? money(c.amount) : esc(t('inWord'))) + '</td>';
        if (c.status === 'extra') return '<td>' + (c.amount !== null ? esc(t('extraWord')) + ' +' + money(c.amount) : esc(t('extraWord')) + '·' + esc(t('unknownWord'))) + '</td>';
        if (c.missing) return '<td>' + esc(t('missingWord')) + '</td>';
        return '<td>' + esc(t('noPrice')) + '</td>';
      }).join('') + '</tr>';
    }).join('');

    var totals = '<tr><td><b>' + esc(t('rowTotal')) + '</b></td>' + p.quotes.map(function (q) {
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return '<td><b>' + money(per ? per.calc.total : 0) + '</b></td>';
    }).join('') + '</tr>' +
    '<tr><td>' + esc(t('rowWorst')) + '</td>' + p.quotes.map(function (q) {
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return '<td>' + money(per ? per.calc.worst : 0) + '</td>';
    }).join('') + '</tr>' +
    '<tr><td>' + esc(t('rowRisk')) + '</td>' + p.quotes.map(function (q) {
      var per = s.perQuote.filter(function (x) { return x.quoteId === q.id; })[0];
      return '<td>' + (per ? per.riskCount : 0) + '</td>';
    }).join('') + '</tr>';

    var qs = C.questions(p).map(function (q) {
      return '<li>' + esc(q.text[state.lang] || q.text.ko) + '</li>';
    }).join('');

    var d = p.decision || {};
    var chosen = p.quotes.filter(function (q) { return q.id === d.quoteId; })[0];

    var html = '<h1>' + esc(p.title || (C.MARKETS[p.market] ? (state.lang === 'ko' ? C.MARKETS[p.market].ko : C.MARKETS[p.market].en) : 'Baseline')) + '</h1>' +
      '<p class="p-meta">' + esc(t('generated')) + ' ' + stamp() + ' · Baseline</p>' +
      '<h2>' + esc(t('printTable')) + '</h2>' +
      '<table><thead>' + head + '</thead><tbody>' + body + totals + '</tbody></table>' +
      (qs ? '<h2>' + esc(t('printQuestions')) + '</h2><ol>' + qs + '</ol>' : '') +
      '<h2>' + esc(t('printDecision')) + '</h2><div class="p-box">' +
      esc(t('printChosen')) + ': ' + esc(chosen ? (chosen.vendor || t('unnamed')) : t('printNotChosen')) + '\n' +
      (d.reason ? esc(t('printReason')) + ': ' + esc(d.reason) + '\n' : '') +
      (d.deposit ? esc(t('printDeposit')) + ': ' + money(d.deposit) + '\n' : '') +
      (d.balanceDate ? esc(t('printBalance')) + ': ' + esc(d.balanceDate) + '\n' : '') +
      (d.cancel ? esc(t('printCancel')) + ': ' + esc(d.cancel) : '') +
      '</div>' +
      '<p class="p-foot">' + esc(t('printFoot')) + '</p>';

    document.getElementById('printSheet').innerHTML = html;
  }

  /* ---------- events ---------- */
  document.getElementById('lang').addEventListener('click', function () {
    applyLang(state.lang === 'ko' ? 'en' : 'ko', true);
  });

  document.getElementById('theme').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme');
    var isDark = cur ? cur === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(isDark ? 'light' : 'dark');
  });

  document.getElementById('projectTabs').addEventListener('click', function (e) {
    var btn = e.target.closest('button.tab');
    if (!btn) return;
    var id = btn.getAttribute('data-id');
    var p = state.projects.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    state.active = p;
    save();
    renderAll();
  });

  document.getElementById('projectTitle').addEventListener('input', function (e) {
    state.active.title = e.target.value.slice(0, 80);
    state.active.sample = false;
    save();
    renderTabs();
    renderStats();
    document.getElementById('sampleNote').hidden = true;
  });

  document.getElementById('marketChips').addEventListener('click', function (e) {
    var chip = e.target.closest('button.chip');
    if (!chip) return;
    var m = chip.getAttribute('data-market');
    if (state.active.market !== m) {
      C.setMarket(state.active, m);
      state.active.sample = false;
      save();
      renderAll();
    }
  });

  document.getElementById('newProject').addEventListener('click', function () {
    var cards = document.getElementById('marketCards');
    cards.innerHTML = Object.keys(C.MARKETS).concat(['custom']).map(function (k) {
      var label = k === 'custom' ? t('marketCustom') : (state.lang === 'ko' ? C.MARKETS[k].ko : C.MARKETS[k].en);
      var count = k === 'custom' ? '' : (state.lang === 'ko' ? C.MARKETS[k].items.length + '개 항목' : C.MARKETS[k].items.length + ' lines');
      return '<button class="market-card" type="button" data-market="' + k + '"><strong>' + esc(label) + '</strong><span>' + esc(count) + '</span></button>';
    }).join('');
    document.getElementById('newDialog').showModal();
  });

  document.getElementById('marketCards').addEventListener('click', function (e) {
    var card = e.target.closest('button.market-card');
    if (!card) return;
    var m = card.getAttribute('data-market');
    var p = C.newProject(m, '');
    p.sample = false;
    state.projects.push(p);
    state.active = p;
    save();
    document.getElementById('newDialog').close();
    renderAll();
    openQuote(null);
  });

  document.getElementById('closeNew').addEventListener('click', function () {
    document.getElementById('newDialog').close();
  });

  document.getElementById('deleteProject').addEventListener('click', function () {
    if (state.projects.length < 2) return;
    if (!confirm(t('confirmDelete'))) return;
    var idx = state.projects.indexOf(state.active);
    state.projects.splice(idx, 1);
    state.active = state.projects[Math.max(0, idx - 1)] || state.projects[0];
    save();
    renderAll();
  });

  document.getElementById('addQuote').addEventListener('click', function () {
    var p = state.active;
    if (p.quotes.length >= 6) { alert(t('addQuoteLimit')); return; }
    openQuote(null);
  });

  document.getElementById('quotes').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-edit]');
    if (!btn) return;
    openQuote(btn.getAttribute('data-edit'));
  });

  document.getElementById('closeQuote').addEventListener('click', function () { dialog.close(); });
  document.getElementById('cancelQuote').addEventListener('click', function () { dialog.close(); });

  document.getElementById('quoteForm').addEventListener('submit', function (e) {
    e.preventDefault();
    saveDraft();
  });

  document.getElementById('deleteQuote').addEventListener('click', function () {
    var p = state.active;
    var q = state.editing;
    if (!q || q.isNew) { dialog.close(); return; }
    if (!confirm(t('confirmDeleteQuote'))) return;
    p.quotes = p.quotes.filter(function (x) { return x.id !== q.id; });
    if (p.decision && p.decision.quoteId === q.id) p.decision.quoteId = '';
    save();
    renderAll();
    dialog.close();
  });

  document.getElementById('addItem').addEventListener('click', function () {
    collectDraft();
    var label = (prompt(t('newItemPrompt')) || '').trim().slice(0, 40);
    if (!label) return;
    var key = C.addItem(state.active, label);
    draft.items = draft.items || {};
    draft.items[key] = { status: 'extra', amount: null };
    save();
    renderItemRows();
  });

  document.getElementById('qItems').addEventListener('change', function (e) {
    var sel = e.target.closest('select');
    if (!sel) return;
    var row = sel.closest('.item-row');
    var input = row.querySelector('input');
    input.disabled = sel.value === 'none';
    if (sel.value === 'none') input.value = '';
  });

  document.getElementById('addCondition').addEventListener('click', function () {
    collectDraft();
    if (!draft.conditions) draft.conditions = [];
    draft.conditions.push({ label: '', amount: null });
    renderConditionRows();
  });

  document.getElementById('qConditions').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-del]');
    if (!btn) return;
    collectDraft();
    draft.conditions.splice(Number(btn.getAttribute('data-del')), 1);
    renderConditionRows();
  });

  document.getElementById('qlist').addEventListener('change', function (e) {
    var cb = e.target.closest('input[type="checkbox"]');
    if (!cb) return;
    var p = state.active;
    if (!p.asked) p.asked = {};
    var id = cb.getAttribute('data-qid');
    if (cb.checked) p.asked[id] = 1; else delete p.asked[id];
    cb.closest('.qitem').classList.toggle('done', cb.checked);
    save();
  });

  document.getElementById('copyQuestions').addEventListener('click', function () {
    var p = state.active;
    var text = C.questions(p).map(function (q, i) { return (i + 1) + '. ' + (q.text[state.lang] || q.text.ko); }).join('\n');
    var note = document.getElementById('copyNote');
    if (!text) { note.textContent = t('emptyQuestions'); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        note.textContent = t('copyOk');
        setTimeout(function () { note.textContent = ''; }, 2400);
      }, function () { note.textContent = t('copyFail'); });
    } else {
      note.textContent = t('copyFail');
    }
  });

  document.getElementById('decide').addEventListener('change', function (e) {
    var p = state.active;
    if (!p.decision) p.decision = { quoteId: '', reason: '', deposit: '', balanceDate: '', cancel: '' };
    if (e.target.name === 'chosen') p.decision.quoteId = e.target.value;
    save();
  });
  document.getElementById('decide').addEventListener('input', function (e) {
    var p = state.active;
    if (!p.decision) p.decision = { quoteId: '', reason: '', deposit: '', balanceDate: '', cancel: '' };
    var id = e.target.id;
    if (id === 'decReason') p.decision.reason = e.target.value;
    if (id === 'decDeposit') p.decision.deposit = e.target.value;
    if (id === 'decBalance') p.decision.balanceDate = e.target.value;
    if (id === 'decCancel') p.decision.cancel = e.target.value;
    save();
  });

  document.getElementById('printBtn').addEventListener('click', function () {
    buildPrint();
    setTimeout(function () { window.print(); }, 30);
  });

  document.getElementById('csvBtn').addEventListener('click', function () {
    var name = t('csvName') + '-' + stamp() + '.csv';
    download(name, csvText(), 'text/csv;charset=utf-8');
  });

  document.getElementById('backupBtn').addEventListener('click', function () {
    var data = { app: 'baseline', v: 1, exportedAt: new Date().toISOString(), projects: state.projects };
    download(t('jsonName') + '-' + stamp() + '.json', JSON.stringify(data, null, 2), 'application/json');
  });

  document.getElementById('restoreFile').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        var list = data && data.app === 'baseline' ? data.projects : (Array.isArray(data) ? data : null);
        if (!list || !list.length || !list.every(C.validate)) throw new Error('shape');
        state.projects = list;
        state.active = list[0];
        state.savedAt = new Date().toISOString();
        save();
        renderAll();
        alert(t('restoreOk'));
      } catch (err) {
        alert(t('restoreFail'));
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  document.getElementById('clearAll').addEventListener('click', function () {
    if (!confirm(t('confirmClear'))) return;
    var p = C.newProject('custom', '');
    p.sample = false;
    state.projects = [p];
    state.active = p;
    state.savedAt = '';
    try { localStorage.removeItem(DB_KEY); } catch (e) {}
    save();
    renderAll();
  });

  document.getElementById('loadMoving').addEventListener('click', function () {
    loadSample('moving');
  });
  document.getElementById('loadClinic').addEventListener('click', function () {
    loadSample('clinic');
  });

  function loadSample(kind) {
    var existing = state.projects.filter(function (p) { return p.id === 'sample-' + kind; })[0];
    if (!existing) {
      existing = SAMPLES[kind]();
      state.projects.unshift(existing);
    }
    state.active = existing;
    save();
    renderAll();
    document.getElementById('tool').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* dialog backdrop click */
  [dialog, document.getElementById('newDialog')].forEach(function (d) {
    d.addEventListener('click', function (e) {
      if (e.target === d) d.close();
    });
  });

  /* ---------- boot ---------- */
  try {
    var savedLang = localStorage.getItem(LANG_KEY);
    var savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme) applyTheme(savedTheme);
    load();
    applyLang(savedLang || 'ko', false);
    renderAll();
  } catch (e) {
    load();
    renderAll();
  }

  window.addEventListener('resize', updateScrollHint);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }
})();
