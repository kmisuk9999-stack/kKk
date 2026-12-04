/* ==========================================================================
   Waypost — QR encoding + drawing
   Encoder: qrcode-generator (MIT, vendored). Drawing: canvas and SVG.
   ========================================================================== */

const qrlib = window.qrcode;
// The library defaults to Latin-1; switch it to UTF-8 so accents and 한글 survive.
qrlib.stringToBytes = qrlib.stringToBytesFuncs['UTF-8'];

export function byteLength(text) {
  return new TextEncoder().encode(text).length;
}

/**
 * @param {string} text
 * @param {'L'|'M'|'Q'|'H'} ecc
 * @returns {{count:number, version:number, isDark:(r:number,c:number)=>boolean}}
 */
export function encode(text, ecc) {
  const qr = qrlib(0, ecc);
  qr.addData(text, 'Byte');
  try {
    qr.make();
  } catch (err) {
    if (/overflow/i.test(String(err && err.message))) {
      throw new Error('This content is too long for one QR code. Shorten the link or drop a few parameters.');
    }
    throw err;
  }
  const count = qr.getModuleCount();
  return { count, version: (count - 17) / 4, isDark: (r, c) => qr.isDark(r, c) };
}

/* --------------------------------------------------------------- geometry */

function inFinder(n, r, c) {
  const top = r < 7;
  const bottom = r >= n - 7;
  const left = c < 7;
  const right = c >= n - 7;
  return (top && (left || right)) || (bottom && left);
}

const finderOrigins = (n) => [[0, 0], [n - 7, 0], [0, n - 7]];

function roundedPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawEye(ctx, x, y, unit, shape, fg, bg) {
  const size = 7 * unit;
  ctx.fillStyle = fg;
  if (shape === 'circle') {
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.beginPath(); ctx.arc(cx, cy, 3.5 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.arc(cx, cy, 2.5 * unit, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(cx, cy, 1.5 * unit, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const r = shape === 'rounded' ? 1.6 * unit : 0;
  if (r) { roundedPath(ctx, x, y, size, size, r); ctx.fill(); }
  else ctx.fillRect(x, y, size, size);
  ctx.fillStyle = bg;
  if (r) { roundedPath(ctx, x + unit, y + unit, 5 * unit, 5 * unit, r * 0.7); ctx.fill(); }
  else ctx.fillRect(x + unit, y + unit, 5 * unit, 5 * unit);
  ctx.fillStyle = fg;
  if (r) { roundedPath(ctx, x + 2 * unit, y + 2 * unit, 3 * unit, 3 * unit, r * 0.5); ctx.fill(); }
  else ctx.fillRect(x + 2 * unit, y + 2 * unit, 3 * unit, 3 * unit);
}

function drawLogo(ctx, style, size, offset) {
  const { logo } = style;
  if (!logo || !logo.image) return;
  const box = size * logo.scale;
  const pad = Math.max(2, size * 0.012);
  const x = offset + (size - box) / 2;
  const y = offset + (size - box) / 2;
  ctx.fillStyle = style.bg;
  roundedPath(ctx, x - pad, y - pad, box + pad * 2, box + pad * 2, Math.max(2, size * 0.02));
  ctx.fill();
  const img = logo.image;
  const scale = Math.min(box / img.width, box / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, x + (box - w) / 2, y + (box - h) / 2, w, h);
}

/**
 * Draw a QR into a canvas at the nearest whole-module pixel size.
 * @returns {{size:number, module:number}}
 */
export function drawCanvas(canvas, matrix, style, targetPx) {
  const n = matrix.count;
  const total = n + style.quiet * 2;
  const mod = Math.max(1, Math.floor(targetPx / total));
  const drawn = mod * total;
  const size = Math.max(targetPx, drawn);
  const pad = Math.floor((size - drawn) / 2);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = style.fg;

  const off = pad + style.quiet * mod;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!matrix.isDark(r, c) || inFinder(n, r, c)) continue;
      const x = off + c * mod;
      const y = off + r * mod;
      if (style.module === 'dots') {
        ctx.beginPath();
        ctx.arc(x + mod / 2, y + mod / 2, mod * 0.56, 0, Math.PI * 2);
        ctx.fill();
      } else if (style.module === 'rounded') {
        roundedPath(ctx, x, y, mod, mod, mod * 0.32);
        ctx.fill();
      } else {
        ctx.fillRect(x, y, mod, mod);
      }
    }
  }

  finderOrigins(n).forEach(([r, c]) => {
    drawEye(ctx, pad + (style.quiet + c) * mod, pad + (style.quiet + r) * mod, mod, style.eye, style.fg, style.bg);
  });
  drawLogo(ctx, style, drawn, pad);
  return { size, module: mod };
}

/* -------------------------------------------------------------------- SVG */

function esc(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function eyeShapeSvg(ox, oy, shape, fg, bg) {
  const x = ox;
  const y = oy;
  if (shape === 'circle') {
    return `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="3.5" fill="${fg}"/>`
      + `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="2.5" fill="${bg}"/>`
      + `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="1.5" fill="${fg}"/>`;
  }
  const r = shape === 'rounded' ? 1.6 : 0;
  const outer = r
    ? `<rect x="${x}" y="${y}" width="7" height="7" rx="${r}" fill="${fg}"/>`
    : `<rect x="${x}" y="${y}" width="7" height="7" fill="${fg}"/>`;
  const hole = r
    ? `<rect x="${x + 1}" y="${y + 1}" width="5" height="5" rx="${(r * 0.7).toFixed(2)}" fill="${bg}"/>`
    : `<rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="${bg}"/>`;
  const inner = r
    ? `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${(r * 0.5).toFixed(2)}" fill="${fg}"/>`
    : `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${fg}"/>`;
  return outer + hole + inner;
}

export function toSvg(matrix, style, targetPx) {
  const n = matrix.count;
  const total = n + style.quiet * 2;
  const off = style.quiet;
  const parts = [];

  if (style.module === 'square') {
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!matrix.isDark(r, c) || inFinder(n, r, c)) continue;
        d += `M${off + c} ${off + r}h1v1h-1z`;
      }
    }
    parts.push(`<path d="${d}" fill="${style.fg}"/>`);
  } else if (style.module === 'dots') {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!matrix.isDark(r, c) || inFinder(n, r, c)) continue;
        parts.push(`<circle cx="${off + c + 0.5}" cy="${off + r + 0.5}" r="0.56" fill="${style.fg}"/>`);
      }
    }
  } else {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!matrix.isDark(r, c) || inFinder(n, r, c)) continue;
        parts.push(`<rect x="${off + c}" y="${off + r}" width="1" height="1" rx="0.32" fill="${style.fg}"/>`);
      }
    }
  }

  finderOrigins(n).forEach(([r, c]) => {
    parts.push(eyeShapeSvg(off + c, off + r, style.eye, style.fg, style.bg));
  });

  if (style.logo && style.logo.href) {
    const box = total * style.logo.scale;
    const pad = Math.max(0.1, total * 0.012);
    const x = (total - box) / 2;
    parts.push(`<rect x="${(x - pad).toFixed(2)}" y="${(x - pad).toFixed(2)}" width="${(box + pad * 2).toFixed(2)}" height="${(box + pad * 2).toFixed(2)}" rx="${(total * 0.02).toFixed(2)}" fill="${style.bg}"/>`);
    parts.push(`<image href="${esc(style.logo.href)}" x="${x.toFixed(2)}" y="${x.toFixed(2)}" width="${box.toFixed(2)}" height="${box.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${targetPx}" height="${targetPx}" viewBox="0 0 ${total} ${total}" role="img" aria-label="QR code">
<title>QR code</title>
<rect width="${total}" height="${total}" fill="${style.bg}"/>
${parts.join('\n')}
</svg>`;
}

/* ---------------------------------------------------------------- colours */

export function normalizeHex(value) {
  const raw = String(value || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) return ('#' + raw.split('').map((ch) => ch + ch).join('')).toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(raw)) return '#' + raw.toLowerCase();
  return null;
}

function channel(v) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function luminance(hex) {
  const h = normalizeHex(hex) || '#000000';
  const r = parseInt(h.slice(1, 3), 16);
  const g = parseInt(h.slice(3, 5), 16);
  const b = parseInt(h.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
