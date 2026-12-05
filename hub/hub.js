/* tools — link page
   The config is the only thing edited day to day; this file just renders it. */

(function () {
  "use strict";

  var STORE_KEY = "tools-lang";
  var DEFAULT_LANG = "en";

  var ICONS = {
    shield: '<path d="M12 3.4 19 6.2v5.2c0 4.3-2.9 7.5-7 9.2-4.1-1.7-7-4.9-7-9.2V6.2z"/><path d="m9 11.8 2.2 2.2 4-4.2"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.2"/><path d="M3.5 9.6h17M9.6 9.6v9.9M15 9.6v9.9"/>',
    bag: '<path d="M5.6 8.4h12.8l-1 10.4a1.8 1.8 0 0 1-1.8 1.6H8.4a1.8 1.8 0 0 1-1.8-1.6z"/><path d="M9 8.4V7a3 3 0 0 1 6 0v1.4"/>',
    pdf: '<path d="M7 3.6h6.4L18 8.2v12.2H7z"/><path d="M13.2 3.8v4.6H18"/><path d="M9.6 13h5M9.6 16.4h3.4"/>',
    qr: '<rect x="4" y="4" width="6" height="6" rx="1.2"/><rect x="14" y="4" width="6" height="6" rx="1.2"/><rect x="4" y="14" width="6" height="6" rx="1.2"/><path d="M14.4 14.4h2v2M19 14.4v2.2M14.4 19H17M19.4 19h.2"/>',
    tag: '<path d="M4 11.4V5.2A1.2 1.2 0 0 1 5.2 4h6.2c.3 0 .6.1.8.3l7 7a1.2 1.2 0 0 1 0 1.7l-6.2 6.2a1.2 1.2 0 0 1-1.7 0l-7-7a1.2 1.2 0 0 1-.3-.8z"/><circle cx="8.4" cy="8.4" r="1.3"/>',
    link: '<path d="M10.4 13.6 13.6 10.4"/><path d="M9.2 15.6 7.8 17a3.4 3.4 0 0 1-4.8-4.8l2.6-2.6a3.4 3.4 0 0 1 4.8 0"/><path d="m14.8 8.4 1.4-1.4a3.4 3.4 0 0 1 4.8 4.8l-2.6 2.6a3.4 3.4 0 0 1-4.8 0"/>',
    book: '<path d="M6 3.6h9l3.6 3.6v13.2H6z"/><path d="M14.8 3.8v3.8h3.8"/><path d="M9 12h6M9 15.6h4"/>',
    receipt: '<rect x="5" y="3.6" width="14" height="16.8" rx="2.2"/><path d="M8.4 8.4h7.2M8.4 12h5M8.4 15.6h3.4"/><path d="M17.4 15.4v3.4M15.7 17.1h3.4"/>',
    person: '<rect x="5.6" y="3.4" width="12.8" height="17.2" rx="2.4"/><circle cx="12" cy="10" r="2.3"/><path d="M8.6 16.4c.5-2.1 1.8-3.1 3.4-3.1s2.9 1 3.4 3.1"/>',
    instagram: '<rect x="4" y="4" width="16" height="16" rx="4.6"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r="0.9" fill="currentColor" stroke="none"/>',
    youtube: '<rect x="3" y="6" width="18" height="12" rx="3.4"/><path d="m10.4 9.6 4.6 2.4-4.6 2.4z"/>',
    clip: '<circle cx="12" cy="12" r="8.4"/><path d="m10.4 8.8 5 3.2-5 3.2z"/>'
  };

  var CHEV = '<svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>';

  function svg(name, size) {
    var body = ICONS[name] || ICONS.link;
    return '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) +
      '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      body + "</svg>";
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function pick(obj, key, lang) {
    if (!obj) return "";
    if (lang === "ko" && obj[key + "_ko"]) return obj[key + "_ko"];
    return obj[key] || "";
  }

  function isLive(item) {
    if (!item || typeof item.url !== "string" || !/^https:\/\//.test(item.url)) return false;
    var status = item.status || "live";
    return status === "live";
  }

  /* ── language ───────────────────────────── */

  function readLang() {
    try {
      var saved = localStorage.getItem(STORE_KEY);
      if (saved === "ko" || saved === "en") return saved;
    } catch (_) { /* private mode */ }
    var q = new URLSearchParams(location.search).get("lang");
    if (q === "ko" || q === "en") return q;
    return DEFAULT_LANG;
  }

  function saveLang(lang) {
    try { localStorage.setItem(STORE_KEY, lang); } catch (_) { /* ignore */ }
  }

  var lang = readLang();

  /* ── render ─────────────────────────────── */

  var nodes = {
    title: document.getElementById("title"),
    lede: document.getElementById("lede"),
    groups: document.getElementById("groups"),
    socials: document.getElementById("socials"),
    elsewhere: document.getElementById("elsewhere"),
    elsewhereLabel: document.getElementById("elsewhere-label"),
    footLine: document.getElementById("foot-line"),
    langBtn: document.getElementById("lang")
  };

  function renderCopy(copy) {
    nodes.title.textContent = pick(copy, "title", lang);
    nodes.lede.textContent = pick(copy, "lede", lang);
    nodes.elsewhereLabel.textContent = pick(copy, "elsewhere", lang);
    nodes.footLine.textContent = pick(copy, "foot", lang);
    document.documentElement.lang = lang === "ko" ? "ko" : "en";
    nodes.langBtn.textContent = lang === "ko" ? "English" : "한국어";
    nodes.langBtn.setAttribute("aria-label", lang === "ko" ? "Switch to English" : "한국어로 보기");
  }

  function card(item) {
    var a = document.createElement("a");
    a.className = "card";
    a.href = item.url;
    a.rel = "noopener";

    var icon = el("span", "card-icon");
    icon.innerHTML = svg(item.icon, 21);

    var body = el("span", "card-body");
    var title = el("span", "card-title");
    title.appendChild(document.createTextNode(pick(item, "title", lang)));
    var tagText = pick(item, "tag", lang);
    if (tagText) title.appendChild(el("span", "card-tag", tagText));

    var desc = pick(item, "desc", lang);
    body.appendChild(title);
    if (desc) body.appendChild(el("span", "card-desc", desc));

    a.appendChild(icon);
    a.appendChild(body);
    a.insertAdjacentHTML("beforeend", CHEV);
    return a;
  }

  function renderLinks(config) {
    var groups = Array.isArray(config.groups) ? config.groups : [];
    var links = (Array.isArray(config.links) ? config.links : []).filter(function (item) {
      return isLive(item) && pick(item, "title", lang);
    });

    nodes.groups.replaceChildren();
    groups.forEach(function (group) {
      var items = links.filter(function (item) { return item.group === group.id; });
      if (!items.length) return;

      var section = el("section", "group");
      var label = el("h2", "label", pick(group, "label", lang));
      var list = el("ul", "cards");
      items.forEach(function (item) {
        var li = el("li");
        li.appendChild(card(item));
        list.appendChild(li);
      });
      section.appendChild(label);
      section.appendChild(list);
      nodes.groups.appendChild(section);
    });

    var ungrouped = links.filter(function (item) {
      return !groups.some(function (g) { return g.id === item.group; });
    });
    if (ungrouped.length) {
      var section = el("section", "group");
      var list = el("ul", "cards");
      ungrouped.forEach(function (item) {
        var li = el("li");
        li.appendChild(card(item));
        list.appendChild(li);
      });
      section.appendChild(el("h2", "label", lang === "ko" ? "링크" : "Links"));
      section.appendChild(list);
      nodes.groups.appendChild(section);
    }

    if (!links.length) {
      var note = el("p", "note", lang === "ko" ? "지금은 공개된 링크가 없습니다." : "No links are published right now.");
      nodes.groups.appendChild(note);
    }
  }

  function renderSocials(config) {
    var socials = (Array.isArray(config.socials) ? config.socials : []).filter(function (item) {
      return item && /^https:\/\//.test(item.url || "");
    });

    nodes.socials.replaceChildren();
    nodes.elsewhere.hidden = !socials.length;

    socials.forEach(function (item) {
      var li = el("li");
      var a = document.createElement("a");
      a.href = item.url;
      a.rel = "me noopener";
      a.target = "_blank";
      a.innerHTML = svg(item.icon, 14);
      a.appendChild(document.createTextNode(item.label + (item.handle ? " " + item.handle : "")));
      li.appendChild(a);
      nodes.socials.appendChild(li);
    });
  }

  function renderError() {
    nodes.groups.replaceChildren();
    var note = el("p", "note", lang === "ko" ? "링크 목록을 불러오지 못했습니다. " : "The link list could not be loaded. ");
    var button = el("button", null, lang === "ko" ? "다시 시도" : "Try again");
    button.type = "button";
    button.addEventListener("click", function () { location.reload(); });
    note.appendChild(button);
    nodes.groups.appendChild(note);
  }

  function load() {
    fetch("./config.json", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (config) {
        renderCopy(config.copy || {});
        renderLinks(config);
        renderSocials(config);
      })
      .catch(function () {
        renderCopy({});
        renderSocials({});
        renderError();
      });
  }

  nodes.langBtn.addEventListener("click", function () {
    lang = lang === "ko" ? "en" : "ko";
    saveLang(lang);
    load();
  });

  document.getElementById("year").textContent = String(new Date().getFullYear());

  load();
})();
