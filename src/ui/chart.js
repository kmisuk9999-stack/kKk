/**
 * Dependency-free SVG chart renderer.
 * Returns a standalone SVG string so the chart can be shown, copied, or exported
 * as SVG/PNG without a library or a single network request.
 */
import { compactNumber, numberFormatter } from './format.js';

export const PALETTE = ['#7aa2ff', '#9b8cff', '#45d6a5', '#f5c451', '#f2789f', '#4fd1e0', '#c084fc', '#a3e635'];

const FAMILY = "'Liberation Sans', FreeSans, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif";

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function niceTicks(min, max, count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) {
    if (min === 0) return [0, 1];
    const pad = Math.abs(min) * 0.5 || 1;
    min -= pad; max += pad;
  }
  const range = niceNum(max - min, false);
  const step = niceNum(range / (count - 1), true);
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

function niceNum(range, round) {
  const exp = Math.floor(Math.log10(range || 1));
  const f = (range || 1) / 10 ** exp;
  let nf;
  if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * 10 ** exp;
}

function truncateLabel(text, max) {
  const s = String(text ?? '');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function isNumericType(type) {
  return type === 'number' || type === 'integer' || type === 'decimal';
}

/**
 * @param {{columns: Array<{name:string,type:string}>, rows: Array<Array<any>>}} result
 * @param {{type:string,x?:number,y?:number,title?:string}} spec
 * @param {{width?:number,height?:number,theme?:object,color?:string}} options
 */
export function renderChart(result, spec, options = {}) {
  const { columns, rows } = result;
  const width = options.width || 820;
  const height = options.height || 400;
  const theme = options.theme || {
    text: '#e6e9f0', muted: '#98a2b3',
    grid: 'rgba(255,255,255,0.08)', axis: 'rgba(255,255,255,0.2)',
  };
  const type = spec.type || 'bar';

  if (!columns.length || !rows.length) return { svg: '', empty: true };

  const xIndex = spec.x ?? 0;
  const numericIndexes = columns.map((c, i) => (isNumericType(c.type) ? i : -1)).filter((i) => i >= 0);
  let yIndex = spec.y ?? numericIndexes.find((i) => i !== xIndex) ?? 1;
  if (yIndex >= columns.length) yIndex = columns.length - 1;

  const points = rows
    .map((row) => ({ x: row[xIndex], y: typeof row[yIndex] === 'number' ? row[yIndex] : null }))
    .filter((p) => p.y !== null && Number.isFinite(p.y));

  if (!points.length) return { svg: '', empty: true, reason: `"${columns[yIndex]?.name}" has no numeric values to plot.` };

  const color = options.color || PALETTE[0];
  const head = [svgOpen(width, height, spec.title, theme)];
  if (spec.title) {
    head.push(`<text x="16" y="20" font-size="12" font-weight="600" fill="${theme.text}" font-family="${FAMILY}">${esc(truncateLabel(spec.title, 70))}</text>`);
  }

  if (type === 'donut') {
    drawDonut({ points, parts: head, width, height, theme, top: spec.title ? 30 : 12 });
    head.push('</svg>');
    return { svg: head.join(''), empty: false };
  }

  const labelChars = Math.max(...points.map((p) => String(p.x ?? '').length));
  const horizontal = type === 'bar' && (points.length > 14 || labelChars > 14);
  const values = points.map((p) => p.y);
  const minValue = Math.min(0, ...values);
  const maxValue = Math.max(0, ...values);
  const ticks = niceTicks(minValue, maxValue === minValue ? minValue + 1 : maxValue, 5);
  const domainMin = Math.min(minValue, ticks[0]);
  const domainMax = Math.max(maxValue, ticks[ticks.length - 1]);

  if (horizontal) {
    drawHorizontalBars({ points, parts: head, width, height, theme, ticks, domainMin, domainMax, color, titleTop: spec.title ? 30 : 12 });
  } else {
    const padLeft = 62;
    const padRight = 24;
    const padTop = spec.title ? 36 : 20;
    const padBottom = 60;
    const plotW = Math.max(40, width - padLeft - padRight);
    const plotH = Math.max(40, height - padTop - padBottom);
    const yScale = (v) => padTop + plotH - ((v - domainMin) / (domainMax - domainMin)) * plotH;

    drawValueAxis({ parts: head, ticks, yScale, padLeft, plotW, theme });

    if (type === 'scatter') {
      drawScatter({ points, parts: head, theme, padLeft, plotW, plotH, padTop, color, yScale });
    } else if (type === 'line' || type === 'area') {
      drawLine({ points, parts: head, theme, padLeft, plotW, padTop, plotH, yScale, color, filled: type === 'area' });
    } else {
      drawVerticalBars({ points, parts: head, theme, padLeft, plotW, plotH, padTop, yScale, domainMin, color });
    }
  }

  head.push('</svg>');
  return { svg: head.join(''), empty: false };
}

function svgOpen(width, height, title, theme) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(title || 'chart')}" font-family="${FAMILY}" text-rendering="geometricPrecision"><rect width="${width}" height="${height}" fill="none"/>`;
}

