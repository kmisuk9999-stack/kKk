/**
 * Sieve — delimiter-separated values parser (CSV / TSV / semicolon / pipe).
 * Handles quoted fields, escaped quotes, embedded newlines, CRLF and BOM.
 */

export function detectDelimiter(text) {
  const sample = text.slice(0, 64 * 1024).replace(/^\uFEFF/, '');
  const candidates = [',', '\t', ';', '|'];
  const lines = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < sample.length && lines.length < 8; i++) {
    const c = sample[i];
    if (c === '"') {
      if (inQuotes && sample[i + 1] === '"') { current += '""'; i++; continue; }
      inQuotes = !inQuotes;
      current += c;
      continue;
    }
    if (!inQuotes && (c === '\n' || c === '\r')) {
      if (c === '\r' && sample[i + 1] === '\n') i++;
      lines.push(current);
      current = '';
      continue;
    }
    current += c;
  }
  if (current) lines.push(current);
  if (!lines.length) return ',';

  let best = ',';
  let bestScore = -1;
  for (const delim of candidates) {
    const counts = lines
      .filter((l) => l.trim() !== '')
      .map((line) => countOutsideQuotes(line, delim));
    if (!counts.length) continue;
    const nonZero = counts.filter((c) => c > 0);
    if (!nonZero.length) continue;
    const consistency = nonZero.length / counts.length;
    const avg = nonZero.reduce((a, b) => a + b, 0) / nonZero.length;
    const score = consistency * 10 + Math.min(avg, 20);
    if (score > bestScore) { bestScore = score; best = delim; }
  }
  return best;
}

function countOutsideQuotes(line, delim) {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQuotes && line[i + 1] === '"') { i++; continue; }
      inQuotes = !inQuotes;
    } else if (!inQuotes && c === delim) count++;
  }
  return count;
}

/**
 * @param {string} text
 * @param {{delimiter?: string, quote?: string, maxRows?: number}} [options]
 * @returns {{rows: string[][], delimiter: string, warnings: string[], truncated: boolean}}
 */
export function parseDelimited(text, options = {}) {
  const delimiter = options.delimiter || detectDelimiter(text);
  const quote = options.quote || '"';
  const maxRows = options.maxRows || Infinity;
  const warnings = [];
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  let truncated = false;
  const n = text.length;

  if (text.charCodeAt(0) === 0xfeff) i = 1;

  const pushField = () => { row.push(field); field = ''; };
  const pushRow = () => {
    pushField();
    // ignore trailing empty row produced by a final newline
    if (row.length === 1 && row[0] === '' && rows.length) { row = []; return; }
    rows.push(row);
    row = [];
  };

  while (i < n) {
    const c = text[i];

    if (inQuotes) {
      if (c === quote) {
        if (text[i + 1] === quote) { field += quote; i += 2; continue; }
        inQuotes = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }

    if (c === quote && field === '') {
      inQuotes = true;
      i++;
      continue;
    }
    if (c === delimiter) { pushField(); i++; continue; }
    if (c === '\r') { if (text[i + 1] === '\n') i++; pushRow(); if (rows.length >= maxRows) { truncated = true; break; } i++; continue; }
    if (c === '\n') { pushRow(); if (rows.length >= maxRows) { truncated = true; break; } i++; continue; }

    field += c;
    i++;
  }

  if (!truncated && (field !== '' || row.length)) pushRow();
  if (inQuotes) warnings.push('A quoted field was never closed — the rest of the file was read as one field.');

  // ragged rows: report and expose the widest row
  let width = 0;
  let ragged = 0;
  for (const r of rows) {
    width = Math.max(width, r.length);
    if (r.length !== rows[0].length) ragged++;
  }
  if (ragged) warnings.push(`${ragged} row${ragged > 1 ? 's have' : ' has'} a different number of fields than the first row.`);

  return { rows, width, delimiter, warnings, truncated };
}
