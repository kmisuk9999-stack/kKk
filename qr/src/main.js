/* ==========================================================================
   Waypost — page wiring
   ========================================================================== */

import { encode, drawCanvas, toSvg, normalizeHex, contrastRatio, luminance, byteLength } from './qr.js';
import { buildPayload, TYPE_HINTS } from './payload.js';
import { PRESETS, buildUrl, toCsv, parseCsv, normalizeValue } from './utm.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ------------------------------------------------------------------ basics */

const toastEl = $('#toast');
let toastTimer = 0;
function toast(message, ms = 3000) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied to the clipboard.');
    return true;
  } catch (_) {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    area.remove();
    toast(ok ? 'Copied to the clipboard.' : 'Copy failed — select the text and copy it manually.');
    return ok;
  }
}

const rafSchedule = (() => {
  let handle = 0;
  return (fn) => {
    cancelAnimationFrame(handle);
    handle = requestAnimationFrame(fn);
  };
})();

/* ------------------------------------------------------------------- theme */

const THEME_KEY = 'waypost-theme';
(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (_) { /* ignore */ }
  const dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = saved || (dark ? 'dark' : 'light');
})();
$('#theme-toggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(THEME_KEY, next); } catch (_) { /* ignore */ }
});

/* -------------------------------------------------------------------- tabs */

function showTab(name) {
  $$('.tab').forEach((tab) => {
    const on = tab.dataset.panel === name;
    tab.classList.toggle('is-active', on);
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  $('#panel-qr').hidden = name !== 'qr';
  $('#panel-utm').hidden = name !== 'utm';
  $('#panel-qr').classList.toggle('is-active', name === 'qr');
  $('#panel-utm').classList.toggle('is-active', name === 'utm');
  $('#qr-preview').hidden = name !== 'qr';
  $('#utm-preview').hidden = name !== 'utm';
  $('#studio-hint').textContent = name === 'qr'
    ? 'Everything is drawn locally. Nothing is uploaded.'
    : 'Built in the tab. Saved links stay in this browser.';
}
$$('.tab').forEach((tab) => {
  tab.addEventListener('click', () => showTab(tab.dataset.panel));
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    showTab(tab.dataset.panel === 'qr' ? 'utm' : 'qr');
    $('.tab.is-active').focus();
  });
});

/* ====================================================================== QR */

const QR_PREVIEW_PX = 1024;
const qr = {
  type: 'link',
  ecc: 'M',
  fg: '#101114',
  bg: '#ffffff',
  module: 'square',
  eye: 'square',
  quiet: 4,
  size: 1024,
  logo: null,
  logoScale: 0.18,
  matrix: null,
  payload: '',
  fileName: 'waypost-qr',
};

const qrCanvas = $('#qr-canvas');
const warnList = $('#qr-warnings');

