/**
 * Offline support. Network-first so a deploy is picked up immediately, with the
 * cached copy as the fallback — after the first visit Sieve opens with no network.
 */
const CACHE = 'sieve-v2';
const ASSETS = [
  './',
  './index.html',
  './assets/styles.css',
  './assets/icon.svg',
  './assets/og.png',
  './shared/kkk.css',
  './shared/kkk.js',
  './manifest.webmanifest',
  './src/main.js',
  './src/app.js',
  './src/landing.js',
  './src/samples.js',
  './src/store.js',
  './src/license.js',
  './src/sql/tokenizer.js',
  './src/sql/parser.js',
  './src/sql/engine.js',
  './src/data/csv.js',
  './src/data/table.js',
  './src/ui/format.js',
  './src/ui/exporters.js',
  './src/ui/chart.js',
  './src/ui/grid.js',
  './src/ui/editor.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }),
  );
});
