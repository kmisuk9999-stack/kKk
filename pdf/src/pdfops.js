/* ==========================================================================
   Quire — document operations on top of pdf-lib (vendored, global PDFLib)
   Every function works on bytes handed to it by the page; nothing leaves.
   ========================================================================== */

const { PDFDocument, degrees, rgb } = window.PDFLib;

const PAGE_SIZES = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export class PdfError extends Error {}

function wrapError(err, fallback) {
  const message = String(err && err.message ? err.message : err);
  if (/encrypted|password/i.test(message)) {
    return new PdfError('This PDF is password-protected. Remove the password in your reader first, then try again.');
  }
  if (/Invalid PDF|Failed to parse|No PDF header|not a PDF/i.test(message)) {
    return new PdfError('That file is not a readable PDF. It may be damaged or only partly downloaded.');
  }
  if (/allocation|out of memory|Array buffer allocation failed/i.test(message)) {
    return new PdfError('The browser ran out of memory for this document. Try a smaller file, or split it first.');
  }
  return new PdfError(fallback || ('Could not process the document: ' + message));
}

export async function inspectPdf(bytes) {
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    throw wrapError(err, 'Could not open this PDF.');
  }
  const pages = doc.getPageCount();
  const sizes = [];
  for (let i = 0; i < Math.min(pages, 40); i++) {
    const { width, height } = doc.getPage(i).getSize();
    sizes.push([width, height]);
  }
  return { pageCount: pages, sizes };
}

function stampMetadata(doc, title) {
  doc.setProducer('Quire (local PDF studio)');
  doc.setCreator('Quire — browser only, no upload');
  if (title) doc.setTitle(title);
  doc.setModificationDate(new Date());
  doc.setCreationDate(new Date());
}

/** Join documents in the given order. */
export async function mergePdfs(parts, title) {
  const out = await PDFDocument.create();
  let pages = 0;
  for (const part of parts) {
    let src;
    try {
      src = await PDFDocument.load(part.bytes, { updateMetadata: false });
    } catch (err) {
      throw wrapError(err, `Could not open “${part.name}”.`);
    }
    const copied = await out.copyPages(src, src.getPageIndices());
    for (const page of copied) out.addPage(page);
    pages += copied.length;
  }
  stampMetadata(out, title);
  return { bytes: await out.save(), pageCount: pages };
}

/**
 * Rebuild a document from an explicit page list.
 * @param {Uint8Array} bytes
 * @param {{index: number, rotate?: number}[]} order  page indexes (0-based), in output order
 */
export async function organizePdf(bytes, order, title) {
  let src;
  try {
    src = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    throw wrapError(err, 'Could not open this PDF.');
  }
  const out = await PDFDocument.create();
  for (const item of order) {
    const [page] = await out.copyPages(src, [item.index]);
    if (item.rotate) {
      const base = page.getRotation().angle || 0;
      page.setRotation(degrees((((base + item.rotate) % 360) + 360) % 360));
    }
    out.addPage(page);
  }
  if (out.getPageCount() === 0) throw new PdfError('Every page was removed. Keep at least one page to save a PDF.');
  stampMetadata(out, title);
  return { bytes: await out.save(), pageCount: out.getPageCount() };
}

/** Split into the given page groups (0-based indexes). */
export async function splitPdf(bytes, groups, title) {
  let src;
  try {
    src = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    throw wrapError(err, 'Could not open this PDF.');
  }
  const files = [];
  for (const group of groups) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, group.pages);
    for (const page of copied) out.addPage(page);
    stampMetadata(out, `${title} ${group.label}`);
    files.push({ name: group.fileName, bytes: await out.save(), label: group.label });
  }
  return files;
}

/* ------------------------------------------------------------------ images */

export function formatBytes(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function isJpeg(bytes) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

function isPng(bytes) {
  return bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

/** EXIF orientation (1 = upright). Walks APP1 → IFD0 once. */
export function jpegOrientation(bytes) {
  if (!isJpeg(bytes)) return 1;
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    if (marker === 0xda) break; // start of scan, no metadata left
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (length < 2) break;
    if (marker === 0xe1 && i + 10 < bytes.length) {
      // "Exif\0\0"
      if (bytes[i + 4] === 0x45 && bytes[i + 5] === 0x78 && bytes[i + 6] === 0x69 && bytes[i + 7] === 0x66) {
        const tiff = i + 10;
        const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
        const read16 = (o) => (little ? bytes[o] | (bytes[o + 1] << 8) : (bytes[o] << 8) | bytes[o + 1]);
        const read32 = (o) => (little
          ? bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)
          : (bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]);
        const ifd = tiff + read32(tiff + 4);
        if (ifd > 0 && ifd + 2 < bytes.length) {
          const count = read16(ifd);
          for (let e = 0; e < count; e++) {
            const entry = ifd + 2 + e * 12;
            if (entry + 12 > bytes.length) break;
            if (read16(entry) === 0x0112) {
              const value = read16(entry + 8);
              return value >= 1 && value <= 8 ? value : 1;
            }
          }
        }
      }
    }
    i += 2 + length;
  }
  return 1;
}

async function bitmapFrom(bytes, mime) {
  const blob = new Blob([bytes], mime ? { type: mime } : undefined);
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch (err) {
    throw new PdfError('This image format cannot be decoded by your browser (HEIC and some RAW files need a converter first).');
  }
}