const FIELD_HTML = {
  link: `
    <label class="field">
      <span class="field__label">Destination</span>
      <input type="url" id="f-url" placeholder="https://example.com/spring-sale" spellcheck="false" autocomplete="url" />
    </label>`,
  text: `
    <label class="field">
      <span class="field__label">Text</span>
      <textarea id="f-text" rows="4" placeholder="Something you want on paper, a poster or a sticker…"></textarea>
    </label>`,
  wifi: `
    <div class="row2">
      <label class="field">
        <span class="field__label">Network name (SSID)</span>
        <input type="text" id="f-ssid" placeholder="Cafe Guest" spellcheck="false" />
      </label>
      <label class="field">
        <span class="field__label">Security</span>
        <select id="f-auth">
          <option value="WPA" selected>WPA / WPA2 / WPA3</option>
          <option value="WEP">WEP</option>
          <option value="nopass">Open network</option>
        </select>
      </label>
    </div>
    <label class="field" id="f-pass-field">
      <span class="field__label">Password</span>
      <input type="text" id="f-pass" placeholder="password" spellcheck="false" autocomplete="off" />
    </label>
    <label class="check"><input type="checkbox" id="f-hidden" /> Hidden network</label>`,
  email: `
    <label class="field">
      <span class="field__label">To</span>
      <input type="email" id="f-to" placeholder="hello@example.com" spellcheck="false" />
    </label>
    <div class="row2">
      <label class="field">
        <span class="field__label">Subject</span>
        <input type="text" id="f-subject" placeholder="Hello" />
      </label>
      <label class="field">
        <span class="field__label">Body</span>
        <input type="text" id="f-body" placeholder="I saw your poster" />
      </label>
    </div>`,
  sms: `
    <div class="row2">
      <label class="field">
        <span class="field__label">Number</span>
        <input type="tel" id="f-number" placeholder="+82 10 0000 0000" />
      </label>
      <label class="field">
        <span class="field__label">Message</span>
        <input type="text" id="f-message" placeholder="JOIN" />
      </label>
    </div>`,
  vcard: `
    <div class="row2">
      <label class="field">
        <span class="field__label">First name</span>
        <input type="text" id="f-first" autocomplete="given-name" />
      </label>
      <label class="field">
        <span class="field__label">Last name</span>
        <input type="text" id="f-last" autocomplete="family-name" />
      </label>
    </div>
    <div class="row2">
      <label class="field">
        <span class="field__label">Organisation</span>
        <input type="text" id="f-org" />
      </label>
      <label class="field">
        <span class="field__label">Job title</span>
        <input type="text" id="f-title" />
      </label>
    </div>
    <div class="row2">
      <label class="field">
        <span class="field__label">Phone</span>
        <input type="tel" id="f-phone" autocomplete="tel" />
      </label>
      <label class="field">
        <span class="field__label">Email</span>
        <input type="email" id="f-email" autocomplete="email" />
      </label>
    </div>
    <label class="field">
      <span class="field__label">Website</span>
      <input type="url" id="f-url" placeholder="https://example.com" />
    </label>`,
};

function renderFields() {
  $('#qr-fields').innerHTML = FIELD_HTML[qr.type];
  $('#qr-payload-hint').textContent = TYPE_HINTS[qr.type] || '';
  if (qr.type === 'wifi') syncWifiFields();
}

function syncWifiFields() {
  const auth = $('#f-auth');
  const passField = $('#f-pass-field');
  if (!auth || !passField) return;
  const open = auth.value === 'nopass';
  passField.hidden = open;
  if (open) $('#f-pass').value = '';
}

function readQrValues() {
  const value = (id) => {
    const el = document.getElementById(id);
    return el ? el.value : '';
  };
  switch (qr.type) {
    case 'link': return { url: value('f-url') };
    case 'text': return { text: value('f-text') };
    case 'wifi': return {
      ssid: value('f-ssid'),
      auth: value('f-auth'),
      password: value('f-pass'),
      hidden: Boolean($('#f-hidden') && $('#f-hidden').checked),
    };
    case 'email': return { to: value('f-to'), subject: value('f-subject'), body: value('f-body') };
    case 'sms': return { number: value('f-number'), message: value('f-message') };
    case 'vcard': return {
      first: value('f-first'), last: value('f-last'), org: value('f-org'), title: value('f-title'),
      phone: value('f-phone'), email: value('f-email'), url: value('f-url'),
    };
    default: return {};
  }
}

function qrStyle() {
  return {
    fg: qr.fg,
    bg: qr.bg,
    quiet: qr.quiet,
    module: qr.module,
    eye: qr.eye,
    logo: qr.logo ? { image: qr.logo.image, href: qr.logo.href, scale: qr.logoScale } : null,
  };
}

