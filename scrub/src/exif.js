/* ============================================================
   Scrub — metadata reader
   Reads JPEG (EXIF / XMP / IPTC / ICC / comments), PNG (tEXt,
   zTXt, iTXt, eXIf, tIME) and WebP (EXIF, XMP, ICCP) blocks.
   Pure functions over a Uint8Array. No DOM, no dependencies.
   ============================================================ */

const latin1 = new TextDecoder("utf-8", { fatal: false });

/* ---------- byte helpers ---------- */

function str(bytes, off, len) {
  return latin1.decode(bytes.subarray(off, Math.min(off + len, bytes.length)));
}

function startsWith(bytes, off, ascii) {
  if (off + ascii.length > bytes.length) return false;
  for (let i = 0; i < ascii.length; i++) {
    if (bytes[off + i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

function be16(b, o) { return (b[o] << 8) | b[o + 1]; }
function be32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
function le16(b, o) { return (b[o] | (b[o + 1] << 8)); }
function le32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

/* ---------- EXIF / TIFF ---------- */

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

const TAGS = {
  0x010e: "Image description",
  0x010f: "Camera make",
  0x0110: "Camera model",
  0x0112: "Orientation",
  0x011a: "X resolution",
  0x011b: "Y resolution",
  0x0128: "Resolution unit",
  0x0131: "Software",
  0x0132: "Last modified",
  0x013b: "Artist",
  0x8298: "Copyright",
  0x829a: "Exposure time",
  0x829d: "F-number",
  0x8827: "ISO",
  0x9003: "Taken",
  0x9004: "Digitised",
  0x920a: "Focal length",
  0x9286: "User comment",
  0xa002: "Pixel width",
  0xa003: "Pixel height",
  0xa430: "Camera owner",
  0xa431: "Body serial number",
  0xa434: "Lens",
  0xa435: "Lens serial number",
};

const GPS_TAGS = {
  0x0000: "GPS version",
  0x0001: "Latitude ref",
  0x0002: "Latitude",
  0x0003: "Longitude ref",
  0x0004: "Longitude",
  0x0005: "Altitude ref",
  0x0006: "Altitude",
  0x0007: "Time (GPS)",
  0x001d: "Date (GPS)",
};

function readIfdEntries(bytes, start, ifdOffset) {
  const le = bytes[start] === 0x49;
  const off = start + ifdOffset;
  if (off + 2 > bytes.length) return null;
  const count = le ? le16(bytes, off) : be16(bytes, off);
  if (count > 512) return null; // not a real IFD
  const entries = [];
  let p = off + 2;
  for (let i = 0; i < count; i++, p += 12) {
    if (p + 12 > bytes.length) break;
    const tag = le ? le16(bytes, p) : be16(bytes, p);
    const type = le ? le16(bytes, p + 2) : be16(bytes, p + 2);
    const n = le ? le32(bytes, p + 4) : be32(bytes, p + 4);
    entries.push({ tag, type, count: n, field: p + 8, le, start });
  }
  return { entries, next: off + 2 + count * 12 };
}

function entryBytes(bytes, e) {
  const unit = TYPE_SIZE[e.type] || 1;
  const size = unit * e.count;
  if (size <= 4) return { off: e.field, size };
  const rel = e.le ? le32(bytes, e.field) : be32(bytes, e.field);
  return { off: e.start + rel, size };
}

function entryNumbers(bytes, e) {
  const { off, size } = entryBytes(bytes, e);
  if (off < 0 || off + size > bytes.length) return [];
  const out = [];
  const unit = TYPE_SIZE[e.type] || 1;
  for (let i = 0; i < e.count; i++) {
    const p = off + i * unit;
    switch (e.type) {
      case 1: case 7: out.push(bytes[p]); break;
      case 3: out.push(e.le ? le16(bytes, p) : be16(bytes, p)); break;
      case 4: out.push(e.le ? le32(bytes, p) : be32(bytes, p)); break;
      case 6: out.push(bytes[p] > 127 ? bytes[p] - 256 : bytes[p]); break;
      case 8: out.push(e.le ? (le16(bytes, p) << 16 >> 16) : (be16(bytes, p) << 16 >> 16)); break;
      case 9: out.push((e.le ? le32(bytes, p) : be32(bytes, p)) | 0); break;
      case 5: case 10: {
        const a = e.le ? le32(bytes, p) : be32(bytes, p);
        const b = e.le ? le32(bytes, p + 4) : be32(bytes, p + 4);
        out.push(b === 0 ? 0 : a / b);
        break;
      }
      case 11: out.push(new DataView(bytes.buffer, bytes.byteOffset).getFloat32(p, e.le)); break;
      case 12: out.push(new DataView(bytes.buffer, bytes.byteOffset).getFloat64(p, e.le)); break;
      default: return [];
    }
  }
  return out;
}

function entryString(bytes, e) {
  const { off, size } = entryBytes(bytes, e);
  if (off < 0 || off >= bytes.length) return "";
  const raw = bytes.subarray(off, Math.min(off + size, bytes.length));
  let end = raw.indexOf(0);
  if (end < 0) end = raw.length;
  return latin1.decode(raw.subarray(0, end)).trim();
}

function dmsToDeg(dms, ref) {
  if (!dms || dms.length < 2) return null;
  const deg = (dms[0] || 0) + (dms[1] || 0) / 60 + (dms[2] || 0) / 3600;
  const neg = ref === "S" || ref === "W";
  return neg ? -deg : deg;
}

export function parseExif(bytes, start, end) {
  if (start + 8 > end) return null;
  const le = bytes[start] === 0x49;
  const magic = le ? le16(bytes, start + 2) : be16(bytes, start + 2);
  if (magic !== 0x2a) return null;
  const ifd0Offset = le ? le32(bytes, start + 4) : be32(bytes, start + 4);
  if (ifd0Offset < 8 || start + ifd0Offset >= end) return null;

  const ifd0 = readIfdEntries(bytes, start, ifd0Offset);
  if (!ifd0) return null;

  const out = { tags: [], gps: null, orientation: null };
  const byTag = new Map();
  for (const e of ifd0.entries) byTag.set(e.tag, e);

  const push = (tag, value) => {
    if (value === "" || value == null) return;
    out.tags.push({ tag, name: TAGS[tag] || `Tag 0x${tag.toString(16)}`, value });
  };

  const orientation = byTag.get(0x0112);
  if (orientation) {
    const v = entryNumbers(bytes, orientation)[0];
    if (v >= 1 && v <= 8) out.orientation = v;
  }

  for (const tag of [0x010f, 0x0110, 0x0131, 0x0132, 0x013b, 0x8298, 0x010e]) {
    const e = byTag.get(tag);
    if (!e) continue;
    let v = entryString(bytes, e);
    if (!v) continue;
    if (tag === 0x0132) v = formatExifDate(v);
    push(tag, v);
  }

  // Exif sub-IFD
  const exifPtr = byTag.get(0x8769);
  if (exifPtr) {
    const offset = entryNumbers(bytes, exifPtr)[0];
    if (offset) {
      const sub = readIfdEntries(bytes, start, offset);
      if (sub) {
        const map = new Map(sub.entries.map((e) => [e.tag, e]));
        for (const tag of [0x9003, 0x9004, 0x9286, 0xa430, 0xa431, 0xa434, 0xa435, 0x829a, 0x829d, 0x8827, 0x920a]) {
          const e = map.get(tag);
          if (!e) continue;
          let v;
          if (tag === 0x9003 || tag === 0x9004) v = formatExifDate(entryString(bytes, e));
          else if (tag === 0x9286) v = cleanUserComment(entryString(bytes, e));
          else if (tag === 0x829a) { const n = entryNumbers(bytes, e)[0]; v = n ? `${n >= 1 ? n : `1/${Math.round(1 / n)}`} s` : ""; }
          else if (tag === 0x829d) { const n = entryNumbers(bytes, e)[0]; v = n ? `f/${round(n, 1)}` : ""; }
          else if (tag === 0x8827) { const n = entryNumbers(bytes, e)[0]; v = n ? `ISO ${n}` : ""; }
          else if (tag === 0x920a) { const n = entryNumbers(bytes, e)[0]; v = n ? `${round(n, 1)} mm` : ""; }
          else v = entryString(bytes, e);
          if (v !== "" && v != null) push(tag, v);
        }
      }
    }
  }

  // GPS sub-IFD
  const gpsPtr = byTag.get(0x8825);
  if (gpsPtr) {
    const offset = entryNumbers(bytes, gpsPtr)[0];
    if (offset) {
      const sub = readIfdEntries(bytes, start, offset);
      if (sub) {
        const map = new Map(sub.entries.map((e) => [e.tag, e]));
        const latE = map.get(0x0002);
        const lonE = map.get(0x0004);
        const latRefE = map.get(0x0001);
        const lonRefE = map.get(0x0003);
        if (latE && lonE) {
          const lat = dmsToDeg(entryNumbers(bytes, latE), latRefE ? entryString(bytes, latRefE) : "N");
          const lon = dmsToDeg(entryNumbers(bytes, lonE), lonRefE ? entryString(bytes, lonRefE) : "E");
          let alt = null;
          const altE = map.get(0x0006);
          if (altE) {
            const a = entryNumbers(bytes, altE)[0];
            const altRef = map.get(0x0005) ? entryNumbers(bytes, map.get(0x0005))[0] : 0;
            if (typeof a === "number" && isFinite(a)) alt = altRef === 1 ? -a : a;
          }
          if (lat != null && lon != null && isFinite(lat) && isFinite(lon)) {
            out.gps = { lat, lon, alt };
          }
        }
      }
    }
  }

  return out;
}

function round(n, d) { const p = 10 ** d; return Math.round(n * p) / p; }

function formatExifDate(v) {
  if (!v) return "";
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(v);
  if (!m) return v;
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ""}`;
}

function cleanUserComment(v) {
  // UserComment is often "ASCII\0\0\0" or "UNICODE\0" prefixed.
  if (!v) return "";
  return v.replace(/^(ASCII|UNICODE|JIS|0{8})\s*/i, "").replace(/\0/g, "").trim();
}

/* ---------- JPEG ---------- */

const XMP_SIG = "http://ns.adobe.com/xap/1.0/\0";
const EXTENDED_XMP_SIG = "http://ns.adobe.com/xmp/extension/\0";
const ICC_SIG = "ICC_PROFILE\0";

export function scanJpeg(bytes) {
  const blocks = [];
  const len = bytes.length;
  let off = 2;
  let exif = null;
  let guard = 0;

  while (off + 4 <= len && guard++ < 4000) {
    if (bytes[off] !== 0xff) { off++; continue; }
    let marker = bytes[off + 1];
    while (marker === 0xff) { off++; marker = bytes[off + 1]; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { off += 2; continue; }
    if (marker === 0xda || marker === 0xd9) break; // image data / end
    const size = be16(bytes, off + 2);
    if (size < 2) break;
    const dataStart = off + 4;
    const end = off + 2 + size;
    if (end > len) break;

    if (marker === 0xe1) {
      if (startsWith(bytes, dataStart, "Exif\0\0")) {
        blocks.push({ kind: "exif", label: "EXIF — camera, date, GPS", personal: true });
        if (!exif) exif = parseExif(bytes, dataStart + 6, end);
      } else if (startsWith(bytes, dataStart, XMP_SIG) || startsWith(bytes, dataStart, EXTENDED_XMP_SIG)) {
        blocks.push({ kind: "xmp", label: "XMP — edit history, ratings, AI tags", personal: true });
      } else {
        blocks.push({ kind: "app1", label: "APP1 metadata block", personal: true });
      }
    } else if (marker === 0xe2) {
      if (startsWith(bytes, dataStart, ICC_SIG)) blocks.push({ kind: "icc", label: "ICC colour profile", personal: false });
      else blocks.push({ kind: "app2", label: "APP2 metadata block", personal: true });
    } else if (marker === 0xed) {
      blocks.push({ kind: "iptc", label: "IPTC / Photoshop — captions, credit, place", personal: true });
    } else if (marker === 0xee) {
      blocks.push({ kind: "adobe", label: "Adobe APP14 colour transform", personal: false });
    } else if (marker === 0xfe) {
      blocks.push({ kind: "comment", label: "JPEG comment", personal: true });
    }
    off = end;
  }

  return { blocks, exif, format: "jpeg" };
}

/* ---------- PNG ---------- */

export function scanPng(bytes) {
  const blocks = [];
  let off = 8;
  let guard = 0;
  while (off + 12 <= bytes.length && guard++ < 5000) {
    const length = be32(bytes, off);
    const type = str(bytes, off + 4, 4);
    if (type === "IEND") break;
    if (length > bytes.length) break;
    const data = off + 8;
    if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      const nul = bytes.indexOf(0, data);
      const key = nul > data ? str(bytes, data, nul - data) : "";
      const label = key ? `Text chunk "${key}"` : "Text chunk";
      blocks.push({ kind: "pngtext", label, personal: true });
    } else if (type === "eXIf") {
      blocks.push({ kind: "exif", label: "EXIF — camera, date, GPS", personal: true });
    } else if (type === "tIME") {
      blocks.push({ kind: "time", label: "Last-modified timestamp", personal: true });
    } else if (type === "iCCP") {
      blocks.push({ kind: "icc", label: "ICC colour profile", personal: false });
    }
    off += 12 + length;
  }
  return { blocks, exif: null, format: "png" };
}

/* ---------- WebP ---------- */

export function scanWebp(bytes) {
  const blocks = [];
  if (str(bytes, 0, 4) !== "RIFF" || str(bytes, 8, 4) !== "WEBP") return { blocks, exif: null, format: "webp" };
  let off = 12;
  let guard = 0;
  while (off + 8 <= bytes.length && guard++ < 5000) {
    const fourcc = str(bytes, off, 4);
    const size = le32(bytes, off + 4);
    if (size > bytes.length) break;
    if (fourcc === "EXIF") blocks.push({ kind: "exif", label: "EXIF — camera, date, GPS", personal: true });
    else if (fourcc === "XMP ") blocks.push({ kind: "xmp", label: "XMP — edit history, ratings, AI tags", personal: true });
    else if (fourcc === "ICCP") blocks.push({ kind: "icc", label: "ICC colour profile", personal: false });
    off += 8 + size + (size & 1);
  }
  return { blocks, exif: null, format: "webp" };
}

/* ---------- public API ---------- */

export function sniffFormat(bytes) {
  if (!bytes || bytes.length < 12) return "unknown";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpeg";
  if (bytes[0] === 0x89 && str(bytes, 1, 3) === "PNG") return "png";
  if (str(bytes, 0, 4) === "RIFF" && str(bytes, 8, 4) === "WEBP") return "webp";
  if (str(bytes, 4, 4) === "ftyp") {
    const brand = str(bytes, 8, 4);
    if (brand === "avif" || brand === "avis") return "avif";
    if (brand === "heic" || brand === "heix" || brand === "mif1") return "heif";
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "gif";
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return "bmp";
  return "unknown";
}

/**
 * Read everything a photo carries.
 * @param {Uint8Array} bytes
 * @returns {{format:string, blocks:Array, tags:Array, gps:Object|null, orientation:number|null,
 *            personalBlocks:Array, hasMetadata:boolean, clean:boolean}}
 */
export function readMetadata(bytes) {
  const format = sniffFormat(bytes);
  let scan = { blocks: [], exif: null, format };
  if (format === "jpeg") scan = scanJpeg(bytes);
  else if (format === "png") scan = scanPng(bytes);
  else if (format === "webp") scan = scanWebp(bytes);
  else if (format === "avif" || format === "heif") scan = { blocks: [], exif: null, format };

  const exif = scan.exif || null;
  const tags = exif ? exif.tags.slice() : [];
  const gps = exif ? exif.gps : null;

  if (gps) {
    tags.unshift({ tag: "gps", name: "GPS location", value: formatGps(gps) });
  }

  const personalBlocks = scan.blocks.filter((b) => b.personal);
  return {
    format,
    blocks: scan.blocks,
    personalBlocks,
    tags,
    gps,
    orientation: exif ? exif.orientation : null,
    hasMetadata: scan.blocks.length > 0,
    clean: scan.blocks.length === 0,
  };
}

export function formatGps(gps) {
  if (!gps) return "";
  const lat = `${Math.abs(gps.lat).toFixed(5)}° ${gps.lat >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(gps.lon).toFixed(5)}° ${gps.lon >= 0 ? "E" : "W"}`;
  let out = `${lat}, ${lon}`;
  if (typeof gps.alt === "number") out += ` · ${Math.round(gps.alt)} m`;
  return out;
}

export function describeBlocks(meta) {
  if (!meta || !meta.blocks.length) return [];
  const seen = new Set();
  const out = [];
  for (const b of meta.blocks) {
    if (seen.has(b.label)) continue;
    seen.add(b.label);
    out.push(b.label);
  }
  return out;
}
