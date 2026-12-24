/* 밤길 core — pure functions: distance, polyline, area score, route score.
   No DOM, no network. Loaded by app.js and by test/run.html. */
(function (root) {
  "use strict";

  var R = 6371000;

  function haversine(lat1, lon1, lat2, lon2) {
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function inSeoul(lat, lon) {
    return lat > 37.42 && lat < 37.70 && lon > 126.75 && lon < 127.20;
  }

  /* Valhalla returns an encoded polyline with 6 decimal places. */
  function decodeShape(str, precision) {
    var factor = Math.pow(10, precision == null ? 6 : precision);
    var out = [], index = 0, lat = 0, lng = 0;
    while (index < str.length) {
      var vals = [];
      for (var k = 0; k < 2; k++) {
        var shift = 0, result = 0, b;
        do {
          b = str.charCodeAt(index++) - 63;
          result |= (b & 0x1f) << shift;
          shift += 5;
        } while (b >= 0x20);
        vals.push((result & 1) ? ~(result >> 1) : (result >> 1));
      }
      lat += vals[0] / factor;
      lng += vals[1] / factor;
      out.push([lat, lng]);
    }
    return out;
  }

  function densify(points, stepM) {
    if (!points || points.length === 0) return [];
    var step = stepM || 30;
    var out = [points[0]];
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1], b = points[i];
      var d = haversine(a[0], a[1], b[0], b[1]);
      var n = Math.max(1, Math.floor(d / step));
      for (var j = 1; j <= n; j++) {
        var t = j / n;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  /* ---------- area score (one neighbourhood, 0–100) ----------
     Every rule has a max weight. Items whose dataset has no coverage
     in the area (lights, or police/pharmacy when nothing is loaded)
     are taken out by the caller with `skip` and the total is scaled. */

  var AREA_RULES = [
    { key: "cctv", label: "CCTV", radius: 300, max: 30, unit: "대",
      pts: function (c) { return c >= 20 ? 30 : c >= 10 ? 24 : c >= 5 ? 16 : c >= 1 ? 8 : 0; } },
    { key: "bells", label: "안전비상벨", radius: 300, max: 20, unit: "개",
      pts: function (c) { return c >= 3 ? 20 : c >= 2 ? 14 : c >= 1 ? 8 : 0; } },
    { key: "keepers", label: "안전지킴이집", radius: 300, max: 15, unit: "곳",
      pts: function (c) { return c >= 2 ? 15 : c >= 1 ? 10 : 0; } },
    { key: "lights", label: "보안등·가로등", radius: 150, max: 15, unit: "개",
      pts: function (c) { return c >= 15 ? 15 : c >= 8 ? 11 : c >= 3 ? 7 : c >= 1 ? 3 : 0; } },
    { key: "police", label: "지구대·파출소", radius: 0, max: 15, unit: "m",
      pts: function (d) { return d <= 500 ? 15 : d <= 1000 ? 10 : d <= 2000 ? 5 : 0; } },
    { key: "pharmacy", label: "심야약국", radius: 0, max: 5, unit: "m",
      pts: function (d) { return d <= 800 ? 5 : d <= 1500 ? 3 : 0; } }
  ];

  var GRADES = [
    { min: 80, key: "great", label: "아주 든든한 밤길" },
    { min: 65, key: "good", label: "꽤 안심되는 밤길" },
    { min: 50, key: "fair", label: "조금 어두운 밤길" },
    { min: 0, key: "thin", label: "시설이 드문 밤길" }
  ];

  function gradeFor(score) {
    for (var i = 0; i < GRADES.length; i++) if (score >= GRADES[i].min) return GRADES[i];
    return GRADES[GRADES.length - 1];
  }

  /* input: { cctv:n, bells:n, keepers:n, lights:n|null, policeDist:m|null, pharmacyDist:m|null }
     Null (or undefined) means "이 동네는 데이터가 없음" → excluded and scaled. */
  /* input uses policeDist / pharmacyDist; rules are keyed police / pharmacy */
  function valueFor(input, key) {
    if (key === "police") return input.policeDist !== undefined ? input.policeDist : input.police;
    if (key === "pharmacy") return input.pharmacyDist !== undefined ? input.pharmacyDist : input.pharmacy;
    return input[key];
  }

  function areaScore(input) {
    var got = 0, max = 0, rows = [];
    for (var i = 0; i < AREA_RULES.length; i++) {
      var rule = AREA_RULES[i];
      var value = valueFor(input, rule.key);
      var missing = value === null || value === undefined || (rule.key === "lights" && input.lightData === false);
      if (missing) {
        rows.push({ key: rule.key, label: rule.label, value: null, pts: null, max: rule.max, unit: rule.unit, radius: rule.radius });
        continue;
      }
      var pts = rule.pts(Number(value));
      got += pts; max += rule.max;
      rows.push({ key: rule.key, label: rule.label, value: value, pts: pts, max: rule.max, unit: rule.unit, radius: rule.radius });
    }
    var score = max > 0 ? Math.round(100 * got / max) : 0;
    var grade = gradeFor(score);
    return { score: score, grade: grade, rows: rows, got: got, max: max };
  }

  /* ---------- route score (0–100) ----------
     stats: { km, cctv, bells, keepers, lights (null if no coverage),
              policeDist, pharmacyDist } */

  var ROUTE_RULES = [
    { key: "cctv", label: "CCTV", max: 30, base: "km",
      pts: function (v) { return v >= 25 ? 30 : v >= 18 ? 25 : v >= 12 ? 20 : v >= 7 ? 13 : v >= 3 ? 7 : 0; },
      perKm: true, fmt: "60m 안 {n}대" },
    { key: "bells", label: "안전비상벨", max: 20, base: "km",
      pts: function (v) { return v >= 5 ? 20 : v >= 3 ? 16 : v >= 2 ? 11 : v >= 1 ? 6 : 0; },
      perKm: true, fmt: "60m 안 {n}개" },
    { key: "keepers", label: "안전지킴이집", max: 15, base: "count",
      pts: function (v) { return v >= 2 ? 15 : v >= 1 ? 10 : 0; },
      perKm: false, fmt: "60m 안 {n}곳" },
    { key: "lights", label: "보안등·가로등", max: 15, base: "km",
      pts: function (v) { return v >= 45 ? 15 : v >= 30 ? 12 : v >= 15 ? 8 : v >= 5 ? 4 : 0; },
      perKm: true, fmt: "60m 안 {n}개" },
    { key: "police", label: "지구대·파출소", max: 15, base: "dist",
      pts: function (d) { return d <= 200 ? 15 : d <= 400 ? 11 : d <= 700 ? 7 : d <= 1200 ? 4 : 0; },
      fmt: "가장 가까운 곳 {d}" },
    { key: "pharmacy", label: "심야약국", max: 5, base: "dist",
      pts: function (d) { return d <= 300 ? 5 : d <= 800 ? 3 : d <= 1500 ? 1 : 0; },
      fmt: "가장 가까운 곳 {d}" }
  ];

  function routeScore(stats) {
    var got = 0, max = 0, rows = [];
    var km = Math.max(0.05, Number(stats.km) || 0.05);
    for (var i = 0; i < ROUTE_RULES.length; i++) {
      var rule = ROUTE_RULES[i];
      var raw = valueFor(stats, rule.key);
      if (raw === null || raw === undefined) {
        rows.push({ key: rule.key, label: rule.label, value: null, pts: null, max: rule.max, fmt: rule.fmt });
        continue;
      }
      var v = rule.perKm ? raw / km : raw;
      var pts = rule.pts(v);
      got += pts; max += rule.max;
      rows.push({ key: rule.key, label: rule.label, value: raw, pts: pts, max: rule.max, fmt: rule.fmt, per: rule.perKm ? v : null });
    }
    var score = max > 0 ? Math.round(100 * got / max) : 0;
    return { score: score, grade: gradeFor(score), rows: rows, got: got, max: max };
  }

  function fmtDist(m) {
    if (m == null || !isFinite(m)) return "—";
    if (m < 1000) return Math.max(0, Math.round(m / 10) * 10) + "m";
    return (m / 1000).toFixed(m < 10000 ? 1 : 0) + "km";
  }

  function fmtTime(sec) {
    if (sec == null || !isFinite(sec)) return "—";
    var min = Math.round(sec / 60);
    if (min < 60) return min + "분";
    return Math.floor(min / 60) + "시간 " + (min % 60) + "분";
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  root.BamgilCore = {
    haversine: haversine,
    inSeoul: inSeoul,
    decodeShape: decodeShape,
    densify: densify,
    AREA_RULES: AREA_RULES,
    ROUTE_RULES: ROUTE_RULES,
    GRADES: GRADES,
    gradeFor: gradeFor,
    areaScore: areaScore,
    routeScore: routeScore,
    fmtDist: fmtDist,
    fmtTime: fmtTime,
    clamp: clamp
  };
})(typeof window !== "undefined" ? window : globalThis);