function clearPreview(message) {
  const ctx = qrCanvas.getContext('2d');
  qrCanvas.width = 320;
  qrCanvas.height = 320;
  ctx.fillStyle = '#f4f4f2';
  ctx.fillRect(0, 0, 320, 320);
  ctx.fillStyle = '#b9bcc4';
  ctx.font = '14px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(message, 160, 164);
  $('#qr-version').textContent = '—';
  $('#qr-modules').textContent = '—';
  $('#qr-bytes').textContent = '0';
  warnList.hidden = true;
  $('#qr-download-png').disabled = true;
  $('#qr-download-svg').disabled = true;
}

function renderQr() {
  const payload = buildPayload(qr.type, readQrValues());
  qr.payload = payload.text;
  const hint = $('#qr-payload-hint');

  if (payload.error) {
    hint.textContent = payload.error;
    hint.style.color = 'var(--warn)';
    clearPreview('Waiting for input');
    $('#qr-payload').textContent = '—';
    return;
  }
  hint.textContent = TYPE_HINTS[qr.type] || '';
  hint.style.color = '';

  const effectiveEcc = qr.logo ? 'H' : qr.ecc;
  let matrix;
  try {
    matrix = encode(payload.text, effectiveEcc);
  } catch (err) {
    clearPreview('Content too long');
    hint.textContent = err.message;
    hint.style.color = 'var(--warn)';
    return;
  }
  qr.matrix = matrix;

  drawCanvas(qrCanvas, matrix, qrStyle(), QR_PREVIEW_PX);
  $('#qr-version').textContent = String(matrix.version);
  $('#qr-modules').textContent = `${matrix.count}×${matrix.count}`;
  $('#qr-bytes').textContent = String(byteLength(payload.text));
  $('#qr-payload').textContent = payload.text;
  $('#qr-download-png').disabled = false;
  $('#qr-download-svg').disabled = false;

  // ---- checks
  const notes = [];
  if (qr.logo && qr.ecc !== 'H') {
    notes.push(['good', `Error correction raised from ${qr.ecc} to H so the logo area can be recovered.`]);
  }
  if (qr.logo && qr.logoScale > 0.2) {
    notes.push(['warn', 'The logo covers more than a fifth of the code. Shrink it to 18% or less, or test carefully.']);
  }
  const ratio = contrastRatio(qr.fg, qr.bg);
  if (ratio < 3) {
    notes.push(['warn', `Foreground and background are only ${ratio.toFixed(1)}:1 apart. Scanners need far more contrast.`]);
  } else if (ratio < 4.5) {
    notes.push(['warn', `Contrast is ${ratio.toFixed(1)}:1. It works on screens; for print, aim for 4.5:1 or more.`]);
  }
  if (luminance(qr.bg) < luminance(qr.fg)) {
    notes.push(['warn', 'Light modules on a dark background are inverted: some older scanners refuse them.']);
  }
  if (qr.quiet < 4) {
    notes.push(['warn', 'A quiet zone under 4 modules only works on a plain, light surface.']);
  }
  if (matrix.version >= 10) {
    notes.push(['warn', `This is a dense code (version ${matrix.version}). Print it at least 6 cm wide.`]);
  }
  if (byteLength(payload.text) > 800) {
    notes.push(['warn', 'The content is long, which makes the grid fine. A short link scans more reliably at small sizes.']);
  }

  warnList.innerHTML = '';
  notes.forEach(([kind, text]) => {
    const li = document.createElement('li');
    if (kind === 'good') li.className = 'good';
    li.textContent = text;
    warnList.append(li);
  });
  warnList.hidden = notes.length === 0;

  // filename root
  if (qr.type === 'link') {
    try { qr.fileName = 'waypost-' + new URL(payload.text).hostname.replace(/^www\./, ''); }
    catch (_) { qr.fileName = 'waypost-link'; }
  } else {
    qr.fileName = `waypost-${qr.type}`;
  }
}

/* ---- QR controls ---- */

$('#qr-type').addEventListener('change', (event) => {
  qr.type = event.target.value;
  renderFields();
  renderQr();
});
$('#qr-fields').addEventListener('input', (event) => {
  if (event.target.id === 'f-auth') syncWifiFields();
  rafSchedule(renderQr);
});
$('#qr-fields').addEventListener('change', () => rafSchedule(renderQr));

