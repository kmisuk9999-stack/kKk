/**
 * Cull — logic suite, run in the browser: /test/cull.html
 * Results land on window.__TEST_RESULTS__; the ZIP bytes on window.__ZIP_B64__
 * so the headless runner can check them with the real `unzip`.
 */
import {
  formatBytes, hashFromGray, hamming, hammingHex, mad, clusterItems, pickBest, orderClusters,
  deleteRuns, dayKey, stamp, clock, toCSV, makeZip, crc32, archiveName,
  isScroll, clusterSavings, decisionCount, totalBytes,
} from '../apps/cull/core.js';

const results = [];
let groupName = '';

function group(name) { groupName = name; }
function test(name, fn) {
  try { fn(); results.push({ group: groupName, name, ok: true }); }
  catch (err) { results.push({ group: groupName, name, ok: false, error: err?.message || String(err) }); }
}
function ok(value, message = 'expected truthy') { if (!value) throw new Error(message); }
function eq(actual, expected, label = '') {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label || 'value'}: expected ${b}, got ${a}`);
}

/* ── hash ─────────────────────────────────────────────────────── */
group('hash');
const flat = Array.from({ length: 72 }, () => 128);
const grad = Array.from({ length: 72 }, (_, i) => (8 - (i % 9)) * 28);
const hA = hashFromGray(flat), hB = hashFromGray(grad);
test('16 hex chars', () => ok(/^[0-9a-f]{16}$/.test(hA), hA));
test('flat image hashes to zero', () => eq(hA, '0000000000000000'));
test('gradient differs from flat', () => ok(hamming(hA, hB) > 8, String(hamming(hA, hB))));
test('hamming of identical hashes is 0', () => eq(hamming(hA, hA), 0));
test('hamming is symmetric', () => eq(hamming(hA, hB), hamming(hB, hA)));
test('hamming max is 64', () => eq(hamming('0000000000000000', 'ffffffffffffffff'), 64));

/* ── clustering ───────────────────────────────────────────────── */
group('clustering');
const T = new Date(2026, 11, 3, 14, 2).getTime();
const mk = (id, ts, hash, bytes = 100000, w = 1170, h = 2532) => ({ id, ts, hash, bytes, w, h });

const items = [
  mk('a', T, '1f2e3d4c5b6a7980', 300000),
  mk('b', T + 60000, '1f2e3d4c5b6a7981', 280000),          // 1 bit apart → same picture
  mk('c', T + 86400000 * 20, '1f2e3d4c5b6a7980', 250000),  // identical, three weeks later
  mk('d', T + 120000, '9a8b7c6d5e4f3000', 400000),         // its own screen
  mk('e', T + 180000, '9a8b7c6d5e4f303f', 380000),         // 6 bits from d, same sitting
  mk('f', T + 10000000, 'f0f0f0f0f0f0f0f0', 120000),       // looks nothing like the rest
];
const clusters = clusterItems(items);
test('six items become three decisions', () => eq(clusters.length, 3, clusters.map(( c) => c.items.length).join(',')));
const trio = clusters.find((c) => c.items.length === 3);
test('duplicate trio found across three weeks', () => ok(!!trio));
test('trio is a dup cluster', () => eq(trio.kind, 'dup'));
test('best of trio is the biggest file', () => eq(trio.best.id, 'a', trio.best.id));
test('trio savings skip the kept file', () => eq(clusterSavings(trio), 530000));
const pair = clusters.find((c) => c.items.length === 2);
test('near-identical within minutes is a series', () => eq(pair.kind, 'series'));
test('decision count = cluster count', () => eq(decisionCount(clusters), 3));
test('bytes add up', () => eq(totalBytes(items), 300000 + 280000 + 250000 + 400000 + 380000 + 120000));
test('similar but a day apart stays separate', () =>
  eq(clusterItems([mk('x', T, '1f2e3d4c5b6a7980'), mk('y', T + 86400000, '1f2e3d4c5b6a79bf')]).length, 2));
test('cluster first, biggest first, newest single last', () => {
  const ordered = orderClusters(clusters, 'clusters');
  eq(ordered[0].items.length, 3);
  eq(ordered[ordered.length - 1].items[0].id, 'f');
});
test('newest order puts the latest on top', () => eq(orderClusters(clusters, 'newest')[0].items[0].id, 'c'));
test('pickBest breaks ties on recency', () => eq(pickBest([mk('p', T, '0', 10), mk('q', T + 5, '0', 10)]).id, 'q'));
/* same layout, different words: a quote screenshot with another quote */
const sigOf = (v) => new Array(768).fill(v);
const quoteA = { ...mk('qa', T, '1f2e3d4c5b6a7980', 200000), fine: '1f2e3d4c5b6a79801f2e3d4c5b6a7980', sig: sigOf(60) };
const quoteB = { ...mk('qb', T + 60000, '1f2e3d4c5b6a79bf', 200000), fine: '1f2e3d4c5b6a79b71f2e3d4c5b6a7980', sig: sigOf(63) };
test('a different quote on the same layout stays on its own', () =>
  eq(clusterItems([quoteA, quoteB]).length, 2));
test('the same picture saved twice still groups', () => {
  const again = { ...mk('qc', T + 86400000, '1f2e3d4c5b6a7980', 190000), fine: '1f2e3d4c5b6a79801f2e3d4c5b6a7980', sig: sigOf(60) };
  const clusters2 = clusterItems([quoteA, again]);
  eq(clusters2.length, 1);
  eq(clusters2[0].kind, 'dup');
});
test('one message added to a chat stays one session', () => {
  const a = { ...mk('ca', T, '1f2e3d4c5b6a7980', 200000), fine: '1f2e3d4c5b6a79801f2e3d4c5b6a7980', sig: sigOf(60) };
  const b = { ...mk('cb', T + 90000, '1f2e3d4c5b6a7983', 200000), fine: '1f2e3d4c5b6a79831f2e3d4c5b6a7980', sig: sigOf(60.4) };
  eq(clusterItems([a, b])[0].items.length, 2);
});
test('mad averages the colour signature', () => eq(mad([0, 10, 20], [0, 12, 16]), 2));
test('hammingHex counts bits across a long hash', () => eq(hammingHex('00000000', '0000000f'), 4));
test('tall capture is flagged as scroll', () => ok(isScroll({ w: 1170, h: 9000 })));
test('normal capture is not a scroll', () => ok(!isScroll({ w: 1170, h: 2532 })));

/* ── delete sheet ─────────────────────────────────────────────── */
group('delete sheet');
const dels = [
  mk('d1', T, '0', 1000), mk('d2', T + 60000, '0', 1000), mk('d3', T + 120000, '0', 1000),
  mk('d4', T + 60000, '0', 1000), mk('d5', T + 3600000, '0', 1000),
];
const runs = deleteRuns(dels);
test('two runs: minutes apart, then an hour later', () => eq(runs.length, 2));
test('newest run first', () => eq(runs[0].from, T + 3600000));
test('first run holds four shots', () => eq(runs[1].count, 4));
test('run bytes', () => eq(runs[1].bytes, 4000));
test('a run starts before it ends', () => ok(runs.every((r) => r.from <= r.to), JSON.stringify(runs)));
test('all shots covered', () => eq(runs.reduce((s, r) => s + r.count, 0), 5));

/* ── formatting ───────────────────────────────────────────────── */
group('format');
test('zero bytes', () => eq(formatBytes(0), '0 B'));
test('kilobytes', () => eq(formatBytes(1500), '1.5 KB'));
test('megabytes', () => eq(formatBytes(2400000), '2.4 MB'));
test('gigabytes', () => eq(formatBytes(2400000000), '2.40 GB'));
test('dayKey', () => eq(dayKey(new Date(2026, 11, 3, 14, 2).getTime()), '2026-12-03'));
test('clock', () => eq(clock(new Date(2026, 11, 3, 14, 2).getTime()), '14:02'));
test('stamp ko', () => eq(stamp(new Date(2026, 11, 3, 14, 2).getTime(), 'ko'), '12월 3일 14:02'));
test('stamp en', () => eq(stamp(new Date(2026, 11, 3, 14, 2).getTime(), 'en'), 'Dec 3, 14:02'));

/* ── csv ──────────────────────────────────────────────────────── */
group('csv');
test('quotes escaped', () => eq(toCSV([['a,b', 'c"d', 'e']]), '"a,b","c""d",e\r\n'));

/* ── zip ──────────────────────────────────────────────────────── */
group('zip');
test('crc32 check value', () => eq(crc32(new TextEncoder().encode('123456789')), 0xCBF43926));
const zip = makeZip([
  { name: '쇼핑/20261203-140211-001.jpg', data: new TextEncoder().encode('first file'), date: new Date(2026, 11, 3, 14, 2) },
  { name: 'saved/20261204-090000-001.jpg', data: new TextEncoder().encode('second file — bigger'), date: new Date(2026, 11, 4, 9, 0) },
]);
test('starts with a local file header', () => ok(zip[0] === 0x50 && zip[1] === 0x4b && zip[2] === 0x03 && zip[3] === 0x04));
test('ends with an end-of-central-directory record', () => ok(zip[zip.length - 22] === 0x50 && zip[zip.length - 21] === 0x4b && zip[zip.length - 20] === 0x05 && zip[zip.length - 19] === 0x06));
let bin = '';
for (const b of zip) bin += String.fromCharCode(b);
window.__ZIP_B64__ = btoa(bin);
test('archive keeps the folder', () => eq(archiveName('쇼핑', { ts: new Date(2026, 11, 3, 14, 2, 11).getTime() }, 0), '쇼핑/20261203-140211-001.jpg'));
test('unsafe folder characters cleaned', () => eq(archiveName('a/b:c', { ts: new Date(2026, 11, 3, 14, 2, 11).getTime() }, 4), 'a_b_c/20261203-140211-005.jpg'));

/* ── scale ────────────────────────────────────────────────────── */
group('scale');
test('3,000 shots cluster in under two seconds', () => {
  const many = Array.from({ length: 3000 }, (_, i) => mk(`s${i}`, T + i * 5000, (i % 97).toString(16).padStart(16, '0'), 90000 + i));
  const t0 = performance.now();
  const big = clusterItems(many);
  const ms = performance.now() - t0;
  ok(ms < 2000, `${Math.round(ms)}ms`);
  eq(big.reduce((s, c) => s + c.items.length, 0), 3000);
  window.__CLUSTER_MS__ = Math.round(ms);
});

/* ── render ───────────────────────────────────────────────────── */
window.__TEST_RESULTS__ = results;
const failed = results.filter((r) => !r.ok);
document.getElementById('summary').textContent =
  `${results.length - failed.length} passed · ${failed.length} failed` + (window.__CLUSTER_MS__ ? ` · clustering 3,000 in ${window.__CLUSTER_MS__}ms` : '');
document.getElementById('summary').className = failed.length ? 'fail' : 'pass';
const box = document.getElementById('results');
let last = null;
for (const r of results) {
  if (r.group !== last) {
    const h = document.createElement('h2');
    h.textContent = r.group;
    box.appendChild(h);
    last = r.group;
  }
  const row = document.createElement('div');
  row.className = 'case';
  row.innerHTML = `<span class="${r.ok ? 'ok' : 'bad'}">${r.ok ? 'PASS' : 'FAIL'}</span><span>${r.name}</span>`;
  if (!r.ok) { const pre = document.createElement('pre'); pre.textContent = r.error; row.appendChild(pre); }
  box.appendChild(row);
}
document.getElementById('done').textContent = failed.length ? 'FAILURES — see above' : 'all green';
