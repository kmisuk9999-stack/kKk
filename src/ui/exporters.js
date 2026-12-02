/**
 * Exporters. Everything is produced in the browser from the result set —
 * no server, no upload, no round trip.
 */
import { cellText } from './format.js';

function csvEscape(value, delimiter) {
  const s = value === null || value === undefined ? '' : String(value);
  if (s === '') return '';
  if (s.includes('"') || s.includes('\n') || s.includes('\r') || s.includes(delimiter)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toDelimited(columns, rows, delimiter = ',') {
  const header = columns.map((c) => csvEscape(c.name, delimiter)).join(delimiter);
  const lines = rows.map((row) => row.map((v) => csvEscape(cellText(v), delimiter)).join(delimiter));
  return [header, ...lines].join('\n');
}

export function toCSV(columns, rows) {
  return toDelimited(columns, rows, ',');
}

export function toTSV(columns, rows) {
  return toDelimited(columns, rows, '\t');
}

export function toJSON(columns, rows) {
  const objects = rows.map((row) => {
    const obj = {};
    columns.forEach((col, i) => {
      let key = col.name;
      let n = 2;
      while (Object.prototype.hasOwnProperty.call(obj, key)) key = `${col.name}_${n++}`;
      obj[key] = row[i] === undefined ? null : row[i];
    });
    return obj;
  });
  return JSON.stringify(objects, null, 2);
}

export function toMarkdown(columns, rows, maxRows = 500) {
  const esc = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, '<br>');
  const header = `| ${columns.map((c) => esc(c.name)).join(' | ')} |`;
  const align = `| ${columns.map((c) => (c.type === 'number' ? '---:' : ':---')).join(' | ')} |`;
  const body = rows.slice(0, maxRows).map((row) => `| ${row.map((v) => esc(cellText(v))).join(' | ')} |`);
  const out = [header, align, ...body];
  if (rows.length > maxRows) out.push(`| _…${rows.length - maxRows} more rows_ |${' |'.repeat(columns.length - 1)}`);
  return out.join('\n');
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return `'${String(value).replace(/'/g, "''")}'`;
}

export function toSQLInsert(columns, rows, tableName = 'result') {
  if (!rows.length) return '-- no rows';
  const cols = columns.map((c) => `"${c.name.replace(/"/g, '""')}"`).join(', ');
  const name = String(tableName || 'result').replace(/[^\p{L}\p{N}_]/gu, '_');
  return rows
    .map((row) => `INSERT INTO ${name} (${cols}) VALUES (${row.map(sqlLiteral).join(', ')});`)
    .join('\n');
}

export function columnNamesForCopy(columns) {
  return columns.map((c) => c.name).join('\t');
}

export const FORMATS = [
  { id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv' },
  { id: 'tsv', label: 'TSV (for Sheets/Excel)', ext: 'tsv', mime: 'text/tab-separated-values' },
  { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json' },
  { id: 'markdown', label: 'Markdown table', ext: 'md', mime: 'text/markdown' },
  { id: 'sql', label: 'SQL INSERT statements', ext: 'sql', mime: 'application/sql' },
];

export function serialize(format, columns, rows, options = {}) {
  switch (format) {
    case 'csv': return toCSV(columns, rows);
    case 'tsv': return toTSV(columns, rows);
    case 'json': return toJSON(columns, rows);
    case 'markdown': return toMarkdown(columns, rows, options.maxRows ?? 500);
    case 'sql': return toSQLInsert(columns, rows, options.tableName);
    default: throw new Error(`Unknown export format "${format}"`);
  }
}

export function safeFilename(base) {
  return String(base || 'sieve')
    .replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N}_.-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'sieve';
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadText(filename, text, mime = 'text/plain') {
  downloadBlob(filename, new Blob([text], { type: `${mime};charset=utf-8` }));
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}