function drawValueAxis({ parts, ticks, yScale, padLeft, plotW, theme }) {
  for (const tick of ticks) {
    const y = yScale(tick);
    parts.push(`<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${padLeft + plotW}" y2="${y.toFixed(1)}" stroke="${theme.grid}" stroke-width="1"/>`);
    parts.push(`<text x="${padLeft - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${theme.muted}" font-family="${FAMILY}" font-variant-numeric="tabular-nums">${esc(compactNumber(tick))}</text>`);
  }
  parts.push(`<line x1="${padLeft}" y1="${yScale(ticks[0]).toFixed(1)}" x2="${padLeft}" y2="${yScale(ticks[ticks.length - 1]).toFixed(1)}" stroke="${theme.axis}" stroke-width="1"/>`);
}

function drawVerticalBars({ points, parts, theme, padLeft, plotW, plotH, padTop, yScale, domainMin, color }) {
  const n = points.length;
  const slot = plotW / n;
  const barW = Math.max(3, slot * 0.64);
  const rotate = n > 6 && Math.max(...points.map((p) => String(p.x ?? '').length)) * 6.2 > slot;
  points.forEach((p, i) => {
    const cx = padLeft + slot * i + slot / 2;
    const base = yScale(Math.max(domainMin, 0));
    const top = Math.min(yScale(p.y), base);
    const h = Math.max(1, Math.abs(base - yScale(p.y)));
    parts.push(`<rect x="${(cx - barW / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${color}" fill-opacity="0.9"><title>${esc(p.x)}: ${esc(numberFormatter(p.y))}</title></rect>`);
    if (n <= 12) {
      parts.push(`<text x="${cx.toFixed(1)}" y="${(top - 6).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${theme.text}" font-family="${FAMILY}" font-variant-numeric="tabular-nums">${esc(compactNumber(p.y))}</text>`);
    }
    const label = truncateLabel(p.x, rotate ? 18 : 16);
    if (rotate) {
      parts.push(`<text x="${cx.toFixed(1)}" y="${(padTop + plotH + 14).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${theme.muted}" font-family="${FAMILY}" transform="rotate(-38 ${cx.toFixed(1)} ${(padTop + plotH + 14).toFixed(1)})">${esc(label)}</text>`);
    } else {
      parts.push(`<text x="${cx.toFixed(1)}" y="${(padTop + plotH + 18).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${theme.muted}" font-family="${FAMILY}">${esc(label)}</text>`);
    }
  });
}

