/* Cull — image work that happens on the device.
   Decode → hash → thumbnail → (on save) a smaller archive copy.
   Nothing here uses a network API. */

import { hashFromGray } from './core.js';

const canBitmap = typeof createImageBitmap === 'function';

export function fit(w, h, maxEdge) {
  if (!maxEdge || Math.max(w, h) <= maxEdge) return { w, h };
  const s = maxEdge / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

async function loadSource(file) {
  if (canBitmap) {
    const bitmap = await createImageBitmap(file);
    return { source: bitmap, w: bitmap.width, h: bitmap.height, release: () => bitmap.close?.() };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, w: img.naturalWidth, h: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

function draw(source, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  return canvas;
}

export async function canvasToBlob(canvas, type = 'image/jpeg', quality = 0.82) {
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode failed'))), type, quality);
  });
}

/* One pass over the file: dimensions, dHash, and a small thumbnail. */
export async function analyzeFile(file, id) {
  const { source, w, h, release } = await loadSource(file);
  try {
    const hashCanvas = draw(source, 9, 8);
    const { data } = hashCanvas.getContext('2d').getImageData(0, 0, 9, 8);
    const gray = new Array(72);
    for (let i = 0; i < 72; i++) {
      gray[i] = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114);
    }
    // a finer 256-bit hash: text-heavy screens that share a layout separate here
    const fineCanvas = draw(source, 17, 16);
    const fineData = fineCanvas.getContext('2d').getImageData(0, 0, 17, 16).data;
    const fineGray = new Array(17 * 16);
    for (let i = 0; i < 17 * 16; i++) {
      fineGray[i] = fineData[i * 4] * 0.299 + fineData[i * 4 + 1] * 0.587 + fineData[i * 4 + 2] * 0.114;
    }
    fineCanvas.width = fineCanvas.height = 0;
    // a 16x16 colour signature: two screens with the same layout but different
    // colour or density do not read as the same picture here
    const sigCanvas = draw(source, 16, 16);
    const sigData = sigCanvas.getContext('2d').getImageData(0, 0, 16, 16).data;
    const sig = new Array(768);
    for (let i = 0; i < 256; i++) {
      sig[i * 3] = sigData[i * 4];
      sig[i * 3 + 1] = sigData[i * 4 + 1];
      sig[i * 3 + 2] = sigData[i * 4 + 2];
    }
    sigCanvas.width = sigCanvas.height = 0;

    const size = fit(w, h, 200);
    const thumbCanvas = draw(source, size.w, size.h);
    const thumbBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', 0.7);
    thumbCanvas.width = thumbCanvas.height = 0;
    return {
      id,
      name: file.name || `capture-${id}`,
      bytes: file.size || 0,
      ts: file.lastModified || Date.now(),
      w, h,
      hash: hashFromGray(gray),
      fine: hashFromGray(fineGray, 17, 16),
      sig,
      thumb: thumbBlob,
    };
  } finally {
    release();
  }
}

/* A bigger copy for the card that is only made for what is on screen now. */
export async function viewBlob(file, maxEdge = 1200, quality = 0.84) {
  const { source, w, h, release } = await loadSource(file);
  try {
    const size = fit(w, h, maxEdge);
    const canvas = draw(source, size.w, size.h);
    const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    canvas.width = canvas.height = 0;
    return blob;
  } finally {
    release();
  }
}

/* The copy that gets kept: readable text, a fraction of the original bytes. */
export async function archiveBlob(file, maxEdge = 1600, quality = 0.85) {
  try {
    const blob = await viewBlob(file, maxEdge, quality);
    return blob && blob.size < (file.size || Infinity) ? blob : file;
  } catch (err) {
    return file;
  }
}