['#qr-module', '#qr-eye', '#qr-quiet', '#qr-ecc', '#qr-size'].forEach((selector) => {
  $(selector).addEventListener('change', (event) => {
    if (selector === '#qr-ecc') qr.ecc = event.target.value;
    if (selector === '#qr-module') qr.module = event.target.value;
    if (selector === '#qr-eye') qr.eye = event.target.value;
    if (selector === '#qr-quiet') qr.quiet = Number(event.target.value);
    if (selector === '#qr-size') qr.size = Number(event.target.value);
    renderQr();
  });
});

function setColors(fg, bg, { syncSwatch = true } = {}) {
  const f = normalizeHex(fg);
  const b = normalizeHex(bg);
  if (f) { qr.fg = f; $('#qr-fg').value = f; $('#qr-fg-hex').value = f; }
  if (b) { qr.bg = b; $('#qr-bg').value = b; $('#qr-bg-hex').value = b; }
  if (syncSwatch) {
    $$('.swatch').forEach((swatch) => {
      swatch.classList.toggle('is-active', swatch.dataset.fg === qr.fg && swatch.dataset.bg === qr.bg);
    });
  }
  renderQr();
}

$('#qr-fg').addEventListener('input', (event) => setColors(event.target.value, qr.bg));
$('#qr-bg').addEventListener('input', (event) => setColors(qr.fg, event.target.value));
$('#qr-fg-hex').addEventListener('change', (event) => setColors(event.target.value, qr.bg));
$('#qr-bg-hex').addEventListener('change', (event) => setColors(qr.fg, event.target.value));
$$('.swatch').forEach((swatch) => {
  swatch.addEventListener('click', () => setColors(swatch.dataset.fg, swatch.dataset.bg));
});

$('#qr-logo-btn').addEventListener('click', () => $('#qr-logo').click());
$('#qr-logo').addEventListener('change', (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (!file.type.startsWith('image/')) { toast('That file is not an image.'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      if (!image.width || !image.height) { toast('That logo could not be measured. Try a PNG.'); return; }
      qr.logo = { image, href: String(reader.result), name: file.name };
      $('#qr-logo-clear').hidden = false;
      $('#qr-logo-size-field').hidden = false;
      $('#qr-logo-btn').textContent = file.name.length > 18 ? 'Change logo' : file.name;
      renderQr();
    };
    image.onerror = () => toast('That image could not be decoded.');
    image.src = String(reader.result);
  };
  reader.readAsDataURL(file);
});
$('#qr-logo-clear').addEventListener('click', () => {
  qr.logo = null;
  $('#qr-logo-clear').hidden = true;
  $('#qr-logo-size-field').hidden = true;
  $('#qr-logo-btn').textContent = 'Choose logo';
  renderQr();
});
$('#qr-logo-size').addEventListener('input', (event) => {
  qr.logoScale = Number(event.target.value) / 100;
  $('#qr-logo-size-out').textContent = `${event.target.value}%`;
  rafSchedule(renderQr);
});

$('#qr-download-png').addEventListener('click', () => {
  if (!qr.matrix) return;
  const off = document.createElement('canvas');
  drawCanvas(off, qr.matrix, qrStyle(), qr.size);
  off.toBlob((blob) => {
    if (!blob) { toast('The browser could not encode the PNG.'); return; }
    download(blob, `${qr.fileName}-${qr.size}.png`);
  }, 'image/png');
});

$('#qr-download-svg').addEventListener('click', () => {
  if (!qr.matrix) return;
  const svg = toSvg(qr.matrix, qrStyle(), qr.size);
  download(new Blob([svg], { type: 'image/svg+xml' }), `${qr.fileName}.svg`);
});