function drawHorizontalBars({ points, parts, width, height, theme, ticks, domainMin, domainMax, color, titleTop }) {
  const n = points.length;
  const labelChars = Math.max(...points.map((p) => String(p.x ?? '').length));
  const labelW = Math.min(220, Math.max(64, labelChars * 6.3));
  const left = labelW + 18;
  const right = width - 64;
  const top = titleTop + 6;
  const bottom = height - 34;
  const rowH = Math.min(56, Math.max(14, (bottom - top) / n));
  const xScale = (v) => left + ((v - domainMin) / (domainMax - domainMin || 1)) * (right - left);

  // vertical grid + value labels
  for (const tick of ticks) {
    const x = xScale(tick);
    parts.push(`<line x1="${x.toFixed(1)}" y1="${top.toFixed(1)}" x2="${x.toFixed(1)}" y2="${bottom.toFixed(1)}" stroke="${theme.grid}" stroke-width="1"/>`);
    parts.push(`<text x="${x.toFixed(1)}" y="${(bottom + 18).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${theme.muted}" font-family="${FAMILY}" font-variant-numeric="tabular-nums">${esc(compactNumber(tick))}</text>`);
  }

  points.forEach((p, i) => {
    const y = top + i * rowH;
    const zero = xScale(Math.max(domainMin, 0));
    const end = xScale(p.y);
    const x = Math.min(zero, end);
    const w = Math.max(2, Math.abs(end - zero));
    parts.push(`<text x="${(left - 10).toFixed(1)}" y="${(y + rowH / 2 + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="${theme.muted}" font-family="${FAMILY}">${esc(truncateLabel(p.x, Math.floor(labelW / 6.3)))}</text>`);
    parts.push(`<rect x="${x.toFixed(1)}" y="${(y + Math.max(2, rowH * 0.18)).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(4, rowH * 0.64).toFixed(1)}" rx="3" fill="${color}" fill-opacity="0.9"><title>${esc(p.x)}: ${esc(numberFormatter(p.y))}</title></rect>`);
    parts.push(`<text x="${(Math.max(x + w, end) + 6).toFixed(1)}" y="${(y + rowH / 2 + 4).toFixed(1)}" font-size="10.5" fill="${theme.text}" font-family="${FAMILY}" font-variant-numeric="tabular-nums">${esc(compactNumber(p.y))}</text>`);
  });
}

function drawLine({ points, parts, theme, padLeft, plotW, padTop, plotH, yScale, color, filled }) {
  const n = points.length;
  const slot = n > 1 ? plotW / (n - 1) : plotW;
  const coords = points.map((p, i) => ({ x: padLeft + (n > 1 ? slot * i : plotW / 2), y: yScale(p.y), p }));
  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  if (filled) {
    parts.push(`<path d="${path} L${coords[coords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z" fill="${color}" fill-opacity="0.14"/>`);
  }
  parts.push(`<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`);
  const rotate = n > 6 && Math.max(...points.map((p) => String(p.x ?? '').length)) * 6.2 > plotW / n;
  const step = Math.max(1, Math.ceil(n / 10));
  coords.forEach((c, i) => {
    if (n <= 90) {
      parts.push(`<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${n > 40 ? 2 : 3.2}" fill="${color}"><title>${esc(c.p.x)}: ${esc(numberFormatter(c.p.y))}</title></circle>`);
    }
    if (i % step === 0 || i === n - 1) {
      const label = truncateLabel(c.p.x, 16);
      if (rotate) {
        parts.push(`<text x="${c.x.toFixed(1)}" y="${(padTop + plotH + 14).toFixed(1)}" text-anchor="end" font-size="10.5" fill="${theme.muted}" font-family="${FAMILY}" transform="rotate(-38 ${c.x.toFixed(1)} ${(padTop + plotH + 14).toFixed(1)})">${esc(label)}</text>`);
      } else {
        parts.push(`<text x="${c.x.toFixed(1)}" y="${(padTop + plotH + 18).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${theme.muted}" font-family="${FAMILY}">${esc(label)}</text>`);
      }
    }
  });
}

function drawScatter({ points, parts, theme, padLeft, plotW, plotH, padTop, color, yScale }) {
  const numericX = points.every((p) => typeof p.x === 'number');
  if (!numericX) {
    drawLine({ points, parts, theme, padLeft, plotW, padTop, plotH, yScale, color, filled: false });
    return;
  }
  let xMin = Math.min(...points.map((p) => p.x));
  let xMax = Math.max(...points.map((p) => p.x));
  if (xMin === xMax) { xMin -= 1; xMax += 1; }
  const xScale = (v) => padLeft + ((v - xMin) / (xMax - xMin)) * plotW;
  for (const p of points) {
    parts.push(`<circle cx="${xScale(p.x).toFixed(1)}" cy="${yScale(p.y).toFixed(1)}" r="3.4" fill="${color}" fill-opacity="0.8"><title>${esc(p.x)}: ${esc(numberFormatter(p.y))}</title></circle>`);
  }
  for (const tick of niceTicks(xMin, xMax, 5)) {
    const x = xScale(tick);
    if (x < padLeft - 1 || x > padLeft + plotW + 1) continue;
    parts.push(`<text x="${x.toFixed(1)}" y="${(padTop + plotH + 18).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="${theme.muted}" font-family="${FAMILY}">${esc(compactNumber(tick))}</text>`);
  }
}

