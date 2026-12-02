/**
 * Sieve — table building, type inference and column profiling.
 */
import { parseDelimited, detectDelimiter } from './csv.js';
import { compareValues } from '../sql/engine.js';

const NUM_RE = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const CURRENCY_RE = /^([$€£¥₩₹])\s?/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const BOOL_RE = /^(true|false)$/i;
const NULL_TOKENS = new Set(['', 'null', 'NULL', '\\N']);

export function isBlank(value) {
  return value === null || value === undefined || value === '' || (typeof value === 'string' && NULL_TOKENS.has(value));
}

function numericValue(raw) {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(CURRENCY_RE, '');
  if (!NUM_RE.test(s)) return null;
  const n = Number(s.replace(/,/g, ''));
  if (!Number.isFinite(n)) return null;
  return n;
}

function looksBoolean(raw) {
  return BOOL_RE.test(String(raw).trim());
}

function inferType(values) {
  let total = 0;
  let numeric = 0;
  let bool = 0;
  let date = 0;
  const sample = [];
  for (const v of values) {
    if (isBlank(v)) continue;
    total++;
    if (sample.length < 10000) sample.push(String(v).trim());
    if (total > 200000) break;
  }
  if (!total) return { type: 'empty', convert: (v) => (isBlank(v) ? null : v) };
  for (const s of sample) {
    if (s.length > 1 && /^0\d+$/.test(s)) return { type: 'text', convert: (v) => (isBlank(v) ? null : v) };
    if (numericValue(s) !== null) numeric++;
    else if (looksBoolean(s)) bool++;
    else if (ISO_DATE_RE.test(s)) date++;
  }
  const n = sample.length;
  if (numeric === n) {
    return {
      type: 'number',
      convert: (v) => (isBlank(v) ? null : numericValue(v)),
    };
  }
  if (bool === n) {
    return { type: 'boolean', convert: (v) => (isBlank(v) ? null : String(v).trim().toLowerCase() === 'true') };
  }
  if (date === n) {
    return { type: 'date', convert: (v) => (isBlank(v) ? null : String(v).trim()) };
  }
  return { type: 'text', convert: (v) => (isBlank(v) ? null : String(v)) };
}

