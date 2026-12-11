/* Cull — pure logic. No DOM, no network, no storage.
   Everything here is exercised by tools/test_cull.mjs. */

/* ── bytes ─────────────────────────────────────────────────────── */
export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '0 B';
  if (n < 1000) return `${Math.round(n)} B`;
  const kb = n / 1000;
  if (kb < 1000) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1000;
  if (mb < 1000) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  return `${(mb / 1000).toFixed(2)} GB`;
}

/* ── perceptual hash (dHash, 64 bit, hex string) ───────────────── */
/* gray: row-major luminance across (cols+1) x rows cells.
   Default is the classic 9x8 dHash (64 bit); 17x16 gives 256 bits for finer work. */
export function hashFromGray(gray, cols = 9, rows = 8) {
  let hex = '';
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols - 1; col += 4) {
      let byte = 0;
      for (let bit = 0; bit < 4; bit++) {
        const index = row * cols + col + bit;
        byte = (byte << 1) | (gray[index] > gray[index + 1] ? 1 : 0);
      }
      hex += byte.toString(16);
    }
  }
  return hex;
}

/* hamming distance for arbitrary even-length hashes */
export function hammingHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length % 8) return 999;
  let total = 0;
  for (let i = 0; i < a.length; i += 8) {
    total += popcount32((parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0);
  }
  return total;
}

export function hashHalves(hex) {
  if (typeof hex !== 'string' || hex.length !== 16) return [0, 0];
  return [parseInt(hex.slice(0, 8), 16) >>> 0, parseInt(hex.slice(8), 16) >>> 0];
}

function popcount32(v) {
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  v = (v + (v >>> 4)) & 0x0f0f0f0f;
  return (v * 0x01010101) >>> 24;
}

export function hamming(a, b) {
  const ah = Array.isArray(a) ? a : hashHalves(a);
  const bh = Array.isArray(b) ? b : hashHalves(b);
  return popcount32((ah[0] ^ bh[0]) >>> 0) + popcount32((ah[1] ^ bh[1]) >>> 0);
}

/* ── grouping ─────────────────────────────────────────────────── */
export const GROUPING = {
  dup: 2,            // coarse hash bits apart
  fineDup: 8,        // fine hash bits apart
  madDup: 1.2,       // mean colour difference (0-255) across the 16x16 signature
  series: 8,
  fineSeries: 24,
  madSeries: 2.5,    // one message added to a chat moves this by ~0.4, not 3
  gapMs: 180000,     // 3 minutes
};

/* mean absolute difference over a colour signature */
export function mad(a, b) {
  if (!a || !b || a.length !== b.length) return 999;
  let total = 0;
  for (let i = 0; i < a.length; i++) total += Math.abs(a[i] - b[i]);
  return total / a.length;
}

export function aspectOf(it) {
  return it.w && it.h ? it.w / it.h : 1;
}

export function isScroll(it) {
  return aspectOf(it) > 0 && aspectOf(it) < 0.46;
}

/* items: { id, w, h, bytes, ts, hash }
   returns clusters: [{ id, kind, items[], best, bytes, ts, scroll }] */
export function clusterItems(items, opts = {}) {
  const cfg = { ...GROUPING, ...opts };
  const n = items.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb); };

  const halves = items.map((it) => (Array.isArray(it.halves) ? it.halves : hashHalves(it.hash)));
  const dupPairs = new Set();
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const dist = hamming(halves[i], halves[j]);
      if (dist > cfg.series) continue;
      const fine = items[i].fine && items[j].fine ? hammingHex(items[i].fine, items[j].fine) : 0;
      const colour = items[i].sig && items[j].sig ? mad(items[i].sig, items[j].sig) : 0;
      if (dist <= cfg.dup && fine <= cfg.fineDup && colour <= cfg.madDup) {
        union(i, j);
        dupPairs.add(i);
        dupPairs.add(j);
      } else if (colour <= cfg.madSeries && fine <= cfg.fineSeries
        && Math.abs(items[i].ts - items[j].ts) <= cfg.gapMs) {
        union(i, j);
      }
    }
  }

  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    if (!buckets.has(root)) buckets.set(root, []);
    buckets.get(root).push(i);
  }

  const clusters = [];
  for (const [root, idxs] of buckets) {
    const members = idxs.map((i) => items[i]);
    const dup = idxs.some((i) => dupPairs.has(i));
    members.sort((a, b) => b.ts - a.ts);
    const best = pickBest(members);
    clusters.push({
      id: `g${root}`,
      kind: members.length === 1 ? 'single' : dup ? 'dup' : 'series',
      items: members,
      best,
      bytes: members.reduce((s, m) => s + (m.bytes || 0), 0),
      ts: Math.max(...members.map((m) => m.ts)),
      scroll: members.some(isScroll),
    });
  }
  return orderClusters(clusters, opts.order || 'clusters');
}