async function canvasJpeg(bitmap, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new PdfError('The browser could not re-encode this image.');
  return new Uint8Array(await blob.arrayBuffer());
}

/** Read a file into something pdf-lib can embed without needless recompression. */
export async function prepareImage(file, quality = 0.92) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isJpeg(bytes) && jpegOrientation(bytes) === 1) {
    return { name: file.name, source: bytes, kind: 'jpeg', width: null, height: null, reencoded: false };
  }
  if (isPng(bytes)) {
    const bmp = await bitmapFrom(bytes, 'image/png');
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close && bmp.close();
    return { name: file.name, source: bytes, kind: 'png', ...dims, reencoded: false };
  }
  const bmp = await bitmapFrom(bytes, file.type);
  const dims = { width: bmp.width, height: bmp.height };
  const reenc = await canvasJpeg(bmp, quality);
  bmp.close && bmp.close();
  return { name: file.name, source: reenc, kind: 'jpeg', ...dims, reencoded: true };
}

/**
 * One page per image.
 * options: { page: 'a4'|'letter'|'auto', orientation: 'auto'|'portrait'|'landscape', margin: number, quality: number }
 */
export async function imagesToPdf(images, options, title) {
  const out = await PDFDocument.create();
  const margin = Number(options.margin) || 0;

  for (const image of images) {
    const prepared = image.prepared || (await prepareImage(image.file, options.quality));
    const embedded = prepared.kind === 'png'
      ? await out.embedPng(prepared.source)
      : await out.embedJpg(prepared.source);
    const imgW = embedded.width;
    const imgH = embedded.height;

    let pageW;
    let pageH;
    if (options.page === 'auto') {
      const dpi = 150;
      pageW = (imgW / dpi) * 72 + margin * 2;
      pageH = (imgH / dpi) * 72 + margin * 2;
    } else {
      const [shortSide, longSide] = PAGE_SIZES[options.page] || PAGE_SIZES.a4;
      const landscape = options.orientation === 'landscape'
        || (options.orientation === 'auto' && imgW > imgH);
      pageW = landscape ? longSide : shortSide;
      pageH = landscape ? shortSide : longSide;
    }

    const page = out.addPage([pageW, pageH]);
    page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(1, 1, 1) });
    const availW = Math.max(1, pageW - margin * 2);
    const availH = Math.max(1, pageH - margin * 2);
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  if (out.getPageCount() === 0) throw new PdfError('Add at least one image first.');
  stampMetadata(out, title);
  return { bytes: await out.save(), pageCount: out.getPageCount() };
}

/* -------------------------------------------------------------- ranges ---- */

/**
 * Parse "1-3, 5, 8-" into page groups.
 * @returns {{groups: {pages: number[], label: string, fileName: string}[], errors: string[]}}
 */
export function parseRanges(input, pageCount, baseName) {
  const errors = [];
  const groups = [];
  const tokens = String(input || '').split(',').map((t) => t.trim()).filter(Boolean);
  if (!tokens.length) return { groups, errors: ['Type at least one range, for example 1-3.'] };

  for (const token of tokens) {
    const t = token.replace(/\s+/g, '');
    const single = /^(\d+)$/.exec(t);
    const range = /^(\d+)?[–-](\d+)?$/.exec(t);
    let start;
    let end;
    if (single) {
      start = end = parseInt(single[1], 10);
    } else if (range && (range[1] || range[2])) {
      start = range[1] ? parseInt(range[1], 10) : 1;
      end = range[2] ? parseInt(range[2], 10) : pageCount;
    } else {
      errors.push(`“${token}” is not a page range.`);
      continue;
    }
    if (start < 1 || end < 1) { errors.push(`“${token}” starts before page 1.`); continue; }
    if (start > end) { errors.push(`“${token}” runs backwards.`); continue; }
    if (start > pageCount) { errors.push(`“${token}” is past the last page (${pageCount}).`); continue; }
    end = Math.min(end, pageCount);
    const pages = [];
    for (let p = start; p <= end; p++) pages.push(p - 1);
    const label = start === end ? `page ${start}` : `pages ${start}–${end}`;
    groups.push({ pages, label, fileName: `${baseName}-${start === end ? 'p' + start : 'pp' + start + '-' + end}.pdf` });
    if (groups.length > 300) { errors.push('That is more than 300 parts; narrow the ranges down.'); break; }
  }
  return { groups, errors };
}

export function groupsEvery(pageCount, size, baseName) {
  const n = Math.max(1, Math.min(5000, Math.floor(Number(size) || 1)));
  const groups = [];
  for (let start = 0; start < pageCount; start += n) {
    const end = Math.min(pageCount, start + n);
    const label = end - start === 1 ? `page ${start + 1}` : `pages ${start + 1}–${end}`;
    groups.push({
      pages: Array.from({ length: end - start }, (_, i) => start + i),
      label,
      fileName: `${baseName}-${String(start + 1).padStart(3, '0')}-${end}.pdf`,
    });
  }
  return groups;
}

export function groupsSingle(pageCount, baseName) {
  return Array.from({ length: pageCount }, (_, i) => ({
    pages: [i],
    label: `page ${i + 1}`,
    fileName: `${baseName}-p${String(i + 1).padStart(3, '0')}.pdf`,
  }));
}

export function baseName(name) {
  return String(name || 'document').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'document';
}
