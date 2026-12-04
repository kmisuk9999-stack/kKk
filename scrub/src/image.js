/* ============================================================
   Scrub — decode & re-encode
   Every conversion goes file → ImageBitmap → canvas → Blob.
   The canvas writes fresh pixel data, so no EXIF, XMP, IPTC,
   ICC, comment or text chunk survives the trip.
   ============================================================ */

export const FORMATS = {
  jpeg: { mime: "image/jpeg", ext: "jpg", label: "JPEG" },
  png: { mime: "image/png", ext: "png", label: "PNG" },
  webp: { mime: "image/webp", ext: "webp", label: "WebP" },
  avif: { mime: "image/avif", ext: "avif", label: "AVIF" },
};

const KEY_BY_MIME = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export function keyFromMime(mime) {
  return KEY_BY_MIME[mime] || null;
}

/** Decode a file, honouring its EXIF orientation. */
export async function decodeImage(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (_) {
      try {
        return await createImageBitmap(file);
      } catch (_) { /* fall through to <img> */ }
    }
  }
  return await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file could not be decoded as an image.")); };
    img.src = url;
  });
}

export function bitmapSize(bitmap) {
  const w = bitmap.width || bitmap.naturalWidth || 0;
  const h = bitmap.height || bitmap.naturalHeight || 0;
  return { width: w, height: h };
}

/** Longest edge ≤ max, never upscaling. max = 0 means keep original. */
export function fitWithin(width, height, max) {
  if (!max || width <= max && height <= max) return { width, height, scaled: false };
  const s = max / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * s)), height: Math.max(1, Math.round(height * s)), scaled: true };
}

export async function supportsMime(mime) {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 2;
    const blob = await new Promise((r) => c.toBlob(r, mime, 0.8));
    return !!blob && blob.type === mime;
  } catch (_) {
    return false;
  }
}

export async function supportedOutputs() {
  const out = { jpeg: await supportsMime("image/jpeg"), png: await supportsMime("image/png"), webp: await supportsMime("image/webp"), avif: await supportsMime("image/avif") };
  return out;
}

/* ---------- colour-profile removal ----------
   Browsers embed a fresh sRGB ICC profile in what they encode, which is
   metadata too. The pixels are already sRGB, so dropping the profile changes
   nothing visually while making the output spotless.
   ------------------------------------------------------------ */

function concatBytes(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

function asciiAt(bytes, off, text) {
  if (off + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) if (bytes[off + i] !== text.charCodeAt(i)) return false;
  return true;
}

function stripJpegIcc(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const parts = [bytes.subarray(0, 2)];
  let off = 2;
  let removed = false;
  const len = bytes.length;
  while (off + 4 <= len) {
    if (bytes[off] !== 0xff) break;
    const marker = bytes[off + 1];
    if (marker === 0xff) break; // fill byte: leave the stream untouched
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(off, off + 2));
      off += 2;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) break; // scan data: copy the rest verbatim
    const size = (bytes[off + 2] << 8) | bytes[off + 3];
    const end = off + 2 + size;
    if (size < 2 || end > len) break;
    if (!(marker === 0xe2 && asciiAt(bytes, off + 4, "ICC_PROFILE\0"))) {
      parts.push(bytes.subarray(off, end));
    } else {
      removed = true;
    }
    off = end;
  }
  if (!removed) return bytes;
  parts.push(bytes.subarray(off));
  return concatBytes(parts);
}

function stripPngIcc(bytes) {
  if (!(bytes[0] === 0x89 && asciiAt(bytes, 1, "PNG"))) return bytes;
  const parts = [bytes.subarray(0, 8)];
  let off = 8;
  let removed = false;
  while (off + 12 <= bytes.length) {
    const len = ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
    const end = off + 12 + len;
    if (end > bytes.length) break;
    const isIcc = bytes[off + 4] === 0x69 && bytes[off + 5] === 0x43 && bytes[off + 6] === 0x43 && bytes[off + 7] === 0x50; // "iCCP"
    if (isIcc) removed = true;
    else parts.push(bytes.subarray(off, end));
    if (bytes[off + 4] === 0x49 && bytes[off + 5] === 0x45 && bytes[off + 6] === 0x4e && bytes[off + 7] === 0x44) { off = end; break; } // IEND
    off = end;
  }
  if (!removed) return bytes;
  if (off < bytes.length) parts.push(bytes.subarray(off));
  return concatBytes(parts);
}

