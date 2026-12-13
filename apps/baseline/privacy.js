/* Baseline privacy page — language only. Nothing else runs here. */
(function () {
  'use strict';
  var KEY = 'baseline.lang';
  var root = document.documentElement;
  var button = document.getElementById('lang');
  var lang = 'ko';

  function apply(next) {
    lang = next === 'en' ? 'en' : 'ko';
    root.setAttribute('data-lang', lang);
    root.lang = lang;
    if (button) button.textContent = lang === 'ko' ? 'EN' : '한국어';
    try { localStorage.setItem(KEY, lang); } catch (_) { /* private mode */ }
  }

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  apply(saved === 'en' ? 'en' : 'ko');
  if (button) button.addEventListener('click', function () { apply(lang === 'ko' ? 'en' : 'ko'); });
})();
