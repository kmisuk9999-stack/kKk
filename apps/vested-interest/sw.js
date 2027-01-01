/* Vested Interest: offline copy of the page itself. No scheme, payslip or statement is ever cached or sent. */
var CACHE = "vested-v1";
var SHELL = [
  "./", "./index.html", "./app.css", "./app.js", "./core.js",
  "./privacy.html", "./manifest.webmanifest", "./assets/icon.svg",
  "../../shared/kkk.css", "../../shared/studio.css", "../../shared/studio-motion.js", "../../shared/studio-shader.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: "reload" })).catch(function () { /* one missing file must not block install */ });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || caches.match(req, { ignoreSearch: true });
  }).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      return res;
    }).catch(function () {
      return caches.match("./index.html");
    });
  }));
});
