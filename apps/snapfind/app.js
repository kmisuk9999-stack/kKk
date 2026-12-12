/* SnapFind — local OCR search for screenshots.
   No network, no account: images and text live in IndexedDB on this device. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const dbName = 'snapfind';
  const storeName = 'caps';
  const PAGE = 30;

  /* ───────────── i18n ───────────── */
  const T = {
    ko: {
      all: '전체', finance: '보안카드·금융', receipt: '영수증·결제', submit: '접수·인증', note: '메모·기타',
      reading: '읽는 중', queued: '대기', noText: '글자 없음 · 직접 입력', failed: '인식 실패',
      ready: '인식 완료', manual: '직접 입력',
      added: (n) => `${n}장을 추가했습니다. 글자를 읽는 중…`,
      addErr: '이미지 파일이 아닙니다.', addNone: '추가할 이미지가 없습니다.',
      ocrFail: '글자 인식을 시작하지 못했습니다. 메모에 적은 단어로는 찾을 수 있습니다.',
      ocrFailOne: '이 캡처의 글자를 읽지 못했습니다. 직접 입력하면 검색됩니다.',
      done: (n) => `${n}장의 글자를 읽었습니다.`,
      deleted: '삭제했습니다.', cleared: '이 기기의 저장된 캡처를 모두 지웠습니다.',
      wipeAsk: '한 번 더 누르면 전부 삭제합니다.', wipeCancel: '삭제를 취소했습니다.',
      copied: '글자를 복사했습니다.', copyFail: '복사하지 못했습니다. 글자를 직접 선택해 주세요.',
      copyText: '복사', saveToast: '저장했습니다.',
      samplesLoading: '샘플 3장을 넣는 중…', samplesDone: '샘플을 넣었습니다. "보안카드"나 "접수"를 검색해 보세요.',
      sampleFail: '샘플을 불러오지 못했습니다.',
      storage: (used, quota) => `${used} 사용${quota ? ' · 여유 ' + quota : ''}`,
      storageNone: '아직 저장된 것이 없습니다.',
      backupStart: '백업 파일을 만드는 중…', backupDone: (n) => `${n}장을 JSON으로 내려받았습니다.`,
      imported: (a, s) => `${a}장을 복원했습니다.${s ? ` (이미 있던 ${s}장은 그대로)` : ''}`,
      importFail: '백업 파일을 읽지 못했습니다. SnapFind가 만든 JSON인지 확인해 주세요.',
      results: (n) => `${n}장`, resultsFor: (q) => `“${q}” 검색 결과`,
      found: (n, sec) => `${n}장 · ${sec}초`, time: (s) => `${s}초`,
      titleDefault: '저장된 캡처', titleCat: (c) => c, titleSearch: (q) => `“${q}” 검색 결과`,
      subDefault: '추가하면 글자를 읽고, 여기서 바로 찾을 수 있습니다.',
      subCat: '이 분류의 캡처만 보고 있습니다.',
      subSearch: '글자·메모·파일명에서 찾았습니다.',
      noRes: '이 단어가 들어간 캡처가 없습니다',
      recentEmpty: '아직 없음',
      today: '오늘', yesterday: '어제',
      delete: '삭제', deleteAgain: '한 번 더 누르면 삭제',
      loadMore: '더 보기', copy: '글자 복사',
      unknownDate: '날짜 없음',
      memoPh: '예: 우리은행 보안카드, 10월에 발급',
      textPh: '인식된 글자가 없습니다. 사진을 보고 직접 옮겨 적으면 검색에 포함됩니다.',
      sheetSaved: '저장됨', scanning: '다시 읽는 중…', scanDone: '다시 읽었습니다.',
      rescan: '다시 읽기', saving: '저장 중…',
      size: (s) => s
    },
    en: {
      all: 'All', finance: 'Cards & banking', receipt: 'Receipts', submit: 'Forms & logins', note: 'Notes & other',
      reading: 'Reading', queued: 'Queued', noText: 'No text · add your own', failed: 'Could not read',
      ready: 'Text read', manual: 'Typed by you',
      added: (n) => `Added ${n}. Reading the text…`,
      addErr: 'That is not an image file.', addNone: 'Nothing to add.',
      ocrFail: 'The OCR engine could not start. Words you type in a note are still searchable.',
      ocrFailOne: 'Could not read this one. Type the text and it becomes searchable.',
      done: (n) => `Read ${n} capture${n > 1 ? 's' : ''}.`,
      deleted: 'Deleted.', cleared: 'All captures on this device were deleted.',
      wipeAsk: 'Press again to delete everything.', wipeCancel: 'Cancelled.',
      copied: 'Text copied.', copyFail: 'Could not copy. Select the text by hand.',
      copyText: 'Copy', saveToast: 'Saved.',
      samplesLoading: 'Adding the three samples…', samplesDone: 'Samples added. Try searching “security card” or “reference”.',
      sampleFail: 'Could not load the samples.',
      storage: (used, quota) => `${used} used${quota ? ' · ' + quota + ' free' : ''}`,
      storageNone: 'Nothing stored yet.',
      backupStart: 'Building the backup file…', backupDone: (n) => `Downloaded ${n} captures as JSON.`,
      imported: (a, s) => `Restored ${a}.${s ? ` Kept ${s} already here.` : ''}`,
      importFail: 'Could not read that backup. Is it a SnapFind JSON file?',
      results: (n) => `${n}`, resultsFor: (q) => `Results for “${q}”`,
      found: (n, sec) => `${n} · ${sec}s`, time: (s) => `${s}s`,
      titleDefault: 'Your captures', titleCat: (c) => c, titleSearch: (q) => `Results for “${q}”`,
      subDefault: 'Add one and it is indexed for search.',
      subCat: 'Showing one category.',
      subSearch: 'Found in text, notes and file names.',
      noRes: 'Nothing matches that word',
      recentEmpty: 'Nothing yet',
      today: 'Today', yesterday: 'Yesterday',
      delete: 'Delete', deleteAgain: 'Press again to delete',
      loadMore: 'Show more', copy: 'Copy text',
      unknownDate: 'No date',
      memoPh: 'e.g. Woori security card, issued in Oct',
      textPh: 'No text was read. Type what the image says and it becomes searchable.',
      sheetSaved: 'Saved', scanning: 'Reading again…', scanDone: 'Read again.',
      rescan: 'Read again', saving: 'Saving…',
      size: (s) => s
    }
  };
  let lang = localStorage.getItem('snapfind.lang') === 'en' ? 'en' : 'ko';
  const t = (k, ...a) => (T[lang][k] !== undefined ? (typeof T[lang][k] === 'function' ? T[lang][k](...a) : T[lang][k]) : k);
  const catLabel = (c) => t(c === 'all' ? 'all' : (['finance', 'receipt', 'submit'].includes(c) ? c : 'note'));

  function applyLang() {
    document.documentElement.lang = lang;
    $$('[data-ko]').forEach((el) => { el.textContent = el.getAttribute('data-' + lang); });
    $$('[data-ph-ko]').forEach((el) => { el.placeholder = el.getAttribute('data-ph-' + lang); });
    const lb = $('#lang');
    if (lb) lb.textContent = lang === 'ko' ? 'EN' : '한국어';
    const q = $('#q');
    if (q) q.setAttribute('aria-label', lang === 'ko' ? '캡처 검색' : 'Search captures');
    const clr = $('#q-clear');
    if (clr) clr.setAttribute('aria-label', lang === 'ko' ? '지우기' : 'Clear search');
    const pill = document.querySelector('.privacy-pill');
    if (pill) pill.title = lang === 'ko' ? '이미지와 글자는 이 기기 밖으로 나가지 않습니다' : 'Images and text never leave this device';
    localStorage.setItem('snapfind.lang', lang);
    renderRecent();
    render();
  }

  /* ───────────── tiny UI helpers ───────────── */
  function toast(msg, err = false, ms = 3800) {
    const box = $('#toasts');
    const d = document.createElement('div');
    d.className = 'toast' + (err ? ' err' : '');
    d.setAttribute('role', 'status');
    d.textContent = msg;
    box.appendChild(d);
    setTimeout(() => { d.style.opacity = '0'; d.style.transition = 'opacity .25s'; setTimeout(() => d.remove(), 260); }, ms);
  }
  const esc = (s = '') => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtBytes = (n) => {
    if (!n) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB'];
    const i = clamp(Math.floor(Math.log(n) / Math.log(1024)), 0, 3);
    return (n / Math.pow(1024, i)).toFixed(i === 0 ? 0 : (n / Math.pow(1024, i) < 10 ? 1 : 0)) + ' ' + u[i];
  };
  const fmtDate = (ts) => {
    if (!ts) return t('unknownDate');
    const d = new Date(ts), now = new Date();
    const same = d.toDateString() === now.toDateString();
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (same) return t('today');
    if (d.toDateString() === y.toDateString()) return t('yesterday');
    return d.toLocaleDateString(lang === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  /* ───────────── IndexedDB ───────────── */
  let dbp = null;
  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!('indexedDB' in window)) return rej(new Error('no idb'));
      const req = indexedDB.open(dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) {
          const st = db.createObjectStore(storeName, { keyPath: 'id' });
          st.createIndex('createdAt', 'createdAt');
        }
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error || new Error('idb'));
    });
    return dbp;
  }
  async function dbAll() {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(storeName, 'readonly');
      const out = [];
      tx.objectStore(storeName).openCursor().onsuccess = (e) => {
        const c = e.target.result;
        if (c) { out.push(c.value); c.continue(); } else res(out);
      };
      tx.onerror = () => rej(tx.error);
    });
  }
  async function dbPut(rec) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(rec);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  async function dbDel(id) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  async function dbClear() {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }

  /* ───────────── state ───────────── */
  let records = [];
  let cat = 'all';
  let query = '';
  let shown = PAGE;
  const urls = new Map();
  const readings = new Set();
  const deletedIds = new Set();
  let ocrQueue = Promise.resolve();
  let pendingLabel = null;

  const urlFor = (r) => {
    if (!urls.has(r.id)) urls.set(r.id, URL.createObjectURL(r.blob));
    return urls.get(r.id);
  };
  const revoke = (id) => {
    if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  };

  function metaText(r) {
    const d = new Date(r.createdAt || 0);
    const stamp = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
    return `${stamp} ${fmtBytes(r.size)} ${r.type || ''}`;
  }
  function textOf(r) {
    return [r.text || '', r.memo || '', r.filename || '', catLabel(r.category), metaText(r)].join('\n').toLowerCase();
  }
  function cleanName(name) {
    return (name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim() || (lang === 'ko' ? '캡처' : 'Capture');
  }
  function snippet(r) {
    const src = (r.text || '').trim();
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const memo = r.memo || '';
    if (!src) return { html: highlight(esc(memo)), plain: memo };
    const lower = src.toLowerCase();
    const memoHit = tokens.length && tokens.every((tk) => memo.toLowerCase().includes(tk));
    const textHit = !tokens.length || tokens.some((tk) => lower.includes(tk));
    if (memoHit && !textHit) return { html: highlight(esc(memo)), plain: memo };
    let best = src.slice(0, 140);
    if (tokens.length) {
      const at = tokens.map((tk) => lower.indexOf(tk)).filter((i) => i >= 0).sort((a, b) => a - b)[0];
      if (at >= 0) {
        const start = Math.max(0, at - 40);
        best = (start > 0 ? '…' : '') + src.slice(start, start + 130).replace(/\s+/g, ' ');
      }
    }
    return { html: highlight(esc(best)), plain: best };
  }
  function highlight(html) {
    const tokens = query.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return html;
    let out = html;
    for (const tk of tokens) {
      const safe = esc(tk).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (!safe) continue;
      out = out.replace(new RegExp('(' + safe + ')', 'gi'), '<mark>$1</mark>');
    }
    return out.replace(/<mark><mark>/g, '<mark>').replace(/<\/mark><\/mark>/g, '</mark>');
  }
  function catOf(rec) {
    if (rec.categoryManual) return rec.category;
    const s = ((rec.text || '') + ' ' + (rec.filename || '') + ' ' + (rec.memo || '')).toLowerCase().replace(/[-_]/g, ' ');
    const score = {
      finance: count(s, ['보안카드', '계좌', '은행', '예금', '적금', '잔액', '이체', '송금', '입금', '출금', '대출', '카드번호', '유효기간', 'otp', '국민', '신한', '우리', '하나', '농협', '기업은행', '카카오뱅크', '토스뱅크', 'account', 'bank', 'iban', 'security card']),
      receipt: count(s, ['영수증', '결제', '승인', '합계', '부가세', '주문', '배송', '쿠팡', '배달', '매출', '현금영수증', '포인트', '할인', 'receipt', 'order', 'total', 'vat', 'invoice', 'payment', 'amount']),
      submit: count(s, ['접수', '접수번호', '신청', '신청서', '인증', '인증번호', '본인인증', '예약', '예약번호', '티켓', '회원가입', '로그인', '아이디', '비밀번호', '확인번호', '발급', '증명서', '계약', '동의', 'reference', 'ticket', 'booking', 'password', 'application', 'confirm', 'appointment'])
    };
    const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] > 0 ? best[0] : 'note';
  }
  function count(hay, words) {
    let n = 0;
    for (const w of words) if (hay.includes(w)) n += 1 + (w.length > 4 ? 1 : 0);
    return n;
  }

  /* ───────────── search ───────────── */
  function filterRecords() {
    const t0 = performance.now();
    const qs = query.trim().toLowerCase();
    const tokens = qs.split(/\s+/).filter(Boolean);
    let list = records.filter((r) => cat === 'all' || r.category === cat);
    if (tokens.length) {
      list = list.filter((r) => { const h = textOf(r); return tokens.every((tk) => h.includes(tk)); });
      list = list.map((r) => {
        const h = textOf(r); let sc = h.includes(qs) ? 8 : 0;
        for (const tk of tokens) { let i = 0; while ((i = h.indexOf(tk, i)) !== -1) { sc += 1; i += tk.length; } }
        if ((r.memo || '').toLowerCase().includes(qs)) sc += 4;
        return { r, sc };
      }).sort((a, b) => b.sc - a.sc || b.r.createdAt - a.r.createdAt).map((x) => x.r);
    } else {
      list = list.slice().sort((a, b) => b.createdAt - a.createdAt);
    }
    return { list, ms: performance.now() - t0 };
  }

  function render() {
    const { list, ms } = filterRecords();
    const total = records.length;
    const counts = { all: total, finance: 0, receipt: 0, submit: 0, note: 0 };
    records.forEach((r) => { counts[r.category] = (counts[r.category] || 0) + 1; });
    ['all', 'finance', 'receipt', 'submit', 'note'].forEach((c) => { const el = $('#c-' + c); if (el) el.textContent = counts[c] || 0; });

    const grid = $('#grid');
    const empty = $('#empty');
    const noRes = $('#no-results');
    grid.innerHTML = '';
    const searching = query.trim().length > 0;
    if (!list.length) {
      if (searching) { empty.hidden = true; noRes.hidden = false; }
      else { empty.hidden = false; noRes.hidden = true; }
    } else { empty.hidden = true; noRes.hidden = true; }

    const titleEl = $('#results-title');
    const subEl = $('#results-sub');
    if (searching) {
      titleEl.textContent = t('titleSearch', query.trim());
      subEl.textContent = t('subSearch');
    } else if (cat !== 'all') {
      titleEl.textContent = catLabel(cat);
      subEl.textContent = t('subCat');
    } else {
      titleEl.textContent = t('titleDefault');
      subEl.textContent = t('subDefault');
    }

    const countEl = $('#result-count');
    const timeEl = $('#result-time');
    if (list.length) {
      countEl.textContent = searching ? t('found', list.length, (ms / 1000).toFixed(2)) : t('results', list.length);
      timeEl.textContent = searching ? '' : '';
    } else {
      countEl.textContent = searching ? t('found', 0, (ms / 1000).toFixed(2)) : t('results', 0);
      timeEl.textContent = '';
    }

    const slice = list.slice(0, shown);
    for (const r of slice) grid.appendChild(cardEl(r));
    const more = $('#more');
    more.hidden = list.length <= shown;
    $('#q-clear').hidden = !searching;
    updateUsage();
  }

  function cardEl(r) {
    const art = document.createElement('article');
    art.className = 'card';
    art.dataset.id = r.id;
    art.dataset.status = r.status || 'ready';
    art.tabIndex = 0;
    art.setAttribute('role', 'button');
    const sn = snippet(r);
    const state = r.status === 'reading' ? `<div class="thumb-state"><div class="spinner" aria-hidden="true"></div></div>` : '';
    const pct = r.status === 'reading' && r.progress ? `<span class="status-chip">${t('reading')} ${Math.round(r.progress * 100)}%</span>` : '';
    const badge = r.status === 'queued' ? `<span class="status-chip">${t('queued')}</span>`
      : (r.status === 'failed' ? `<span class="status-chip">${t('failed')}</span>` : '');
    art.innerHTML = `
      <div class="thumb">
        <img src="${r.thumb || ''}" alt="" loading="lazy" />
        <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
        ${state}
        <span class="thumb-tag ${r.category}">${esc(catLabel(r.category))}</span>
      </div>
      <div class="card-body">
        <div class="card-title">${esc(r.memo || cleanName(r.filename))}</div>
        <div class="card-snippet">${sn.html || `<span style="color:var(--muted)">${esc(t('noText'))}</span>`}</div>
      </div>
      <div class="card-foot">
        <span>${fmtDate(r.createdAt)}</span><span class="dot"></span>
        <span>${fmtBytes(r.size)}</span>
        ${pct}${badge}
        <button class="card-copy" type="button" title="${t('copy')}">${t('copyText')}</button>
      </div>`;
    art.addEventListener('click', (e) => {
      if (e.target.closest('.card-copy')) { e.stopPropagation(); copyText(r.text || r.memo || r.filename); return; }
      openSheet(r.id);
    });
    art.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openSheet(r.id); }
    });
    return art;
  }

  /* ───────────── image + OCR ───────────── */
  function loadScript(src) {
    if (window.Tesseract) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = res;
      s.onerror = () => rej(new Error('script'));
      document.head.appendChild(s);
    });
  }

  let worker = null, workerPromise = null, ocrBroken = false;
  let currentId = null;
  function makeWorker() {
    if (worker) return Promise.resolve(worker);
    if (workerPromise) return workerPromise;
    const base = new URL('./ocr/', location.href).href;
    workerPromise = (async () => {
      await loadScript(base + 'tesseract.min.js');
      if (!window.Tesseract) throw new Error('engine');
      const w = await window.Tesseract.createWorker('kor+eng', 1, {
        workerPath: base + 'worker.min.js',
        corePath: base,
        langPath: base + 'lang',
        gzip: true,
        logger: (m) => {
          if (m && m.status === 'recognizing text' && currentId) onProgress(currentId, m.progress || 0);
        },
        errorHandler: (e) => console.warn('snapfind ocr', e && e.message ? e.message : e)
      });
      try { await w.setParameters({ preserve_interword_spaces: '1' }); } catch (e) {}
      worker = w;
      return w;
    })().catch((err) => { workerPromise = null; throw err; });
    return workerPromise;
  }

  function onProgress(id, p) {
    const r = records.find((x) => x.id === id);
    if (!r || r.status !== 'reading') return;
    r.progress = p;
    const card = document.querySelector(`.card[data-id="${id}"] .card-foot`);
    if (card) {
      let chip = card.querySelector('.status-chip');
      if (!chip) { chip = document.createElement('span'); chip.className = 'status-chip'; card.appendChild(chip); }
      chip.textContent = `${t('reading')} ${Math.round(p * 100)}%`;
    }
  }

  async function imageBitmap(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch (e) { }
    try { return await createImageBitmap(blob); } catch (e) { }
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      if (img.decode) { try { await img.decode(); } catch (e) {} }
      return img;
    } finally { setTimeout(() => URL.revokeObjectURL(url), 8000); }
  }

  function drawTo(bitmap, maxSide) {
    const w0 = bitmap.width || bitmap.naturalWidth, h0 = bitmap.height || bitmap.naturalHeight;
    const scale = Math.min(1, maxSide / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale)), h = Math.max(1, Math.round(h0 * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: false });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    return { canvas: c, w, h, w0, h0 };
  }

  function thumbFrom(bitmap) {
    const { canvas } = drawTo(bitmap, 620);
    return canvas.toDataURL('image/jpeg', 0.82);
  }

  function cleanText(raw) {
    return (raw || '')
      .replace(/\r\n?/g, '\n')
      .split('\n').map((l) => l.replace(/\s+$/g, '').replace(/^[|•·]+\s*/, '')).join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  async function recognizeRecord(rec) {
    if (deletedIds.has(rec.id)) return;
    if (ocrBroken) { rec.status = rec.text ? 'ready' : 'manual'; rec.progress = 0; await dbPut(rec); return; }
    rec.status = 'reading'; rec.progress = 0; currentId = rec.id;
    await dbPut(rec); render();
    try {
      const w = await makeWorker();
      const bmp = await imageBitmap(rec.blob);
      const { canvas } = drawTo(bmp, 2000);
      if (bmp.close) bmp.close();
      const out = await w.recognize(canvas);
      const text = cleanText(out && out.data ? out.data.text : '');
      rec.text = text;
      rec.status = text ? 'ready' : 'manual';
      rec.progress = 0;
      rec.category = catOf(rec);
      rec.ocrAt = Date.now();
      if (deletedIds.has(rec.id)) return;
      await dbPut(rec);
    } catch (err) {
      console.warn('snapfind ocr failed', err);
      ocrBroken = true;
      rec.status = 'failed'; rec.progress = 0;
      await dbPut(rec);
      toast(t('ocrFail'), true, 5200);
    } finally {
      currentId = null;
      render();
    }
  }

  async function addFiles(files, source = 'upload') {
    const list = [...files].filter((f) => f && (f.type ? f.type.startsWith('image/') : /\.(png|jpe?g|webp|heic|heif|gif|bmp|avif)$/i.test(f.name || '')));
    if (!list.length) { toast(t('addErr'), true); return; }
    const added = [];
    for (const f of list) {
      let thumb = '', w = 0, h = 0;
      let rec = {
        id: uid(), createdAt: Date.now(), filename: f.name || (lang === 'ko' ? '캡처' : 'capture'),
        type: f.type || 'image/*', size: f.size || 0, blob: f, thumb: '', text: '', memo: '',
        category: 'note', categoryManual: false, status: 'queued', progress: 0, source, ocrAt: 0
      };
      try {
        const bmp = await imageBitmap(f);
        thumb = thumbFrom(bmp);
        w = bmp.width || bmp.naturalWidth; h = bmp.height || bmp.naturalHeight;
        if (bmp.close) bmp.close();
      } catch (e) {
        console.warn('snapfind image', e);
      }
      rec.thumb = thumb; rec.width = w; rec.height = h;
      rec.category = catOf(rec);
      deletedIds.delete(rec.id);
      await dbPut(rec);
      records.unshift(rec);
      added.push(rec);
      render();
    }
    if (!added.length) { toast(t('addNone'), true); return; }
    toast(t('added', added.length), false, 2600);
    // OCR one at a time so the page stays responsive and progress is honest.
    ocrQueue = ocrQueue.then(async () => {
      for (const r of added) await recognizeRecord(r);
      toast(t('done', added.length), false, 3200);
    }).catch(() => {});
  }

  /* ───────────── sheet ───────────── */
  let sheetId = null, delArmed = false, delTimer = null;
  function openSheet(id) {
    const r = records.find((x) => x.id === id);
    if (!r) return;
    sheetId = id; delArmed = false;
    $('#sheet-title').textContent = r.memo || cleanName(r.filename);
    $('#sheet-meta').textContent = `${fmtDate(r.createdAt)} · ${r.width && r.height ? r.width + '×' + r.height + ' · ' : ''}${fmtBytes(r.size)} · ${catLabel(r.category)}`;
    const img = $('#sheet-img');
    img.onerror = () => { if (r.thumb && img.src !== r.thumb) img.src = r.thumb; };
    img.src = urlFor(r);
    img.alt = r.filename || 'capture';
    $('#sheet-cat').value = r.category;
    $('#sheet-memo').value = r.memo || '';
    const ta = $('#sheet-text');
    ta.value = r.text || '';
    ta.placeholder = t('textPh');
    $('#sheet-size').textContent = fmtBytes(r.size);
    $('#sheet-download').href = urlFor(r);
    $('#sheet-download').setAttribute('download', r.filename || 'capture.png');
    $('#sheet-status').textContent = r.status === 'reading' ? t('reading') + '…' : (r.text ? t(r.status === 'manual' ? 'manual' : 'ready') : t('noText'));
    const del = $('#sheet-del'); del.textContent = t('delete'); del.classList.remove('armed');
    $('#sheet-saved').textContent = '';
    const wrap = $('#sheet-wrap'); wrap.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#sheet').focus(), 30);
  }
  function saveSheet(close = true) {
    const r = records.find((x) => x.id === sheetId);
    if (!r) return;
    const newText = $('#sheet-text').value;
    const newMemo = $('#sheet-memo').value.trim();
    const newCat = $('#sheet-cat').value;
    if (newText !== r.text) { r.text = newText; }
    r.memo = newMemo;
    if (newCat !== r.category) { r.category = newCat; r.categoryManual = true; }
    if (!r.categoryManual) r.category = catOf(r);
    dbPut(r).then(() => { if (close) closeSheet(false); render(); });
  }
  function closeSheet(save = true) {
    if (save) saveSheet(false);
    $('#sheet-wrap').hidden = true;
    document.body.style.overflow = '';
    if (sheetId) revoke(sheetId);
    sheetId = null;
  }

  async function copyText(txt) {
    if (!txt) { toast(t('copyFail'), true); return; }
    try {
      await navigator.clipboard.writeText(txt);
      toast(t('copied'), false, 1800);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(t('copied'), false, 1800); }
      catch (err) { toast(t('copyFail'), true); }
      ta.remove();
    }
  }

  /* ───────────── storage / backup ───────────── */
  async function updateUsage() {
    let used = records.reduce((n, r) => n + (r.size || (r.blob && r.blob.size) || 0), 0);
    let quota = 0;
    try {
      if (navigator.storage && navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        used = Math.max(used, est.usage || 0);
        quota = est.quota || 0;
      }
    } catch (e) {}
    const fill = $('#usage-fill'), txt = $('#usage');
    if (!txt) return;
    if (!records.length) { txt.textContent = t('storageNone'); fill.style.width = '0'; return; }
    txt.textContent = t('storage', fmtBytes(used), quota ? fmtBytes(Math.max(0, quota - used)) : '');
    const pct = quota ? clamp((used / quota) * 100, 1, 100) : 2;
    fill.style.width = pct + '%';
  }

  function download(name, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const blobToDataURL = (blob) => new Promise((res, rej) => {
    const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob);
  });
  function dataURLToBlob(d) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(d || '');
    if (!m) return null;
    const mime = m[1] || 'application/octet-stream';
    if (m[2]) { const bin = atob(m[3]); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: mime }); }
    return new Blob([decodeURIComponent(m[3])], { type: mime });
  }

  async function exportBackup() {
    if (!records.length) { toast(t('storageNone'), true); return; }
    toast(t('backupStart'), false, 6000);
    const items = [];
    for (const r of records) {
      items.push({
        id: r.id, createdAt: r.createdAt, filename: r.filename, type: r.type, size: r.size,
        text: r.text, memo: r.memo, category: r.category, categoryManual: !!r.categoryManual,
        width: r.width, height: r.height, thumb: r.thumb,
        blob: await blobToDataURL(r.blob)
      });
    }
    const payload = { app: 'snapfind', version: 1, exportedAt: new Date().toISOString(), items };
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    download(`snapfind-${stamp}.json`, JSON.stringify(payload), 'application/json');
    toast(t('backupDone', items.length));
  }

  async function importBackup(file) {
    try {
      const payload = JSON.parse(await file.text());
      const items = Array.isArray(payload) ? payload : payload.items;
      if (!Array.isArray(items)) throw new Error('shape');
      let added = 0, skipped = 0;
      for (const raw of items) {
        if (!raw || !raw.id || !raw.blob) { skipped++; continue; }
        if (records.some((r) => r.id === raw.id)) { skipped++; continue; }
        const blob = dataURLToBlob(raw.blob);
        if (!blob) { skipped++; continue; }
        const rec = {
          id: raw.id, createdAt: raw.createdAt || Date.now(), filename: raw.filename || 'capture',
          type: raw.type || blob.type, size: raw.size || blob.size, blob, thumb: raw.thumb || '',
          text: raw.text || '', memo: raw.memo || '', category: raw.category || 'note',
          categoryManual: !!raw.categoryManual, status: raw.text ? 'ready' : 'manual', progress: 0,
          width: raw.width, height: raw.height, source: 'import'
        };
        deletedIds.delete(rec.id);
        await dbPut(rec); records.unshift(rec); added++;
      }
      records.sort((a, b) => b.createdAt - a.createdAt);
      render();
      toast(t('imported', added, skipped));
    } catch (e) {
      console.warn(e);
      toast(t('importFail'), true);
    }
  }

  /* ───────────── recent searches ───────────── */
  const RECENT_KEY = 'snapfind.recent';
  function recentList() { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch (e) { return []; } }
  function pushRecent(q) {
    q = q.trim(); if (!q) return;
    const list = [q, ...recentList().filter((x) => x !== q)].slice(0, 6);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    renderRecent();
  }
  function renderRecent() {
    const box = $('#recent'); if (!box) return;
    const list = recentList();
    box.innerHTML = '';
    if (!list.length) { box.innerHTML = `<span class="chips-empty">${esc(t('recentEmpty'))}</span>`; return; }
    for (const q of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = q;
      b.addEventListener('click', () => { $('#q').value = q; query = q; shown = PAGE; pushRecent(q); render(); $('#q').focus(); });
      box.appendChild(b);
    }
  }

  /* ───────────── samples ───────────── */
  let sampleBusy = false;
  async function loadSamples() {
    if (sampleBusy) return;
    sampleBusy = true;
    toast(t('samplesLoading'), false, 2400);
    try {
      const names = ['security-card', 'receipt', 'appointment'];
      const files = [];
      for (const n of names) {
        const res = await fetch(`./assets/samples/${n}.png`, { cache: 'force-cache' });
        if (!res.ok) throw new Error(n);
        const b = await res.blob();
        files.push(new File([b], `${n}.png`, { type: 'image/png' }));
      }
      await addFiles(files, 'sample');
      toast(t('samplesDone'), false, 4200);
      document.getElementById('app').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      console.warn(e);
      toast(t('sampleFail'), true);
    } finally { sampleBusy = false; }
  }

  /* ───────────── wire up ───────────── */
  function focusSearch() { const q = $('#q'); q.focus(); q.select(); }
  function setQuery(v) { const q = $('#q'); q.value = v; query = v; shown = PAGE; render(); }

  async function init() {
    applyLang();
    try { records = await dbAll(); } catch (e) { console.warn(e); records = []; }
    records.forEach((r) => { if (!r.category) r.category = catOf(r); });
    records.sort((a, b) => b.createdAt - a.createdAt);
    render();

    $('#lang').addEventListener('click', () => { lang = lang === 'ko' ? 'en' : 'ko'; applyLang(); });
    $('#q').addEventListener('input', (e) => { query = e.target.value; shown = PAGE; render(); });
    $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { pushRecent(query); render(); } if (e.key === 'Escape') { setQuery(''); e.target.blur(); } });
    $('#q').addEventListener('blur', () => { if (query.trim()) pushRecent(query); });
    $('#q-clear').addEventListener('click', () => { setQuery(''); focusSearch(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); focusSearch(); }
      if (e.key === 'Escape' && !$('#sheet-wrap').hidden) { e.preventDefault(); closeSheet(true); }
    });

    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.tab'); if (!b) return;
      cat = b.dataset.cat; shown = PAGE;
      $$('.tab').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
      render();
    });

    const file = $('#file');
    const openPicker = () => file.click();
    ['#pick', '#empty-add', '#hero-add', '#top-add'].forEach((s) => { const b = $(s); if (b) b.addEventListener('click', openPicker); });
    file.addEventListener('change', async () => { if (file.files && file.files.length) { await addFiles(file.files); file.value = ''; } });

    const drop = $('#drop');
    drop.addEventListener('click', openPicker);
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
    window.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    window.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
    document.addEventListener('paste', (e) => {
      if (!e.clipboardData) return;
      const imgs = [...e.clipboardData.items].filter((i) => i.kind === 'file' && i.type.startsWith('image/')).map((i) => i.getAsFile()).filter(Boolean);
      if (imgs.length) { e.preventDefault(); addFiles(imgs, 'paste'); }
    });

    $$('#hero-sample, #empty-sample').forEach((b) => b.addEventListener('click', loadSamples));
    $('#more').addEventListener('click', () => { shown += PAGE; render(); });
    $('#no-results-clear').addEventListener('click', () => { setQuery(''); focusSearch(); });

    // sheet
    $('#sheet-close').addEventListener('click', () => closeSheet(true));
    $('#sheet-back').addEventListener('click', () => closeSheet(true));
    $('#sheet-done').addEventListener('click', () => { saveSheet(true); toast(t('saveToast'), false, 1600); });
    $('#sheet-copy').addEventListener('click', () => copyText($('#sheet-text').value));
    $('#sheet-memo').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveSheet(false); });
    $('#sheet-cat').addEventListener('change', () => { const r = records.find((x) => x.id === sheetId); if (r) { r.categoryManual = true; } });
    $('#sheet-rescan').addEventListener('click', async () => {
      const r = records.find((x) => x.id === sheetId); if (!r) return;
      ocrBroken = false;
      $('#sheet-status').textContent = t('scanning');
      await recognizeRecord(r);
      if (sheetId === r.id) {
        $('#sheet-text').value = r.text || '';
        $('#sheet-status').textContent = r.text ? t('ready') : t('noText');
        toast(t('scanDone'), false, 1800);
      }
    });
    $('#sheet-del').addEventListener('click', async () => {
      const r = records.find((x) => x.id === sheetId); if (!r) return;
      if (!delArmed) {
        delArmed = true; $('#sheet-del').textContent = t('deleteAgain'); $('#sheet-del').classList.add('armed');
        clearTimeout(delTimer); delTimer = setTimeout(() => { delArmed = false; $('#sheet-del').textContent = t('delete'); $('#sheet-del').classList.remove('armed'); }, 4000);
        return;
      }
      deletedIds.add(r.id);
      await dbDel(r.id); revoke(r.id);
      records = records.filter((x) => x.id !== r.id);
      closeSheet(false); render(); toast(t('deleted'), false, 1800);
    });

    // backup
    $('#export').addEventListener('click', exportBackup);
    $('#import-btn').addEventListener('click', () => $('#import-file').click());
    $('#import-file').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) await importBackup(f);
      e.target.value = '';
    });
    let wipeArmed = false, wipeTimer = null;
    const armWipe = async (btn) => {
      if (!records.length) { toast(t('storageNone'), true); return; }
      if (!wipeArmed) {
        wipeArmed = true; btn.textContent = t('wipeAsk');
        clearTimeout(wipeTimer); wipeTimer = setTimeout(() => { wipeArmed = false; applyLang(); }, 4500);
        return;
      }
      wipeArmed = false;
      await dbClear();
      records.forEach((r) => { deletedIds.add(r.id); revoke(r.id); }); records = [];
      cat = 'all';
      $$('.tab').forEach((x) => { x.classList.toggle('is-on', x.dataset.cat === 'all'); x.setAttribute('aria-selected', x.dataset.cat === 'all' ? 'true' : 'false'); });
      render(); applyLang(); toast(t('cleared'), false, 2600);
    };
    $('#wipe').addEventListener('click', (e) => armWipe(e.currentTarget));
    $('#wipe-2').addEventListener('click', (e) => armWipe(e.currentTarget));

    // sticky border
    const top = $('#top');
    const onScroll = () => top.classList.toggle('stuck', window.scrollY > 6);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

    // A capture whose reading was interrupted by a closed tab is picked up again.
    const stale = records.filter((r) => r.status === 'reading' || r.status === 'queued');
    if (stale.length) {
      setTimeout(async () => {
        for (const r of stale) { r.status = 'queued'; await dbPut(r); }
        render();
        for (const r of stale) await recognizeRecord(r);
      }, 500);
    }
    render();
    updateUsage();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
