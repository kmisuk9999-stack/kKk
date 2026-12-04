export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

export function percent(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

export function replaceExt(name, ext) {
  const base = String(name || "image").replace(/\.[a-z0-9]{1,5}$/i, "");
  return `${base}.${ext}`;
}

export function baseName(name) {
  return String(name || "image").replace(/\.[a-z0-9]{1,5}$/i, "");
}

export function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

/** Make a name safe for a ZIP entry across Windows / macOS / Linux. */
export function safeName(name) {
  return String(name)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 120) || "image";
}

export function uniqueName(name, taken) {
  if (!taken.has(name)) { taken.add(name); return name; }
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let i = 2;
  let candidate = `${base}-${i}${ext}`;
  while (taken.has(candidate)) { i++; candidate = `${base}-${i}${ext}`; }
  taken.add(candidate);
  return candidate;
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}
