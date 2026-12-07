/* tools — language toggle for the static link page.
   The page is plain HTML so crawlers and readers see every card without
   running anything; this file only swaps the copy between English and Korean
   and remembers the choice. */
(function () {
  "use strict";

  var KEY = "tools-lang";
  var lang = "en";

  function read() {
    try {
      var saved = localStorage.getItem(KEY);
      if (saved === "ko" || saved === "en") return saved;
    } catch (_) { /* private mode */ }
    var q = new URLSearchParams(location.search).get("lang");
    if (q === "ko" || q === "en") return q;
    return "en";
  }

  var button = document.getElementById("lang");

  function apply(next) {
    lang = next;
    var nodes = document.querySelectorAll("[data-en][data-ko]");
    Array.prototype.forEach.call(nodes, function (node) {
      node.textContent = node.getAttribute(lang === "ko" ? "data-ko" : "data-en");
    });
    document.documentElement.lang = lang;
    if (button) {
      button.textContent = lang === "ko" ? "English" : "한국어";
      button.setAttribute("aria-label", lang === "ko" ? "Switch to English" : "한국어로 보기");
    }
    try { localStorage.setItem(KEY, lang); } catch (_) { /* ignore */ }
  }

  if (button) {
    button.addEventListener("click", function () {
      apply(lang === "ko" ? "en" : "ko");
    });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  var initial = read();
  if (initial !== "en") apply(initial);
  else {
    document.documentElement.lang = "en";
    if (button) button.textContent = "한국어";
  }
})();