/* The one worth keeping from a duplicate set: biggest file, then newest. */
export function pickBest(members) {
  return [...members].sort((a, b) => (b.bytes || 0) - (a.bytes || 0) || b.ts - a.ts)[0];
}

export function orderClusters(clusters, order = 'clusters') {
  const out = [...clusters];
  if (order === 'newest') {
    out.sort((a, b) => b.ts - a.ts || b.items.length - a.items.length);
  } else {
    out.sort((a, b) => {
      const aMulti = a.items.length > 1 ? 0 : 1;
      const bMulti = b.items.length > 1 ? 0 : 1;
      if (aMulti !== bMulti) return aMulti - bMulti;
      if (aMulti === 0 && a.items.length !== b.items.length) return b.items.length - a.items.length;
      return b.ts - a.ts;
    });
  }
  return out;
}

/* How many decisions the pile needs: one per cluster (bulk or split). */
export function decisionCount(clusters) {
  return clusters.length;
}

/* What a duplicate cluster would give back if only the best one stayed. */
export function clusterSavings(cluster) {
  if (cluster.items.length < 2) return 0;
  return cluster.bytes - (cluster.best.bytes || 0);
}

export function totalBytes(items) {
  return items.reduce((s, it) => s + (it.bytes || 0), 0);
}

/* ── the delete sheet: turn loose timestamps into runs ────────── */
/* Deleted screenshots are found fastest in the phone's Screenshot
   album as "this run of minutes", newest first. */
export function deleteRuns(deletedItems, gapMs = 300000) {
  const ts = [...new Set(deletedItems.map((it) => it.ts))].sort((a, b) => b - a);
  const runs = [];
  for (const t of ts) {
    const last = runs[runs.length - 1];
    if (last && last.from - t <= gapMs) last.from = t;
    else runs.push({ from: t, to: t });
  }
  const counts = new Map();
  for (const it of deletedItems) counts.set(it.ts, (counts.get(it.ts) || 0) + 1);
  for (const run of runs) {
    run.count = deletedItems.filter((it) => it.ts <= run.to && it.ts >= run.from).length;
    run.bytes = deletedItems.filter((it) => it.ts <= run.to && it.ts >= run.from)
      .reduce((s, it) => s + (it.bytes || 0), 0);
  }
  return runs;
}

/* ── dates ────────────────────────────────────────────────────── */
export function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function stamp(ts, locale = 'ko') {
  const d = new Date(ts);
  const p = (v) => String(v).padStart(2, '0');
  if (locale === 'ko') {
    return `${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function stampDate(ts, locale = 'ko') {
  const d = new Date(ts);
  if (locale === 'ko') return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function clock(ts) {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/* ── CSV ──────────────────────────────────────────────────────── */
export function toCSV(rows) {
  return rows
    .map((row) => row.map((cell) => {
      const s = String(cell ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(','))
    .join('\r\n') + '\r\n';
}

/* ── ZIP (store only, UTF-8 names, no data descriptors) ───────── */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function dosTime(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | (Math.floor(d.getSeconds() / 2) & 0x1f);
  const day = (((d.getFullYear() - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0xf) << 5) | (d.getDate() & 0x1f);
  return { time, day };
}

const utf8 = (s) => new TextEncoder().encode(s);

/* entries: [{ name, data: Uint8Array, date? }] → Uint8Array of a .zip */
export function makeZip(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const entry of entries) {
    const name = utf8(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    const crc = crc32(data);
    const { time, day } = dosTime(entry.date);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);      // UTF-8 name
    lv.setUint16(8, 0, true);           // stored
    lv.setUint16(10, time, true);
    lv.setUint16(12, day, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);

    chunks.push(local, data);

    const cd = new Uint8Array(46 + name.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true);
    cv.setUint16(14, day, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cd.set(name, 46);
    central.push(cd);

    offset += local.length + data.length;
  }

  const centralSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const all = [...chunks, ...central, end];
  const total = all.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}

/* Safe file name inside the archive. */
export function archiveName(folder, item, index) {
  const d = new Date(item.ts);
  const p = (v) => String(v).padStart(2, '0');
  const name = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${String(index + 1).padStart(3, '0')}.jpg`;
  const safeFolder = String(folder || 'saved').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || 'saved';
  return `${safeFolder}/${name}`;
}
