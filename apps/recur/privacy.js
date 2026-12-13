/* Recur privacy page — language only. Nothing else runs here. */
(function () {
  'use strict';
  var KEY = 'recur:prefs:v1';
  var root = document.documentElement;
  var button = document.getElementById('lang');
  var lang = 'ko';

  function readPrefs() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) || {} : {};
    } catch (_) { return {}; }
  }

  function apply(next) {
    lang = next === 'en' ? 'en' : 'ko';
    root.setAttribute('data-lang', lang);
    root.lang = lang;
    if (button) button.textContent = lang === 'ko' ? 'EN' : '한국어';
    try {
      var prefs = readPrefs();
      prefs.lang = lang;
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch (_) { /* private mode */ }
  }

  var saved = readPrefs().lang;
  apply(saved === 'en' ? 'en' : 'ko');
  if (button) button.addEventListener('click', function () { apply(lang === 'ko' ? 'en' : 'ko'); });
})();
