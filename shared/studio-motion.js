/* ------------------------------------------------------------------
   studio-motion.js — scroll motion for the kKk pages (original).

   Reads a few data attributes and turns them on only when the visitor
   has JavaScript and has not asked for reduced motion. Without either,
   every element stays visible and the pinned film falls back to three
   ordinary stacked cards.

     [data-sx-progress]       thin reading-progress bar (fixed, top)
     [data-sx-reveal]         fade/rise in when scrolled into view;
                              optional style="--sx-d:1" staggers it
     [data-sx-film]           pinned three-scene section; children
                              [data-slide="0|1|2"] in the list and stage
                              cross-fade with scroll progress
     [data-sx-top]            optional sticky-header height in px for
                              the film's pin offset (CSS var --sx-top)

   One rAF-throttled scroll listener; IntersectionObserver for reveals.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var doc = document.documentElement;
  doc.classList.add("sx");

  var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var wide = window.matchMedia ? window.matchMedia("(min-width: 900px)") : null;

  /* ---------- reading progress ---------- */
  var bar = document.querySelector("[data-sx-progress]");
  var barFill = bar ? bar.querySelector("i") : null;

  function updateBar() {
    if (!barFill) return;
    var max = doc.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    barFill.style.setProperty("--sx-p", p.toFixed(4));
  }

  /* ---------- reveals ---------- */
  var revealNodes = Array.prototype.slice.call(document.querySelectorAll("[data-sx-reveal]"));
  if (revealNodes.length) {
    if (!("IntersectionObserver" in window) || (reduce && reduce.matches)) {
      revealNodes.forEach(function (n) { n.classList.add("is-in"); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.01, rootMargin: "0px 0px -40px 0px" });
      revealNodes.forEach(function (n) { io.observe(n); });
    }
  }

  /* ---------- pinned film ---------- */
  var films = Array.prototype.slice.call(document.querySelectorAll("[data-sx-film]")).map(function (node) {
    var slides = Array.prototype.slice.call(node.querySelectorAll("[data-slide]"));
    var listItems = Array.prototype.slice.call(node.querySelectorAll("li[data-slide]"));
    var arts = Array.prototype.slice.call(node.querySelectorAll("figure[data-slide]"));
    var count = listItems.length || 1;
    var current = -1;
    var live = false;

    function setActive(idx) {
      idx = Math.max(0, Math.min(count - 1, idx));
      if (idx === current) return;
      current = idx;
      listItems.forEach(function (el, i) { el.classList.toggle("is-active", i === idx); });
      arts.forEach(function (el, i) { el.classList.toggle("is-active", i === idx); });
    }

    function compute() {
      if (!live) return;
      var topOff = parseFloat(window.getComputedStyle(node).getPropertyValue("--sx-top")) || parseFloat(node.getAttribute("data-sx-top")) || 0;
      var total = node.offsetHeight - window.innerHeight;
      if (total <= 0) return;
      var rect = node.getBoundingClientRect();
      var p = (topOff - rect.top) / total;
      p = Math.min(1, Math.max(0, p));
      node.style.setProperty("--sx-film-p", p.toFixed(4));
      setActive(Math.min(count - 1, Math.floor(p * count)));
    }

    function evaluateMode() {
      var can = !(reduce && reduce.matches) && (!wide || wide.matches);
      if (can === live) return;
      live = can;
      node.classList.toggle("sx-film--live", live);
      if (live) {
        current = -1;
        compute();
      } else {
        listItems.forEach(function (el) { el.classList.remove("is-active"); });
        arts.forEach(function (el) { el.classList.remove("is-active"); });
        node.style.removeProperty("--sx-film-p");
      }
    }

    setActive(0);
    listItems.forEach(function (el) { el.classList.remove("is-active"); });
    evaluateMode();
    return { node: node, slides: slides, compute: compute, evaluateMode: evaluateMode };
  });

  if (films.length) {
    var ticking = false;
    var onScroll = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        updateBar();
        films.forEach(function (f) { f.compute(); });
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () {
      films.forEach(function (f) { f.evaluateMode(); });
      onScroll();
    }, { passive: true });
    if (reduce && reduce.addEventListener) {
      reduce.addEventListener("change", function () {
        films.forEach(function (f) { f.evaluateMode(); });
      });
    }
    if (wide && wide.addEventListener) {
      wide.addEventListener("change", function () {
        films.forEach(function (f) { f.evaluateMode(); });
      });
    }
  } else {
    window.addEventListener("scroll", updateBar, { passive: true });
    window.addEventListener("resize", updateBar, { passive: true });
  }

  updateBar();
  films.forEach(function (f) { f.compute(); });
})();
