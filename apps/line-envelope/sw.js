/* 한 줄 봉투 서비스 워커 — 앱 껍데기만 캐시한다. 편지는 브라우저 저장소(localStorage)에만 있다. */
var CACHE = 'line-envelope-v1';
var ASSETS = ['./', './index.html', './app.css', './core.js', './config.js', './sample.js', './app.js', './manifest.webmanifest', './assets/icon.svg', './privacy.html'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(function (hit) {
    if (hit) return hit;
    return fetch(e.request).then(function (resp) {
      var copy = resp.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return resp;
    }).catch(function () { return caches.match('./index.html'); });
  }));
});
