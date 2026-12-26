/** Bootstrap: theme, routing, landing demo, lazy workbench, service worker. */
import { settings } from './store.js';
import { initLanding } from './landing.js';
import { App } from './app.js';

let app = null;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  settings.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f8f9fc' : '#0b0d11');
}

function initTheme() {
  const saved = settings.theme;
  const prefersLight = window.matchMedia?.('(prefers-color-scheme: light)').matches;
  applyTheme(saved || (prefersLight ? 'light' : 'dark'));
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-theme-toggle]');
    if (!trigger) return;
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    if (app && app.state.tab === 'chart') app._renderChart();
  });
}

function ensureApp() {
  if (!app) app = new App();
  window.__sieveApp = app;
  return app;
}

function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const landing = document.getElementById('landing');
  const workbench = document.getElementById('app');
  const isApp = hash.startsWith('/app');
  landing.hidden = isApp;
  workbench.hidden = !isApp;
  document.body.classList.toggle('is-app', isApp);
  if (isApp) {
    ensureApp();
    requestAnimationFrame(() => app.grid._renderWindow(true));
  } else {
    window.scrollTo({ top: 0 });
  }
  if (hash.startsWith('/privacy')) openPrivacy();
}

function openPrivacy() {
  const a = ensureApp();
  const body = document.createElement('div');
  body.innerHTML = `
    <p><b>Sieve runs on your device.</b> A file you open is read with the browser's File API and parsed in memory. No request carries the file, its name, or your query anywhere.</p>
    <p>There is no analytics script, no font or script CDN, no cookie and no account. After the page loads, the network tab stays empty — loading a file makes no request at all. The one request Sieve can make is the licence check when you apply a Gumroad licence key.</p>
    <p>Preferences (theme, saved queries, history, licence key) are stored in this browser's <code>localStorage</code>. Clearing site data removes them. Closing the tab discards your tables.</p>
    <p>An offline licence key (SV1.…) is verified with a public key and never phones home. A Gumroad licence key is checked with Gumroad once, when you apply it — only the key and the product id are sent, never a file or a query.</p>
    <p style="font-size:12px;color:var(--dim)">Sieve is a static site. The only server involved is whatever serves these files.</p>
  `;
  a.openModal({ title: 'Data handling', body, footer: [] });
  if (location.hash.startsWith('/privacy')) history.replaceState(null, '', '#/');
}

function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (new URLSearchParams(location.search).has('nosw')) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

initTheme();
initLanding({ onSample: () => { location.hash = '#/app'; setTimeout(() => ensureApp().loadSample(), 60); } });
window.addEventListener('hashchange', route);
route();
ensureApp(); // the licence pill and modals are reachable from the landing page too
initServiceWorker();