function dedupeName(base, used) {
  let name = base || 'column';
  let n = 2;
  let candidate = name;
  while (used.has(candidate.toLowerCase())) candidate = `${name}_${n++}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

export function normalizeTableName(raw) {
  let name = String(raw || 'table')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N}_]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  if (!name) name = 'table';
  if (/^\d/.test(name)) name = `t_${name}`;
  return name;
}

/**
 * Build a table from a header row and raw string rows.
 */
export function buildTable({ name, header, rows, delimiter = ',', warnings = [], source = 'file' }) {
  const columns = [];
  const used = new Set();
  header.forEach((h, idx) => {
    const label = String(h ?? '').trim() || `column_${idx + 1}`;
    columns.push({ name: dedupeName(label, used), label });
  });

  const typed = columns.map(() => ({ type: 'empty', convert: (v) => (isBlank(v) ? null : v) }));
  const sampleCount = Math.min(rows.length, 5000);
  columns.forEach((col, idx) => {
    const values = new Array(sampleCount);
    for (let r = 0; r < sampleCount; r++) values[r] = rows[r][idx];
    typed[idx] = inferType(values);
  });
  columns.forEach((col, idx) => { col.type = typed[idx].type; });

  const outRows = new Array(rows.length);
  for (let r = 0; r < rows.length; r++) {
    const raw = rows[r];
    const row = {};
    for (let c = 0; c < columns.length; c++) {
      row[columns[c].name] = typed[c].convert(raw[c]);
    }
    outRows[r] = row;
  }

  return {
    name: normalizeTableName(name),
    title: String(name || 'table'),
    columns: columns.map((c) => ({ name: c.name, type: c.type })),
    rows: outRows,
    meta: { delimiter, warnings, source, rowCount: outRows.length, columnCount: columns.length },
  };
}

export function tableFromCSV(text, filename = 'table.csv', options = {}) {
  const parsed = parseDelimited(text, { maxRows: options.maxRows || Infinity });
  if (!parsed.rows.length) throw new Error('The file is empty.');
  const header = parsed.rows[0];
  const hasHeader = looksLikeHeader(header, parsed.rows[1]);
  const width = header.length;
  let clipped = 0;
  const body = (hasHeader ? parsed.rows.slice(1) : parsed.rows).map((row) => {
    if (row.length === width) return row;
    if (row.length > width) {
      clipped++;
      return row.slice(0, width);
    }
    const padded = row.slice();
    while (padded.length < width) padded.push('');
    return padded;
  });
  const warnings = [...parsed.warnings];
  if (!hasHeader) warnings.push('No header row detected — columns were named column_1…column_n.');
  if (clipped) warnings.push(`${clipped} row${clipped > 1 ? 's had' : ' had'} more fields than the header; the extra values were dropped.`);
  if (parsed.truncated) warnings.push(`Only the first ${parsed.rows.length - 1} rows were loaded.`);
  if (hasHeader && !body.length) warnings.push('Only a header row was found — this file has no data rows.');
  return buildTable({
    name: filename,
    header: hasHeader ? header : header.map((_, i) => `column_${i + 1}`),
    rows: body,
    delimiter: parsed.delimiter,
    warnings,
    source: filename,
  });
}

function looksLikeHeader(first, second) {
  if (!first || !first.length) return false;
  const cells = first.map((c) => String(c ?? '').trim());
  if (!cells.some((c) => c !== '')) return false;
  if (cells.some((c) => c.length > 80)) return false;
  const numericHeader = cells.filter((c) => c !== '' && numericValue(c) !== null).length;
  if (numericHeader > 0) return false;
  return true;
}

export function tableFromJSON(text, filename = 'data.json') {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    // try NDJSON
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    try {
      data = lines.map((l) => JSON.parse(l));
    } catch {
      throw new Error(`Not valid JSON or NDJSON: ${err.message}`);
    }
  }
  if (data && !Array.isArray(data)) {
    const arrayKey = Object.keys(data).find((k) => Array.isArray(data[k]));
    if (arrayKey) data = data[arrayKey];
    else data = [data];
  }
  if (!Array.isArray(data) || !data.length) throw new Error('JSON must contain an array of objects or rows.');

  if (Array.isArray(data[0])) {
    const header = data[0].map((h, i) => String(h || `column_${i + 1}`));
    const rows = data.slice(1).map((r) => header.map((_, i) => r[i]));
    return buildTable({ name: filename, header, rows, source: filename, delimiter: 'json' });
  }

  const keys = [];
  const seen = new Set();
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    for (const k of Object.keys(item)) {
      if (!seen.has(k)) { seen.add(k); keys.push(k); }
    }
  }
  if (!keys.length) throw new Error('No object keys found in the JSON rows.');
  const rows = data.map((item) =>
    keys.map((k) => {
      const v = item ? item[k] : null;
      if (v === null || v === undefined) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return v;
    })
  );
  return buildTable({ name: filename, header: keys, rows, source: filename, delimiter: 'json' });
}

export function profileTable(table, limit = 50000) {
  const rows = table.rows.slice(0, limit);
  const profile = { rowCount: table.rows.length, sampled: rows.length, columns: [] };
  for (const col of table.columns) {
    const values = rows.map((r) => r[col.name]).filter((v) => v !== null && v !== undefined);
    const counts = new Map();
    for (const v of values) {
      const key = typeof v + ':' + String(v);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([key, count]) => ({ value: key.slice(key.indexOf(':') + 1), count }));
    let min = null;
    let max = null;
    let sum = 0;
    let numericCount = 0;
    for (const v of values) {
      const c = compareValues(v, min);
      if (min === null || (c !== null && c < 0)) min = v;
      const c2 = compareValues(v, max);
      if (max === null || (c2 !== null && c2 > 0)) max = v;
      if (typeof v === 'number') { sum += v; numericCount++; }
    }
    profile.columns.push({
      name: col.name,
      type: col.type,
      nulls: rows.length - values.length,
      distinct: counts.size,
      min,
      max,
      mean: numericCount ? sum / numericCount : null,
      top,
    });
  }
  return profile;
}

export { detectDelimiter, inferType };
