/* 호실지기 — 화면 (라우터·렌더·모달·인쇄). 데이터는 이 브라우저 localStorage에만 저장한다. */
(function () {
  'use strict';
  var HS = window.HosilCore;
  var CFG = Object.assign({ payUrl: '', priceKRW: 39000, priceUSD: 29, supportEmail: '', version: '1.0.0' }, window.HOSIL_CONFIG || {});
  var KEY = 'hosil.v1';
  var ROUTES = ['home', 'units', 'rent', 'deadlines', 'settle', 'report', 'data'];
  var state = null;
  var ui = { route: 'home', month: '', year: '', bFilter: 'all', settleLease: '', settleDate: '', settleDeductions: [], settleAdj: 0, settleTouched: false, openUnitId: null, pendingUnit: null, deepLease: null };
  var lastDeepHash = null;
  var BASE_TITLE = '호실지기 | 1~10채 건물주 월세 수납·계약 만기·신고·퇴거 정산 로컬 장부';

  var IC = {
    home: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5L12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
    door: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="8" height="16" rx="1.6"/><rect x="13" y="7" width="8" height="13" rx="1.6"/><path d="M8 12h.01M18 15h.01M3 20h18"/></svg>',
    won: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 9.5L11 15l1-3 1 3 2.5-5.5M8.5 13h7"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M9 14.5h.01M12 14.5h.01M15 14.5h.01M9 17.5h.01M12 17.5h.01"/></svg>',
    out: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/></svg>',
    chart: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12.5 16V7M17 16v-8"/></svg>',
    data: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6"/><path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5.5c0 4.2-2.8 7.6-7 9.5-4.2-1.9-7-5.3-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
    print: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v6H7z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    key: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M14.5 8.5l2.5 2.5"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/></svg>',
    doc: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3.5h7l4.5 4.5v12.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-16a1 1 0 0 1 1-1z"/><path d="M13.5 3.5V8H18M9 12h6M9 16h6"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>'
  };

  /* ---------- 상태 ---------- */
  function today() { return HS.today(); }
  function isPro() { return HS.isPro(state); }
  function sampleMode() { return !!state.meta.sample; }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && typeof s === 'object') { state = HS.normalize(s); return; } }
    } catch (e) {}
    state = HS.blankState();
    state.meta.onboarded = false;
  }
  function save() {
    state.meta.updatedAt = today();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }
  function bById(id) { return state.buildings.filter(function (b) { return b.id === id; })[0] || null; }
  function uById(id) { return state.units.filter(function (u) { return u.id === id; })[0] || null; }
  function lById(id) { return state.leases.filter(function (l) { return l.id === id; })[0] || null; }
  function unitCtx(unitId) {
    var u = uById(unitId); var b = u ? bById(u.buildingId) : null;
    return { unit: u, building: b, name: (b ? b.name + ' ' : '') + (u ? u.label : '') };
  }
  function leaseUnit(l) { return unitCtx(l.unitId); }
  function activeLeasesForUnit(unitId) {
    var t = today();
    return state.leases.filter(function (l) { return l.unitId === unitId && (HS.leasePhase(l, t) === 'active' || HS.leasePhase(l, t) === 'upcoming'); });
  }

  /* ---------- 공용 UI ---------- */
  function esc(s) { return HS.esc(s); }
  var toastTimer = null;
  function toast(msg, isErr) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast' + (isErr ? ' err' : ''); }, 2800);
  }
  function openModal(html) {
    document.getElementById('modal-root').innerHTML = html;
    document.body.style.overflow = 'hidden';
    setTimeout(function () {
      var first = document.querySelector('#modal-root input:not([type=checkbox]):not([type=file]), #modal-root select, #modal-root textarea');
      if (first && !ui.noFocus) { try { first.focus(); } catch (e) {} }
      ui.noFocus = false;
    }, 30);
  }
  function closeModal() {
    document.getElementById('modal-root').innerHTML = '';
    document.body.style.overflow = '';
    ui.openUnitId = null;
  }
  function modalWrap(title, sub, body, foot, size) {
    return '<div class="modal-ov" data-act="modal-ov"><div class="modal ' + (size || '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><div><div class="modal-title">' + esc(title) + '</div>' + (sub ? '<div class="modal-sub">' + esc(sub) + '</div>' : '') + '</div>' +
      '<button class="modal-x" type="button" data-act="close-modal" aria-label="닫기">✕</button></div>' +
      '<div class="modal-body">' + body + '</div>' +
      (foot ? '<div class="modal-foot">' + foot + '</div>' : '') + '</div></div>';
  }
  function pill(kind, text) { return '<span class="pill ' + kind + '">' + esc(text) + '</span>'; }
  function payPill(st) {
    var cls = st.state === 'paid' ? 'paid' : st.state === 'partial' ? 'partial' : st.state === 'unpaid' ? 'unpaid' : st.state === 'upcoming' ? 'upcoming' : '';
    var label = HS.stateLabel(st.state);
    if (st.state === 'partial' && st.overdueDays > 0) label += ' · ' + st.overdueDays + '일 지남';
    else if (st.state === 'unpaid') label += ' · ' + st.overdueDays + '일 지남';
    return pill(cls, label);
  }
  function dlClass(days) { return days < 0 ? 'danger' : days <= 7 ? 'danger' : days <= 31 ? 'warn' : 'ok'; }

  /* ---------- 라우팅 · 딥링크 ----------
   * 화면 주소는 해시 라우트다: #/<route>?<param>=<value>
   *   #/units?unit=<id>  |  #/units?building=<id>
   *   #/rent?month=YYYY-MM&lease=<id>
   *   #/deadlines?lease=<id>
   *   #/settle?lease=<id>&date=YYYY-MM-DD
   *   #/report?year=YYYY
   */
  function parseHash() {
    var raw = location.hash || '#/home';
    var body = raw.replace(/^#\/?/, '');
    var qi = body.indexOf('?');
    var path = qi >= 0 ? body.slice(0, qi) : body;
    var query = qi >= 0 ? body.slice(qi + 1) : '';
    var r = path.split('/')[0] || 'home';
    if (ROUTES.indexOf(r) < 0) r = 'home';
    var params = {};
    query.split('&').forEach(function (pair) {
      if (!pair) return;
      var i = pair.indexOf('=');
      var k = i >= 0 ? pair.slice(0, i) : pair;
      var v = i >= 0 ? pair.slice(i + 1) : '';
      try { k = decodeURIComponent(k); v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) {}
      params[k] = v;
    });
    return { route: r, params: params, raw: raw };
  }
  function currentRoute() { return parseHash().route; }
  function go(route) { location.hash = '#/' + route; }

  function applyDeepLink(p) {
    if (!p) return;
    if (ui.route === 'rent') {
      if (/^\d{4}-\d{2}$/.test(p.month || '')) ui.month = p.month;
      if (p.lease) {
        if (lById(p.lease)) ui.deepLease = p.lease;
        else toast('이 링크의 계약을 이 브라우저 장부에서 찾지 못했어요.', true);
      }
    }
    if (ui.route === 'deadlines' && p.lease) {
      if (lById(p.lease)) ui.deepLease = p.lease;
      else toast('이 링크의 계약을 이 브라우저 장부에서 찾지 못했어요.', true);
    }
    if (ui.route === 'settle') {
      if (p.lease && lById(p.lease)) ui.settleLease = p.lease;
      if (/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) ui.settleDate = p.date;
    }
    if (ui.route === 'units') {
      if (p.building && bById(p.building)) ui.bFilter = p.building;
      if (p.unit) {
        if (uById(p.unit)) { ui.bFilter = 'all'; ui.pendingUnit = p.unit; }
        else toast('이 링크의 호실을 이 브라우저 장부에서 찾지 못했어요.', true);
      }
    }
    if (ui.route === 'report' && /^\d{4}$/.test(p.year || '')) ui.year = p.year;
  }

  function afterRenderDeep() {
    if (ui.pendingUnit) {
      var uid = ui.pendingUnit; ui.pendingUnit = null;
      if (uById(uid)) openUnitModal(uid);
    }
    if (ui.deepLease && (ui.route === 'rent' || ui.route === 'deadlines')) {
      var attr = ui.route === 'rent' ? 'data-rent-row' : 'data-lease';
      var nodes = document.querySelectorAll('[' + attr + ']');
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].getAttribute(attr) === ui.deepLease) {
          nodes[i].classList.add('deep-focus');
          if (nodes[i].scrollIntoView) nodes[i].scrollIntoView({ block: 'center' });
          break;
        }
      }
    }
  }

  function buildDeepLink() {
    var base = location.origin + location.pathname;
    var parts = [];
    function add(k, v) { if (v != null && v !== '') parts.push(k + '=' + encodeURIComponent(v)); }
    if (ui.route === 'units') {
      if (ui.openUnitId) add('unit', ui.openUnitId);
      else if (ui.bFilter && ui.bFilter !== 'all') add('building', ui.bFilter);
    }
    if (ui.route === 'rent') { add('month', ui.month); if (ui.deepLease) add('lease', ui.deepLease); }
    if (ui.route === 'deadlines' && ui.deepLease) add('lease', ui.deepLease);
    if (ui.route === 'settle') { add('lease', ui.settleLease); if (ui.settleDate) add('date', ui.settleDate); }
    if (ui.route === 'report') add('year', ui.year);
    return base + '#/' + ui.route + (parts.length ? '?' + parts.join('&') : '');
  }

  function shareCopy(url) {
    var done = function () { toast('이 화면 링크를 복사했어요. 카톡·문자에 붙여 넣으세요'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { fallbackCopyLink(url); done(); });
    } else { fallbackCopyLink(url); done(); }
  }
  function fallbackCopyLink(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta);
  }

  function shareUrl(url, title, text) {
    if (navigator.share) {
      navigator.share({ title: title, text: text, url: url }).then(function () {}).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        shareCopy(url);
      });
      return;
    }
    shareCopy(url);
  }

  function shareCurrent() {
    var names = { home: '홈', units: '호실·계약', rent: '월세 수납', deadlines: '만기·신고', settle: '퇴거 정산', report: '연간 리포트', data: '백업·설정' };
    shareUrl(buildDeepLink(), '호실지기 · ' + (names[ui.route] || '홈'), '호실지기 — ' + (names[ui.route] || '홈') + ' 화면 (건물주 월세·계약 로컬 장부)');
  }

  /* 프로토콜 핸들러(web+hosil://…)·공유 대상(?url=…)으로 들어온 링크를 해시 라우트로 바꾼다. */
  function incomingHash() {
    var sp;
    try { sp = new URLSearchParams(location.search); } catch (e) { return null; }
    var raw = sp.get('link') || sp.get('url') || '';
    if (!raw) {
      var text = sp.get('text') || '';
      var tm = text.match(/https?:\/\/[^\s]+/);
      if (tm) raw = tm[0];
    }
    if (!raw) return null;
    var s = raw.replace(/^web[\s+]+hosil:/i, 'web+hosil:');
    var proto = s.match(/^web\+hosil:\/*(.*)$/i);
    if (proto) {
      var rest = proto[1].replace(/^\/+/, '');
      return rest ? '#/' + rest : '#/home';
    }
    var hi = s.indexOf('#/');
    if (hi >= 0 && (/kmisuk9999-stack\.github\.io\/kKk\/apps\/hosil\//i.test(s) || hi === 0)) return s.slice(hi);
    return null;
  }

  function renderChrome() {
    var r = ui.route;
    document.querySelectorAll('.nav-item').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-route') === r); });
    document.querySelectorAll('.tabbar a[data-route]').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-route') === r); });
    document.querySelectorAll('.nav-item').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-route') === r); });
    document.getElementById('owner-name').textContent = (state.owner.name ? state.owner.name + '님의 장부' : '내 장부');
    var t = today();
    var ag = HS.agenda(state, t).length;
    var ms = HS.monthSummary(state, HS.monthOf(t), t);
    var dueCount = ms.unpaidCount + ms.partialCount;
    [['nav-deadlines', ag], ['nav-rent', dueCount], ['tab-deadlines', ag]].forEach(function (pair) {
      var el = document.getElementById(pair[0]);
      if (el) { el.textContent = pair[1] || ''; el.classList.toggle('zero', !pair[1]); }
    });
    var chip = document.getElementById('license-chip');
    if (isPro()) { chip.className = 'license-chip pro'; chip.innerHTML = IC.key + ' Pro 라이선스'; }
    else { chip.className = 'license-chip'; chip.innerHTML = IC.key + ' 무료판 · Pro로 바꾸기'; }
    var titles = { home: ['홈', '이번 달 수납과 챙길 일'], units: ['호실·계약', '건물·호실·임대차 계약'], rent: ['월세 수납', '달마다 청구와 입금'], deadlines: ['만기·신고', '갱신 통지 기간과 임대차 신고'], settle: ['퇴거 정산', '보증금 반환금 계산'], report: ['리포트', '연간 임대 현황과 지출'], data: ['백업·설정', '내 데이터와 라이선스'] };
    var ti = titles[r] || titles.home;
    document.getElementById('page-title').textContent = ti[0];
    document.getElementById('page-sub').textContent = ti[1];
    document.title = r === 'home' ? BASE_TITLE : (ti[0] + ' · 호실지기 — 건물주 월세·계약 로컬 장부');
  }

  function render() {
    var parsed = parseHash();
    ui.route = parsed.route;
    if (!state.meta.onboarded) { renderOnboarding(); return; }
    if (!ui.month) ui.month = HS.monthOf(today());
    if (!ui.year) ui.year = today().slice(0, 4);
    if (parsed.raw !== lastDeepHash) {
      lastDeepHash = parsed.raw;
      ui.deepLease = null;
      ui.pendingUnit = null;
      applyDeepLink(parsed.params);
    }
    renderChrome();
    var html = '';
    if (ui.route === 'home') html = viewHome();
    else if (ui.route === 'units') html = viewUnits();
    else if (ui.route === 'rent') html = viewRent();
    else if (ui.route === 'deadlines') html = viewDeadlines();
    else if (ui.route === 'settle') html = viewSettle();
    else if (ui.route === 'report') html = viewReport();
    else html = viewData();
    document.getElementById('view').innerHTML = html;
    window.scrollTo(0, 0);
    afterRenderDeep();
  }

  /* ---------- 온보딩 ---------- */
  function renderOnboarding() {
    renderChrome();
    document.getElementById('view').innerHTML =
      '<section class="card" style="max-width:640px;margin:36px auto 0"><div class="card-body" style="padding:30px 28px">' +
      '<div class="brand-mark" style="width:52px;height:52px;border-radius:14px;background:var(--brand-soft);display:grid;place-items:center;color:var(--brand);margin-bottom:14px">' + IC.door + '</div>' +
      '<h1 style="font-size:24px;letter-spacing:-0.04em">호실지기</h1>' +
      '<p class="muted" style="margin:8px 0 18px;font-size:14px">1~10채 건물을 직접 관리하는 임대인의 월세 수납·계약 만기·주택임대차 신고·퇴거 정산 장부입니다.<br/>건물주 이름, 임차인 이름·연락처, 보증금, 입금 기록은 이 브라우저 밖으로 나가지 않습니다.</p>' +
      '<div class="info-box" style="margin-bottom:18px"><b>이 장부가 하는 일</b><ul>' +
      '<li>이번 달 누가 냈고 누가 안 냈는지: 호실별 납부·부분납·미납·연체 일수</li>' +
      '<li>계약 만료 6개월 전 ~ 2개월 전(주택), 1개월 전(상가) 갱신 통지 기한 자동 계산</li>' +
      '<li>보증금 6천만 원 또는 월세 30만 원 초과 계약의 주택임대차 신고 30일 기한</li>' +
      '<li>청구서·영수증·만기 안내문·갱신거절 통지서·퇴거 정산서·연간 현황 A4 인쇄</li>' +
      '</ul></div>' +
      '<div class="btn-row"><button class="btn primary" type="button" data-act="onboard-sample">샘플 장부로 둘러보기</button>' +
      '<button class="btn" type="button" data-act="onboard-blank">빈 장부로 시작하기</button></div>' +
      '<p class="tiny muted" style="margin-top:14px">샘플은 가상의 건물·임차인·금액입니다. 언제든 샘플을 지우고 내 장부를 시작할 수 있어요.</p>' +
      '</div></section>';
  }

  /* ---------- 홈 ---------- */
  function viewHome() {
    var t = today();
    var ym = HS.monthOf(t);
    if (!state.units.length) {
      return pageEmpty('첫 호실을 등록해 보세요',
        '건물과 호실을 넣고 임대차 계약을 등록하면 이번 달 월세, 갱신 통지 기한, 신고 기한을 알아서 셉니다. 샘플 장부로 먼저 둘러봐도 좋아요.',
        '<button class="btn primary" type="button" data-act="add-building">' + IC.plus + ' 건물 추가</button>' +
        '<button class="btn" type="button" data-act="load-sample">샘플 자료 불러오기</button>');
    }
    var ms = HS.monthSummary(state, ym, t);
    var tot = HS.ownerTotals(state, t);
    var ag = HS.agenda(state, t);
    var h = '';
    if (sampleMode()) h += sampleBanner();
    h += '<div class="kpis">' +
      '<div class="kpi"><div class="k-label">' + HS.monthLabel(ym) + ' 수납률</div><div class="k-val">' + ms.rate + '<small>%</small></div>' +
      '<div class="k-bar"><i style="width:' + ms.rate + '%"></i></div><div class="k-sub">받은 돈 ' + HS.won(ms.paid) + ' / 청구 ' + HS.won(ms.due) + '</div></div>' +
      '<div class="kpi ' + (tot.arrearsTotal > 0 ? 'warn' : 'good') + '"><div class="k-label">받을 돈 (연체)</div><div class="k-val">' + HS.num(tot.arrearsTotal) + '<small>원</small></div>' +
      '<div class="k-sub">연체 ' + tot.arrearsLeases + '건 · 이번 달 미납 ' + HS.won(ms.unpaid) + '</div></div>' +
      '<div class="kpi"><div class="k-label">호실 현황</div><div class="k-val">' + tot.occupied + '<small>/ ' + tot.units + '호실</small></div>' +
      '<div class="k-sub">공실 ' + tot.vacant + ' · 입주 예정 ' + tot.upcoming + ' · 월 예정 ' + HS.won(tot.monthlyExpected) + '</div></div>' +
      '<div class="kpi ' + (ag.length ? '' : 'good') + '"><div class="k-label">오늘 챙길 일</div><div class="k-val">' + ag.length + '<small>건</small></div>' +
      '<div class="k-sub">' + (ag.length ? esc(ag[0].title) : '급한 일은 없어요') + '</div></div>' +
      '</div>';

    var rows = ms.rows.slice().sort(function (a, b) {
      var rank = { unpaid: 0, partial: 1, upcoming: 2, paid: 3 };
      return rank[a.stat.state] - rank[b.stat.state];
    });
    h += '<div class="home-grid">';
    /* 왼쪽: 이번 달 월세 */
    h += '<section class="card"><div class="card-head"><div><h2>' + HS.monthLabel(ym) + ' 월세</h2><span class="sub">' + ms.paidCount + '호실 완납 · ' + (ms.partialCount + ms.unpaidCount) + '호실 남음</span></div>' +
      '<button class="btn sm" type="button" data-act="go" data-route="rent">모두 보기 ' + IC.arrow + '</button></div><div class="card-body">';
    if (!rows.length) h += '<p class="muted">이번 달에 청구할 계약이 없어요.</p>';
    else {
      h += '<div class="rent-list">';
      rows.forEach(function (r) {
        var c = leaseUnit(r.lease);
        var acts = '';
        if (r.stat.balance > 0) acts += '<button class="btn xs primary" type="button" data-act="quick-pay" data-id="' + esc(r.lease.id) + '" data-month="' + ym + '">입금</button>';
        else acts += '<button class="btn xs" type="button" data-act="doc" data-kind="receipt" data-id="' + esc(r.lease.id) + '" data-month="' + ym + '">영수증</button>';
        acts += '<button class="btn xs" type="button" data-act="doc" data-kind="invoice" data-id="' + esc(r.lease.id) + '" data-month="' + ym + '">청구서</button>';
        h += '<div class="rent-row home-row">' +
          '<div class="rr-unit"><b>' + esc(c.name) + '</b><small>' + esc(r.lease.tenantName || '') + ' · 납부일 ' + r.lease.payDay + '일 · 청구 ' + HS.won(r.stat.due) + '</small></div>' +
          '<div class="rr-bal"><span>잔액</span><b class="' + (r.stat.balance > 0 ? 'neg' : '') + '">' + HS.won(r.stat.balance) + '</b></div>' +
          '<div class="rr-state">' + payPill(r.stat) + '</div>' +
          '<div class="rr-acts">' + acts + '</div></div>';
      });
      h += '</div>';
    }
    h += '</div></section>';

    /* 오른쪽: 챙길 일 */
    h += '<section class="card"><div class="card-head"><h2>지금 챙길 일</h2><span class="sub">' + ag.length + '건</span></div><div class="card-body">';
    if (!ag.length) h += '<p class="muted">통지 기한, 신고 기한, 연체 모두 정리되어 있어요.</p>';
    else {
      h += '<div class="attn-list">';
      ag.slice(0, 7).forEach(function (a) {
        h += '<button class="attn-item u' + a.urgency + '" type="button" data-act="agenda-go" data-kind="' + a.kind + '">' +
          '<span class="u-bar"></span><span class="a-main"><b>' + esc(a.title) + '</b><small>' + esc(a.detail) + '</small></span>' + '<span class="a-go">' + IC.arrow + '</span></button>';
      });
      h += '</div>';
    }
    h += '</div></section></div>';

    h += '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn" type="button" data-act="add-lease">' + IC.plus + ' 계약 등록</button>' +
      '<button class="btn" type="button" data-act="add-unit">' + IC.plus + ' 호실 추가</button>' +
      '<button class="btn" type="button" data-act="go" data-route="settle">' + IC.out + ' 퇴거 정산</button>' +
      '<button class="btn" type="button" data-act="doc" data-kind="annual">' + IC.print + ' 연간 임대 현황</button></div>';
    return h;
  }
  function pageEmpty(title, desc, btns) {
    return '<section class="card"><div class="empty"><div class="em-ico">' + IC.door + '</div><h3>' + esc(title) + '</h3><p>' + desc + '</p><div class="btn-row">' + btns + '</div></div></section>';
  }
  function sampleBanner() {
    return '<div class="banner"><b>샘플 장부</b> 가상의 건물·임차인·금액으로 둘러보는 중입니다. 내 장부를 시작하려면 샘플을 지우세요.<button class="btn sm primary" type="button" data-act="start-own">샘플 지우고 내 장부 시작</button></div>';
  }

  /* ---------- 호실·계약 ---------- */
  function viewUnits() {
    var h = '<div class="page-head"><div><h1>호실·계약</h1><p>호실마다 지금 누가 살고, 월세와 계약 만기가 어떻게 되는지 봅니다.</p></div>' +
      '<div class="btn-row"><button class="btn" type="button" data-act="add-building">' + IC.plus + ' 건물</button>' +
      '<button class="btn primary" type="button" data-act="add-unit">' + IC.plus + ' 호실 추가</button></div></div>';
    if (sampleMode()) h += sampleBanner();
    if (!state.units.length) {
      return h + '<section class="card"><div class="empty"><div class="em-ico">' + IC.door + '</div><h3>호실을 등록해 보세요</h3><p>먼저 건물을 만들고 그 안에 호실을 넣습니다. 호실마다 임대차 계약을 등록하세요.</p>' +
        '<div class="btn-row"><button class="btn primary" type="button" data-act="add-building">' + IC.plus + ' 건물 추가</button><button class="btn" type="button" data-act="load-sample">샘플 자료 불러오기</button></div></div></section>';
    }
    /* 건물 필터 */
    var counts = {};
    state.units.forEach(function (u) { counts[u.buildingId] = (counts[u.buildingId] || 0) + 1; });
    h += '<div class="chips"><button class="chip' + (ui.bFilter === 'all' ? ' active' : '') + '" type="button" data-act="filter-building" data-id="all">전체<span class="c">' + state.units.length + '</span></button>';
    state.buildings.forEach(function (b) {
      h += '<button class="chip' + (ui.bFilter === b.id ? ' active' : '') + '" type="button" data-act="filter-building" data-id="' + esc(b.id) + '">' + esc(b.name) + '<span class="c">' + (counts[b.id] || 0) + '</span></button>';
    });
    h += '</div>';
    var units = state.units.filter(function (u) { return ui.bFilter === 'all' || u.buildingId === ui.bFilter; });
    if (!units.length) return h + '<section class="card"><div class="empty"><h3>이 건물에 호실이 없어요</h3><p>호실을 추가해 계약을 등록해 보세요.</p><div class="btn-row"><button class="btn primary" type="button" data-act="add-unit" data-building="' + esc(ui.bFilter) + '">' + IC.plus + ' 호실 추가</button></div></div></section>';
    var t = today();
    h += '<div class="unit-grid">';
    units.forEach(function (u) {
      var b = bById(u.buildingId);
      var ls = state.leases.filter(function (l) { return l.unitId === u.id; });
      var cur = ls.filter(function (l) { return HS.leasePhase(l, t) === 'active'; })[0];
      var next = ls.filter(function (l) { return HS.leasePhase(l, t) === 'upcoming'; }).sort(function (a, c) { return a.start < c.start ? -1 : 1; })[0];
      var last = ls.filter(function (l) { return HS.leasePhase(l, t) === 'ended'; }).sort(function (a, c) { return a.end < c.end ? 1 : -1; })[0];
      var l = cur || next || last || null;
      var phase = cur ? 'active' : next ? 'upcoming' : last ? 'ended' : 'vacant';
      var phaseText = { active: '임대중', upcoming: '입주 예정', ended: '종료', vacant: '공실' }[phase];
      var pillCls = { active: 'active', upcoming: 'upcoming', ended: 'ended', vacant: 'vacant' }[phase];
      h += '<button class="unit-card" type="button" data-act="open-unit" data-id="' + esc(u.id) + '">' +
        '<div class="uc-top"><div class="uc-label">' + esc(u.label) + '<small>' + esc(b ? b.name : '') + (b ? ' · ' + esc(b.kind) : '') + '</small></div>' + pill(pillCls, phaseText) + '</div>';
      if (l) {
        h += '<div class="uc-tenant">' + esc(l.tenantName || '(이름 없음)') + '</div>';
        h += '<div class="uc-meta"><span>월 ' + HS.won(HS.chargeOf(l)) + '</span><span>보증금 ' + HS.won(l.deposit) + '</span><span>' + (l.kind === 'store' ? '상가' : '주택') + '</span></div>';
        if (cur) {
          var n = HS.leaseNotice(l, t);
          var dtext = '만료 ' + l.end + ' · D-' + n.daysToEnd;
          h += '<div class="uc-foot"><span>' + dtext + '</span>' + (n.phase === 'passed' ? pill('danger', '통지 지남') : n.phase === 'window' ? pill('warn', '통지 D-' + n.daysToDeadline) : '') + '</div>';
        } else if (next) {
          h += '<div class="uc-foot"><span>입주 ' + next.start + ' · D-' + HS.daysBetween(t, next.start) + '</span></div>';
        } else {
          h += '<div class="uc-foot"><span>계약 ' + l.start + ' ~ ' + l.end + '</span></div>';
        }
      } else {
        h += '<div class="uc-tenant muted">공실</div><div class="uc-meta">' + (u.memo ? '<span>' + esc(u.memo) + '</span>' : '<span>등록된 계약이 없어요</span>') + '</div>' +
          '<div class="uc-foot"><span>계약을 등록해 보세요</span>' + IC.arrow + '</div>';
      }
      h += '</button>';
    });
    h += '</div>';
    return h;
  }

  function openUnitModal(unitId) {
    var c = unitCtx(unitId); var u = c.unit; var t = today();
    ui.openUnitId = unitId;
    var ls = state.leases.filter(function (l) { return l.unitId === unitId; }).sort(function (a, b) { return a.start < b.start ? 1 : -1; });
    var body = '<div class="info-box"><b>' + esc(c.name) + '</b> · ' + esc(c.building ? c.building.kind : '') + '<br/>' + esc(c.building ? c.building.address || '' : '') + (u.memo ? '<br/>메모: ' + esc(u.memo) : '') + '</div>';
    if (!ls.length) body += '<p class="muted">등록된 계약이 없습니다. 공실이면 그대로 두고, 새 임차인이 들어오면 계약을 등록하세요.</p>';
    else {
      body += '<div class="list-plain">';
      ls.slice(0, 4).forEach(function (l) {
        var ph = HS.leasePhase(l, t);
        var ar = HS.arrears(state, l, t);
        body += '<div class="lp-row"><div class="lp-main"><b>' + esc(l.tenantName || '') + ' · ' + pill(ph === 'active' ? 'active' : ph === 'upcoming' ? 'upcoming' : 'ended', HS.leasePhaseLabel(ph)) + '</b>' +
          '<small>' + l.start + ' ~ ' + l.end + ' · 월 ' + HS.won(HS.chargeOf(l)) + ' · 보증금 ' + HS.won(l.deposit) + (ar.amount > 0 ? ' · <span class="neg">미납 ' + HS.won(ar.amount) + '</span>' : '') + '</small></div>' +
          '<button class="btn xs" type="button" data-act="edit-lease" data-id="' + esc(l.id) + '">' + IC.edit + '</button></div>';
      });
      body += '</div>';
    }
    var foot = '';
    if (ls.filter(function (l) { return HS.leasePhase(l, t) === 'active'; }).length === 0) foot += '<button class="btn primary" type="button" data-act="add-lease" data-unit="' + esc(unitId) + '">' + IC.plus + ' 계약 등록</button>';
    foot += '<button class="btn" type="button" data-act="share-unit" data-id="' + esc(unitId) + '">' + IC.share + ' 공유</button>';
    foot += '<button class="btn" type="button" data-act="edit-unit" data-id="' + esc(unitId) + '">호실 수정</button>';
    foot += '<button class="btn danger" type="button" data-act="delete-unit" data-id="' + esc(unitId) + '">호실 삭제</button>';
    openModal(modalWrap(c.name, '호실 상세', body, foot));
  }

  function openBuildingModal(id) {
    var b = id ? bById(id) : null;
    var body = '<div class="form-grid">' +
      '<div class="field full"><label>건물 이름 <span class="req">*</span></label><input id="b-name" value="' + esc(b ? b.name : '') + '" placeholder="예: 햇살빌라" maxlength="40"/></div>' +
      '<div class="field full"><label>주소</label><input id="b-addr" value="' + esc(b ? b.address : '') + '" placeholder="예: 서울 관악구 신림로 123-4"/></div>' +
      '<div class="field"><label>유형</label><select id="b-kind">' + HS.BUILDING_KINDS.map(function (k) { return '<option' + (b && b.kind === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>메모</label><input id="b-memo" value="' + esc(b ? b.memo : '') + '" placeholder="예: 4층, 엘리베이터 없음"/></div></div>';
    var foot = (id ? '<button class="btn danger" type="button" data-act="delete-building" data-id="' + esc(id) + '">건물 삭제</button>' : '') +
      '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn primary" type="button" data-act="save-building" data-id="' + esc(id || '') + '">저장</button>';
    openModal(modalWrap(id ? '건물 수정' : '건물 추가', '건물 하나에 호실 여러 개를 넣습니다.', body, foot));
  }

  function openUnitModalForm(id, buildingId) {
    if (!state.buildings.length) { toast('먼저 건물을 추가해 주세요', true); return openBuildingModal(); }
    var u = id ? uById(id) : null;
    if (!id && !isPro() && !sampleMode() && HS.usage(state).units >= HS.LIMITS.units) return showPaywall('호실 추가', '무료판은 호실 3개까지입니다.');
    var opts = state.buildings.map(function (b) { return '<option value="' + esc(b.id) + '"' + ((u ? u.buildingId : buildingId) === b.id ? ' selected' : '') + '>' + esc(b.name) + '</option>'; }).join('');
    var body = '<div class="form-grid">' +
      '<div class="field"><label>건물 <span class="req">*</span></label><select id="u-building">' + opts + '</select></div>' +
      '<div class="field"><label>호실 이름 <span class="req">*</span></label><input id="u-label" value="' + esc(u ? u.label : '') + '" placeholder="예: 101호 / 1층 1호" maxlength="20"/></div>' +
      '<div class="field full"><label>메모</label><input id="u-memo" value="' + esc(u ? u.memo : '') + '" placeholder="예: 도배 예정, 주차 1대"/></div></div>';
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn primary" type="button" data-act="save-unit" data-id="' + esc(id || '') + '">저장</button>';
    openModal(modalWrap(id ? '호실 수정' : '호실 추가', '', body, foot));
  }

  function openLeaseModal(id, unitId) {
    var l = id ? lById(id) : null;
    var t = today();
    if (!state.units.length) { toast('먼저 호실을 추가해 주세요', true); return openUnitModalForm('', ''); }
    var unitOpts = state.units.map(function (u) {
      var c = unitCtx(u.id);
      return '<option value="' + esc(u.id) + '"' + ((l ? l.unitId : unitId) === u.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var d = l || { tenantName: '', tenantPhone: '', kind: 'home', deposit: 10000000, rent: 500000, manageFee: 50000, payDay: 1, start: t, end: HS.addDays(HS.addYears(t, 2), -1), memo: '', reported: false };
    var body = '<div class="form-grid">' +
      '<div class="field"><label>호실 <span class="req">*</span></label><select id="l-unit" ' + (l ? 'disabled' : '') + '>' + unitOpts + '</select></div>' +
      '<div class="field"><label>계약 유형</label><select id="l-kind"><option value="home"' + (d.kind !== 'store' ? ' selected' : '') + '>주택 (주택임대차보호법)</option><option value="store"' + (d.kind === 'store' ? ' selected' : '') + '>상가 (상가건물임대차보호법)</option></select></div>' +
      '<div class="field"><label>임차인 이름 <span class="req">*</span></label><input id="l-tenant" value="' + esc(d.tenantName) + '" placeholder="예: 김민수 또는 상호 (대표)" maxlength="40"/></div>' +
      '<div class="field"><label>연락처</label><input id="l-phone" value="' + esc(d.tenantPhone) + '" placeholder="010-0000-0000" inputmode="tel"/></div>' +
      '<div class="field"><label>보증금 (원)</label><input id="l-deposit" type="number" min="0" step="10000" value="' + (Number(d.deposit) || 0) + '"/></div>' +
      '<div class="field"><label>월세 (원)</label><input id="l-rent" type="number" min="0" step="10000" value="' + (Number(d.rent) || 0) + '"/></div>' +
      '<div class="field"><label>관리비 (원)</label><input id="l-fee" type="number" min="0" step="1000" value="' + (Number(d.manageFee) || 0) + '"/></div>' +
      '<div class="field"><label>납부일 (매달 며칠)</label><input id="l-payday" type="number" min="1" max="31" value="' + (Number(d.payDay) || 1) + '"/></div>' +
      '<div class="field"><label>계약 시작일 <span class="req">*</span></label><input id="l-start" type="date" value="' + esc(d.start) + '"/></div>' +
      '<div class="field"><label>계약 종료일 <span class="req">*</span></label><input id="l-end" type="date" value="' + esc(d.end) + '"/></div>' +
      '<div class="field full"><label>메모</label><input id="l-memo" value="' + esc(d.memo) + '" placeholder="예: 반려동물 없음, 원상복구 특약"/></div>' +
      '<div class="field full"><label class="check-row"><input id="l-reported" type="checkbox"' + (d.reported ? ' checked' : '') + '/> 주택임대차 계약 신고 완료 (보증금 6천만 원 또는 월세 30만 원 초과 주택)</label><span class="hint">신고 대상이고 아직 신고하지 않았다면 체크를 비워 두세요. 30일 기한을 챙겨 드립니다.</span></div>' +
      '</div>';
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn primary" type="button" data-act="save-lease" data-id="' + esc(id || '') + '">저장</button>';
    openModal(modalWrap(id ? '계약 수정' : '계약 등록', id ? '' : '호실에 임대차 계약을 등록합니다.', body, foot, 'lg'));
  }

  function formVal(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function formNum(id) { var el = document.getElementById(id); return el ? HS.parseNum(el.value) : 0; }

  /* ---------- 월세 수납 ---------- */
  function viewRent() {
    var t = today();
    var ym = ui.month;
    var h = '<div class="page-head"><div><h1>월세 수납</h1><p>달마다 호실별 청구액과 입금을 맞춥니다.</p></div>' +
      '<div class="month-nav"><button type="button" data-act="month-prev" aria-label="이전 달">‹</button><b>' + HS.monthLabel(ym) + '</b><button type="button" data-act="month-next" aria-label="다음 달">›</button></div></div>';
    if (sampleMode()) h += sampleBanner();
    if (!state.leases.length) {
      return h + '<section class="card"><div class="empty"><div class="em-ico">' + IC.won + '</div><h3>등록된 계약이 없어요</h3><p>호실·계약 화면에서 계약을 먼저 등록하세요.</p><div class="btn-row"><button class="btn primary" type="button" data-act="add-lease">' + IC.plus + ' 계약 등록</button></div></div></section>';
    }
    var ms = HS.monthSummary(state, ym, t);
    h += '<div class="kpis">' +
      '<div class="kpi"><div class="k-label">청구</div><div class="k-val">' + HS.num(ms.due) + '<small>원</small></div><div class="k-sub">' + ms.total + '건</div></div>' +
      '<div class="kpi good"><div class="k-label">수납</div><div class="k-val">' + HS.num(ms.paid) + '<small>원</small></div><div class="k-sub">완납 ' + ms.paidCount + ' · 부분납 ' + ms.partialCount + '</div></div>' +
      '<div class="kpi ' + (ms.unpaid > 0 ? 'warn' : '') + '"><div class="k-label">미수 (기한 지남)</div><div class="k-val">' + HS.num(ms.unpaid) + '<small>원</small></div><div class="k-sub">미납 ' + ms.unpaidCount + '호실</div></div>' +
      '<div class="kpi"><div class="k-label">수납률</div><div class="k-val">' + ms.rate + '<small>%</small></div><div class="k-bar"><i style="width:' + ms.rate + '%"></i></div><div class="k-sub">예정 ' + HS.num(ms.expected) + '원</div></div></div>';

    var order = { unpaid: 0, partial: 1, upcoming: 2, paid: 3, none: 4 };
    var rows = ms.rows.slice().sort(function (a, b) { return order[a.stat.state] - order[b.stat.state]; });
    h += '<section class="card"><div class="card-head"><h2>' + HS.monthLabel(ym) + ' 수납 현황</h2>' +
      '<div class="btn-row"><button class="btn xs" type="button" data-act="month-now">이번 달</button></div></div><div class="card-body">';
    if (!rows.length) h += '<p class="muted">이 달에 청구할 계약이 없어요. 다른 달을 선택해 보세요.</p>';
    else {
      h += '<div class="rent-list"><div class="rent-row head"><span>호실 · 임차인</span><span>청구</span><span>납부</span><span>잔액</span><span>상태</span><span></span></div>';
      rows.forEach(function (r) {
        var l = r.lease; var c = leaseUnit(l); var st = r.stat;
        var acts = '';
        if (st.balance > 0) acts += '<button class="btn xs primary" type="button" data-act="quick-pay" data-id="' + esc(l.id) + '" data-month="' + ym + '">' + IC.plus + ' 입금</button>';
        acts += '<button class="btn xs" type="button" data-act="doc" data-kind="invoice" data-id="' + esc(l.id) + '" data-month="' + ym + '">청구서</button>';
        if (st.paid > 0) acts += '<button class="btn xs" type="button" data-act="doc" data-kind="receipt" data-id="' + esc(l.id) + '" data-month="' + ym + '">영수증</button>';
        if (st.balance > 0) acts += '<button class="btn xs" type="button" data-act="copy-sms" data-kind="' + (st.overdueDays > 30 ? 'final' : st.overdueDays > 7 ? 'remind2' : 'remind1') + '" data-id="' + esc(l.id) + '" data-month="' + ym + '">문자 복사</button>';
        h += '<div class="rent-row' + (ui.deepLease === l.id ? ' deep-focus' : '') + '" data-rent-row="' + esc(l.id) + '">' +
          '<div class="rr-unit"><b>' + esc(c.name) + '</b><small>' + esc(l.tenantName || '') + ' · 납부일 ' + l.payDay + '일' + (st.dueDate ? ' (' + st.dueDate.slice(5).replace('-', '/') + ')' : '') + '</small></div>' +
          '<div class="rr-amt"><span>청구</span><b>' + HS.won(st.due) + '</b></div>' +
          '<div class="rr-paid"><span>납부</span><b>' + HS.won(st.paid) + '</b></div>' +
          '<div class="rr-bal"><span>잔액</span><b class="' + (st.balance > 0 ? 'neg' : '') + '">' + HS.won(st.balance) + '</b></div>' +
          '<div class="rr-state">' + payPill(st) + '</div>' +
          '<div class="rr-acts">' + acts + '</div></div>';
      });
      h += '</div>';
    }
    h += '</div></section>';
    h += '<p class="tiny muted" style="margin-top:10px">기한이 지난 잔액은 연체 일수와 함께 표시됩니다. 주택 계약은 2기, 상가 계약은 3기 차임 연체에 이르면 법에서 정한 해지·갱신거절 사유가 될 수 있어요.</p>';
    return h;
  }

  function openPaymentModal(leaseId, month) {
    var l = lById(leaseId); if (!l) return;
    var t = today();
    var ym = month || ui.month || HS.monthOf(t);
    var due = HS.monthCharge(l, ym);
    var paid = HS.paidIn(state, l.id, ym);
    var bal = Math.max(0, due - paid);
    var c = leaseUnit(l);
    var pays = state.payments.filter(function (p) { return p.leaseId === l.id && p.month === ym; });
    var body = '<div class="info-box"><b>' + esc(c.name) + ' · ' + esc(l.tenantName || '') + '</b><br/>' + HS.monthLabel(ym) + ' 청구 ' + HS.won(due) + ' · 이미 낸 금액 ' + HS.won(paid) + ' · 남은 금액 <b>' + HS.won(bal) + '</b></div>';
    if (pays.length) {
      body += '<div class="list-plain">';
      pays.forEach(function (p) {
        body += '<div class="lp-row"><div class="lp-main"><b>' + HS.won(p.amount) + '</b><small>' + esc(p.paidOn) + ' · ' + esc(p.method || '') + (p.memo ? ' · ' + esc(p.memo) : '') + '</small></div>' +
          '<button class="btn xs danger" type="button" data-act="delete-payment" data-id="' + esc(p.id) + '" data-lease="' + esc(l.id) + '" data-month="' + esc(ym) + '">삭제</button></div>';
      });
      body += '</div>';
    }
    body += '<div class="form-grid">' +
      '<div class="field"><label>입금액 (원) <span class="req">*</span></label><input id="p-amount" type="number" min="1000" step="1000" value="' + (bal > 0 ? bal : due) + '"/></div>' +
      '<div class="field"><label>입금일</label><input id="p-date" type="date" value="' + t + '"/></div>' +
      '<div class="field"><label>받은 방법</label><select id="p-method">' + HS.METHODS.map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>메모</label><input id="p-memo" placeholder="예: 12월분 / 11월분 합산" maxlength="40"/></div></div>';
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn primary" type="button" data-act="save-payment" data-id="' + esc(l.id) + '" data-month="' + esc(ym) + '">입금 기록</button>';
    openModal(modalWrap('입금 기록', HS.monthLabel(ym) + ' · ' + c.name, body, foot));
  }

  function openRenewModal(leaseId) {
    var l = lById(leaseId); if (!l) return;
    var k = HS.KINDS[l.kind === 'store' ? 'store' : 'home'];
    var t = today();
    var newStart = HS.addDays(l.end, 1);
    var newEnd = HS.addDays(HS.addYears(newStart, k.renewYears), -1);
    var body = '<div class="info-box">기존 계약: ' + esc(l.start) + ' ~ ' + esc(l.end) + ' · 월 ' + HS.won(HS.chargeOf(l)) + '<br/>' +
      k.law + ' 기준 갱신 기간은 ' + k.renewYears + '년입니다. 아래 날짜와 금액을 확인하고 저장하세요.</div>' +
      '<div class="form-grid">' +
      '<div class="field"><label>새 시작일</label><input id="r-start" type="date" value="' + newStart + '"/></div>' +
      '<div class="field"><label>새 종료일</label><input id="r-end" type="date" value="' + newEnd + '"/></div>' +
      '<div class="field"><label>보증금 (원)</label><input id="r-deposit" type="number" min="0" step="10000" value="' + (Number(l.deposit) || 0) + '"/></div>' +
      '<div class="field"><label>월세 (원)</label><input id="r-rent" type="number" min="0" step="10000" value="' + (Number(l.rent) || 0) + '"/></div>' +
      '<div class="field"><label>관리비 (원)</label><input id="r-fee" type="number" min="0" step="1000" value="' + (Number(l.manageFee) || 0) + '"/></div>' +
      '<div class="field"><label>납부일</label><input id="r-payday" type="number" min="1" max="31" value="' + (Number(l.payDay) || 1) + '"/></div></div>' +
      '<p class="hint muted">금액이 바뀐 갱신 계약은 주택임대차 신고 대상입니다(보증금 6천만 원 또는 월세 30만 원 초과 주택). 저장하면 신고 완료 체크가 풀립니다.</p>';
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn primary" type="button" data-act="save-renew" data-id="' + esc(l.id) + '">재계약 저장</button>';
    openModal(modalWrap('재계약(갱신) 처리', (leaseUnit(l).name) + ' · ' + (l.tenantName || ''), body, foot, 'lg'));
  }

  /* ---------- 만기·신고 ---------- */
  function viewDeadlines() {
    var t = today();
    var h = '<div class="page-head"><div><h1>만기·신고</h1><p>갱신 통지 기한과 주택임대차 신고 기한을 놓치지 않게 모아 봅니다.</p></div></div>';
    if (sampleMode()) h += sampleBanner();
    var actives = state.leases.filter(function (l) { return HS.leasePhase(l, t) === 'active'; }).sort(function (a, b) { return a.end < b.end ? -1 : 1; });
    h += '<section class="card"><div class="card-head"><div><h2>계약 만기와 갱신 통지</h2><span class="sub">' + actives.length + '건 임대중</span></div></div><div class="card-body">';
    if (!actives.length) h += '<p class="muted">임대 중인 계약이 없어요.</p>';
    else {
      actives.forEach(function (l) {
        var c = leaseUnit(l); var n = HS.leaseNotice(l, t);
        var dcls = n.phase === 'passed' ? 'danger' : n.phase === 'window' ? 'warn' : 'ok';
        var dmain = n.phase === 'passed' ? '지남' : n.phase === 'window' ? 'D-' + n.daysToDeadline : 'D-' + n.daysToEnd;
        var dsub = n.phase === 'window' ? '통지 마감' : n.phase === 'passed' ? '통지 마감' : '만료';
        var expl = n.phase === 'window'
          ? '통지 기간입니다. ' + HS.shortDate(n.deadline) + '까지 갱신 거절이나 조건 변경을 통지하지 않으면 같은 조건으로 자동 갱신됩니다(' + (n.kind === 'store' ? '상가 1년' : '주택 2년') + ').'
          : n.phase === 'passed'
            ? '통지 기간(' + HS.shortDate(n.open) + ' ~ ' + HS.shortDate(n.deadline) + ')이 지났습니다. 통지하지 않았다면 같은 조건으로 자동 갱신(묵시적 갱신)된 것으로 봅니다. 계속 거주하게 된다면 날짜와 금액을 다시 적어 두세요.'
            : '통지 시작일은 ' + n.open + '입니다. 만료 ' + l.end + ' · 임차인 계약갱신요구권 행사는 ' + n.deadline + '까지입니다.';
        var ar = HS.arrears(state, l, t);
        h += '<div class="dl-item' + (ui.deepLease === l.id ? ' deep-focus' : '') + '" data-lease="' + esc(l.id) + '"><div class="dl-dday ' + dcls + '"><b>' + dmain + '</b><small>' + dsub + '</small></div>' +
          '<div class="dl-main"><b>' + esc(c.name) + ' · ' + esc(l.tenantName || '') + '</b> ' + pill(n.phase === 'passed' ? 'danger' : n.phase === 'window' ? 'warn' : 'info', HS.noticePhaseLabel(n.phase)) + ' ' + pill('', n.kind === 'store' ? '상가' : '주택') +
          '<p>만료 ' + l.end + ' (D-' + n.daysToEnd + ') · 통지 기간 ' + n.open + ' ~ ' + n.deadline + ' · 월 ' + HS.won(HS.chargeOf(l)) + (ar.amount > 0 ? ' · <span class="neg">미납 ' + HS.won(ar.amount) + '</span>' : '') + '</p>' +
          '<p>' + esc(expl) + '</p>' +
          '<div class="btn-row">' +
          '<button class="btn xs" type="button" data-act="doc" data-kind="notice" data-id="' + esc(l.id) + '">' + IC.doc + ' 만기 안내문</button>' +
          '<button class="btn xs" type="button" data-act="doc" data-kind="refuse" data-id="' + esc(l.id) + '">' + IC.doc + ' 갱신거절 통지서</button>' +
          '<button class="btn xs primary" type="button" data-act="renew-lease" data-id="' + esc(l.id) + '">재계약 처리</button>' +
          '<button class="btn xs" type="button" data-act="copy-sms" data-kind="expiry" data-id="' + esc(l.id) + '">' + IC.copy + ' 만기 문자</button>' +
          '</div></div></div>';
      });
    }
    h += '<div class="info-box" style="margin-top:12px"><b>법정 기간</b><ul>' +
      '<li><b>주택</b>(주택임대차보호법 제6조). 임대인은 만료 6개월 전~2개월 전에 갱신 거절·조건 변경을 통지합니다. 이 기간에 통지하지 않으면 같은 조건으로 2년 자동 갱신.</li>' +
      '<li><b>상가</b>(상가건물임대차보호법 제10조). 임대인은 만료 6개월 전~1개월 전에 통지합니다. 통지하지 않으면 같은 조건으로 1년 자동 갱신.</li>' +
      '<li>차임 연체(주택 2기·상가 3기)는 갱신 거절·해지 사유가 될 수 있습니다. 이 화면은 기록을 돕는 도구이며 법률 자문이 아닙니다.</li></ul></div>';
    h += '</div></section>';

    /* 주택임대차 신고 */
    var reps = state.leases.filter(function (l) { return HS.reportInfo(l, t).applicable; }).sort(function (a, b) { return (a.reported ? 1 : 0) - (b.reported ? 1 : 0) || (a.end < b.end ? -1 : 1); });
    h += '<section class="card"><div class="card-head"><div><h2>주택임대차 신고</h2><span class="sub">보증금 6천만 원 또는 월세 30만 원 초과 주택 계약 · 계약일부터 30일 이내</span></div></div><div class="card-body">';
    if (!reps.length) h += '<p class="muted">신고 대상 계약(보증금 6천만 원 또는 월세 30만 원 초과 주택)이 없어요. 상가 계약은 주택임대차 신고 대상이 아닙니다.</p>';
    else {
      reps.forEach(function (l) {
        var c = leaseUnit(l); var r = HS.reportInfo(l, t);
        var cls = r.reported ? 'ok' : r.overdue ? 'danger' : r.daysLeft <= 7 ? 'warn' : 'ok';
        var main = r.reported ? '완료' : r.overdue ? '지남' : 'D-' + r.daysLeft;
        var sub = r.reported ? '신고 완료' : '신고 기한';
        h += '<div class="dl-item' + (ui.deepLease === l.id ? ' deep-focus' : '') + '" data-lease="' + esc(l.id) + '"><div class="dl-dday ' + cls + '"><b>' + main + '</b><small>' + sub + '</small></div>' +
          '<div class="dl-main"><b>' + esc(c.name) + ' · ' + esc(l.tenantName || '') + '</b> ' + pill(r.reported ? 'paid' : r.overdue ? 'danger' : 'warn', r.reported ? '신고 완료' : r.overdue ? '기한 지남' : '신고 필요') +
          '<p>계약일 ' + l.start + ' · 신고 기한 ' + r.due + ' · 보증금 ' + HS.won(l.deposit) + ' · 월세 ' + HS.won(l.rent) + '</p>' +
          '<div class="btn-row"><button class="btn xs ' + (r.reported ? '' : 'primary') + '" type="button" data-act="toggle-reported" data-id="' + esc(l.id) + '">' + IC.check + (r.reported ? ' 신고 완료 취소' : ' 신고 완료로 표시') + '</button></div></div></div>';
      });
    }
    h += '<div class="info-box" style="margin-top:12px"><b>주택임대차 신고제</b><br/>• 대상: 보증금 6천만 원 초과 또는 월세 30만 원 초과 주택 계약(신규·금액 변동 갱신). 수도권·광역시·세종 및 도의 시 지역(군 지역 제외).<br/>• 기한: 계약 체결일(변경·해제는 확정일)부터 30일 이내, 주민센터 방문 또는 부동산거래관리시스템(rtms.molit.go.kr).<br/>• 과태료: 지연 2만~30만 원, 거짓 신고 100만 원 이하(2025-06-01 이후 계약부터 부과).<br/>• 임대인·임차인 공동 신고 의무이지만, 서명·날인된 계약서를 내면 한 사람만 신고해도 공동 신고로 봅니다. 신고하면 확정일자도 함께 부여됩니다.</div>';
    h += '</div></section>';
    return h;
  }

  /* ---------- 퇴거 정산 ---------- */
  function settleLeaseList() {
    var t = today();
    return state.leases.slice().sort(function (a, b) { return (HS.leasePhase(b, t) === 'active' ? 1 : 0) - (HS.leasePhase(a, t) === 'active' ? 1 : 0); });
  }
  function viewSettle() {
    var t = today();
    var h = '<div class="page-head"><div><h1>퇴거 정산</h1><p>보증금에서 미납 월세와 공제 항목을 빼고 돌려줄 금액을 계산합니다.</p></div></div>';
    if (sampleMode()) h += sampleBanner();
    var list = settleLeaseList();
    if (!list.length) return h + '<section class="card"><div class="empty"><div class="em-ico">' + IC.out + '</div><h3>정산할 계약이 없어요</h3><p>호실·계약 화면에서 계약을 먼저 등록하세요.</p><div class="btn-row"><button class="btn primary" type="button" data-act="add-lease">' + IC.plus + ' 계약 등록</button></div></div></section>';
    if (!ui.settleLease || !lById(ui.settleLease)) {
      var act = list.filter(function (l) { return HS.leasePhase(l, t) === 'active'; })[0] || list[0];
      ui.settleLease = act.id;
    }
    if (!ui.settleDate) ui.settleDate = t;
    var l = lById(ui.settleLease); var c = leaseUnit(l);
    var opts = list.map(function (x) { var cx = leaseUnit(x); var ph = HS.leasePhase(x, t); return '<option value="' + esc(x.id) + '"' + (x.id === ui.settleLease ? ' selected' : '') + '>' + esc(cx.name) + ' · ' + esc(x.tenantName || '') + (ph === 'active' ? '' : ' (' + HS.leasePhaseLabel(ph) + ')') + '</option>'; }).join('');
    h += '<div class="settle-grid">';
    h += '<section class="card"><div class="card-head"><h2>정산 조건</h2></div><div class="card-body">' +
      '<div class="form-grid">' +
      '<div class="field full"><label>계약</label><select id="settle-lease" data-f="settle-lease">' + opts + '</select></div>' +
      '<div class="field"><label>퇴거일</label><input id="settle-date" type="date" data-f="settle-date" value="' + esc(ui.settleDate) + '"/></div>' +
      '<div class="field"><label>월세 · 보증금</label><div class="inp" style="background:#f7f9fb">월 ' + HS.won(HS.chargeOf(l)) + ' / 보증금 ' + HS.won(l.deposit) + '</div></div>' +
      '</div>' +
      '<div class="divider" style="margin:6px 0"></div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><b style="font-size:13.5px">공제 항목</b>' +
      '<div class="btn-row"><button class="btn xs" type="button" data-act="settle-add-prorated">일할 월세 넣기</button><button class="btn xs" type="button" data-act="settle-add-ded">' + IC.plus + ' 항목 추가</button></div></div>' +
      '<div id="settle-deductions" style="margin-top:8px">';
    if (!ui.settleDeductions.length) h += '<p class="tiny muted">공제할 항목(일할 월세, 공과금, 청소·수선비 등)이 있으면 추가하세요. 없으면 비워 두면 됩니다.</p>';
    else {
      ui.settleDeductions.forEach(function (d, i) {
        h += '<div class="ded-row"><input class="inp" data-f="ded-label" data-i="' + i + '" value="' + esc(d.label) + '" placeholder="항목 (예: 공과금)" maxlength="30"/>' +
          '<input class="inp" data-f="ded-amt" data-i="' + i + '" type="number" step="1000" value="' + (Number(d.amount) || 0) + '" placeholder="금액"/>' +
          '<button class="btn xs danger" type="button" data-act="settle-remove-ded" data-i="' + i + '" aria-label="공제 항목 삭제">✕</button></div>';
      });
    }
    h += '</div>' +
      '<div class="field" style="margin-top:10px"><label>조정 금액 (원, +는 반환금 증가 · −는 재청구)</label><input id="settle-adj" data-f="settle-adj" type="number" step="1000" value="' + (Number(ui.settleAdj) || 0) + '"/></div>' +
      '</div></section>';

    h += '<section class="card" id="settle-result"><div class="card-head"><h2>정산 결과</h2></div><div class="card-body">' + settleResultHtml() + '</div>' +
      '<div class="modal-foot" style="border-top:1px solid var(--line-2)">' +
      '<button class="btn" type="button" data-act="doc" data-kind="settle" data-id="' + esc(l.id) + '">' + IC.print + ' 정산서 인쇄</button>' +
      '<button class="btn danger" type="button" data-act="settle-end" data-id="' + esc(l.id) + '">퇴거 처리(계약 종료)</button></div></section>';
    h += '</div>';
    h += '<p class="tiny muted" style="margin-top:10px">미납은 계약 시작 월부터 퇴거 월까지의 청구 잔액입니다. 퇴거 월이 월초·월중이면 일할 월세를 공제 항목에 넣고, 월세를 다 낸 뒤 월중에 나가는 경우에는 조정 금액에 돌려줄 금액을 넣으세요. 이 계산은 참고용이며 법률·세무 자문이 아닙니다.</p>';
    return h;
  }
  function settleResultHtml() {
    var l = lById(ui.settleLease); if (!l) return '';
    var date = HS.isDate(ui.settleDate) ? ui.settleDate : today();
    var s = HS.settle(state, l, date, ui.settleDeductions, ui.settleAdj);
    var lines = '<div class="sum-line"><span>보증금</span><b>' + HS.won(s.deposit) + '</b></div>' +
      '<div class="sum-line"><span>− 미납 월세 (퇴거 월까지)</span><b class="' + (s.arrears > 0 ? 'neg' : '') + '">' + HS.won(s.arrears) + '</b></div>' +
      '<div class="sum-line"><span>− 공제 항목 합계</span><b>' + HS.won(s.deductions) + '</b></div>' +
      '<div class="sum-line"><span>± 조정 금액</span><b>' + (s.adjustment >= 0 ? '+' : '−') + HS.won(Math.abs(s.adjustment)) + '</b></div>' +
      '<div class="sum-total"><span>' + (s.refund >= 0 ? '돌려줄 보증금' : '부족분 (추가 청구)') + '</span><b class="' + (s.refund < 0 ? 'neg' : '') + '">' + HS.won(Math.abs(s.refund)) + '</b></div>' +
      '<p class="tiny muted" style="margin-top:10px">참고: 퇴거일 ' + date + ' · 그 달 ' + s.usedDays + '일 사용 기준 일할 월세는 ' + HS.won(s.prorated) + '입니다(' + s.daysInMonth + '일 중 ' + s.usedDays + '일).</p>';
    return lines;
  }
  function updateSettleResult() {
    var box = document.getElementById('settle-result');
    if (!box) return;
    var body = box.querySelector('.card-body');
    if (body) body.innerHTML = settleResultHtml();
  }

  /* ---------- 리포트 ---------- */
  function viewReport() {
    var t = today();
    var year = ui.year;
    var ys = HS.yearSummary(state, year, t);
    var h = '<div class="page-head"><div><h1>연간 리포트</h1><p>' + year + '년 임대 수입·지출·미수를 한 장에 정리합니다.</p></div>' +
      '<div class="month-nav"><button type="button" data-act="year-prev" aria-label="이전 해">‹</button><b>' + year + '년</b><button type="button" data-act="year-next" aria-label="다음 해">›</button></div></div>';
    if (sampleMode()) h += sampleBanner();
    h += '<div class="kpis">' +
      '<div class="kpi good"><div class="k-label">연간 수납</div><div class="k-val">' + HS.num(ys.totals.paid) + '<small>원</small></div><div class="k-sub">청구 ' + HS.won(ys.totals.due) + '</div></div>' +
      '<div class="kpi ' + (ys.totals.unpaid > 0 ? 'warn' : '') + '"><div class="k-label">연간 미수</div><div class="k-val">' + HS.num(ys.totals.unpaid) + '<small>원</small></div><div class="k-sub">기한 지난 잔액</div></div>' +
      '<div class="kpi"><div class="k-label">연간 지출</div><div class="k-val">' + HS.num(ys.totals.expenses) + '<small>원</small></div><div class="k-sub">수리·공과금·세금</div></div>' +
      '<div class="kpi"><div class="k-label">순수입 (수납 − 지출)</div><div class="k-val">' + HS.num(ys.totals.net) + '<small>원</small></div><div class="k-sub">현금 기준</div></div></div>';

    h += '<section class="card"><div class="card-head"><h2>월별 현황</h2><div class="btn-row">' +
      '<button class="btn xs" type="button" data-act="doc" data-kind="annual">' + IC.print + ' 연간 현황 인쇄</button>' +
      '<button class="btn xs" type="button" data-act="export-csv" data-v="annual">CSV</button></div></div><div class="card-body">' +
      '<div style="overflow-x:auto"><table class="rep-table"><thead><tr><th>월</th><th>청구</th><th>수납</th><th>미수</th><th>지출</th><th>순수입</th></tr></thead><tbody>';
    var nowYm = HS.monthOf(t);
    ys.months.forEach(function (m, i) {
      h += '<tr class="' + (m.ym === nowYm ? 'now' : '') + '"><td class="m">' + (i + 1) + '월</td><td>' + HS.num(m.due) + '</td><td>' + HS.num(m.paid) + '</td><td class="' + (m.unpaid > 0 ? 'neg' : '') + '">' + HS.num(m.unpaid) + '</td><td>' + HS.num(m.expenses) + '</td><td>' + HS.num(m.net) + '</td></tr>';
    });
    h += '<tr class="total"><td>합계</td><td>' + HS.num(ys.totals.due) + '</td><td>' + HS.num(ys.totals.paid) + '</td><td>' + HS.num(ys.totals.unpaid) + '</td><td>' + HS.num(ys.totals.expenses) + '</td><td>' + HS.num(ys.totals.net) + '</td></tr>';
    h += '</tbody></table></div><p class="tiny muted" style="margin-top:8px">미수는 납부일이 지났는데 받지 못한 금액입니다. 이번 달 납부일 전 금액은 예약으로 보고 미수에서 뺐습니다.</p></div></section>';

    h += '<section class="card"><div class="card-head"><h2>건물별</h2></div><div class="card-body"><div style="overflow-x:auto"><table class="rep-table"><thead><tr><th>건물</th><th>호실</th><th>수납</th><th>지출</th><th>순수입</th></tr></thead><tbody>';
    if (!ys.byBuilding.length) h += '<tr><td colspan="5" class="muted">건물이 없습니다.</td></tr>';
    ys.byBuilding.forEach(function (b) {
      h += '<tr><td class="m">' + esc(b.building.name) + '</td><td>' + b.units + '</td><td>' + HS.num(b.paid) + '</td><td>' + HS.num(b.expenses) + '</td><td>' + HS.num(b.net) + '</td></tr>';
    });
    h += '</tbody></table></div></div></section>';

    var exps = state.expenses.filter(function (e) { return HS.yearOf(e.date) === year; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    h += '<section class="card"><div class="card-head"><h2>지출 내역</h2><div class="btn-row"><button class="btn xs" type="button" data-act="add-expense">' + IC.plus + ' 지출 추가</button></div></div><div class="card-body">';
    if (!exps.length) h += '<p class="muted">' + year + '년에 기록한 지출이 없어요. 수리비·공과금을 적어 두면 순수입이 정확해집니다.</p>';
    else {
      h += '<div class="list-plain">';
      exps.forEach(function (e) {
        var b = bById(e.buildingId);
        h += '<div class="lp-row"><div class="lp-main"><b>' + esc(e.category || '지출') + ' · ' + HS.won(e.amount) + '</b><small>' + esc(e.date) + ' · ' + esc(b ? b.name : '공통') + (e.memo ? ' · ' + esc(e.memo) : '') + '</small></div>' +
          '<button class="btn xs danger" type="button" data-act="delete-expense" data-id="' + esc(e.id) + '">삭제</button></div>';
      });
      h += '</div>';
    }
    h += '</div></section>';
    return h;
  }

  function openExpenseModal() {
    if (!state.buildings.length) { toast('먼저 건물을 추가해 주세요', true); return openBuildingModal(); }
    var body = '<div class="form-grid">' +
      '<div class="field"><label>건물</label><select id="e-building">' + state.buildings.map(function (b) { return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>날짜</label><input id="e-date" type="date" value="' + today() + '"/></div>' +
      '<div class="field"><label>항목</label><select id="e-cat">' + HS.EXPENSE_CATS.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>금액 (원) <span class="req">*</span></label><input id="e-amount" type="number" min="0" step="1000" placeholder="0"/></div>' +
      '<div class="field full"><label>메모</label><input id="e-memo" placeholder="예: 보일러 수리" maxlength="60"/></div></div>';
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn primary" type="button" data-act="save-expense">저장</button>';
    openModal(modalWrap('지출 추가', '', body, foot));
  }

  /* ---------- 백업·설정 ---------- */
  function viewData() {
    var pro = isPro();
    var us = HS.usage(state);
    var lic = HS.verifyLicense(state.meta.license);
    var h = '<div class="page-head"><div><h1>백업·설정</h1><p>임대인 정보, 무료 한도, 라이선스, 백업과 복원을 관리합니다.</p></div></div>';
    if (sampleMode()) h += sampleBanner();
    h += '<div class="home-grid">';
    h += '<div>';
    h += '<section class="card"><div class="card-head"><h2>무료판 사용량</h2><span class="sub">' + (pro ? 'Pro · 무제한' : '무료 한도') + '</span></div><div class="card-body"><div class="meter">' +
      '<div class="m-box"><b>' + (pro ? '무제한' : us.units + ' / ' + HS.LIMITS.units) + '</b><small>호실</small>' + (pro ? '' : '<div class="m-bar"><i style="width:' + Math.min(100, us.units / HS.LIMITS.units * 100) + '%"></i></div>') + '</div>' +
      '<div class="m-box"><b>' + (pro ? '무제한' : us.payments + ' / ' + HS.LIMITS.payments) + '</b><small>입금 기록</small>' + (pro ? '' : '<div class="m-bar"><i style="width:' + Math.min(100, us.payments / HS.LIMITS.payments * 100) + '%"></i></div>') + '</div>' +
      '</div><p class="tiny muted" style="margin-top:9px">무료판은 호실 3개, 입금 기록 30건까지이고 인쇄 문서에 워터마크가 붙습니다. 샘플 자료는 한도에서 빼요.</p>' +
      (pro ? '' : '<div class="btn-row" style="margin-top:10px"><button class="btn primary" type="button" data-act="open-paywall">호실지기 Pro 자세히 보기</button></div>') +
      '</div></section>';
    h += '<section class="card"><div class="card-head"><h2>임대인 정보</h2><span class="sub">청구서·안내문에 들어갑니다</span></div><div class="card-body">' +
      '<div class="owner-wrap">' +
      '<div class="field"><label>이름</label><input id="o-name" value="' + esc(state.owner.name) + '" placeholder="예: 박재윤"/></div>' +
      '<div class="field"><label>연락처</label><input id="o-phone" value="' + esc(state.owner.phone) + '" placeholder="010-0000-0000"/></div>' +
      '</div><div class="field" style="margin-top:10px"><label>입금 계좌 (청구서에 표시)</label><input id="o-bank" value="' + esc(state.owner.bank) + '" placeholder="예: 기업은행 012-345678-01-234 (예금주 박재윤)"/></div>' +
      '<div class="btn-row" style="margin-top:10px"><button class="btn primary" type="button" data-act="save-owner">저장</button></div></div></section>';
    h += '<section class="card"><div class="card-head"><h2>Pro 라이선스</h2><span class="sub">' + (pro ? '등록됨 · 평생 이용' : '미등록') + '</span></div><div class="card-body">';
    if (pro) {
      h += '<div class="info-box"><b>' + esc(lic.key) + '</b> 키가 등록되어 있습니다. 이 브라우저에서 오프라인으로 검증됩니다.</div>' +
        '<div class="btn-row" style="margin-top:10px"><button class="btn" type="button" data-act="remove-license">라이선스 해제</button></div>';
    } else {
      h += '<p class="muted" style="font-size:13px;margin-bottom:9px">결제 후 받은 키를 입력하면 이 브라우저에서 바로 Pro가 열립니다. 서버 확인 없이 오프라인으로 검증합니다.</p>' +
        '<div class="owner-wrap"><div class="field" style="flex:2 1 260px"><label>라이선스 키</label><input id="lic-key" placeholder="HOSIL-XXXXXXXX-XXXXXXXXXXXXXXXX" autocomplete="off"/></div>' +
        '<button class="btn primary" type="button" data-act="save-license">등록</button></div>' +
        '<div id="lic-err" class="field-err" style="margin-top:6px" hidden></div>' +
        '<div class="btn-row" style="margin-top:10px"><button class="btn amber" type="button" data-act="open-paywall">Pro 구매하기 (' + HS.won(CFG.priceKRW) + ' · $' + CFG.priceUSD + ')</button></div>';
    }
    h += '</div></section>';
    h += '</div>';

    h += '<div>';
    h += '<section class="card"><div class="card-head"><h2>백업과 복원</h2></div><div class="card-body">' +
      '<p class="muted" style="font-size:13px;margin-bottom:10px">기록은 이 브라우저에만 있어요. 브라우저 데이터를 지우거나 다른 기기로 옮길 때는 JSON 백업을 꼭 받아 두세요.</p>' +
      '<div class="btn-row"><button class="btn primary" type="button" data-act="export-json">' + IC.data + ' JSON 백업 내려받기</button>' +
      '<label class="btn" style="margin:0">JSON 복원<input id="import-file" type="file" accept="application/json,.json" hidden/></label></div>' +
      '<div class="divider" style="margin:12px 0"></div>' +
      '<b style="font-size:13px">CSV 내보내기 ' + (pro ? '' : '<span class="pill partial">Pro</span>') + '</b>' +
      '<div class="btn-row" style="margin-top:7px"><button class="btn xs" type="button" data-act="export-csv" data-v="leases">계약 목록</button>' +
      '<button class="btn xs" type="button" data-act="export-csv" data-v="payments">입금 내역</button>' +
      '<button class="btn xs" type="button" data-act="export-csv" data-v="expenses">지출 내역</button>' +
      '<button class="btn xs" type="button" data-act="export-csv" data-v="annual">연간 요약</button></div>' +
      '</div></section>';
    h += '<section class="card"><div class="card-head"><h2>샘플과 초기화</h2></div><div class="card-body"><div class="btn-row">' +
      '<button class="btn" type="button" data-act="load-sample">샘플 자료 불러오기</button>' +
      '<button class="btn" type="button" data-act="start-own">샘플 지우고 빈 장부</button>' +
      '<button class="btn danger" type="button" data-act="reset-all">모든 기록 지우기</button></div>' +
      '<p class="tiny muted" style="margin-top:9px">샘플 자료는 가상의 건물·임차인·금액입니다. 모든 기록을 지우기 전에 JSON 백업을 받아 두세요.</p></div></section>';
    h += '<section class="card"><div class="card-head"><h2>앱 정보</h2></div><div class="card-body"><div class="info-box">' +
      '<b>호실지기(Hosil)</b> v' + esc(CFG.version) + ': 1~10채 건물주 월세·계약 로컬 장부<br/>' +
      '모든 기록은 이 브라우저(localStorage)에만 저장되고 외부로 전송하지 않습니다. 광고·분석 도구·쿠키가 없습니다.<br/>' +
      '<a href="./privacy.html" target="_blank" rel="noopener" style="color:var(--brand);text-decoration:underline">개인정보 처리 안내</a></div></div></section>';
    h += '</div></div>';
    return h;
  }

  /* ---------- 결제(페이월) ---------- */
  function showPaywall(title, reason) {
    var feats = ['호실·건물 무제한 (무료판은 호실 3개)', '입금 기록 무제한 (무료판은 30건)', '인쇄 문서 워터마크 제거', 'CSV 4종 내보내기 (계약·입금·지출·연간)'];
    var body = '<div class="pay-hero"><b>' + esc(title || '호실지기 Pro') + '</b><p>' + esc(reason || '한 번 결제로 이 브라우저에서 평생 사용합니다. 구독·자동결제 없음.') + '</p>' +
      '<div class="pay-price"><strong>' + HS.won(CFG.priceKRW) + '</strong><span>평생 라이선스 · 해외 $' + CFG.priceUSD + '</span></div></div>' +
      '<ul class="pay-list">' + feats.map(function (f) { return '<li>' + IC.check + '<span>' + f + '</span></li>'; }).join('') + '</ul>' +
      '<div class="info-box">결제 후 받은 라이선스 키를 아래에 입력하세요. 키는 인터넷 연결 없이 이 브라우저에서 검증됩니다.</div>' +
      '<div class="field"><label>라이선스 키</label><input id="pay-key" placeholder="HOSIL-XXXXXXXX-XXXXXXXXXXXXXXXX" autocomplete="off"/></div>' +
      '<div id="pay-err" class="field-err" hidden></div>';
    var foot = '<button class="btn" type="button" data-act="close-modal">나중에</button>' +
      (CFG.payUrl ? '<a class="btn amber" href="' + esc(CFG.payUrl) + '" target="_blank" rel="noopener">결제 페이지 열기</a>' : '<span class="tiny muted" style="margin-right:auto">결제 페이지 준비 중</span>') +
      '<button class="btn primary" type="button" data-act="save-license" data-from="paywall">키 등록</button>';
    openModal(modalWrap('호실지기 Pro', '한 번 결제 · 평생 라이선스', body, foot));
  }
  function activateLicense(raw, errSel) {
    var res = HS.verifyLicense(raw);
    var err = document.querySelector(errSel || '#lic-err');
    if (!res.ok) {
      if (err) { err.hidden = false; err.textContent = res.reason === 'format' ? '키 형식이 올바르지 않습니다. HOSIL-XXXXXXXX-XXXXXXXXXXXXXXXX 형식인지 확인하세요.' : res.reason === 'empty' ? '키를 입력하세요.' : '유효하지 않은 키입니다. 결제 메일에 적힌 키를 그대로 붙여 넣어 주세요.'; }
      return false;
    }
    state.meta.license = res.key;
    save();
    closeModal();
    render();
    toast('Pro 라이선스가 활성화되었습니다');
    return true;
  }

  /* ---------- 인쇄 문서 ---------- */
  function wm() { return isPro() ? '' : '<div class="wm">호실지기 무료판</div>'; }
  function docOpen(title, sub) { return '<div class="doc">' + wm() + '<h1>' + esc(title) + '</h1>' + (sub ? '<div class="doc-sub">' + esc(sub) + '</div>' : ''); }
  function docClose() {
    return '<div class="doc-foot"><span>호실지기(Hosil)로 작성한 서식입니다. 참고용이며 법률·세무 자문이 아닙니다.</span><span>작성일 ' + today() + '</span></div></div>';
  }
  function ownerLabel() { return (state.owner.name || '임대인') + (state.owner.phone ? ' (' + state.owner.phone + ')' : ''); }
  function ymText(ym) { return ym.slice(0, 4) + '년 ' + Number(ym.slice(5, 7)) + '월'; }

  function buildDoc(kind, leaseId, month) {
    var t = today();
    var l = leaseId ? lById(leaseId) : null;
    var c = l ? leaseUnit(l) : null;
    if (kind === 'invoice') {
      var st = HS.monthStat(state, l, month, t);
      var paid = st.paid;
      return docOpen('월세 청구서', ymText(month) + '분') +
        '<h2>청구 정보</h2><table class="kv">' +
        '<tr><th>임대인</th><td>' + esc(ownerLabel()) + '</td></tr>' +
        '<tr><th>임차인</th><td>' + esc(l.tenantName || '') + (l.tenantPhone ? ' (' + esc(l.tenantPhone) + ')' : '') + '</td></tr>' +
        '<tr><th>임대 목적물</th><td>' + esc(c.building ? c.building.name : '') + ' ' + esc(c.unit ? c.unit.label : '') + (c.building && c.building.address ? ' · ' + esc(c.building.address) : '') + '</td></tr>' +
        '<tr><th>계약 기간</th><td>' + esc(l.start) + ' ~ ' + esc(l.end) + ' (' + (l.kind === 'store' ? '상가' : '주택') + ')</td></tr>' +
        '<tr><th>납부 기한</th><td>' + esc(st.dueDate) + '</td></tr>' +
        (state.owner.bank ? '<tr><th>입금 계좌</th><td>' + esc(state.owner.bank) + '</td></tr>' : '') + '</table>' +
        '<h2>청구 내역</h2><table><thead><tr><th>항목</th><th class="r">금액</th></tr></thead><tbody>' +
        '<tr><td>월세</td><td class="r">' + HS.won(l.rent) + '</td></tr>' +
        '<tr><td>관리비</td><td class="r">' + HS.won(l.manageFee) + '</td></tr>' +
        '<tr class="total-row"><td>청구 합계</td><td class="r">' + HS.won(st.due) + '</td></tr>' +
        (paid > 0 ? '<tr><td>이번 달 입금 확인액</td><td class="r">' + HS.won(paid) + '</td></tr><tr class="total-row"><td>남은 금액</td><td class="r">' + HS.won(st.balance) + '</td></tr>' : '') +
        '</tbody></table>' +
        '<p class="note">· 위 금액을 ' + esc(st.dueDate) + '까지 입금해 주시기 바랍니다. 입금 시 호실(' + esc(c.unit ? c.unit.label : '') + ')을 남겨 주세요.<br/>· 이체가 어려우시면 미리 연락 주시면 감사하겠습니다.</p>' +
        '<div class="sign">' + t.slice(0, 4) + '년 ' + Number(t.slice(5, 7)) + '월 ' + Number(t.slice(8, 10)) + '일<br/><br/><b>임대인 ' + esc(state.owner.name || '') + '</b> (서명 또는 날인)</div>' + docClose();
    }
    if (kind === 'receipt') {
      var st2 = HS.monthStat(state, l, month, t);
      var pays = state.payments.filter(function (p) { return p.leaseId === l.id && p.month === month; });
      var total = pays.reduce(function (a, p) { return a + (Number(p.amount) || 0); }, 0);
      return docOpen('월세 납부 영수증', ymText(month) + '분') +
        '<table class="kv"><tr><th>임대인</th><td>' + esc(ownerLabel()) + '</td></tr>' +
        '<tr><th>임차인</th><td>' + esc(l.tenantName || '') + '</td></tr>' +
        '<tr><th>임대 목적물</th><td>' + esc(c.building ? c.building.name : '') + ' ' + esc(c.unit ? c.unit.label : '') + '</td></tr>' +
        '<tr><th>귀속 월</th><td>' + esc(ymText(month)) + '</td></tr></table>' +
        '<h2>납부 내역</h2><table><thead><tr><th>입금일</th><th>방법</th><th>메모</th><th class="r">금액</th></tr></thead><tbody>' +
        (pays.length ? pays.map(function (p) { return '<tr><td>' + esc(p.paidOn) + '</td><td>' + esc(p.method || '') + '</td><td>' + esc(p.memo || '') + '</td><td class="r">' + HS.won(p.amount) + '</td></tr>'; }).join('') : '<tr><td colspan="4">입금 기록이 없습니다.</td></tr>') +
        '<tr class="total-row"><td colspan="3">합계</td><td class="r">' + HS.won(total) + '</td></tr></tbody></table>' +
        '<p class="note">· 이 달 청구액 ' + HS.won(st2.due) + ' · 납부액 ' + HS.won(total) + ' · 남은 금액 ' + HS.won(st2.balance) + '</p>' +
        '<p style="margin-top:10px">위 금액을 정히 영수하였습니다.</p>' +
        '<div class="sign">' + t.slice(0, 4) + '년 ' + Number(t.slice(5, 7)) + '월 ' + Number(t.slice(8, 10)) + '일<br/><br/><b>임대인 ' + esc(state.owner.name || '') + '</b> (서명 또는 날인)</div>' + docClose();
    }
    if (kind === 'notice') {
      var n = HS.leaseNotice(l, t);
      return docOpen('임대차 계약 만기 안내문', '') +
        '<table class="kv">' +
        '<tr><th>받는 사람</th><td>' + esc(l.tenantName || '') + ' 님</td></tr>' +
        '<tr><th>임대 목적물</th><td>' + esc(c.building ? c.building.name : '') + ' ' + esc(c.unit ? c.unit.label : '') + (c.building && c.building.address ? ' (' + esc(c.building.address) + ')' : '') + '</td></tr>' +
        '<tr><th>임대차 기간</th><td>' + esc(l.start) + ' ~ ' + esc(l.end) + '</td></tr>' +
        '<tr><th>보증금 / 월세</th><td>' + HS.won(l.deposit) + ' / ' + HS.won(HS.chargeOf(l)) + '</td></tr>' +
        '<tr><th>계약 만료일</th><td>' + esc(l.end) + '</td></tr>' +
        '<tr><th>갱신 의사 회신 기한</th><td>' + esc(n.phase === 'window' ? n.deadline : HS.addDays(t, 7)) + '</td></tr></table>' +
        '<p style="margin-top:14px">안녕하세요, 임대인 ' + esc(state.owner.name || '') + '입니다.<br/>위 임대차 계약이 ' + esc(l.end) + ' 만료될 예정입니다. 계속 거주하실지, 이사 계획이 있으신지 위 회신 기한까지 알려 주시면 감사하겠습니다.</p>' +
        '<p class="note">· ' + (n.kind === 'store' ? '상가건물임대차보호법 제10조' : '주택임대차보호법 제6조') + '에 따라 임대인은 만료 6개월 전부터 ' + (n.kind === 'store' ? '1개월' : '2개월') + ' 전까지 갱신 거절 또는 조건 변경을 통지해야 합니다.<br/>· 이 기간에 통지하지 않으면 같은 조건으로 자동 갱신(' + (n.kind === 'store' ? '상가 1년' : '주택 2년') + ')된 것으로 봅니다.<br/>· 회신 내용에 따라 재계약 절차를 안내드리겠습니다.</p>' +
        '<div class="sign">' + t.slice(0, 4) + '년 ' + Number(t.slice(5, 7)) + '월 ' + Number(t.slice(8, 10)) + '일<br/><br/><b>임대인 ' + esc(state.owner.name || '') + '</b> (서명 또는 날인)</div>' + docClose();
    }
    if (kind === 'refuse') {
      var n2 = HS.leaseNotice(l, t);
      var law = l.kind === 'store' ? '상가건물 임대차보호법 제10조' : '주택임대차보호법 제6조';
      return docOpen('계약갱신 거절 통지서', '') +
        '<table class="kv"><tr><th>수신</th><td>' + esc(l.tenantName || '') + ' 님</td></tr>' +
        '<tr><th>임대 목적물</th><td>' + esc(c.building ? c.building.name : '') + ' ' + esc(c.unit ? c.unit.label : '') + '</td></tr>' +
        '<tr><th>임대차 기간</th><td>' + esc(l.start) + ' ~ ' + esc(l.end) + '</td></tr>' +
        '<tr><th>보증금 / 월세</th><td>' + HS.won(l.deposit) + ' / ' + HS.won(HS.chargeOf(l)) + '</td></tr></table>' +
        '<p style="margin-top:14px;line-height:1.9">1. 귀하와 임대인 ' + esc(state.owner.name || '') + ' 사이에 체결된 위 임대차 계약은 ' + esc(l.end) + ' 만료됩니다.<br/>' +
        '2. 임대인은 위 임대차 계약을 갱신하지 아니할 것을 「' + law + '」에 따라 통지합니다.<br/>' +
        '3. 갱신 거절 사유: __________________________________________________________________<br/>' +
        '4. 통지 기한: ' + (n2.phase === 'passed' ? '※ 통지 기한(' + n2.deadline + ')이 지난 뒤 작성된 통지서입니다. 통지 시점을 다시 확인하세요.' : '이 통지는 통지 기간(' + n2.open + ' ~ ' + n2.deadline + ') 안에 발송합니다.') + '</p>' +
        '<p class="note">· ' + (l.kind === 'store' ? '상가건물임대차보호법 제10조제1항: 임차인이 3기 차임 연체 등 정당한 사유가 있는 경우에만 갱신을 거절할 수 있습니다.' : '주택임대차보호법 제6조의3제1항: 실제 거주, 연체 등 정당한 사유가 있는 경우에만 갱신을 거절할 수 있습니다. 정당한 사유 없는 거절은 손해배상 책임이 생길 수 있습니다.') + '<br/>· 내용증명 또는 내용이 증명되는 방법으로 발송하고 배달 증빙을 보관하세요. 이 서식은 참고용이며, 발송 전 변호사·법무사와 확인하는 것을 권합니다.</p>' +
        '<div class="sign">' + t.slice(0, 4) + '년 ' + Number(t.slice(5, 7)) + '월 ' + Number(t.slice(8, 10)) + '일<br/><br/><b>통지인(임대인) ' + esc(state.owner.name || '') + '</b> (서명 또는 날인)</div>' + docClose();
    }
    if (kind === 'settle') {
      var date = HS.isDate(ui.settleDate) ? ui.settleDate : t;
      var s = HS.settle(state, l, date, ui.settleDeductions, ui.settleAdj);
      return docOpen('퇴거 보증금 정산서', '') +
        '<table class="kv"><tr><th>임차인</th><td>' + esc(l.tenantName || '') + '</td></tr>' +
        '<tr><th>임대 목적물</th><td>' + esc(c.building ? c.building.name : '') + ' ' + esc(c.unit ? c.unit.label : '') + '</td></tr>' +
        '<tr><th>계약 기간</th><td>' + esc(l.start) + ' ~ ' + esc(date) + ' (퇴거일 기준)</td></tr></table>' +
        '<h2>정산 내역</h2><table><thead><tr><th>항목</th><th class="r">금액</th></tr></thead><tbody>' +
        '<tr><td>보증금</td><td class="r">' + HS.won(s.deposit) + '</td></tr>' +
        '<tr><td>미납 월세 (퇴거 월까지)</td><td class="r">− ' + HS.won(s.arrears) + '</td></tr>' +
        (ui.settleDeductions.length ? ui.settleDeductions.map(function (d) { return '<tr><td>공제 · ' + esc(d.label || '항목') + '</td><td class="r">− ' + HS.won(d.amount) + '</td></tr>'; }).join('') : '') +
        (s.adjustment !== 0 ? '<tr><td>조정 금액</td><td class="r">' + (s.adjustment >= 0 ? '+ ' : '− ') + HS.won(Math.abs(s.adjustment)) + '</td></tr>' : '') +
        '<tr class="total-row"><td>' + (s.refund >= 0 ? '돌려줄 보증금' : '부족분 (추가 청구)') + '</td><td class="r">' + HS.won(Math.abs(s.refund)) + '</td></tr></tbody></table>' +
        '<p class="note">· 참고: 퇴거일 ' + esc(date) + ' · ' + s.daysInMonth + '일 중 ' + s.usedDays + '일 사용 기준 일할 월세 ' + HS.won(s.prorated) + '<br/>· 위 정산에 이의가 없으면 임차인과 임대인이 확인·서명합니다.</p>' +
        '<table style="margin-top:22px"><tbody><tr><th style="width:50%">임대인</th><th>임차인</th></tr><tr><td style="height:52px">' + esc(state.owner.name || '') + ' (서명)</td><td>' + esc(l.tenantName || '') + ' (서명)</td></tr></tbody></table>' +
        '<div class="sign">' + t.slice(0, 4) + '년 ' + Number(t.slice(5, 7)) + '월 ' + Number(t.slice(8, 10)) + '일</div>' + docClose();
    }
    if (kind === 'annual') {
      var year = ui.year;
      var ys = HS.yearSummary(state, year, t);
      var exps = state.expenses.filter(function (e) { return HS.yearOf(e.date) === year; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      return docOpen(year + '년 임대 현황', '임대인 ' + (state.owner.name || '')) +
        '<h2>월별 수입</h2><table><thead><tr><th>월</th><th class="r">청구</th><th class="r">수납</th><th class="r">미수</th><th class="r">지출</th><th class="r">순수입</th></tr></thead><tbody>' +
        ys.months.map(function (m, i) { return '<tr><td>' + (i + 1) + '월</td><td class="r">' + HS.won(m.due) + '</td><td class="r">' + HS.won(m.paid) + '</td><td class="r">' + HS.won(m.unpaid) + '</td><td class="r">' + HS.won(m.expenses) + '</td><td class="r">' + HS.won(m.net) + '</td></tr>'; }).join('') +
        '<tr class="total-row"><td>합계</td><td class="r">' + HS.won(ys.totals.due) + '</td><td class="r">' + HS.won(ys.totals.paid) + '</td><td class="r">' + HS.won(ys.totals.unpaid) + '</td><td class="r">' + HS.won(ys.totals.expenses) + '</td><td class="r">' + HS.won(ys.totals.net) + '</td></tr></tbody></table>' +
        '<h2>건물별</h2><table><thead><tr><th>건물</th><th class="r">호실</th><th class="r">수납</th><th class="r">지출</th><th class="r">순수입</th></tr></thead><tbody>' +
        ys.byBuilding.map(function (b) { return '<tr><td>' + esc(b.building.name) + '</td><td class="r">' + b.units + '</td><td class="r">' + HS.won(b.paid) + '</td><td class="r">' + HS.won(b.expenses) + '</td><td class="r">' + HS.won(b.net) + '</td></tr>'; }).join('') +
        '</tbody></table>' +
        '<h2>지출 내역 (' + exps.length + '건)</h2>' + (exps.length ? '<table><thead><tr><th>날짜</th><th>건물</th><th>항목</th><th>메모</th><th class="r">금액</th></tr></thead><tbody>' +
          exps.map(function (e) { var b = bById(e.buildingId); return '<tr><td>' + esc(e.date) + '</td><td>' + esc(b ? b.name : '') + '</td><td>' + esc(e.category) + '</td><td>' + esc(e.memo || '') + '</td><td class="r">' + HS.won(e.amount) + '</td></tr>'; }).join('') +
          '</tbody></table>' : '<p class="note">기록된 지출이 없습니다.</p>') +
        '<p class="note">· 수납은 입금 기록 기준, 미수는 납부일이 지난 잔액입니다. 세무 신고 자료로 쓰기 전에 세무사와 확인하세요.</p>' + docClose();
    }
    return docOpen('문서', '');
  }

  function printDoc(kind, leaseId, month) {
    if (kind === 'settle' && !leaseId) leaseId = ui.settleLease;
    var html = buildDoc(kind, leaseId, month);
    document.getElementById('print-root').innerHTML = html;
    setTimeout(function () { window.print(); }, 30);
  }

  /* ---------- 파일 내려받기·복사 ---------- */
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 200);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('문구를 복사했어요. 문자나 카톡에 붙여 넣으세요'); }, function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('문구를 복사했어요. 문자나 카톡에 붙여 넣으세요'); } catch (e) { toast('복사에 실패했어요', true); }
    document.body.removeChild(ta);
  }

  function exportCSV(v) {
    if (!isPro()) return showPaywall('CSV 내보내기', 'CSV 내보내기는 Pro 기능입니다. 무료판은 JSON 백업과 인쇄를 쓸 수 있어요.');
    var rows = [], name = 'hosil-' + v + '.csv';
    if (v === 'leases') {
      rows.push(['건물', '호실', '임차인', '연락처', '유형', '보증금', '월세', '관리비', '납부일', '시작일', '종료일', '신고완료', '상태']);
      state.leases.forEach(function (l) { var c = leaseUnit(l); rows.push([c.building ? c.building.name : '', c.unit ? c.unit.label : '', l.tenantName || '', l.tenantPhone || '', l.kind === 'store' ? '상가' : '주택', l.deposit, l.rent, l.manageFee, l.payDay, l.start, l.end, l.reported ? 'Y' : 'N', HS.leasePhaseLabel(HS.leasePhase(l, today()))]); });
    } else if (v === 'payments') {
      rows.push(['건물', '호실', '임차인', '귀속월', '입금일', '금액', '방법', '메모']);
      state.payments.slice().sort(function (a, b) { return a.month < b.month ? -1 : a.month > b.month ? 1 : (a.paidOn < b.paidOn ? -1 : 1); }).forEach(function (p) {
        var l = lById(p.leaseId); var c = l ? leaseUnit(l) : { building: null, unit: null };
        rows.push([c.building ? c.building.name : '', c.unit ? c.unit.label : '', l ? l.tenantName || '' : '', p.month, p.paidOn, p.amount, p.method || '', p.memo || '']);
      });
    } else if (v === 'expenses') {
      rows.push(['건물', '날짜', '항목', '금액', '메모']);
      state.expenses.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (e) { var b = bById(e.buildingId); rows.push([b ? b.name : '', e.date, e.category || '', e.amount, e.memo || '']); });
    } else {
      var ys = HS.yearSummary(state, ui.year, today());
      rows.push([ui.year + '년 월별 임대 현황']);
      rows.push(['월', '청구', '수납', '미수', '지출', '순수입']);
      ys.months.forEach(function (m, i) { rows.push([(i + 1) + '월', m.due, m.paid, m.unpaid, m.expenses, m.net]); });
      rows.push(['합계', ys.totals.due, ys.totals.paid, ys.totals.unpaid, ys.totals.expenses, ys.totals.net]);
      rows.push([]);
      rows.push(['건물', '호실', '수납', '지출', '순수입']);
      ys.byBuilding.forEach(function (b) { rows.push([b.building.name, b.units, b.paid, b.expenses, b.net]); });
      name = 'hosil-' + ui.year + '-annual.csv';
    }
    download(name, HS.toCSV(rows), 'text/csv');
    toast('CSV 파일을 내려받았어요');
  }

  /* ---------- 데이터 작업 ---------- */
  function clearRecords() {
    state.buildings = []; state.units = []; state.leases = []; state.payments = []; state.expenses = [];
  }
  function loadSample(force) {
    if (!force && HS.usage(state).units > 0) {
      return confirmModal('샘플 자료로 바꿀까요?', '지금 장부에 있는 내 건물·호실·계약·입금 기록이 샘플로 바뀝니다. 먼저 JSON 백업을 받아 두세요.', '샘플 불러오기', function () {
        var owner = state.owner; state = window.HosilSample.build(today()); state.owner = owner.name || owner.phone || owner.bank ? owner : state.owner; state.meta.onboarded = true; state.meta.sample = true; save(); render(); toast('샘플 자료를 불러왔어요');
      });
    }
    var owner = state.owner;
    state = window.HosilSample.build(today());
    if (owner && (owner.name || owner.phone || owner.bank)) state.owner = owner;
    state.meta.onboarded = true; state.meta.sample = true;
    save(); render(); toast('샘플 자료를 불러왔어요');
  }
  function startOwn() {
    confirmModal('샘플을 지우고 내 장부를 시작할까요?', '샘플 건물·호실·계약·입금 기록이 지워집니다. 임대인 정보는 그대로 둡니다.', '샘플 지우기', function () {
      clearRecords(); state.meta.sample = false; state.meta.onboarded = true; save(); go('units'); render(); toast('빈 장부를 열었어요. 건물부터 추가하세요');
    });
  }
  function confirmModal(title, desc, okLabel, onOk, danger) {
    var foot = '<button class="btn" type="button" data-act="close-modal">취소</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" type="button" data-act="confirm-ok">' + esc(okLabel || '확인') + '</button>';
    pendingConfirm = onOk;
    openModal(modalWrap(title, desc || '', '<p class="muted" style="font-size:13px">' + esc(desc || '') + '</p>', foot, 'sm'));
  }
  var pendingConfirm = null;

  /* ---------- 이벤트 ---------- */
  function onAct(act, ds, el) {
    var t = today();
    if (act === 'modal-ov') { if (el === document.getElementById('modal-root').firstElementChild) closeModal(); return; }
    if (act === 'close-modal') return closeModal();
    if (act === 'confirm-ok') { var fn = pendingConfirm; pendingConfirm = null; closeModal(); if (fn) fn(); return; }
    if (act === 'onboard-sample') { loadSample(true); return; }
    if (act === 'onboard-blank') { state.meta.onboarded = true; state.meta.sample = false; save(); go('units'); render(); return; }
    if (act === 'load-sample') { loadSample(false); return; }
    if (act === 'start-own') { startOwn(); return; }
    if (act === 'go') { closeModal(); go(ds.route); if (currentRoute() === ds.route) render(); return; }
    if (act === 'agenda-go') {
      var map = { notice: 'deadlines', notice_passed: 'deadlines', expiry: 'deadlines', report: 'deadlines', arrears: 'rent', movein: 'units' };
      return go(map[ds.kind] || 'home');
    }
    if (act === 'filter-building') { ui.bFilter = ds.id; render(); return; }
    if (act === 'month-prev') { ui.month = HS.prevMonth(ui.month); render(); return; }
    if (act === 'month-next') { ui.month = HS.nextMonth(ui.month); render(); return; }
    if (act === 'month-now') { ui.month = HS.monthOf(t); render(); return; }
    if (act === 'year-prev') { ui.year = String(Number(ui.year) - 1); render(); return; }
    if (act === 'year-next') { ui.year = String(Number(ui.year) + 1); render(); return; }
    if (act === 'add-building') return openBuildingModal('');
    if (act === 'edit-building') return openBuildingModal(ds.id);
    if (act === 'save-building') {
      var name = formVal('b-name');
      if (!name) return toast('건물 이름을 입력하세요', true);
      var data = { name: name, address: formVal('b-addr'), kind: formVal('b-kind') || '주택', memo: formVal('b-memo') };
      if (ds.id) { var b = bById(ds.id); Object.assign(b, data); } else { var nb = Object.assign({ id: HS.uid('b') }, data); if (sampleMode()) nb.s = 1; state.buildings.push(nb); }
      save(); closeModal(); render(); toast('건물을 저장했어요'); return;
    }
    if (act === 'delete-building') {
      var bid = ds.id;
      var hasUnits = state.units.some(function (u) { return u.buildingId === bid; });
      return confirmModal('건물을 삭제할까요?', hasUnits ? '이 건물에 호실·계약이 있어 함께 정리해야 합니다. 먼저 호실을 옮기거나 삭제하세요.' : '건물 정보가 삭제됩니다.', '삭제', function () {
        if (hasUnits) return toast('호실이 남아 있어 삭제할 수 없어요', true);
        state.buildings = state.buildings.filter(function (b) { return b.id !== bid; });
        save(); closeModal(); render(); toast('건물을 삭제했어요');
      }, true);
    }
    if (act === 'add-unit') return openUnitModalForm('', ds.building || (ui.bFilter !== 'all' ? ui.bFilter : ''));
    if (act === 'edit-unit') return openUnitModalForm(ds.id, '');
    if (act === 'save-unit') {
      var label = formVal('u-label'); var bld = formVal('u-building');
      if (!label) return toast('호실 이름을 입력하세요', true);
      if (!bld) return toast('건물을 고르세요', true);
      var ud = { buildingId: bld, label: label, memo: formVal('u-memo') };
      if (ds.id) Object.assign(uById(ds.id), ud);
      else {
        if (!isPro() && !sampleMode() && HS.usage(state).units >= HS.LIMITS.units) return showPaywall('호실 추가', '무료판은 호실 3개까지입니다. Pro는 호실·건물이 무제한입니다.');
        var nu = Object.assign({ id: HS.uid('u') }, ud); if (sampleMode()) nu.s = 1; state.units.push(nu);
      }
      save(); closeModal(); render(); toast('호실을 저장했어요'); return;
    }
    if (act === 'delete-unit') {
      var uid = ds.id;
      var hasLease = state.leases.some(function (l) { return l.unitId === uid; });
      return confirmModal('호실을 삭제할까요?', hasLease ? '이 호실의 계약과 입금 기록도 함께 삭제됩니다.' : '호실 정보가 삭제됩니다.', '삭제', function () {
        var lIds = state.leases.filter(function (l) { return l.unitId === uid; }).map(function (l) { return l.id; });
        state.leases = state.leases.filter(function (l) { return l.unitId !== uid; });
        state.payments = state.payments.filter(function (p) { return lIds.indexOf(p.leaseId) < 0; });
        state.units = state.units.filter(function (u) { return u.id !== uid; });
        save(); closeModal(); render(); toast('호실을 삭제했어요');
      }, true);
    }
    if (act === 'open-unit') return openUnitModal(ds.id);
    if (act === 'share-unit') { shareUrl(buildDeepLink(), '호실지기 · 호실 상세', '호실지기 — 호실 상세 화면'); return; }
    if (act === 'add-lease') { closeModal(); return openLeaseModal('', ds.unit || (state.units[0] ? state.units[0].id : '')); }
    if (act === 'edit-lease') { closeModal(); return openLeaseModal(ds.id, ''); }
    if (act === 'save-lease') {
      var tenant = formVal('l-tenant');
      if (!tenant) return toast('임차인 이름을 입력하세요', true);
      var unitId = ds.id ? lById(ds.id).unitId : formVal('l-unit');
      if (!unitId) return toast('호실을 고르세요', true);
      var start = formVal('l-start'), end = formVal('l-end');
      if (!HS.isDate(start) || !HS.isDate(end)) return toast('계약 시작일과 종료일을 입력하세요', true);
      if (end < start) return toast('종료일이 시작일보다 빠릅니다', true);
      var payDay = Math.max(1, Math.min(31, formNum('l-payday') || 1));
      var d = { unitId: unitId, tenantName: tenant, tenantPhone: formVal('l-phone'), kind: formVal('l-kind') === 'store' ? 'store' : 'home', deposit: formNum('l-deposit'), rent: formNum('l-rent'), manageFee: formNum('l-fee'), payDay: payDay, start: start, end: end, memo: formVal('l-memo'), reported: !!(document.getElementById('l-reported') && document.getElementById('l-reported').checked) };
      if (!ds.id) {
        if (activeLeasesForUnit(unitId).length) return toast('이 호실에 진행 중인 계약이 있어요. 만기·신고 화면에서 재계약으로 처리하거나 기존 계약을 종료하세요', true);
        var nl = Object.assign({ id: HS.uid('l') }, d); if (sampleMode()) nl.s = 1; state.leases.push(nl);
      } else Object.assign(lById(ds.id), d);
      save(); closeModal(); render(); toast('계약을 저장했어요'); return;
    }
    if (act === 'quick-pay') return openPaymentModal(ds.id, ds.month);
    if (act === 'save-payment') {
      var lease = lById(ds.id); var month = ds.month;
      var amount = formNum('p-amount'); var paidOn = formVal('p-date');
      if (amount <= 0) return toast('입금액을 입력하세요', true);
      if (!HS.isDate(paidOn)) return toast('입금일을 입력하세요', true);
      if (!lease.s && !isPro() && HS.usage(state).payments >= HS.LIMITS.payments) return showPaywall('입금 기록 추가', '무료판은 입금 기록 30건까지입니다.');
      var pay = { id: HS.uid('p'), leaseId: lease.id, month: month, amount: amount, paidOn: paidOn, method: formVal('p-method') || '계좌이체', memo: formVal('p-memo') };
      if (lease.s || sampleMode()) pay.s = 1;
      state.payments.push(pay);
      save(); closeModal(); render(); toast(HS.won(amount) + ' 입금을 기록했어요'); return;
    }
    if (act === 'delete-payment') {
      state.payments = state.payments.filter(function (p) { return p.id !== ds.id; });
      save(); render(); openPaymentModal(ds.lease, ds.month); toast('입금 기록을 삭제했어요'); return;
    }
    if (act === 'copy-sms') {
      var l = lById(ds.id); var c = leaseUnit(l);
      if (ds.kind === 'expiry') {
        var n = HS.leaseNotice(l, t);
        copyText(HS.smsTemplate('expiry', { tenant: l.tenantName, building: c.building ? c.building.name : '', unit: c.unit ? c.unit.label : '', endText: l.end.slice(0, 4) + '년 ' + Number(l.end.slice(5, 7)) + '월 ' + Number(l.end.slice(8, 10)) + '일', replyBy: HS.shortDate(n.phase === 'window' ? n.deadline : HS.addDays(t, 7)) }));
      } else {
        var st = HS.monthStat(state, l, ds.month, t);
        var ar = HS.arrears(state, l, t);
        copyText(HS.smsTemplate(ds.kind, { tenant: l.tenantName, building: c.building ? c.building.name : '', unit: c.unit ? c.unit.label : '', monthText: Number(ds.month.slice(5, 7)) + '월', amount: ds.kind === 'final' ? ar.amount : st.balance, dueDate: st.dueDate, bank: state.owner.bank, dueText: HS.shortDate(HS.addDays(t, 3)) + '까지' }));
      }
      return;
    }
    if (act === 'renew-lease') return openRenewModal(ds.id);
    if (act === 'save-renew') {
      var rl = lById(ds.id);
      var rs = formVal('r-start'), re = formVal('r-end');
      if (!HS.isDate(rs) || !HS.isDate(re) || re < rs) return toast('날짜를 확인하세요', true);
      var oldCharge = HS.chargeOf(rl);
      var newDep = formNum('r-deposit'), newRent = formNum('r-rent'), newFee = formNum('r-fee');
      var terms = HS.termsOf(rl).slice();
      var nTerm = { from: rs, deposit: newDep, rent: newRent, manageFee: newFee };
      var replaced = false;
      terms = terms.filter(function (x) { if (HS.monthOf(x.from) === HS.monthOf(rs)) { replaced = true; return false; } return true; });
      terms.push(nTerm);
      rl.terms = terms.sort(function (a, b) { return a.from < b.from ? -1 : 1; });
      rl.end = re; rl.deposit = newDep; rl.rent = newRent; rl.manageFee = newFee; rl.payDay = Math.max(1, Math.min(31, formNum('r-payday') || 1));
      rl.status = 'active';
      if (oldCharge !== newRent + newFee) { rl.reported = false; rl.renewedAt = t; }
      save(); closeModal(); render(); toast('재계약 내용을 저장했어요'); return;
    }
    if (act === 'toggle-reported') {
      var tl = lById(ds.id); tl.reported = !tl.reported; save(); render();
      toast(tl.reported ? '신고 완료로 표시했어요' : '신고 완료를 취소했어요'); return;
    }
    if (act === 'settle-add-ded') { var n0 = ui.settleDeductions.length; ui.settleDeductions = ui.settleDeductions.concat([{ label: '', amount: 0 }]); ui.noFocus = true; render(); var inp = document.querySelector('[data-f="ded-label"][data-i="' + n0 + '"]'); if (inp) inp.focus(); return; }
    if (act === 'settle-remove-ded') { ui.settleDeductions = ui.settleDeductions.filter(function (_, i) { return i !== Number(ds.i); }); render(); return; }
    if (act === 'settle-add-prorated') {
      var sl = lById(ui.settleLease); var sd = HS.isDate(ui.settleDate) ? ui.settleDate : t;
      if (!sl) return;
      var pr = HS.settle(state, sl, sd, [], 0).prorated;
      ui.settleDeductions = ui.settleDeductions.concat([{ label: '일할 월세', amount: pr }]); render(); toast('일할 월세 ' + HS.won(pr) + '을 공제 항목에 넣었어요'); return;
    }
    if (act === 'settle-end') {
      var el2 = lById(ds.id);
      return confirmModal('퇴거 처리할까요?', el2.tenantName + '님 계약을 ' + (ui.settleDate || t) + '에 종료합니다. 호실은 공실이 됩니다.', '퇴거 처리', function () {
        if (HS.isDate(ui.settleDate) && ui.settleDate >= el2.start) el2.end = ui.settleDate;
        el2.status = 'ended'; save(); render(); toast('계약을 종료했습니다. 호실이 공실로 바뀌었어요');
      }, true);
    }
    if (act === 'add-expense') return openExpenseModal();
    if (act === 'save-expense') {
      var amt = formNum('e-amount'); if (amt <= 0) return toast('금액을 입력하세요', true);
      if (!state.buildings.length) return toast('건물이 없습니다', true);
      var ex = { id: HS.uid('e'), buildingId: formVal('e-building'), date: HS.isDate(formVal('e-date')) ? formVal('e-date') : t, category: formVal('e-cat') || '기타', amount: amt, memo: formVal('e-memo') };
      if (sampleMode()) ex.s = 1;
      state.expenses.push(ex); save(); closeModal(); render(); toast('지출을 기록했어요'); return;
    }
    if (act === 'delete-expense') { state.expenses = state.expenses.filter(function (e) { return e.id !== ds.id; }); save(); render(); toast('지출을 삭제했어요'); return; }
    if (act === 'doc') return printDoc(ds.kind, ds.id, ds.month);
    if (act === 'export-json') {
      download('hosil-backup-' + t + '.json', JSON.stringify(state, null, 1), 'application/json');
      toast('JSON 백업 파일을 내려받았어요'); return;
    }
    if (act === 'export-csv') return exportCSV(ds.v);
    if (act === 'save-owner') {
      state.owner.name = formVal('o-name'); state.owner.phone = formVal('o-phone'); state.owner.bank = formVal('o-bank');
      save(); render(); toast('임대인 정보를 저장했어요'); return;
    }
    if (act === 'open-paywall') return showPaywall('호실지기 Pro', '한 번 결제로 이 브라우저에서 평생 사용합니다. 구독·자동결제 없음.');
    if (act === 'save-license') {
      var from = ds.from === 'paywall';
      var raw = from ? formVal('pay-key') : (document.getElementById('lic-key') ? document.getElementById('lic-key').value : '');
      return activateLicense(raw, from ? '#pay-err' : '#lic-err');
    }
    if (act === 'remove-license') {
      return confirmModal('라이선스를 해제할까요?', 'Pro 기능(무제한 호실·입금 기록, CSV, 워터마크 제거)이 다시 잠깁니다. 기록은 그대로 남습니다.', '해제', function () {
        state.meta.license = ''; save(); render(); toast('라이선스를 해제했어요');
      }, true);
    }
    if (act === 'reset-all') {
      return confirmModal('모든 기록을 지울까요?', '건물·호실·계약·입금·지출이 모두 삭제되고 되돌릴 수 없습니다. 먼저 JSON 백업을 받아 두세요.', '모두 지우기', function () {
        var lic = state.meta.license; state = HS.blankState(); state.meta.license = lic; state.meta.onboarded = true; save(); go('home'); render(); toast('모든 기록을 지웠어요');
      }, true);
    }
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.tagName === 'A') return; /* 결제 링크 등 */
    var act = el.getAttribute('data-act');
    if (act === 'modal-ov') { if (e.target === el) closeModal(); return; }
    if (el.disabled) return;
    if (act !== 'confirm-ok' && !el.closest('.modal')) {} /* nothing */
    if (act !== 'save-license' && el.tagName === 'BUTTON') e.preventDefault();
    onAct(act, el.dataset, el);
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (el.id === 'import-file') {
      var f = el.files && el.files[0]; if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          if (!data || typeof data !== 'object' || !Array.isArray(data.units)) throw new Error('bad');
          confirmModal('백업을 복원할까요?', '지금 장부가 백업 파일 내용으로 바뀝니다.', '복원', function () {
            var lic0 = state.meta.license;
            state = HS.normalize(data); state.meta.onboarded = true; if (!state.meta.license && lic0) state.meta.license = lic0;
            save(); render(); toast('백업을 복원했어요');
          });
        } catch (err) { toast('호실지기 백업 파일이 아닙니다', true); }
        el.value = '';
      };
      reader.readAsText(f);
      return;
    }
    var f = el.getAttribute && el.getAttribute('data-f');
    if (!f) return;
    if (f === 'settle-lease') { ui.settleLease = el.value; ui.settleTouched = true; render(); }
    else if (f === 'settle-date') { ui.settleDate = el.value; render(); }
  });

  document.addEventListener('input', function (e) {
    var el = e.target; var f = el.getAttribute && el.getAttribute('data-f'); if (!f) return;
    var i = Number(el.getAttribute('data-i'));
    if (f === 'ded-label') { ui.settleDeductions[i].label = el.value; }
    else if (f === 'ded-amt') { ui.settleDeductions[i].amount = HS.parseNum(el.value); updateSettleResult(); }
    else if (f === 'settle-adj') { ui.settleAdj = HS.parseNum(el.value); updateSettleResult(); }
  });

  document.getElementById('menu-btn').addEventListener('click', function () { document.getElementById('sidebar').classList.add('open'); });
  document.getElementById('sidebar-close').addEventListener('click', function () { document.getElementById('sidebar').classList.remove('open'); });
  document.querySelectorAll('.sidebar .nav-item').forEach(function (a) { a.addEventListener('click', function () { document.getElementById('sidebar').classList.remove('open'); }); });
  document.querySelector('.tabbar [data-act="open-menu"]').addEventListener('click', function () { document.getElementById('sidebar').classList.add('open'); });
  document.getElementById('license-chip').addEventListener('click', function () { showPaywall('호실지기 Pro', '한 번 결제로 이 브라우저에서 평생 사용합니다. 구독·자동결제 없음.'); });
  document.getElementById('share-btn').addEventListener('click', shareCurrent);

  window.addEventListener('hashchange', function () { closeModal(); render(); });

  var inc = incomingHash();
  if (inc) {
    try { history.replaceState(null, '', location.pathname + inc); } catch (e) { location.hash = inc.slice(1); }
  }
  load();
  if (!ui.month) ui.month = HS.monthOf(today());
  if (!ui.year) ui.year = today().slice(0, 4);
  render();

  /* 테스트용 노출 */
  window.__hosil = {
    HS: HS, getState: function () { return state; }, today: today, render: render, go: go,
    openPaymentModal: openPaymentModal, buildDoc: buildDoc, isPro: isPro, save: save,
    deepLink: buildDeepLink, parseHash: parseHash
  };
})();
