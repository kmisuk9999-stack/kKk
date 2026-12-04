/* ==========================================================================
   Waypost — UTM building and CSV handling
   ========================================================================== */

export const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content', 'id'];

export const PRESETS = [
  { id: 'instagram-bio', label: 'Instagram bio link', source: 'instagram', medium: 'social', content: 'bio' },
  { id: 'instagram-story', label: 'Instagram story sticker', source: 'instagram', medium: 'social', content: 'story' },
  { id: 'tiktok-bio', label: 'TikTok bio link', source: 'tiktok', medium: 'social', content: 'bio' },
  { id: 'youtube-description', label: 'YouTube description', source: 'youtube', medium: 'video', content: 'description' },
  { id: 'youtube-shorts', label: 'YouTube Shorts', source: 'youtube', medium: 'shorts', content: 'shorts' },
  { id: 'x-post', label: 'X / Twitter post', source: 'x', medium: 'social', content: 'post' },
  { id: 'newsletter', label: 'Email newsletter', source: 'newsletter', medium: 'email', content: 'header' },
  { id: 'qr-print', label: 'Printed QR code', source: 'print', medium: 'qr', content: 'poster' },
  { id: 'paid-social', label: 'Paid social ad', source: 'meta', medium: 'paid-social', content: 'feed' },
  { id: 'podcast', label: 'Podcast ad read', source: 'podcast', medium: 'audio', content: 'midroll' },
];

export function normalizeValue(value, { lower = true, dashes = true } = {}) {
  let out = String(value || '').trim().replace(/[–—]/g, '-');
  if (dashes) out = out.replace(/\s+/g, '-');
  if (lower) out = out.toLowerCase();
  return out.replace(/-{2,}/g, '-');
}

/**
 * @param {{base:string, fields:Record<string,string>, custom:{key:string,value:string}[],
 *          lower:boolean, dashes:boolean, replaceExisting:boolean}} input
 */
export function buildUrl(input) {
  const warnings = [];
  const notes = [];
  let raw = String(input.base || '').trim();
  if (!raw) return { url: '', error: 'Add the destination URL first.', warnings, notes };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;

  let url;
  try {
    url = new URL(raw);
  } catch (_) {
    return { url: '', error: 'That destination is not a valid URL.', warnings, notes };
  }
  if (!/^https?:$/.test(url.protocol)) {
    return { url: '', error: 'Only http and https destinations are supported.', warnings, notes };
  }

  const existing = [...new Set([...url.searchParams.keys()].filter((key) => /^utm_/i.test(key)))];
  if (existing.length) {
    if (input.replaceExisting) {
      ['source', 'medium', 'campaign', 'term', 'content', 'id'].forEach((key) => url.searchParams.delete(`utm_${key}`));
      notes.push(`Replaced ${existing.length} utm_* parameter${existing.length === 1 ? '' : 's'} already in the URL.`);
    } else {
      warnings.push('The destination already has utm_* parameters. Both sets will be sent and analytics may double count.');
    }
  }

  for (const key of UTM_KEYS) {
    const value = normalizeValue(input.fields[key], input);
    if (!value) continue;
    url.searchParams.set(`utm_${key}`, value);
  }

  const seen = new Set();
  (input.custom || []).forEach(({ key, value }) => {
    const cleanKey = String(key || '').trim().replace(/^\?/, '');
    const cleanValue = String(value || '').trim();
    if (!cleanKey && !cleanValue) return;
    if (!cleanKey) { warnings.push('A custom parameter has a value but no name, so it was skipped.'); return; }
    if (!/^[a-z0-9_.~-]+$/i.test(cleanKey)) { warnings.push(`“${cleanKey}” is not a valid parameter name and was skipped.`); return; }
    if (!cleanValue) return;
    if (seen.has(cleanKey)) { warnings.push(`“${cleanKey}” appears twice; the last value wins.`); }
    seen.add(cleanKey);
    url.searchParams.set(cleanKey, cleanValue);
  });

  const fields = input.fields || {};
  if (!String(fields.source || '').trim()) warnings.push('utm_source is empty. Without it, most reports group the traffic as “direct / none”.');
  if (!String(fields.medium || '').trim()) warnings.push('utm_medium is empty, so the channel type will be unknown.');
  if (!String(fields.campaign || '').trim()) warnings.push('utm_campaign is empty, which makes campaigns hard to compare later.');

  const output = url.toString().replace(/\+/g, '%20');
  if (output.length > 2000) warnings.push(`The link is ${output.length} characters. Some apps and redirects truncate above 2,000.`);
  return { url: output, error: null, warnings, notes };
}

/* -------------------------------------------------------------------- CSV */

export const CSV_COLUMNS = ['label', 'source', 'medium', 'campaign', 'content', 'term', 'id', 'url'];

function csvCell(value) {
  const text = String(value == null ? '' : value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows) {
  const lines = [CSV_COLUMNS.join(',')];
  rows.forEach((row) => {
    lines.push(CSV_COLUMNS.map((column) => csvCell(row[column])).join(','));
  });
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** RFC 4180-ish parser: quoted fields, doubled quotes, CRLF or LF. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ''));
}
