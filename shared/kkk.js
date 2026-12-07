/* ------------------------------------------------------------------
   Ad slot loader for every kKk page.

   Nothing third-party is requested until a real AdSense publisher id is
   filled in below. Until then each slot shows the house card that is
   already in the HTML — so the reserved height never collapses, the page
   keeps its "no cookies, no trackers, zero requests" promise, and turning
   ads on is a one-line change.

   To go live:
     1. AdSense → Sites → add the site, then "Ads → By ad unit" and create
        one display unit (responsive) per placement key used here.
     2. Fill CLIENT and the slot ids, commit, push.
     3. Add the <meta name="google-adsense-account"> tag your account page
        shows (see the comment in each page head).
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var CLIENT = "";            // e.g. "ca-pub-1234567890123456"
  var SLOTS = {               // placement key → AdSense slot id
    "top": "",
    "inline": "",
    "article": "",
    "footer": ""
  };

  var nodes = document.querySelectorAll("[data-kkk-ad]");
  if (!nodes.length) return;

  var live = /^ca-pub-\d{10,}$/.test(CLIENT);

  if (live) {
    var loader = document.createElement("script");
    loader.async = true;
    loader.crossOrigin = "anonymous";
    loader.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CLIENT;
    document.head.appendChild(loader);
  }

  Array.prototype.forEach.call(nodes, function (node) {
    var key = node.getAttribute("data-kkk-ad") || "inline";
    var box = node.querySelector(".kkk-ad__box") || node;
    var slot = SLOTS[key] || "";

    if (!live || !slot) {
      node.setAttribute("data-state", "house");
      return;
    }

    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.setAttribute("data-ad-client", CLIENT);
    ins.setAttribute("data-ad-slot", slot);
    ins.setAttribute("data-ad-format", "auto");
    ins.setAttribute("data-full-width-responsive", "true");
    var label = node.querySelector(".kkk-ad__label");
    if (label) label.textContent = "Advertisement";
    box.appendChild(ins);
    node.setAttribute("data-state", "filled");
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (_) {
      /* blocked or offline — the house card stays as the fallback */
      node.setAttribute("data-state", "house");
      if (ins.parentNode) ins.parentNode.removeChild(ins);
    }
  });
})();