$('#qr-copy-content').addEventListener('click', () => {
  if (qr.payload) copyText(qr.payload);
});

/* ===================================================================== UTM */

const STORE_KEY = 'waypost-links';
const utm = { rows: [], custom: [] };

const FIELDS = ['source', 'medium', 'campaign', 'term', 'content', 'id'];

function loadRows() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveRows() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(utm.rows));
  } catch (_) {
    toast('This browser refused to store the list (private mode?). Export the CSV instead.');
  }
}

function readUtmForm() {
  const fields = {};
  FIELDS.forEach((key) => {
    const el = document.getElementById(`utm-${key}`);
    fields[key] = el ? el.value : '';
  });
  return fields;
}

function currentUtm() {
  const custom = utm.custom.map(({ keyEl, valueEl }) => ({ key: keyEl.value, value: valueEl.value }));
  return buildUrl({
    base: $('#utm-base').value,
    fields: readUtmForm(),
    custom,
    lower: $('#utm-norm-lower').checked,
    dashes: $('#utm-norm-dash').checked,
    replaceExisting: $('#utm-replace').checked,
  });
}

function renderUtm() {
  const result = currentUtm();
  const urlEl = $('#utm-url');
  const warnEl = $('#utm-warn');
  const buttons = ['#utm-copy', '#utm-open', '#utm-qr', '#utm-save'].map((s) => $(s));

  if (result.error) {
    urlEl.textContent = result.error;
    urlEl.style.color = 'var(--warn)';
    $('#utm-len').textContent = '0';
    buttons.forEach((btn) => { btn.disabled = true; });
  } else {
    urlEl.textContent = result.url;
    urlEl.style.color = '';
    $('#utm-len').textContent = String(result.url.length);
    buttons.forEach((btn) => { btn.disabled = false; });
  }

  warnEl.innerHTML = '';
  const messages = [
    ...(result.notes || []).map((text) => ['good', text]),
    ...(result.warnings || []).map((text) => ['warn', text]),
  ];
  messages.forEach(([kind, text]) => {
    const li = document.createElement('li');
    if (kind === 'good') li.className = 'good';
    li.textContent = text;
    warnEl.append(li);
  });
  warnEl.hidden = messages.length === 0;
  utm.last = result;
}

const presetSelect = $('#utm-preset');
PRESETS.forEach((preset) => {
  const option = document.createElement('option');
  option.value = preset.id;
  option.textContent = preset.label;
  presetSelect.append(option);
});
presetSelect.addEventListener('change', () => {
  const preset = PRESETS.find((item) => item.id === presetSelect.value);
  if (!preset) return;
  ['source', 'medium', 'content'].forEach((key) => {
    document.getElementById(`utm-${key}`).value = preset[key] || '';
  });
  renderUtm();
});

['#utm-base', ...FIELDS.map((key) => `#utm-${key}`), '#utm-norm-lower', '#utm-norm-dash', '#utm-replace'].forEach((selector) => {
  const el = $(selector);
  el.addEventListener('input', () => rafSchedule(renderUtm));
  el.addEventListener('change', () => rafSchedule(renderUtm));
});

function addCustomRow(key = '', value = '') {
  const row = document.createElement('div');
  row.className = 'custom-row';
  const keyEl = document.createElement('input');
  keyEl.type = 'text';
  keyEl.placeholder = 'ref';
  keyEl.value = key;
  keyEl.setAttribute('aria-label', 'Parameter name');
  const valueEl = document.createElement('input');
  valueEl.type = 'text';
  valueEl.placeholder = 'value';
  valueEl.value = value;
  valueEl.setAttribute('aria-label', 'Parameter value');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remove parameter');
  const entry = { keyEl, valueEl };
  utm.custom.push(entry);
  remove.addEventListener('click', () => {
    utm.custom = utm.custom.filter((item) => item !== entry);
    row.remove();
    renderUtm();
  });
  [keyEl, valueEl].forEach((input) => input.addEventListener('input', () => rafSchedule(renderUtm)));
  row.append(keyEl, valueEl, remove);
  $('#utm-custom').append(row);
}
$('#utm-custom-add').addEventListener('click', () => addCustomRow());

