/* Redline — reading documents and writing them back, entirely in the tab.
 *
 * Two directions:
 *   read  — .hwpx, .docx, .txt/.md → a flat list of blocks (paragraphs and table cells)
 *   write — .docx (stored zip, no library), .txt, CSV
 *
 * Nothing here touches the network. DecompressionStream does the inflate, so the
 * page needs no bundled zip library.
 */

const MAX_FILE = 40 * 1024 * 1024;

/* ---------------------------------------------------------------- bytes */

export function u8(buf) {
  return buf instanceof Uint8Array ? buf : new Uint8Array(buf);
}

export function crc32(bytes) {
  let c, crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = (crc ^ bytes[i]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('no-inflate');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const out = await new Response(stream).arrayBuffer();
  return new Uint8Array(out);
}

/* ---------------------------------------------------------------- zip read */

export async function readZip(buf) {
  const b = u8(buf);
  if (b.length > MAX_FILE) throw new Error('too-big');
  // End of central directory: last 22 bytes plus up to 64 KiB of comment.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65558); i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not-a-zip');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  const dec = new TextDecoder('utf-8');
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    files.set(name, { method, csize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  const names = [...files.keys()];
  return {
    names,
    has: (name) => files.has(name),
    find: (re) => names.filter((n) => re.test(n)),
    async bytes(name) {
      const f = files.get(name);
      if (!f) return null;
      const lp = f.local;
      if (dv.getUint32(lp, true) !== 0x04034b50) throw new Error('bad-zip');
      const nameLen = dv.getUint16(lp + 26, true);
      const extraLen = dv.getUint16(lp + 28, true);
      const start = lp + 30 + nameLen + extraLen;
      const raw = b.subarray(start, start + f.csize);
      if (f.method === 0) return raw;
      if (f.method === 8) return inflateRaw(raw);
      throw new Error('zip-method');
    },
    async text(name) {
      const bytes = await this.bytes(name);
      return bytes ? dec.decode(bytes) : null;
    },
  };
}

/* ---------------------------------------------------------------- zip write */

export function writeZip(entries) {
  // entries: [{ name, data: Uint8Array }] — stored (method 0), which every
  // reader accepts and which keeps the writer free of a compressor.
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() / 2) & 31);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const data = e.data;
    const crc = crc32(data);
    const head = new Uint8Array(30 + nameBytes.length);
    const hv = new DataView(head.buffer);
    hv.setUint32(0, 0x04034b50, true);
    hv.setUint16(4, 20, true);
    hv.setUint16(6, 0x0800, true); // utf-8 names
    hv.setUint16(8, 0, true); // stored
    hv.setUint16(10, dosTime, true);
    hv.setUint16(12, dosDate, true);
    hv.setUint32(14, crc, true);
    hv.setUint32(18, data.length, true);
    hv.setUint32(22, data.length, true);
    hv.setUint16(26, nameBytes.length, true);
    hv.setUint16(28, 0, true);
    head.set(nameBytes, 30);
    chunks.push(head, data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(38, 0x20, true); // folder bit off + normal attributes
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    central.push(cd);

    offset += head.length + data.length;
  }

  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + cdSize + end.length;
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  for (const c of central) { out.set(c, at); at += c.length; }
  out.set(end, at);
  return out;
}

/* ---------------------------------------------------------------- text */

export function norm(s) {
  return String(s == null ? '' : s)
    .replace(/\u00a0|\u2007|\u202f/g, ' ')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function block(kind, label, text) {
  return { kind, label, text: norm(text) };
}

/* ---------------------------------------------------------------- hwpx */

const HP = 'http://www.hancom.co.kr/hwpml/2011/paragraph';

function el(node, name) {
  return node && node.nodeType === 1 && node.localName === name && (!node.namespaceURI || node.namespaceURI === HP);
}

function kids(node, name) {
  const out = [];
  for (const c of node.children || []) if (el(c, name)) out.push(c);
  return out;
}

function paraText(p) {
  let s = '';
  const walk = (node) => {
    for (const c of node.children || []) {
      if (el(c, 'tbl')) continue;
      if (el(c, 't')) s += c.textContent;
      else if (el(c, 'tab')) s += ' ';
      else if (el(c, 'lineBreak')) s += ' ';
      else if (el(c, 'nbSpace') || el(c, 'fwSpace')) s += ' ';
      else walk(c);
    }
  };
  walk(p);
  return s;
}

function cellParagraphs(tc) {
  // A cell keeps its paragraphs inside hp:subList, sometimes two levels down.
  const out = [];
  const walk = (n) => {
    for (const c of n.children || []) {
      if (el(c, 'tbl')) continue;
      if (el(c, 'p')) { out.push(c); continue; }
      walk(c);
    }
  };
  walk(tc);
  return out;
}

function hwpxTable(tbl, label, out) {
  const rows = kids(tbl, 'tr');
  rows.forEach((tr, r) => {
    kids(tr, 'tc').forEach((tc, c) => {
      const parts = [];
      for (const cp of cellParagraphs(tc)) {
        const t = paraText(cp);
        if (norm(t)) parts.push(norm(t));
      }
      const text = parts.join(' ');
      if (text) out.push(block('cell', `${label} ${r + 1}행 ${c + 1}열`, text));
      kids(tc, 'tbl').forEach((nested, i) => hwpxTable(nested, `${label} ${r + 1}행 ${c + 1}열(${i + 1})`, out));
    });
  });
}

export async function parseHwpx(buf, name) {
  const zip = await readZip(buf);
  const sections = zip.find(/^Contents\/section\d+\.xml$/i).sort();
  if (!sections.length) throw new Error('hwpx-empty');
  const out = [];
  let tableNo = 0;
  for (const s of sections) {
    const xml = await zip.text(s);
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('hwpx-xml');
    const root = doc.documentElement;
    for (const node of root.children) {
      if (el(node, 'p')) {
        const text = paraText(node);
        const tables = [];
        const collect = (n) => {
          for (const c of n.children || []) {
            if (el(c, 'tbl')) tables.push(c);
            else collect(c);
          }
        };
        collect(node);
        if (norm(text)) out.push(block('p', '', text));
        for (const t of tables) hwpxTable(t, `표 ${++tableNo}`, out);
      } else if (el(node, 'tbl')) {
        hwpxTable(node, `표 ${++tableNo}`, out);
      }
    }
  }
  return finishDoc(out, name, 'hwpx');
}

/* ---------------------------------------------------------------- docx */

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function wEls(node, name) {
  const out = [];
  for (const c of node.children || []) {
    if (c.nodeType === 1 && c.localName === name) out.push(c);
  }
  return out;
}

function docxParaText(p) {
  let s = '';
  const walk = (node) => {
    for (const c of node.children || []) {
      const ln = c.localName;
      if (c.namespaceURI && c.namespaceURI !== W) { walk(c); continue; }
      if (ln === 't') s += c.textContent;
      else if (ln === 'tab') s += ' ';
      else if (ln === 'br' || ln === 'cr') s += ' ';
      else if (ln === 'noBreakHyphen') s += '-';
      else if (ln === 'delText') continue; // tracked deletion: not in this version
      else if (ln === 'pPr' || ln === 'rPr' || ln === 'instrText') continue;
      else walk(c);
    }
  };
  walk(p);
  return s;
}

function docxTable(tbl, label, out) {
  const rows = wEls(tbl, 'tr');
  rows.forEach((tr, r) => {
    const cells = wEls(tr, 'tc');
    cells.forEach((tc, c) => {
      const parts = [];
      for (const cp of wEls(tc, 'p')) {
        const t = docxParaText(cp);
        if (norm(t)) parts.push(norm(t));
      }
      const text = parts.join(' ');
      if (text) out.push(block('cell', `${label} ${r + 1}행 ${c + 1}열`, text));
      for (const nt of wEls(tc, 'tbl')) docxTable(nt, `${label} ${r + 1}행 ${c + 1}열`, out);
    });
  });
}

function docxBlocks(container, out, state) {
  for (const node of container.children || []) {
    if (node.nodeType !== 1) continue;
    const ln = node.localName;
    if (ln === 'p') {
      const text = docxParaText(node);
      if (norm(text)) out.push(block('p', '', text));
    } else if (ln === 'tbl') {
      docxTable(node, `표 ${++state.tableNo}`, out);
    } else if (ln === 'sdt') {
      const content = wEls(node, 'sdtContent')[0];
      if (content) docxBlocks(content, out, state);
    }
  }
}

export async function parseDocx(buf, name) {
  const zip = await readZip(buf);
  const xml = await zip.text('word/document.xml');
  if (!xml) throw new Error('docx-empty');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('docx-xml');
  const body = doc.getElementsByTagNameNS(W, 'body')[0] || doc.documentElement;
  const out = [];
  docxBlocks(body, out, { tableNo: 0 });
  return finishDoc(out, name, 'docx');
}

/* ---------------------------------------------------------------- text */

export function parseText(text, name) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const line of lines) {
    const t = norm(line);
    if (!t) continue;
    out.push(block('p', '', t.replace(/^#+\s*/, '')));
  }
  return finishDoc(out, name, 'txt');
}

/* ---------------------------------------------------------------- shared */

function finishDoc(blocks, name, format) {
  // Number the blocks so the UI can say "문단 42" without counting table cells.
  let n = 0;
  for (const b of blocks) {
    if (b.kind === 'p') n++;
    b.n = b.kind === 'p' ? n : null;
  }
  return {
    name: name || 'document',
    format,
    blocks,
    chars: blocks.reduce((s, b) => s + b.text.length, 0),
    words: blocks.reduce((s, b) => s + b.text.split(' ').length, 0),
    paragraphs: n,
    tables: new Set(blocks.filter((b) => b.kind === 'cell').map((b) => b.label.split(' ').slice(0, 2).join(' '))).size,
  };
}

const TEXT_EXT = /\.(txt|md|markdown|csv|text)$/i;

export async function parseFile(file) {
  const name = file.name || 'document';
  const ext = (name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.length > MAX_FILE) throw new Error('too-big');
  if (ext === '.hwpx') return parseHwpx(buf, name);
  if (ext === '.docx') return parseDocx(buf, name);
  if (ext === '.hwp') throw new Error('hwp');
  if (ext === '.doc') throw new Error('doc');
  if (ext === '.pdf') throw new Error('pdf');
  if (TEXT_EXT.test(name) || isPlainText(buf)) {
    return parseText(new TextDecoder('utf-8', { fatal: false }).decode(buf), name);
  }
  if (buf[0] === 0x50 && buf[1] === 0x4b) throw new Error('unknown-zip');
  throw new Error('unknown-type');
}

function isPlainText(buf) {
  const n = Math.min(buf.length, 2000);
  if (!n) return false;
  let bad = 0;
  for (let i = 0; i < n; i++) {
    const c = buf[i];
    if (c === 0) return false;
    if (c < 9 || (c > 13 && c < 32)) bad++;
  }
  return bad / n < 0.02;
}

export function detectFormat(name) {
  const ext = (String(name).match(/\.[^.]+$/) || [''])[0].toLowerCase();
  return ext.replace('.', '') || 'text';
}

/* ---------------------------------------------------------------- docx out */

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function run(text, opts) {
  const rPr = [];
  if (opts && opts.mark === 'strike') rPr.push('<w:strike/>');
  if (opts && (opts.mark === 'strike' || opts.underline)) rPr.push('<w:u w:val="single"/>');
  if (opts && opts.bold) rPr.push('<w:b/>');
  const props = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
  return `<w:r>${props}<w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>`;
}

function para(content, opts) {
  const pPr = opts && opts.center ? '<w:pPr><w:jc w:val="center"/></w:pPr>' : '';
  return `<w:p>${pPr}${content}</w:p>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Malgun Gothic" w:eastAsia="Malgun Gothic" w:hAnsi="Malgun Gothic"/><w:sz w:val="21"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
</w:styles>`;

const enc = new TextEncoder();

export function docxFromBody(bodyXml, name) {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1418" w:bottom="1134" w:left="1418" w:header="851" w:footer="992" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return writeZip([
    { name: '[Content_Types].xml', data: enc.encode(CONTENT_TYPES) },
    { name: '_rels/.rels', data: enc.encode(RELS) },
    { name: 'word/_rels/document.xml.rels', data: enc.encode(DOC_RELS) },
    { name: 'word/styles.xml', data: enc.encode(STYLES) },
    { name: 'word/document.xml', data: enc.encode(documentXml) },
  ]);
}

/** A plain document: one paragraph per block. */
export function docxFromText(blocks, title) {
  const body = [];
  if (title) body.push(para(run(title, { bold: true }), { center: true }));
  for (const b of blocks) {
    body.push(para(b.text ? run(b.text) : ''));
  }
  return docxFromBody(body.join(''), 'document');
}

/**
 * The comparison table: two columns, old on the left, new on the right,
 * changed runs underlined, removed runs struck through.
 */
export function docxFromTable(rows, opts) {
  const o = Object.assign({ title: '신·구조문대비표', oldHead: '현 행', newHead: '개 정 안', mark: 'strike' }, opts || {});
  const border = 'w:val="single" w:sz="4" w:space="0" w:color="999999"';
  const table = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>
<w:top ${border}/><w:left ${border}/><w:bottom ${border}/><w:right ${border}/>
<w:insideH ${border}/><w:insideV ${border}/></w:tblBorders></w:tblPr>
<w:tblGrid><w:gridCol w:w="4535"/><w:gridCol w:w="4535"/></w:tblGrid>`;
  const cell = (runs) => `<w:tc><w:tcPr><w:tcW w:w="4535" w:type="dxa"/></w:tcPr>${para(runs || '')}</w:tc>`;

  let body = para(run(o.title, { bold: true }), { center: true });
  body += table;
  body += `<w:tr>${cell(run(o.oldHead, { bold: true }))}${cell(run(o.newHead, { bold: true }))}</w:tr>`;
  for (const r of rows) {
    const left = r.old.map((s) => run(s.t, { underline: s.chg, mark: s.chg ? o.mark : null })).join('');
    const right = r.new.map((s) => run(s.t, { underline: s.chg })).join('');
    body += `<w:tr>${cell(left)}${cell(right)}</w:tr>`;
  }
  body += '</w:tbl>';
  return docxFromBody(body, 'table');
}
