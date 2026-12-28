/** Bootstrap: theme, routing, deep links, landing demo, lazy workbench, service worker. */
import { settings } from './store.js';
import { initLanding } from './landing.js';
import { App } from './app.js';

const BASE_TITLE = 'Sieve — SQL for the files on your desk';
const APP_TITLE = 'Workbench · Sieve — SQL for the files on your desk';

let app = null;
let appliedQuery = null;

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

/* Deep link: #/app?sample=1&sql=<query>&tab=chart — the workbench opens with the
 * query loaded (and the built-in sample data, when the link says so). */
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const qi = raw.indexOf('?');
  const path = qi >= 0 ? raw.slice(0, qi) : raw;
  const query = qi >= 0 ? raw.slice(qi + 1) : '';
  return { path, query, params: new URLSearchParams(query) };
}

function applyDeepLink(params, query) {
  if (query === appliedQuery) return;
  appliedQuery = query;
  const target = ensureApp();
  const sql = params.get('sql');
  const wantsSample = params.get('sample') === '1';
  if (wantsSample) target.loadSample();
  if (sql) {
    target.editor.setValue(sql);
    target.run();
  }
  const tab = params.get('tab');
  if (tab === 'results' || tab === 'chart' || tab === 'profile') target.setTab(tab);
}

/* Links handed to the installed app: protocol handler (web+sieve://app?…) and
 * the Web Share Target (?url=… / ?text=… / ?title=…). */
function incomingRoute() {
  const sp = new URLSearchParams(location.search);
  const link = sp.get('link');
  if (link) {
    const s = link.replace(/^web[\s+]+sieve:/i, 'web+sieve:');
    const proto = s.match(/^web\+sieve:\/*(.*)$/i);
    if (proto) {
      const rest = proto[1].replace(/^\/+/, '');
      return '#/' + (rest || 'app');
    }
    const hi = s.indexOf('#/');
    if (hi >= 0 && (hi === 0 || /kmisuk9999-stack\.github\.io\/kKk\//i.test(s))) return s.slice(hi);
    return null;
  }
  const url = sp.get('url') || '';
  if (url) {
    const hi = url.indexOf('#/');
    if (hi >= 0 && (hi === 0 || /kmisuk9999-stack\.github\.io\/kKk\//i.test(url))) return url.slice(hi);
    return null;
  }
  const text = sp.get('text') || '';
  if (text) {
    const m = text.match(/https?:\/\/[^\s]+/);
    if (m) {
      const hi = m[0].indexOf('#/');
      if (hi >= 0 && /kmisuk9999-stack\.github\.io\/kKk\//i.test(m[0])) return m[0].slice(hi);
      return null;
    }
    if (/^\s*(select|with)\b/i.test(text) && text.length <= 20000) {
      return '#/app?sample=1&sql=' + encodeURIComponent(text);
    }
  }
  return null;
}

function route() {
  const { path, query, params } = parseHash();
  const landing = document.getElementById('landing');
  const workbench = document.getElementById('app');
  const isApp = path.startsWith('/app');
  landing.hidden = isApp;
  workbench.hidden = !isApp;
  document.body.classList.toggle('is-app', isApp);
  document.title = isApp ? APP_TITLE : BASE_TITLE;
  if (isApp) {
    ensureApp();
    applyDeepLink(params, query);
    requestAnimationFrame(() => app.grid._renderWindow(true));
  } else {
    window.scrollTo({ top: 0 });
  }
  if (path.startsWith('/privacy')) openPrivacy();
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
const incoming = incomingRoute();
if (incoming) {
  try { history.replaceState(null, '', location.pathname + incoming); } catch { location.hash = incoming.slice(1); }
}
route();
ensureApp(); // the licence pill and modals are reachable from the landing page too
initServiceWorker();