/* ---- saved links ---- */

function rowColumns(row) {
  return {
    label: row.label,
    source: row.source,
    medium: row.medium,
    campaign: row.campaign,
    content: row.content,
    term: row.term,
    id: row.campId,
    url: row.url,
  };
}

function renderRows() {
  const body = $('#saved-body');
  body.innerHTML = '';
  $('#saved-empty').hidden = utm.rows.length > 0;
  $('#csv-export').disabled = utm.rows.length === 0;
  $('#saved-table').hidden = utm.rows.length === 0;

  utm.rows.forEach((row) => {
    const tr = document.createElement('tr');

    const label = document.createElement('td');
    label.textContent = row.label || '—';

    const campaign = document.createElement('td');
    campaign.textContent = row.campaign || '—';

    const source = document.createElement('td');
    source.textContent = [row.source, row.medium].filter(Boolean).join(' / ') || '—';

    const link = document.createElement('td');
    link.className = 'link';
    const code = document.createElement('code');
    code.textContent = row.url;
    link.append(code);

    const actions = document.createElement('td');
    const group = document.createElement('div');
    group.className = 'rowacts';

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy';
    copy.addEventListener('click', () => copyText(row.url));

    const qrBtn = document.createElement('button');
    qrBtn.type = 'button';
    qrBtn.textContent = 'QR';
    qrBtn.addEventListener('click', () => {
      showTab('qr');
      $('#qr-type').value = 'link';
      qr.type = 'link';
      renderFields();
      const field = $('#f-url');
      if (field) field.value = row.url;
      renderQr();
      document.getElementById('studio').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'danger';
    del.textContent = 'Delete';
    del.addEventListener('click', () => {
      utm.rows = utm.rows.filter((item) => item.uid !== row.uid);
      saveRows();
      renderRows();
      toast('Link removed.');
    });

    group.append(copy, qrBtn, del);
    actions.append(group);
    tr.append(label, campaign, source, link, actions);
    body.append(tr);
  });
}

$('#utm-save').addEventListener('click', () => {
  const result = utm.last;
  if (!result || result.error) { toast('Build a valid link first.'); return; }
  const fields = readUtmForm();
  const label = $('#utm-label').value.trim()
    || [fields.campaign, fields.content].filter(Boolean).join(' · ')
    || fields.source
    || 'Untitled link';
  utm.rows.unshift({
    uid: `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    label,
    url: result.url,
    source: normalizeValue(fields.source, { lower: true, dashes: true }),
    medium: normalizeValue(fields.medium, { lower: true, dashes: true }),
    campaign: normalizeValue(fields.campaign, { lower: true, dashes: true }),
    content: normalizeValue(fields.content, { lower: true, dashes: true }),
    term: normalizeValue(fields.term, { lower: true, dashes: true }),
    campId: normalizeValue(fields.id, { lower: true, dashes: false }),
    createdAt: new Date().toISOString(),
  });
  saveRows();
  renderRows();
  $('#utm-label').value = '';
  toast('Saved. It stays in this browser.');
});

$('#utm-copy').addEventListener('click', () => {
  if (utm.last && !utm.last.error) copyText(utm.last.url);
});
$('#utm-open').addEventListener('click', () => {
  if (utm.last && !utm.last.error) window.open(utm.last.url, '_blank', 'noopener');
});
$('#utm-qr').addEventListener('click', () => {
  if (!utm.last || utm.last.error) return;
  showTab('qr');
  $('#qr-type').value = 'link';
  qr.type = 'link';
  renderFields();
  const field = $('#f-url');
  if (field) field.value = utm.last.url;
  renderQr();
  document.getElementById('studio').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('#csv-export').addEventListener('click', () => {
  if (!utm.rows.length) return;
  const csv = toCsv(utm.rows.map(rowColumns));
  const stamp = new Date().toISOString().slice(0, 10);
  download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `waypost-links-${stamp}.csv`);
});

$('#csv-import-btn').addEventListener('click', () => $('#csv-import').click());
$('#csv-import').addEventListener('change', async (event) => {
  const file = event.target.files && event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const text = await file.text();
  const table = parseCsv(text);
  if (table.length < 2) { toast('That CSV has no data rows.'); return; }
  const header = table[0].map((cell) => cell.trim().toLowerCase().replace(/^utm_/, ''));
  const index = (name) => header.indexOf(name);
  const urlAt = index('url');
  if (urlAt === -1) { toast('The CSV needs a “url” column.'); return; }
  const pick = (cells, name) => {
    const at = index(name);
    return at === -1 ? '' : String(cells[at] || '').trim();
  };
  const idAt = index('id') !== -1 ? index('id') : index('campaign_id');
  const now = Date.now();
  let added = 0;
  let skipped = 0;
  table.slice(1).forEach((cells, i) => {
    const url = String(cells[urlAt] || '').trim();
    if (!/^https?:\/\//i.test(url)) { skipped++; return; }
    const campId = idAt !== -1 ? String(cells[idAt] || '').trim() : '';
    utm.rows.push({
      uid: `i${now.toString(36)}${i.toString(36)}`,
      label: pick(cells, 'label') || pick(cells, 'campaign') || `Imported ${i + 1}`,
      url,
      source: pick(cells, 'source'),
      medium: pick(cells, 'medium'),
      campaign: pick(cells, 'campaign'),
      content: pick(cells, 'content'),
      term: pick(cells, 'term'),
      campId,
      createdAt: new Date().toISOString(),
    });
    added++;
  });
  saveRows();
  renderRows();
  toast(`Imported ${added} link${added === 1 ? '' : 's'}${skipped ? `, skipped ${skipped}` : ''}.`);
});

/* ------------------------------------------------------------------- start */

function initHeroQr() {
  const canvas = $('#hero-qr');
  if (!canvas) return;
  const url = `${location.origin}${location.pathname}`;
  let matrix;
  try {
    matrix = encode(url, 'M');
  } catch (_) {
    return;
  }
  drawCanvas(canvas, matrix, {
    fg: '#101114', bg: '#ffffff', quiet: 2, module: 'square', eye: 'square', logo: null,
  }, 420);
}

(function init() {
  renderFields();
  renderQr();
  renderUtm();
  utm.rows = loadRows();
  renderRows();
  initHeroQr();
  if (location.hash === '#utm') showTab('utm');
})();

/* ----------------------------------------------------------- configuration */

(function applySiteConfig() {
  const config = window.WAYPOST_CONFIG || {};
  const ads = config.adsense || {};
  $$('.ad-slot').forEach((slot) => {
    if (!ads.client || !ads.slot) { slot.remove(); return; }
    slot.hidden = false;
    const inner = slot.querySelector('.ad-slot__inner') || slot;
    const label = document.createElement('span');
    label.className = 'ad-slot__label';
    label.textContent = 'Advertisement';
    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.dataset.adClient = ads.client;
    ins.dataset.adSlot = ads.slot;
    ins.dataset.adFormat = 'auto';
    ins.dataset.fullWidthResponsive = 'true';
    inner.append(label, ins);
    if (!document.querySelector('script[data-adsense]')) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ads.client)}`;
      script.crossOrigin = 'anonymous';
      script.dataset.adsense = '1';
      document.head.append(script);
    }
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) { /* blocked */ }
  });
  if (config.support && config.support.url) {
    const nav = $('.foot nav');
    if (nav) {
      const link = document.createElement('a');
      link.href = config.support.url;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = config.support.label || 'Support this tool';
      nav.append(link);
    }
  }
})();