function stripWebpIcc(bytes) {
  if (!(asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP"))) return bytes;
  const chunks = [];
  let off = 12;
  let removed = false;
  while (off + 8 <= bytes.length) {
    const four = String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
    const size = (bytes[off + 4] | (bytes[off + 5] << 8) | (bytes[off + 6] << 16) | (bytes[off + 7] << 24)) >>> 0;
    const total = 8 + size + (size & 1);
    if (off + total > bytes.length) break;
    if (four === "ICCP") {
      removed = true;
    } else {
      const chunk = bytes.slice(off, off + total);
      if (four === "VP8X" && size >= 1) chunk[8] &= ~0x20; // clear the ICC flag
      chunks.push(chunk);
    }
    off += total;
  }
  if (!removed) return bytes;
  const body = concatBytes(chunks);
  const riffSize = body.length + 4;
  const head = new Uint8Array([
    0x52, 0x49, 0x46, 0x46,
    riffSize & 0xff, (riffSize >> 8) & 0xff, (riffSize >> 16) & 0xff, (riffSize >> 24) & 0xff,
    0x57, 0x45, 0x42, 0x50,
  ]);
  return concatBytes([head, body]);
}

/** Drop the embedded colour profile from freshly encoded bytes (sRGB pixels). */
export function stripColorProfile(bytes, key) {
  try {
    if (key === "jpeg") return stripJpegIcc(bytes);
    if (key === "png") return stripPngIcc(bytes);
    if (key === "webp") return stripWebpIcc(bytes);
  } catch (_) { /* a rewrite failure keeps the untouched bytes */ }
  return bytes;
}

function encode(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error("The browser could not encode this image."));
        if (blob.type !== mime) return reject(new Error(`This browser cannot write ${mime}.`));
        resolve(blob);
      }, mime, quality);
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Re-encode one photo with all metadata stripped.
 * @param {File|Blob} file
 * @param {{format?:string, quality?:number, maxDim?:number, flatten?:boolean}} opts
 *        format: "keep" | "jpeg" | "png" | "webp" | "avif"
 */
export async function processImage(file, opts = {}) {
  const { format = "keep", quality = 0.82, maxDim = 0 } = opts;
  const bitmap = await decodeImage(file);
  try {
    const src = bitmapSize(bitmap);
    if (!src.width || !src.height) throw new Error("This image has no pixel data.");
    const size = fitWithin(src.width, src.height, maxDim);

    let key = format;
    if (key === "keep") {
      key = keyFromMime(file.type) || "jpeg";
      if (!FORMATS[key]) key = "jpeg";
    }

    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d", { alpha: key !== "jpeg" });
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (key === "jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size.width, size.height);
    }
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);

    const mime = FORMATS[key].mime;
    const q = key === "png" ? undefined : Math.min(1, Math.max(0.4, quality));
    let blob;
    try {
      blob = await encode(canvas, mime, q);
    } catch (err) {
      // Fall back down a chain rather than failing the user's file.
      for (const alt of ["webp", "jpeg"]) {
        if (alt === key) continue;
        try {
          if (alt === "jpeg") {
            const c2 = document.createElement("canvas");
            c2.width = size.width; c2.height = size.height;
            const x2 = c2.getContext("2d");
            x2.fillStyle = "#ffffff"; x2.fillRect(0, 0, c2.width, c2.height);
            x2.drawImage(bitmap, 0, 0, size.width, size.height);
            blob = await encode(c2, FORMATS[alt].mime, q);
          } else {
            blob = await encode(canvas, FORMATS[alt].mime, q);
          }
          key = alt;
          break;
        } catch (_) { /* try the next one */ }
      }
      if (!blob) throw err;
    }

    // Remove the colour profile the browser just attached.
    const raw = new Uint8Array(await blob.arrayBuffer());
    const cleaned = stripColorProfile(raw, key);
    if (cleaned !== raw) blob = new Blob([cleaned], { type: FORMATS[key].mime });

    return {
      blob,
      key,
      mime: FORMATS[key].mime,
      ext: FORMATS[key].ext,
      width: size.width,
      height: size.height,
      sourceWidth: src.width,
      sourceHeight: src.height,
      resized: size.scaled,
    };
  } finally {
    if (typeof bitmap.close === "function") bitmap.close();
  }
}
