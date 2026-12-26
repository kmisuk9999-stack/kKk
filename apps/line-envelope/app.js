/* 한 줄 봉투 — 화면. 편지는 이 브라우저 localStorage에만 저장한다. */
(function () {
  'use strict';
  var EC = window.EnvelCore;
  var CFG = Object.assign({ payUrl: '', priceKRW: 4900, priceUSD: 4.99, adsenseClient: '', adSlot: '', supportEmail: '', version: '1.0.0' }, window.ENVEL_CONFIG || {});
  var KEY = 'envel.v1';
  var FONT = '"Pretendard Variable", "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", sans-serif';
  var state = null;
  var ui = { tab: 'today', archiveYm: '', cardWeekStart: '', search: '', searchResults: null, editingToday: false, draft: '' };

  /* ---------- 상태 ---------- */
  function today() { return EC.today(); }
  function isPro() { return EC.isPro(state); }
  function sampleMode() { return !!state.meta.sample; }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && typeof s === 'object') { state = EC.normalize(s); return; } }
    } catch (e) {}
    state = EC.blankState();
  }
  function save() {
    state.meta.updatedAt = today();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- 공용 UI ---------- */
  var toastTimer = null;
  function toast(msg, isErr) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast' + (isErr ? ' err' : ''); }, 2600);
  }
  function openModal(html) {
    document.getElementById('modal-root').innerHTML = html;
    document.body.style.overflow = 'hidden';
    setTimeout(function () {
      var first = document.querySelector('#modal-root input:not([type=file]), #modal-root textarea');
      if (first) { try { first.focus(); } catch (e) {} }
    }, 30);
  }
  function closeModal() { document.getElementById('modal-root').innerHTML = ''; document.body.style.overflow = ''; }
  function modalWrap(title, sub, body, foot) {
    return '<div class="modal-ov" data-act="modal-ov"><div class="modal" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><div><div class="modal-title">' + esc(title) + '</div>' + (sub ? '<div class="modal-sub">' + esc(sub) + '</div>' : '') + '</div>' +
      '<button class="modal-x" type="button" data-act="close-modal" aria-label="닫기">✕</button></div>' +
      '<div class="modal-body">' + body + '</div>' + (foot ? '<div class="modal-foot">' + foot + '</div>' : '') + '</div></div>';
  }
  var pendingConfirm = null;
  function confirmModal(title, desc, okLabel, onOk, danger) {
    pendingConfirm = onOk;
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" type="button" data-act="confirm-ok">' + esc(okLabel || '확인') + '</button>';
    openModal(modalWrap(title, desc || '', '<p style="font-size:13px;color:var(--ink-2)">' + esc(desc || '') + '</p>', foot));
  }

  /* ---------- 렌더 ---------- */
  function renderChrome() {
    var n = EC.streak(state.entries, today());
    var chip = document.getElementById('streak-chip');
    document.getElementById('streak-n').textContent = String(n);
    chip.className = 'streak-chip' + (n === 0 ? ' zero' : '');
    document.querySelectorAll('.tabs .tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === ui.tab); });
  }
  function render() {
    renderChrome();
    var v = document.getElementById('view');
    if (!state.meta.onboarded) { v.innerHTML = viewOnboarding(); return; }
    if (ui.tab === 'archive') v.innerHTML = viewArchive();
    else if (ui.tab === 'card') v.innerHTML = viewCard();
    else if (ui.tab === 'settings') v.innerHTML = viewSettings();
    else v.innerHTML = viewToday();
    if (ui.tab === 'card') { drawWeekCard(); }
    if (ui.tab === 'today' && !ui.editingToday) { var el = document.getElementById('line-input'); if (el) { updateCharCount(); } }
    if (ui.tab === 'today' && ui.editingToday) { var el2 = document.getElementById('line-input'); if (el2) { updateCharCount(); el2.focus(); try { el2.setSelectionRange(el2.value.length, el2.value.length); } catch (e) {} } }
    if (ui.tab === 'archive') mountAd();
  }
  function goTab(tab) { ui.tab = tab; render(); window.scrollTo(0, 0); }

  /* ---------- 온보딩 ---------- */
  function viewOnboarding() {
    return '<section class="onboard">' +
      '<div class="big-seal">봉</div>' +
      '<h1>한 줄 봉투</h1>' +
      '<p>오늘 있었던 일을 스무 글자 안에 한 줄로 적어<br/>봉투에 넣으세요. 봉투는 내일 아침에 열립니다.</p>' +
      '<ol>' +
      '<li><b>1</b><span><b>스무 글자.</b> 길게 쓰지 않아도 됩니다. 한 줄이면 오늘의 모양이 남습니다.</span></li>' +
      '<li><b>2</b><span><b>봉인하면 내일 아침.</b> 오늘 넣은 봉투는 다음 날 다시 펼쳐집니다.</span></li>' +
      '<li><b>3</b><span><b>일곱 줄은 엽서 한 장.</b> 한 주의 봉투를 모아 이미지로 저장하거나 보낼 수 있습니다.</span></li>' +
      '</ol>' +
      '<div class="btn-row"><button class="btn seal" type="button" data-act="start-write">첫 봉투 쓰기</button>' +
      '<button class="btn" type="button" data-act="load-sample">샘플 편지로 둘러보기</button></div>' +
      '<p class="foot-note">계정도 서버도 없습니다. 편지는 이 브라우저에만 저장됩니다.</p>' +
      '</section>';
  }

  /* ---------- 오늘 ---------- */
  function viewToday() {
    var t = today();
    var y = EC.addDays(t, -1);
    var yEntry = EC.getEntry(state.entries, y);
    var tEntry = EC.getEntry(state.entries, t);
    var ly = EC.lastYearToday(state.entries, t);
    var h = '';
    if (sampleMode()) h += '<div class="info-box" style="margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:8px"><span>샘플 편지 7통으로 둘러보는 중입니다.</span><button class="btn sm" type="button" data-act="clear-sample">샘플 지우기</button></div>';
    h += '<div class="date-line"><b>' + Number(t.slice(5, 7)) + '월 ' + Number(t.slice(8, 10)) + '일 ' + EC.weekdayFull(t) + '</b><small>' + (tEntry ? '오늘의 봉투를 넣었어요' : '스무 글자, 오늘의 한 줄') + '</small></div>';
    /* 어제의 봉투 */
    if (yEntry) {
      h += '<section class="letter-card arrived" id="yesterday-card"><div class="lc-head"><span class="lc-tag">어제의 봉투</span><span class="lc-date">' + EC.shortDate(y) + ' ' + EC.weekdayFull(y) + '</span></div>' +
        '<p class="lc-text">' + esc(yEntry.text) + '</p></section>';
    } else {
      h += '<section class="letter-card arrived empty-y" id="yesterday-card"><div class="lc-head"><span class="lc-tag">어제의 봉투</span><span class="lc-date">' + EC.shortDate(y) + '</span></div>' +
        '<p class="lc-text">어제는 봉투를 넣지 않았어요.</p></section>';
    }
    /* 오늘 */
    if (tEntry && !ui.editingToday) {
      h += '<section class="envelope" id="today-envelope"><span class="seal-stamp">봉</span>' +
        '<p class="env-text">' + esc(tEntry.text) + '</p>' +
        '<p class="env-note">오늘 봉인 · 내일 아침에 열려요</p>' +
        '<div class="env-acts"><button class="btn sm" type="button" data-act="edit-today">고치기</button><button class="btn sm danger" type="button" data-act="remove-today">봉투 빼기</button></div></section>';
    } else {
      var draft = ui.editingToday && tEntry ? tEntry.text : (ui.draft || '');
      h += '<p class="prompt-line">오늘의 질문 · <span>' + esc(EC.promptFor(t)) + '</span></p>' +
        '<div class="composer">' +
        '<textarea id="line-input" maxlength="20" rows="2" placeholder="스무 글자 안에 오늘을 남겨 보세요" aria-label="오늘의 한 줄">' + esc(draft) + '</textarea>' +
        '<div class="composer-foot"><span class="char-count" id="char-count">0 / 20</span>' +
        '<button class="btn seal" type="button" id="seal-btn" data-act="seal"' + (EC.count(draft) === 0 ? ' disabled' : '') + '>' + (ui.editingToday ? '다시 봉인' : '봉인하기') + '</button></div></div>';
    }
    /* 이번 주 */
    var dates = EC.weekDates(t);
    var hasN = dates.filter(function (d) { return EC.getEntry(state.entries, d); }).length;
    h += '<div class="section-title"><span>이번 주</span><span class="right">' + hasN + ' / 7통</span></div><div class="week-strip">';
    dates.forEach(function (d) {
      var e = EC.getEntry(state.entries, d);
      h += '<div class="wd' + (e ? ' has' : '') + (d === t ? ' today' : '') + '"><small>' + EC.weekday(d) + '</small><i>' + (e ? '봉' : (d > t ? '·' : '')) + '</i></div>';
    });
    h += '</div>';
    /* 1년 전 오늘 */
    if (ly) {
      h += '<div class="section-title"><span>1년 전 오늘</span><span class="right">' + EC.shortDate(ly.date) + '</span></div>' +
        '<section class="letter-card last-year"><div class="lc-head"><span class="lc-tag">작년의 봉투</span><span class="lc-date">' + ly.date.slice(0, 4) + '년</span></div>' +
        '<p class="lc-text">' + esc(ly.text) + '</p></section>';
    }
    h += '<p class="foot-note">편지는 이 브라우저에만 저장됩니다.<br/>기기를 바꿀 때는 설정에서 JSON 백업으로 옮기세요.</p>';
    return h;
  }
  function updateCharCount() {
    var el = document.getElementById('line-input'); if (!el) return;
    var cnt = EC.count(el.value);
    var c = document.getElementById('char-count');
    if (c) { c.textContent = cnt + ' / 20'; c.className = 'char-count' + (cnt >= 20 ? ' over' : cnt >= 18 ? ' near' : ''); }
    var b = document.getElementById('seal-btn');
    if (b) b.disabled = cnt === 0;
  }
  function sealToday() {
    var el = document.getElementById('line-input'); if (!el) return;
    var text = EC.clamp20(el.value);
    if (!text) { toast('한 글자라도 적어 주세요', true); return; }
    var t = today();
    state.entries[t] = { text: text, sealedAt: new Date().toISOString() };
    if (sampleMode() && state.meta.sample) { /* 사용자가 오늘 직접 넣은 봉투는 샘플이 아니다 */ }
    save(); ui.editingToday = false; ui.draft = '';
    render(); toast('봉인했어요. 내일 아침에 열려요');
  }

  /* ---------- 편지함 ---------- */
  function entryHtml(e) {
    var day = Number(e.date.slice(8, 10));
    var meta = e.sealed ? '오늘 봉인 · 내일 아침에 열려요' : e.locked ? '무료판은 최근 14일까지 보여요' : '열림';
    return '<div class="entry' + (e.locked ? ' locked' : '') + '"' + (e.locked ? ' data-act="locked-entry" role="button" tabindex="0"' : '') + '>' +
      '<div class="e-date"><b>' + day + '</b><small>' + e.weekday + '</small></div>' +
      '<div class="e-main"><p class="e-text">' + esc(e.text) + (e.sealed ? '<span class="seal-pill">오늘 봉인</span>' : '') + '</p>' +
      '<small class="e-meta">' + EC.shortDate(e.date) + ' · ' + meta + '</small></div>' +
      (e.locked ? '<span class="e-lock">Pro</span>' : '') + '</div>';
  }
  function viewArchive() {
    var t = today(), pro = isPro(), ym = ui.archiveYm;
    var st = EC.stats(state.entries, t);
    var h = '<div class="date-line"><b>편지함</b><small>최근 14일은 무료, 그 이전은 Pro</small></div>';
    h += '<div class="stats-grid">' +
      '<div class="stat"><b>' + st.total + '</b><small>전체 봉투</small></div>' +
      '<div class="stat"><b>' + st.thisMonth + '</b><small>이번 달</small></div>' +
      '<div class="stat"><b>' + st.streak + '</b><small>연속</small></div>' +
      '<div class="stat"><b>' + st.longest + '</b><small>최장 연속</small></div></div>';
    h += '<div class="search-row"><input id="search-q" type="text" value="' + esc(ui.search) + '" placeholder="' + (pro ? '한 줄 내용으로 찾기' : '검색은 Pro 기능입니다') + '" maxlength="20" aria-label="편지함 검색"/>' +
      '<button class="btn sm" type="button" data-act="search">검색</button>' + (ui.searchResults !== null ? '<button class="btn sm" type="button" data-act="search-clear">지우기</button>' : '') + '</div>';

    if (ui.searchResults !== null) {
      h += '<div class="section-title"><span>검색 결과</span><span class="right">' + ui.searchResults.length + '통</span></div>';
      h += ui.searchResults.length ? '<div class="entries">' + ui.searchResults.map(entryHtml).join('') + '</div>' : '<div class="empty">이 말이 들어간 봉투는 없어요.</div>';
    } else {
      h += '<div class="section-title"><span>달력</span><span class="right">' + EC.monthLabel(ym) + '</span></div>';
      h += '<section class="card" style="padding:14px 14px 12px"><div class="cal-head"><b>' + EC.monthLabel(ym) + '</b>' +
        '<div class="cal-nav"><button type="button" data-act="am-prev" aria-label="이전 달">‹</button><button type="button" data-act="am-next" aria-label="다음 달">›</button></div></div>' +
        '<div class="cal">' + ['월', '화', '수', '목', '금', '토', '일'].map(function (d) { return '<div class="h">' + d + '</div>'; }).join('');
      EC.monthGrid(state.entries, ym).forEach(function (c) {
        if (!c.date) { h += '<div class="c blank"></div>'; return; }
        var cls = 'c' + (c.has ? ' has' : '') + (c.date === t ? ' today' : '') + (c.has && EC.isArchiveLocked(c.date, t, pro) ? ' locked' : '');
        h += '<div class="' + cls + '">' + c.day + '</div>';
      });
      h += '</div></section>';
      var list = EC.archive(state.entries, t, pro).filter(function (e) { return EC.monthOf(e.date) === ym; });
      h += '<div class="section-title"><span>' + Number(ym.slice(5, 7)) + '월 봉투</span><span class="right">' + list.length + '통</span></div>';
      h += list.length ? '<div class="entries">' + list.map(entryHtml).join('') + '</div>' : '<div class="empty">이 달에는 봉투가 없어요.</div>';
    }
    h += '<div class="ad-slot" id="ad-slot" hidden></div>';
    return h;
  }
  function mountAd() {
    if (!CFG.adsenseClient || !CFG.adSlot) return;
    var slot = document.getElementById('ad-slot'); if (!slot) return;
    slot.hidden = false;
    slot.innerHTML = '<div class="ad-note">광고</div><ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(CFG.adsenseClient) + '" data-ad-slot="' + esc(CFG.adSlot) + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    var s = document.createElement('script'); s.async = true; s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CFG.adsenseClient); s.crossOrigin = 'anonymous';
    s.onload = function () { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {} };
    slot.appendChild(s);
  }

  /* ---------- 엽서 ---------- */
  function viewCard() {
    var t = today(), pro = isPro();
    var ws = ui.cardWeekStart || EC.weekStart(t);
    var dates = EC.weekDates(ws);
    var lines = dates.map(function (d) { var e = EC.getEntry(state.entries, d); return { date: d, text: e ? e.text : null }; });
    var filled = lines.filter(function (l) { return l.text; }).length;
    var curTheme = state.settings.theme || 'paper';
    var h = '<div class="date-line"><b>주간 엽서</b><small>일곱 줄을 엽서 한 장으로</small></div>';
    h += '<div class="week-nav"><button class="btn sm" type="button" data-act="week-prev">‹ 이전 주</button>' +
      '<b>' + EC.shortDate(dates[0]) + ' ~ ' + EC.shortDate(dates[6]) + '</b>' +
      '<button class="btn sm" type="button" data-act="week-next">다음 주 ›</button></div>';
    h += '<canvas id="card-canvas" class="card-canvas" width="1080" height="1350" aria-label="주간 엽서 미리보기"></canvas>';
    h += '<div class="section-title"><span>테마</span><span class="right">' + (pro ? '전체 6종' : '기본 1종 · Pro 5종') + '</span></div><div class="theme-row">';
    EC.THEMES.forEach(function (th) {
      h += '<button class="tchip' + (curTheme === th.id ? ' active' : '') + '" type="button" data-act="pick-theme" data-id="' + th.id + '">' +
        '<span class="dot" style="background:' + th.paper + ';border-color:' + th.line + '"></span>' + th.name +
        (th.pro && !pro ? '<span class="lock">Pro</span>' : '') + '</button>';
    });
    h += '</div>';
    h += '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn seal" type="button" data-act="save-week">이미지로 저장</button>' +
      '<button class="btn" type="button" data-act="share-week">공유</button>' +
      '<button class="btn amber" type="button" data-act="save-month">' + (pro ? '이번 달 묶음 저장' : '한 달 묶음 (Pro)') + '</button></div>';
    h += '<p class="foot-note">' + EC.shortDate(dates[0]) + '~' + EC.shortDate(dates[6]) + ' 봉투 ' + filled + '/7줄이 들어갑니다.<br/>봉투를 넣지 않은 날은 빈 칸으로 남습니다. 이미지는 이 기기에서만 만들어집니다.</p>';
    return h;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawSeal(ctx, cx, cy, r, color) {
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.round(r * 0.85) + 'px ' + FONT;
    ctx.fillText('봉', cx, cy + 1);
    ctx.textBaseline = 'alphabetic';
  }
  function dbl(d) { return Number(d.slice(5, 7)) + '.' + EC.pad(Number(d.slice(8, 10))); }

  /* mode: 'week' | 'month' */
  function drawCard(canvas, mode, opt) {
    var ctx = canvas.getContext('2d');
    var W = 1080, H;
    var th = opt.theme || EC.themeById('paper');
    var t = opt.today || today();
    if (mode === 'week') H = 1350;
    else {
      var list = EC.monthEntries(state.entries, opt.ym);
      H = Math.max(1350, 330 + list.length * 92 + 190);
    }
    canvas.width = W; canvas.height = H;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = th.paper; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = th.line; ctx.lineWidth = 3; roundRect(ctx, 34, 34, W - 68, H - 68, 28); ctx.stroke();

    if (mode === 'week') {
      var dates = opt.dates;
      ctx.textAlign = 'left'; ctx.fillStyle = th.sub; ctx.font = '700 24px ' + FONT;
      ctx.fillText('한 줄 엽서', 82, 104);
      ctx.textAlign = 'right'; ctx.fillStyle = th.accent; ctx.font = '700 24px ' + FONT;
      ctx.fillText(opt.yearMonthText || (dates[0].slice(0, 4) + '년 ' + Number(dates[0].slice(5, 7)) + '월'), W - 82, 104);
      ctx.textAlign = 'left'; ctx.fillStyle = th.ink; ctx.font = '800 54px ' + FONT;
      ctx.fillText('이번 주의 일곱 줄', 82, 186);
      ctx.fillStyle = th.sub; ctx.font = '600 26px ' + FONT;
      ctx.fillText(EC.shortDate(dates[0]) + ' ~ ' + EC.shortDate(dates[6]) + ' · ' + (opt.count || 0) + '줄', 82, 232);
      var y0 = 286, rowH = 130;
      for (var i = 0; i < 7; i++) {
        var d = dates[i], e = EC.getEntry(state.entries, d);
        var y = y0 + i * rowH;
        ctx.textAlign = 'left'; ctx.fillStyle = d === t ? th.accent : th.sub; ctx.font = '800 28px ' + FONT;
        ctx.fillText(EC.weekday(d), 82, y + 42);
        ctx.font = '600 21px ' + FONT; ctx.fillStyle = th.sub;
        ctx.fillText(dbl(d), 82, y + 74);
        if (e && e.text) {
          ctx.fillStyle = th.ink; ctx.font = '800 42px ' + FONT;
          ctx.fillText(e.text, 200, y + 64, 780);
        } else {
          ctx.fillStyle = th.sub; ctx.font = '600 28px ' + FONT;
          ctx.fillText('—', 200, y + 64);
        }
        if (i < 6) { ctx.strokeStyle = th.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(82, y + rowH - 12); ctx.lineTo(W - 82, y + rowH - 12); ctx.stroke(); }
      }
      /* footer */
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(82, H - 150); ctx.lineTo(W - 82, H - 150); ctx.stroke();
      ctx.textAlign = 'left'; ctx.fillStyle = th.sub; ctx.font = '600 22px ' + FONT;
      ctx.fillText('한 줄 봉투 · 매일 스무 글자', 82, H - 100);
      ctx.fillStyle = th.accent; ctx.font = '800 24px ' + FONT;
      ctx.fillText('연속 ' + EC.streak(state.entries, t) + '일', 82, H - 62);
      drawSeal(ctx, W - 122, H - 96, 34, th.accent);
    } else {
      var list2 = EC.monthEntries(state.entries, opt.ym);
      ctx.textAlign = 'left'; ctx.fillStyle = th.sub; ctx.font = '700 24px ' + FONT;
      ctx.fillText('한 달 봉투', 82, 104);
      ctx.textAlign = 'right'; ctx.fillStyle = th.accent; ctx.font = '700 24px ' + FONT;
      ctx.fillText(list2.length + '통', W - 82, 104);
      ctx.textAlign = 'left'; ctx.fillStyle = th.ink; ctx.font = '800 54px ' + FONT;
      ctx.fillText(EC.monthLabel(opt.ym), 82, 186);
      ctx.fillStyle = th.sub; ctx.font = '600 26px ' + FONT;
      ctx.fillText('스무 글자로 남긴 한 달', 82, 232);
      var yy = 310;
      if (!list2.length) { ctx.fillStyle = th.sub; ctx.font = '600 30px ' + FONT; ctx.fillText('이 달에는 봉투가 없습니다.', 82, yy + 20); }
      list2.forEach(function (e, i) {
        var isToday = e.date === t;
        ctx.fillStyle = isToday ? th.accent : th.sub; ctx.font = '800 24px ' + FONT; ctx.textAlign = 'left';
        ctx.fillText(Number(e.date.slice(5, 7)) + '.' + EC.pad(Number(e.date.slice(8, 10))), 82, yy + 40);
        ctx.fillStyle = th.ink; ctx.font = '800 36px ' + FONT;
        ctx.fillText(e.text, 200, yy + 41, 780);
        ctx.strokeStyle = th.line; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(82, yy + 70); ctx.lineTo(W - 82, yy + 70); ctx.stroke();
        yy += 92;
      });
      ctx.strokeStyle = th.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(82, H - 150); ctx.lineTo(W - 82, H - 150); ctx.stroke();
      ctx.textAlign = 'left'; ctx.fillStyle = th.sub; ctx.font = '600 22px ' + FONT;
      ctx.fillText('한 줄 봉투 · 매일 스무 글자', 82, H - 100);
      ctx.fillStyle = th.accent; ctx.font = '800 24px ' + FONT;
      ctx.fillText('이달 ' + list2.length + '통 · 연속 ' + EC.streak(state.entries, t) + '일', 82, H - 62);
      drawSeal(ctx, W - 122, H - 96, 34, th.accent);
    }
  }
  function drawWeekCard() {
    var canvas = document.getElementById('card-canvas'); if (!canvas) return;
    var ws = ui.cardWeekStart || EC.weekStart(today());
    var dates = EC.weekDates(ws);
    var count = dates.filter(function (d) { var e = EC.getEntry(state.entries, d); return e && e.text; }).length;
    drawCard(canvas, 'week', { theme: EC.themeById(state.settings.theme) || EC.THEMES[0], dates: dates, count: count, today: today() });
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 300);
  }
  function saveWeekImage() {
    drawWeekCard();
    var canvas = document.getElementById('card-canvas'); if (!canvas) return;
    var ws = ui.cardWeekStart || EC.weekStart(today());
    var fname = 'line-envelope-week-' + ws + '.png';
    canvas.toBlob(function (blob) { downloadBlob(blob, fname); toast('엽서 이미지를 내려받았어요'); }, 'image/png');
  }
  function shareWeekImage() {
    drawWeekCard();
    var canvas = document.getElementById('card-canvas'); if (!canvas) return;
    var ws = ui.cardWeekStart || EC.weekStart(today());
    var fname = 'line-envelope-week-' + ws + '.png';
    canvas.toBlob(function (blob) {
      try {
        var file = new File([blob], fname, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          navigator.share({ files: [file], title: '한 줄 엽서', text: '이번 주의 일곱 줄' }).then(function () { toast('공유 창을 열었어요'); }, function () {});
          return;
        }
      } catch (e) {}
      downloadBlob(blob, fname); toast('이 브라우저에서는 공유 대신 이미지로 저장했어요');
    }, 'image/png');
  }
  function saveMonthImage() {
    if (!isPro()) return showPaywall('한 달 묶음', '한 달 봉투를 한 장으로 묶는 기능은 Pro입니다.');
    var th = EC.themeById(state.settings.theme) || EC.THEMES[0];
    var off = document.getElementById('offscreen');
    var ym = EC.monthOf(today());
    drawCard(off, 'month', { theme: th, ym: ym, today: today() });
    off.toBlob(function (blob) { downloadBlob(blob, 'line-envelope-month-' + ym + '.png'); toast('한 달 묶음 이미지를 내려받았어요'); }, 'image/png');
  }

  /* ---------- 설정 ---------- */
  function viewSettings() {
    var pro = isPro();
    var lic = EC.verifyLicense(state.meta.license);
    var st = EC.stats(state.entries, today());
    var hasSample = Object.keys(state.entries).some(function (k) { return state.entries[k] && state.entries[k].s; });
    var h = '<div class="date-line"><b>설정</b><small>총 ' + st.total + '통 · 최장 연속 ' + st.longest + '일</small></div>';
    h += '<section class="card"><div class="section-title" style="margin:0 0 6px"><span>Pro 라이선스</span><span class="right">' + (pro ? '등록됨 · 평생 이용' : '무료판') + '</span></div>';
    if (pro) {
      h += '<div class="info-box"><b>' + esc(lic.key) + '</b><br/>이 브라우저에서 오프라인으로 검증된 키입니다.</div>' +
        '<div class="btn-row" style="margin-top:10px"><button class="btn sm" type="button" data-act="remove-license">라이선스 해제</button></div>';
    } else {
      h += '<div class="info-box"><b>무료판</b> 오늘·어제 봉투, 최근 14일 편지함, 기본 엽서(종이)까지.<br/><b>Pro 4,900원 한 번</b> 전체 편지함과 검색, 엽서 테마 5종, 한 달 묶음 이미지.</div>' +
        '<div class="btn-row" style="margin-top:10px"><button class="btn seal" type="button" data-act="open-paywall">Pro 켜기 · ' + HS_won(CFG.priceKRW) + '</button></div>' +
        '<div class="field" style="margin-top:12px"><label>라이선스 키</label><input id="lic-key" type="text" placeholder="ENVEL-XXXXXXXX-XXXXXXXXXXXXXXXX" autocomplete="off"/></div>' +
        '<div class="btn-row" style="margin-top:8px"><button class="btn sm primary" type="button" data-act="save-license">키 등록</button></div>' +
        '<div id="lic-err" class="field-err" style="margin-top:6px" hidden></div>';
    }
    h += '</section>';
    h += '<section class="card" style="margin-top:12px"><div class="section-title" style="margin:0 0 4px"><span>데이터</span><span class="right">이 브라우저에만</span></div>' +
      '<div class="srow"><div class="s-main"><b>JSON 백업 내려받기</b><small>편지 전체를 파일 하나로 보관합니다</small></div><button class="btn sm" type="button" data-act="export-json">내려받기</button></div>' +
      '<div class="srow"><div class="s-main"><b>JSON 복원</b><small>백업 파일로 편지를 되살립니다</small></div><label class="btn sm" style="margin:0">파일 선택<input id="import-file" type="file" accept="application/json,.json" hidden/></label></div>' +
      '<div class="srow"><div class="s-main"><b>샘플 편지 불러오기</b><small>어제부터 7일 전까지 샘플 7통</small></div><button class="btn sm" type="button" data-act="load-sample">불러오기</button></div>' +
      (hasSample ? '<div class="srow"><div class="s-main"><b>샘플 지우기</b><small>샘플로 넣은 봉투만 지웁니다</small></div><button class="btn sm" type="button" data-act="clear-sample">지우기</button></div>' : '') +
      '<div class="srow"><div class="s-main"><b>모든 편지 지우기</b><small>되돌릴 수 없습니다. 먼저 백업하세요</small></div><button class="btn sm danger" type="button" data-act="reset-all">지우기</button></div>' +
      '</section>';
    h += '<section class="card" style="margin-top:12px"><div class="info-box"><b>한 줄 봉투</b> v' + esc(CFG.version) + '<br/>편지는 이 브라우저(localStorage)에만 저장되고 외부로 전송하지 않습니다. 계정·쿠키·분석 도구가 없습니다.' +
      (CFG.adsenseClient ? '' : '<br/>지금은 광고가 표시되지 않습니다.') + '<br/><a href="./privacy.html" target="_blank" rel="noopener" style="color:var(--accent)">개인정보 처리 안내</a></div></section>';
    return h;
  }
  function HS_won(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '원'; }

  /* ---------- 결제·라이선스 ---------- */
  function showPaywall(title, reason) {
    var feats = ['전체 편지함 열람 (무료판은 최근 14일)', '편지함 검색', '엽서 테마 5종 추가 (밤하늘·초록·노을·우편엽서·흑백)', '한 달 봉투 묶음 이미지 저장'];
    var body = '<div class="pay-hero"><b>' + esc(title || '한 줄 봉투 Pro') + '</b><p>' + esc(reason || '한 번 결제로 이 브라우저에서 평생 사용합니다. 구독 없음.') + '</p>' +
      '<div class="pay-price"><strong>' + HS_won(CFG.priceKRW) + '</strong><span>평생 라이선스 · 해외 $' + CFG.priceUSD + '</span></div></div>' +
      '<ul class="pay-list">' + feats.map(function (f) { return '<li><span>' + f + '</span></li>'; }).join('') + '</ul>' +
      '<div class="info-box">결제 후 받은 라이선스 키를 아래에 입력하세요. 키는 인터넷 연결 없이 이 브라우저에서 검증됩니다.</div>' +
      '<div class="field"><label>라이선스 키</label><input id="pay-key" type="text" placeholder="ENVEL-XXXXXXXX-XXXXXXXXXXXXXXXX" autocomplete="off"/></div>' +
      '<div id="pay-err" class="field-err" hidden></div>';
    var foot = '<button class="btn" type="button" data-act="close-modal">나중에</button>' +
      (CFG.payUrl ? '<a class="btn amber" href="' + esc(CFG.payUrl) + '" target="_blank" rel="noopener">결제 페이지 열기</a>' : '<span style="margin-right:auto;font-size:12px;color:var(--ink-3)">결제 페이지 준비 중</span>') +
      '<button class="btn primary" type="button" data-act="save-license" data-from="paywall">키 등록</button>';
    openModal(modalWrap('한 줄 봉투 Pro', '한 번 결제 · 평생 라이선스', body, foot));
  }
  function activateLicense(raw, errSel) {
    var res = EC.verifyLicense(raw);
    var err = document.querySelector(errSel || '#lic-err');
    if (!res.ok) {
      if (err) { err.hidden = false; err.textContent = res.reason === 'format' ? '키 형식이 올바르지 않습니다. ENVEL-XXXXXXXX-XXXXXXXXXXXXXXXX 형식인지 확인하세요.' : res.reason === 'empty' ? '키를 입력하세요.' : '유효하지 않은 키입니다. 결제 메일에 적힌 키를 그대로 붙여 넣어 주세요.'; }
      return false;
    }
    state.meta.license = res.key; save(); closeModal(); render(); toast('Pro 라이선스가 열렸습니다');
    return true;
  }

  /* ---------- 백업·샘플 ---------- */
  function loadSample(force) {
    if (!force && Object.keys(state.entries).length > 0 && !sampleMode()) {
      return confirmModal('샘플 편지로 바꿀까요?', '지금 있는 봉투가 샘플 7통으로 바뀝니다. 먼저 JSON 백업을 받아 두세요.', '샘플 불러오기', function () {
        var lic = state.meta.license; state = window.EnvelSample.build(today(), lic); state.meta.onboarded = true; state.meta.sample = true; save(); render(); toast('샘플 편지 7통을 불러왔어요');
      });
    }
    var lic2 = state.meta.license;
    state = window.EnvelSample.build(today(), lic2);
    if (state.settings) state.settings.theme = 'paper';
    save(); render(); toast('샘플 편지 7통을 불러왔어요');
  }
  function clearSample() {
    Object.keys(state.entries).forEach(function (k) { if (state.entries[k] && state.entries[k].s) delete state.entries[k]; });
    state.meta.sample = false; save(); render(); toast('샘플 봉투를 지웠어요');
  }

  /* ---------- 이벤트 ---------- */
  function onAct(act, ds) {
    var t = today();
    if (act === 'close-modal') return closeModal();
    if (act === 'confirm-ok') { var fn = pendingConfirm; pendingConfirm = null; closeModal(); if (fn) fn(); return; }
    if (act === 'start-write') { state.meta.onboarded = true; save(); render(); var el = document.getElementById('line-input'); if (el) el.focus(); return; }
    if (act === 'load-sample') { closeModal(); return loadSample(false); }
    if (act === 'clear-sample') { clearSample(); return; }
    if (act === 'seal') return sealToday();
    if (act === 'edit-today') { ui.editingToday = true; render(); return; }
    if (act === 'remove-today') {
      if (!state.entries[t]) return;
      return confirmModal('오늘 봉투를 뺄까요?', '오늘 넣은 한 줄을 지웁니다.', '봉투 빼기', function () {
        delete state.entries[t]; save(); ui.editingToday = false; render(); toast('오늘 봉투를 뺐어요');
      }, true);
    }
    if (act === 'am-prev') { ui.archiveYm = EC.shiftMonth(ui.archiveYm, -1); render(); return; }
    if (act === 'am-next') { ui.archiveYm = EC.shiftMonth(ui.archiveYm, 1); render(); return; }
    if (act === 'search') {
      if (!isPro()) return showPaywall('편지함 검색', '편지함 검색은 Pro 기능입니다. 무료판은 최근 14일 편지함만 볼 수 있습니다.');
      ui.searchResults = EC.searchEntries(state.entries, ui.search, t, true);
      render(); return;
    }
    if (act === 'search-clear') { ui.search = ''; ui.searchResults = null; render(); return; }
    if (act === 'locked-entry') return showPaywall('전체 편지함', '무료판은 최근 14일 편지함만 볼 수 있습니다. Pro는 그 이전 봉투와 검색을 엽니다.');
    if (act === 'week-prev') { ui.cardWeekStart = EC.addDays(ui.cardWeekStart || EC.weekStart(t), -7); render(); return; }
    if (act === 'week-next') {
      var cur = EC.weekStart(t); var next = EC.addDays(ui.cardWeekStart || cur, 7);
      if (next > cur) return toast('이번 주까지만 볼 수 있어요');
      ui.cardWeekStart = next; render(); return;
    }
    if (act === 'pick-theme') {
      var th = EC.themeById(ds.id); if (!th) return;
      if (th.pro && !isPro()) return showPaywall('엽서 테마', '이 테마는 Pro에서 열립니다.');
      state.settings.theme = th.id; save(); render(); toast(th.name + ' 테마로 바꿨어요'); return;
    }
    if (act === 'save-week') return saveWeekImage();
    if (act === 'share-week') return shareWeekImage();
    if (act === 'save-month') return saveMonthImage();
    if (act === 'open-paywall') return showPaywall('한 줄 봉투 Pro', '한 번 결제로 이 브라우저에서 평생 사용합니다. 구독 없음.');
    if (act === 'save-license') {
      var from = ds.from === 'paywall';
      var raw = from ? (document.getElementById('pay-key') || {}).value : (document.getElementById('lic-key') || {}).value;
      return activateLicense(raw || '', from ? '#pay-err' : '#lic-err');
    }
    if (act === 'remove-license') {
      return confirmModal('라이선스를 해제할까요?', 'Pro 기능이 다시 잠깁니다. 봉투는 그대로 남습니다.', '해제', function () {
        state.meta.license = ''; save(); render(); toast('라이선스를 해제했어요');
      }, true);
    }
    if (act === 'export-json') {
      downloadBlob(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json;charset=utf-8' }), 'line-envelope-backup-' + t + '.json');
      toast('JSON 백업 파일을 내려받았어요'); return;
    }
    if (act === 'reset-all') {
      return confirmModal('모든 편지를 지울까요?', '봉투 ' + Object.keys(state.entries).length + '통이 삭제되고 되돌릴 수 없습니다. 먼저 JSON 백업을 받아 두세요.', '모두 지우기', function () {
        var lic = state.meta.license; var thm = state.settings.theme;
        state = EC.blankState(); state.meta.license = lic; state.meta.onboarded = true; state.settings.theme = thm;
        save(); ui.tab = 'today'; ui.editingToday = false; ui.draft = ''; render(); toast('모든 편지를 지웠어요');
      }, true);
    }
  }

  document.addEventListener('click', function (e) {
    var tabBtn = e.target.closest('.tabs .tab');
    if (tabBtn) { var tab = tabBtn.getAttribute('data-tab'); if (tab !== ui.tab) { ui.editingToday = false; goTab(tab); } return; }
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (act === 'modal-ov') { if (e.target === el) closeModal(); return; }
    if (el.disabled) return;
    onAct(act, el.dataset);
  });
  document.addEventListener('input', function (e) {
    var el = e.target;
    if (el.id === 'line-input') {
      if (EC.count(el.value) > 20) {
        var pos = el.selectionStart;
        el.value = EC.clamp20(el.value);
        try { el.setSelectionRange(Math.min(pos, el.value.length), Math.min(pos, el.value.length)); } catch (err) {}
      }
      ui.draft = el.value; updateCharCount();
    } else if (el.id === 'search-q') {
      ui.search = el.value;
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.target && e.target.id === 'line-input' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault(); sealToday();
    }
    if (e.key === 'Escape' && document.getElementById('modal-root').innerHTML) closeModal();
  });
  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'import-file') {
      var f = el.files && el.files[0]; if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          if (!data || typeof data !== 'object' || !data.entries || typeof data.entries !== 'object') throw new Error('bad');
          confirmModal('백업을 복원할까요?', '지금 편지함이 백업 파일 내용으로 바뀝니다.', '복원', function () {
            var lic = state.meta.license;
            state = EC.normalize(data); state.meta.onboarded = true; if (!state.meta.license && lic) state.meta.license = lic;
            save(); render(); toast('백업을 복원했어요');
          });
        } catch (err) { toast('한 줄 봉투 백업 파일이 아닙니다', true); }
        el.value = '';
      };
      reader.readAsText(f);
    }
  });

  /* ---------- 시작 ---------- */
  load();
  ui.archiveYm = EC.monthOf(today());
  ui.cardWeekStart = EC.weekStart(today());
  render();

  window.__envel = {
    EC: EC, getState: function () { return state; }, today: today, render: render, save: save, goTab: goTab,
    drawCard: drawCard, isPro: isPro
  };
})();