function drawDonut({ points, parts, width, height, theme, top }) {
  const total = points.reduce((sum, p) => sum + Math.max(0, p.y), 0) || 1;
  const cx = 150;
  const cy = top + (height - top) / 2;
  const rOuter = Math.min((height - top) / 2 - 18, 130);
  const rInner = rOuter * 0.58;
  let angle = -Math.PI / 2;
  points.slice(0, 8).forEach((p, i) => {
    const frac = Math.max(0, p.y) / total;
    const next = angle + frac * Math.PI * 2;
    const large = next - angle > Math.PI ? 1 : 0;
    const color = PALETTE[i % PALETTE.length];
    const p1 = [cx + rOuter * Math.cos(angle), cy + rOuter * Math.sin(angle)];
    const p2 = [cx + rOuter * Math.cos(next), cy + rOuter * Math.sin(next)];
    const p3 = [cx + rInner * Math.cos(next), cy + rInner * Math.sin(next)];
    const p4 = [cx + rInner * Math.cos(angle), cy + rInner * Math.sin(angle)];
    parts.push(`<path d="M${p1[0].toFixed(1)},${p1[1].toFixed(1)} A${rOuter},${rOuter} 0 ${large} 1 ${p2[0].toFixed(1)},${p2[1].toFixed(1)} L${p3[0].toFixed(1)},${p3[1].toFixed(1)} A${rInner},${rInner} 0 ${large} 0 ${p4[0].toFixed(1)},${p4[1].toFixed(1)} Z" fill="${color}" fill-opacity="0.9"><title>${esc(p.x)}: ${esc(numberFormatter(p.y))}</title></path>`);
    angle = next;
  });
  parts.push(`<text x="${cx}" y="${(cy - 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="${theme.muted}" font-family="${FAMILY}">total</text>`);
  parts.push(`<text x="${cx}" y="${(cy + 16).toFixed(1)}" text-anchor="middle" font-size="17" font-weight="600" fill="${theme.text}" font-family="${FAMILY}" font-variant-numeric="tabular-nums">${esc(compactNumber(total))}</text>`);
  const legendX = cx + rOuter + 34;
  points.slice(0, 8).forEach((p, i) => {
    const y = top + 18 + i * 22;
    const pct = (Math.max(0, p.y) / total) * 100;
    parts.push(`<rect x="${legendX}" y="${y - 9}" width="10" height="10" rx="2" fill="${PALETTE[i % PALETTE.length]}"/>`);
    parts.push(`<text x="${legendX + 18}" y="${y}" font-size="11.5" fill="${theme.text}" font-family="${FAMILY}">${esc(truncateLabel(p.x, 24))}</text>`);
    parts.push(`<text x="${width - 22}" y="${y}" text-anchor="end" font-size="11" fill="${theme.muted}" font-family="${FAMILY}" font-variant-numeric="tabular-nums">${pct.toFixed(1)}%</text>`);
  });
}

export function suggestChart(columns, rows) {
  if (!columns.length || !rows.length) return null;
  const numeric = columns.map((c, i) => ({ c, i })).filter(({ c }) => isNumericType(c.type));
  if (!numeric.length) return null;
  const categorical = columns.map((c, i) => ({ c, i })).filter(({ c }) => c.type === 'text' || c.type === 'date' || c.type === 'boolean');
  const y = numeric[0].i;
  if (categorical.length) {
    const x = categorical[0].i;
    const type = categorical[0].c.type === 'date' ? 'line' : 'bar';
    return { type, x, y, title: `${columns[y].name} by ${columns[x].name}` };
  }
  if (numeric.length >= 2) {
    return { type: 'scatter', x: numeric[1].i, y, title: `${columns[y].name} vs ${columns[numeric[1].i].name}` };
  }
  return { type: 'line', x: 0, y, title: columns[y].name };
}

export function svgToPngBlob(svg, scale = 2, background = '#0e1116') {
  return new Promise((resolve, reject) => {
    const match = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
    const width = match ? Number(match[1]) : 820;
    const height = match ? Number(match[2]) : 400;
    const img = new Image();
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('PNG encoding failed'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not rasterize the chart')); };
    img.src = url;
  });
}
