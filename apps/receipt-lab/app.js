/* 영수증 작업실 랜딩 동작: config.js의 링크 연결, 마감 문구, 연도 표기 */
(function () {
  var cfg = window.RW_CONFIG || {};
  var links = document.querySelectorAll('[data-link]');
  var missing = 0;

  links.forEach(function (el) {
    var key = el.getAttribute('data-link');
    var url = (cfg[key] || '').trim();
    if (url) {
      el.setAttribute('href', url);
      if (/^https?:\/\//.test(url)) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener');
      }
      el.classList.remove('is-unlinked');
    } else {
      missing += 1;
      var fallback = el.getAttribute('data-fallback') || 'join';
      el.setAttribute('href', '#' + fallback);
      el.classList.add('is-unlinked');
    }
  });

  if (cfg.closed) {
    document.querySelectorAll('[data-link="joinUrl"]').forEach(function (el) {
      el.textContent = el.classList.contains('btn-small') ? '대기 명단' : '대기 명단 신청';
    });
    document.querySelectorAll('[data-link="applyFormUrl"]').forEach(function (el) {
      el.textContent = '대기 명단 신청서 쓰기';
    });
  }

  var note = document.getElementById('config-note');
  if (note) {
    var coreMissing = !(cfg.joinUrl || '').trim() || !(cfg.applyFormUrl || '').trim();
    note.hidden = !coreMissing;
  }

  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  window.RW_LINK_AUDIT = { links: links.length, missing: missing };
})();
