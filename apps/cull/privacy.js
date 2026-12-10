/* Language switch for the policy page. */
(function () {
  var btn = document.getElementById('lang');
  var set = function (lang) {
    document.documentElement.dataset.lang = lang;
    document.documentElement.lang = lang;
    btn.textContent = lang === 'ko' ? 'EN' : '한국어';
    var nodes = document.querySelectorAll('[data-ko]');
    for (var i = 0; i < nodes.length; i++) {
      var value = lang === 'ko' ? nodes[i].dataset.ko : nodes[i].dataset.en;
      if (value != null) nodes[i].textContent = value;
    }
  };
  var initial = 'ko';
  try { initial = localStorage.getItem('cull-lang') === 'en' ? 'en' : 'ko'; } catch (err) { /* ignore */ }
  set(initial);
  btn.addEventListener('click', function () {
    var next = document.documentElement.dataset.lang === 'ko' ? 'en' : 'ko';
    set(next);
    try { localStorage.setItem('cull-lang', next); } catch (err) { /* ignore */ }
  });
})();
