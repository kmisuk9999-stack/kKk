/* 밤길 app.js — map, layers, area score, route compare, card, share.
   Data is loaded from ./data/*.js (generated from public datasets). */
(function () {
  "use strict";

  var Core = window.BamgilCore;
  var META = window.BAMGIL_META || { layers: {} };
  if (!Core || !window.L) return;

  var CELL = 0.002;             // grid cell for spatial queries (~220m)
  var TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  var VALHALLA = "https://valhalla1.openstreetmap.de/route";
  var COLOR = { cctv: "#6cc4ff", bells: "#ff8a73", police: "#5fe3b6", keepers: "#c59cff", pharmacy: "#ffc857", lights: "#ffe9a8" };

  var HUBS = {
    gangnam: { name: "강남역", lat: 37.4979, lng: 127.0276 },
    seocho: { name: "서초역", lat: 37.4923, lng: 127.0077 },
    bangbae: { name: "방배역", lat: 37.4812, lng: 126.9977 },
    hongdae: { name: "홍대입구역", lat: 37.5572, lng: 126.9245 },
    konkuk: { name: "건대입구역", lat: 37.5404, lng: 127.0692 },
    cityhall: { name: "서울시청", lat: 37.5665, lng: 126.9780 }
  };

  var LAYERS = {
    cctv: { file: "./data/cctv.js", radius: [0.9, 1.3, 1.8, 2.4, 3.0] },
    bells: { file: "./data/bells.js", radius: [1.0, 1.5, 2.2, 2.9, 3.6] },
    lights: { file: "./data/lights.js", radius: [0.9, 1.2, 1.6, 2.1, 2.6] },
    keepers: { file: "./data/keepers.js", radius: [2.0, 2.6, 3.6, 4.4, 5.2] },
    pharmacy: { file: "./data/pharmacy.js", radius: [2.4, 3.0, 4.0, 4.8, 5.6] },
    police: { file: "./data/police.js", radius: [2.6, 3.2, 4.2, 5.0, 5.8] }
  };
  var DRAW_ORDER = ["lights", "cctv", "bells", "keepers", "pharmacy", "police"];
  var HIT_ORDER = ["police", "pharmacy", "keepers", "bells", "cctv", "lights"];

  var state = {
    map: null,
    canvas: null, ctx: null, dpr: 1,
    loaded: {}, points: {}, grids: {},
    visible: { cctv: true, bells: true, police: true, keepers: true, pharmacy: true, lights: false },
    myPos: null, myMarker: null,
    picking: null, pickBtns: [],
    from: null, to: null, fromMarker: null, toMarker: null,
    routeLines: [], routeBusy: false, routeResult: null,
    area: null
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return (n == null ? "—" : Number(n).toLocaleString("ko-KR")); }

  var toastTimer = null;
  function toast(msg) {
    var el = $("toast"); if (!el) return;
    el.textContent = msg; el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }

  var statusTimer = null;
  function mapStatus(msg, sticky) {
    var el = $("mapStatus"); if (!el) return;
    if (!msg) { el.classList.remove("show"); return; }
    el.innerHTML = msg; el.classList.add("show");
    clearTimeout(statusTimer);
    if (!sticky) statusTimer = setTimeout(function () { el.classList.remove("show"); }, 4200);
  }

  /* ---------------- load layer data ---------------- */
  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("load " + src)); };
      document.head.appendChild(s);
    });
  }

  function buildGrid(key) {
    var pts = state.points[key].pts, grid = new Map();
    for (var i = 0; i < pts.length; i++) {
      var k = Math.floor((pts[i][0] / 1e5) / CELL) + ":" + Math.floor((pts[i][1] / 1e5) / CELL);
      var arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(i);
    }
    state.grids[key] = grid;
  }

  function loadLayer(key) {
    var def = LAYERS[key];
    return loadScriptOnce(def.file).then(function () {
      var name = "BAMGIL_" + key.toUpperCase();
      var block = window[name];
      if (!block || !block.pts) throw new Error("no data " + key);
      state.points[key] = block;
      buildGrid(key);
      state.loaded[key] = true;
      var countEl = document.querySelector('[data-count="' + key + '"]');
      if (countEl) countEl.textContent = fmt(block.pts.length) + "곳";
      return key;
    }).catch(function (err) {
      var countEl = document.querySelector('[data-count="' + key + '"]');
      if (countEl) countEl.textContent = "불러오기 실패";
      if (window.console) console.warn("밤길 layer failed", key, err);
      return null;
    });
  }

  /* ---------------- spatial queries ---------------- */
  function queryRadius(key, lat, lng, r) {
    var grid = state.grids[key], block = state.points[key];
    if (!grid || !block) return [];
    var pts = block.pts, out = [];
    var n = Math.ceil(r / 111000 / CELL) + 1;
    var cy = Math.floor(lat / CELL), cx = Math.floor(lng / CELL);
    for (var dy = -n; dy <= n; dy++) {
      for (var dx = -n; dx <= n; dx++) {
        var arr = grid.get((cy + dy) + ":" + (cx + dx));
        if (!arr) continue;
        for (var j = 0; j < arr.length; j++) {
          var i = arr[j], p = pts[i];
          if (Core.haversine(lat, lng, p[0] / 1e5, p[1] / 1e5) <= r) out.push(i);
        }
      }
    }
    return out;
  }

  function nearestPoint(key, lat, lng) {
    var block = state.points[key];
    if (!block) return null;
    var pts = block.pts, best = -1, bestD = Infinity;
    for (var i = 0; i < pts.length; i++) {
      var d = Core.haversine(lat, lng, pts[i][0] / 1e5, pts[i][1] / 1e5);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best < 0 ? null : { index: best, dist: bestD, p: pts[best] };
  }

  /* ---------------- map & canvas ---------------- */
  function initMap() {
    var start = { lat: 37.4979, lng: 127.0276, z: 15 };
    var m = /^#(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+)$/.exec(location.hash || "");
    if (m) {
      var la = parseFloat(m[1]), lo = parseFloat(m[2]), z = parseInt(m[3], 10);
      if (Core.inSeoul(la, lo) || (la > -90 && la < 90 && lo > -180 && lo < 180)) { start = { lat: la, lng: lo, z: Math.max(11, Math.min(19, z)) }; }
    }
    state.map = L.map("map", {
      center: [start.lat, start.lng], zoom: start.z,
      minZoom: 11, maxZoom: 19, zoomAnimation: false, fadeAnimation: true,
      zoomControl: false, attributionControl: true
    });
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(state.map);
    L.control.zoom({ position: "bottomright" }).addTo(state.map);

    var pane = state.map.getPanes().overlayPane;
    var canvas = L.DomUtil.create("canvas", "bg-canvas");
    canvas.style.position = "absolute";
    canvas.style.pointerEvents = "none";
    pane.appendChild(canvas);
    state.canvas = canvas;
    state.ctx = canvas.getContext("2d");

    state.map.on("moveend", onMapMoved);
    state.map.on("zoomend", onMapMoved);
    state.map.on("resize", drawMap);
    state.map.on("click", onMapClick);

    onMapMoved();
  }

  function onMapMoved() {
    drawMap();
    updateArea();
    rememberHash();
    markHubChips();
  }

  function rememberHash() {
    var c = state.map.getCenter(), z = Math.round(state.map.getZoom());
    if (history.replaceState) {
      history.replaceState(null, "", "#" + c.lat.toFixed(5) + "," + c.lng.toFixed(5) + "," + z);
    }
  }

  function markHubChips() {
    var c = state.map.getCenter();
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-hub]"), function (b) {
      var la = parseFloat(b.getAttribute("data-lat")), lo = parseFloat(b.getAttribute("data-lng"));
      b.setAttribute("aria-pressed", Core.haversine(c.lat, c.lng, la, lo) < 500 ? "true" : "false");
    });
  }

  function radiusFor(key, z) {
    var r = LAYERS[key].radius;
    if (z <= 12) return r[0];
    if (z === 13) return r[1];
    if (z === 14) return r[1] + (r[2] - r[1]) * 0.5;
    if (z === 15) return r[2];
    if (z === 16) return r[3];
    return r[4];
  }

  function drawMap() {
    var map = state.map; if (!map || !state.ctx) return;
    var size = map.getSize();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (state.canvas.width !== Math.round(size.x * dpr) || state.canvas.height !== Math.round(size.y * dpr)) {
      state.canvas.width = Math.round(size.x * dpr);
      state.canvas.height = Math.round(size.y * dpr);
      state.canvas.style.width = size.x + "px";
      state.canvas.style.height = size.y + "px";
    }
    L.DomUtil.setPosition(state.canvas, map.containerPointToLayerPoint([0, 0]));
    var ctx = state.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.x, size.y);

    var bounds = map.getBounds().pad(0.08);
    var sw = bounds.getSouthWest(), ne = bounds.getNorthEast();
    var sLa = sw.lat, nLa = ne.lat, wLo = sw.lng, eLo = ne.lng;
    var z = Math.round(map.getZoom());

    for (var d = 0; d < DRAW_ORDER.length; d++) {
      var key = DRAW_ORDER[d];
      if (!state.visible[key] || !state.loaded[key]) continue;
      var pts = state.points[key].pts, r = radiusFor(key, z), col = COLOR[key];
      var sparse = key === "police" || key === "pharmacy" || key === "keepers";
      var alpha = key === "lights" ? 0.55 : key === "cctv" ? 0.78 : key === "bells" ? 0.9 : 1;

      // 그리기용 좌표를 한 번만 계산한다
      var xy = new Float32Array(pts.length * 2);
      var n = 0;
      for (var i = 0; i < pts.length; i++) {
        var la = pts[i][0] / 1e5, lo = pts[i][1] / 1e5;
        if (la < sLa || la > nLa || lo < wLo || lo > eLo) continue;
        var p = map.latLngToContainerPoint([la, lo]);
        xy[n * 2] = p.x; xy[n * 2 + 1] = p.y; n++;
      }
      if (!n) continue;

      if (sparse) {
        // dark ring + colour core
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = "#081020";
        for (var a = 0; a < n; a++) {
          var ax = xy[a * 2], ay = xy[a * 2 + 1];
          ctx.beginPath(); ctx.arc(ax, ay, r + 1.6, 0, 6.2832); ctx.fill();
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        for (var b = 0; b < n; b++) {
          var bx = xy[b * 2], by = xy[b * 2 + 1];
          ctx.beginPath(); ctx.arc(bx, by, r, 0, 6.2832); ctx.fill();
        }
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.beginPath();
        for (var c = 0; c < n; c++) {
          var cx = xy[c * 2], cy = xy[c * 2 + 1];
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, 6.2832);
        }
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    }

    // labels (second pass using original indices)
    drawLabels(z, sLa, nLa, wLo, eLo);
  }

  /* labels are drawn in a separate pass so dots never cover text */
  function drawLabels(z, sLa, nLa, wLo, eLo) {
    if (z < 15) return;
    var ctx = state.ctx, map = state.map;
    var keys = z >= 17 ? ["pharmacy", "police", "keepers"] : ["pharmacy", "police"];
    ctx.font = "600 11px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.textBaseline = "middle";
    var size = map.getSize();
    var placed = [];
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      if (!state.visible[key] || !state.loaded[key]) continue;
      var pts = state.points[key].pts, maxLabels = key === "police" ? 40 : key === "pharmacy" ? 30 : 25;
      var drawn = 0;
      for (var i = 0; i < pts.length && drawn < maxLabels; i++) {
        var la = pts[i][0] / 1e5, lo = pts[i][1] / 1e5;
        if (la < sLa || la > nLa || lo < wLo || lo > eLo) continue;
        var p = map.latLngToContainerPoint([la, lo]);
        if (p.x < -40 || p.y < -20 || p.x > size.x + 40 || p.y > size.y + 20) continue;
        var name = pts[i][2];
        var w = ctx.measureText(name).width + 8;
        var x = p.x + 8, y = p.y - 2;
        if (x + w > size.x - 4) x = p.x - 8 - w;
        var box = [x, y - 8, x + w, y + 8];
        var clash = false;
        for (var q = 0; q < placed.length; q++) {
          var b = placed[q];
          if (!(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3])) { clash = true; break; }
        }
        if (clash) continue;
        placed.push(box);
        ctx.lineWidth = 3.4; ctx.strokeStyle = "rgba(6,11,22,.92)";
        ctx.strokeText(name, x, y);
        ctx.fillStyle = key === "police" ? "#b6f7e1" : key === "pharmacy" ? "#ffe08a" : "#e3d1ff";
        ctx.fillText(name, x, y);
        drawn++;
      }
    }
  }

  /* ---------------- feature info on tap ---------------- */
  function onMapClick(e) {
    if (state.picking) {
      var which = state.picking;
      setPicking(null);
      setRoutePoint(which, e.latlng.lat, e.latlng.lng, "지도에서 찍은 지점");
      return;
    }
    var map = state.map;
    var mpp = 156543.03392 * Math.cos(e.latlng.lat * Math.PI / 180) / Math.pow(2, map.getZoom());
    var rMeters = mpp * 18;
    var clickPt = map.latLngToContainerPoint(e.latlng);
    var best = null;
    for (var h = 0; h < HIT_ORDER.length; h++) {
      var key = HIT_ORDER[h];
      if (!state.visible[key] || !state.loaded[key]) continue;
      var ids = queryRadius(key, e.latlng.lat, e.latlng.lng, rMeters);
      var pts = state.points[key].pts;
      for (var j = 0; j < ids.length; j++) {
        var p = pts[ids[j]];
        var sp = map.latLngToContainerPoint([p[0] / 1e5, p[1] / 1e5]);
        var dx = sp.x - clickPt.x, dy = sp.y - clickPt.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d <= 16 && (!best || d < best.d)) best = { key: key, index: ids[j], d: d };
      }
      if (best) break;
    }
    if (best) showFeature(best.key, best.index);
    else hideFeature();
  }

  function guName(guIdx) {
    var d = META.districts || [];
    return (guIdx >= 0 && d[guIdx]) ? d[guIdx] : "";
  }

  function showFeature(key, i) {
    var el = $("feature"); if (!el) return;
    var p = state.points[key].pts[i];
    var title = "", body = "", col = COLOR[key];
    if (key === "police") {
      title = p[2];
      body = '<span class="k">관할</span> ' + esc(p[4]) + "경찰서<br>" +
        '<span class="k">주소</span> ' + esc(p[5]) +
        (p[6] ? '<br><span class="k">좌표</span> 도로명주소 기준 근사 위치' : "");
    } else if (key === "pharmacy") {
      title = p[2] + " · 심야약국";
      body = '<span class="k">운영</span> 밤 10시~새벽 1시 (' + esc(p[4]) + ")<br>" +
        (p[3] ? '<span class="k">전화</span> ' + esc(p[3]) + "<br>" : "") +
        '<span class="k">주소</span> ' + esc(p[5]);
    } else if (key === "keepers") {
      title = p[2] + " · 안심지킴이집";
      body = (p[3] ? '<span class="k">전화</span> ' + esc(p[3]) + "<br>" : "") +
        (p[4] ? '<span class="k">관할</span> ' + esc(p[4]) + "<br>" : "") +
        '<span class="k">주소</span> ' + esc(p[5]);
    } else if (key === "bells") {
      var bt = state.points.bells.t || [];
      title = "안전비상벨";
      body = '<span class="k">설치</span> ' + esc(bt[p[2]] || "기타") + " · " + (p[3] ? "경찰 연계" : "경찰 미연계") +
        (guName(p[4]) ? '<br><span class="k">지역</span> ' + guName(p[4]) : "");
    } else if (key === "cctv") {
      var cp = state.points.cctv.p || [];
      title = "CCTV";
      body = '<span class="k">용도</span> ' + esc(cp[p[2]] || "") + " · " + (p[4] || 1) + "대" +
        (guName(p[3]) ? '<br><span class="k">지역</span> ' + guName(p[3]) : "");
    } else if (key === "lights") {
      var ls = state.points.lights.s || [];
      title = "보안등·가로등";
      body = '<span class="k">출처</span> ' + esc(ls[p[2]] || "");
    }
    el.innerHTML = '<div class="feature__head"><span class="feature__dot" style="background:' + col + '"></span>' +
      esc(title) + '<button class="feature__close" type="button" aria-label="정보 닫기">×</button></div>' +
      '<div class="feature__body">' + body + "</div>";
    el.classList.add("show");
    el.querySelector(".feature__close").addEventListener("click", hideFeature);
  }

  function hideFeature() {
    var el = $("feature"); if (el) el.classList.remove("show");
  }

  /* ---------------- area score ---------------- */
  function computeArea(lat, lng) {
    if (!Core.inSeoul(lat, lng)) return { outside: true, lat: lat, lng: lng };
    var res = { lat: lat, lng: lng };
    res.cctv = state.loaded.cctv ? queryRadius("cctv", lat, lng, 300).length : null;
    res.bells = state.loaded.bells ? queryRadius("bells", lat, lng, 300).length : null;
    res.keepers = state.loaded.keepers ? queryRadius("keepers", lat, lng, 300).length : null;
    if (state.loaded.lights) {
      res.lightData = queryRadius("lights", lat, lng, 1000).length > 0;
      res.lights = res.lightData ? queryRadius("lights", lat, lng, 150).length : null;
    } else {
      res.lightData = null;
      res.lights = null;
    }
    if (state.loaded.police) {
      var np = nearestPoint("police", lat, lng);
      res.nearestPolice = np; res.policeDist = np ? np.dist : null;
    } else res.policeDist = null;
    if (state.loaded.pharmacy) {
      var nph = nearestPoint("pharmacy", lat, lng);
      res.nearestPharmacy = nph; res.pharmacyDist = nph ? nph.dist : null;
    } else res.pharmacyDist = null;
    res.score = Core.areaScore(res);
    return res;
  }

  function areaLabel(lat, lng, outside) {
    if (outside) return "서울 밖";
    if (state.myPos && Core.haversine(lat, lng, state.myPos.lat, state.myPos.lng) < 500) return "내 위치 주변";
    var best = null, bestD = Infinity;
    Object.keys(HUBS).forEach(function (k) {
      var h = HUBS[k], d = Core.haversine(lat, lng, h.lat, h.lng);
      if (d < bestD) { bestD = d; best = h; }
    });
    if (best && bestD < 2500) return best.name + " 일대";
    return "지도 중심 일대";
  }

  function updateArea() {
    var map = state.map; if (!map) return;
    var c = map.getCenter();
    var area = computeArea(c.lat, c.lng);
    state.area = area;
    var areaEl = $("areaName"); if (areaEl) areaEl.textContent = areaLabel(c.lat, c.lng, area.outside);

    if (area.outside) {
      $("scoreNum").textContent = "—";
      $("scoreGrade").textContent = "서울 밖";
      $("scoreGrade").className = "grade";
      $("scoreList").innerHTML = '<li style="display:block;color:var(--ink-3)">이 지도는 서울 공공데이터만 담고 있어요. 서울 안으로 이동하면 점수를 계산합니다.</li>';
      $("nearName").textContent = "—";
      $("nearDist").textContent = "서울 밖";
      return;
    }
    if (!state.loaded.cctv) return; // wait for data

    var sc = area.score;
    var numEl = $("scoreNum");
    numEl.textContent = String(sc.score);
    var gEl = $("scoreGrade");
    gEl.textContent = sc.grade.label;
    gEl.className = "grade grade--" + sc.grade.key;

    var html = "";
    sc.rows.forEach(function (row) {
      var col = COLOR[row.key] || "#ffc857";
      var valueText, ptsText;
      if (row.value === null || row.pts === null) {
        valueText = "자료 없음"; ptsText = '<span class="sp">—</span>';
      } else {
        if (row.key === "police" || row.key === "pharmacy") {
          valueText = "가장 가까운 곳 " + Core.fmtDist(row.value);
        } else {
          valueText = row.radius + "m 안 " + fmt(row.value) + row.unit;
        }
        ptsText = '<span class="sp"><b>' + row.pts + '</b>/' + row.max + "</span>";
      }
      var pct = row.pts === null ? 0 : Math.round(100 * row.pts / row.max);
      html += "<li>" +
        '<span class="sl">' + esc(row.label) + "</span>" +
        '<span class="sv"><b>' + valueText + '</b><span class="bar"><i style="width:' + pct + "%;--c:" + col + '"></i></span></span>' +
        ptsText + "</li>";
    });
    $("scoreList").innerHTML = html;

    var np = area.nearestPolice;
    if (np) {
      $("nearName").textContent = np.p[2];
      $("nearDist").textContent = Core.fmtDist(np.dist) + " · " + np.p[4] + "경찰서" + (np.p[6] ? " · 근사 위치" : "");
    } else {
      $("nearName").textContent = "—";
      $("nearDist").textContent = "데이터를 불러오지 못했어요";
    }
  }

  /* ---------------- GPS ---------------- */
  function useGps(after) {
    if (!navigator.geolocation) { mapStatus("이 브라우저는 위치 기능을 지원하지 않아요."); return; }
    mapStatus("위치를 확인하는 중…", true);
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude, lng = pos.coords.longitude;
      state.myPos = { lat: lat, lng: lng };
      placeMyMarker();
      state.map.setView([lat, lng], 16);
      mapStatus("내 위치 주변을 보고 있어요.");
      updateArea();
      if (after) after();
    }, function () {
      mapStatus("위치를 가져오지 못했어요. 브라우저 위치 권한을 확인해 주세요.");
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }

  function placeMyMarker() {
    if (!state.myPos) return;
    var icon = L.divIcon({ className: "", html: '<div class="pin pin--me"><span></span></div>', iconSize: [26, 26], iconAnchor: [13, 13] });
    if (state.myMarker) state.myMarker.setLatLng([state.myPos.lat, state.myPos.lng]);
    else state.myMarker = L.marker([state.myPos.lat, state.myPos.lng], { icon: icon, interactive: false, zIndexOffset: 800 }).addTo(state.map);
  }

  /* ---------------- route compare ---------------- */
  function setPicking(which) {
    state.picking = which;
    var mapEl = $("map");
    if (mapEl) mapEl.classList.toggle("bg-picking", !!which);
    Array.prototype.forEach.call(document.querySelectorAll("[data-pick]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-pick") === which ? "true" : "false");
    });
    if (which) mapStatus("지도에서 <b>" + (which === "from" ? "출발지" : "도착지") + "</b>를 눌러 주세요. (Esc로 취소)", true);
    else mapStatus("");
  }

  function routePointLabel(p) {
    return p.label + " · " + p.lat.toFixed(4) + ", " + p.lng.toFixed(4);
  }

  function setRoutePoint(which, lat, lng, label) {
    var pt = { lat: lat, lng: lng, label: label };
    state[which] = pt;
    var icon = L.divIcon({ className: "", html: '<div class="pin pin--' + which + '"><span>' + (which === "from" ? "출" : "도") + "</span></div>", iconSize: [26, 26], iconAnchor: [13, 24] });
    var mk = state[which + "Marker"];
    if (mk) mk.setLatLng([lat, lng]); else state[which + "Marker"] = L.marker([lat, lng], { icon: icon, zIndexOffset: 700 }).addTo(state.map);
    var picked = $(which + "Picked");
    if (picked) picked.innerHTML = "<b>" + esc(routePointLabel(pt)) + "</b>";
    var sel = $(which + "Sel"); if (sel) sel.value = "";
    clearRouteDrawing();
  }

  function clearRoutePoint(which) {
    state[which] = null;
    if (state[which + "Marker"]) { state.map.removeLayer(state[which + "Marker"]); state[which + "Marker"] = null; }
    var picked = $(which + "Picked");
    if (picked) picked.textContent = "아직 정하지 않았어요";
  }

  function clearRouteDrawing() {
    state.routeLines.forEach(function (l) { state.map.removeLayer(l); });
    state.routeLines = [];
    state.routeResult = null;
    var out = $("routeOut");
    if (out) out.innerHTML = '<p class="route-empty">출발과 도착을 정하면 두 갈래 길의 시간과 안전 지수를 비교해 드려요.</p>';
  }

  function clearRouteAll() {
    clearRoutePoint("from"); clearRoutePoint("to");
    clearRouteDrawing();
    $("fromSel").value = ""; $("toSel").value = "";
    setPicking(null);
  }

  function handleSelect(which) {
    var sel = $(which + "Sel"); if (!sel) return;
    var v = sel.value;
    if (!v) { clearRoutePoint(which); return; }
    if (v === "my") {
      if (state.myPos) { setRoutePoint(which, state.myPos.lat, state.myPos.lng, "내 위치"); sel.value = v; }
      else useGps(function () { setRoutePoint(which, state.myPos.lat, state.myPos.lng, "내 위치"); sel.value = v; });
      return;
    }
    var h = HUBS[v];
    if (h) { setRoutePoint(which, h.lat, h.lng, h.name); sel.value = v; }
  }

  function fetchValhalla(locations, timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000);
    var body = {
      locations: locations.map(function (p) { return { lat: p.lat, lon: p.lng }; }),
      costing: "pedestrian",
      alternates: locations.length === 2 ? 2 : 0,
      directions_options: { units: "kilometers", language: "ko-KR" }
    };
    return fetch(VALHALLA, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: ctrl.signal
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("route " + r.status);
      return r.json();
    }).catch(function (err) { clearTimeout(timer); throw err; });
  }

  function parseCandidates(data) {
    var trips = [];
    if (data && data.trip) trips.push(data.trip);
    if (data && data.alternates) data.alternates.forEach(function (a) { if (a && a.trip) trips.push(a.trip); });
    return trips.map(function (trip) {
      var leg = trip.legs && trip.legs[0];
      if (!leg || !leg.shape) return null;
      var coords = Core.decodeShape(leg.shape, 6);
      return { coords: coords, km: trip.summary.length, time: trip.summary.time, kind: "route" };
    }).filter(Boolean);
  }

  function routeStats(cand) {
    var samples = Core.densify(cand.coords, 30);
    var counts = { cctv: 0, bells: 0, keepers: 0, lights: 0 };
    ["cctv", "bells", "keepers", "lights"].forEach(function (key) {
      if (!state.loaded[key]) { counts[key] = null; return; }
      var set = new Set();
      for (var s = 0; s < samples.length; s++) {
        var ids = queryRadius(key, samples[s][0], samples[s][1], 60);
        for (var j = 0; j < ids.length; j++) set.add(ids[j]);
      }
      counts[key] = set.size;
    });
    // is lighting data available along this route?
    var mid = samples[Math.floor(samples.length / 2)];
    var lightNear = state.loaded.lights ? queryRadius("lights", mid[0], mid[1], 1500).length : 0;
    var lightData = state.loaded.lights ? lightNear > 0 : false;
    if (!lightData) counts.lights = null;

    var policeDist = null, pharmacyDist = null;
    if (state.loaded.police) {
      policeDist = Infinity;
      var pol = state.points.police.pts;
      for (var p = 0; p < pol.length; p++) {
        for (var s2 = 0; s2 < samples.length; s2 += 2) {
          var d = Core.haversine(samples[s2][0], samples[s2][1], pol[p][0] / 1e5, pol[p][1] / 1e5);
          if (d < policeDist) policeDist = d;
        }
      }
      if (!isFinite(policeDist)) policeDist = null;
    }
    if (state.loaded.pharmacy) {
      pharmacyDist = Infinity;
      var ph = state.points.pharmacy.pts;
      for (var q = 0; q < ph.length; q++) {
        for (var s3 = 0; s3 < samples.length; s3 += 2) {
          var d2 = Core.haversine(samples[s3][0], samples[s3][1], ph[q][0] / 1e5, ph[q][1] / 1e5);
          if (d2 < pharmacyDist) pharmacyDist = d2;
        }
      }
      if (!isFinite(pharmacyDist)) pharmacyDist = null;
    }
    cand.stats = { km: cand.km, cctv: counts.cctv, bells: counts.bells, keepers: counts.keepers, lights: counts.lights, policeDist: policeDist, pharmacyDist: pharmacyDist };
    cand.score = Core.routeScore(cand.stats);
    return cand;
  }

  function nearestPoliceToRoute(cand) {
    if (!state.loaded.police) return null;
    var mid = cand.coords[Math.floor(cand.coords.length / 2)];
    var near = nearestPoint("police", mid[0], mid[1]);
    if (near && near.dist <= 1200) return near;
    return null;
  }

  function routeStatsLine(st) {
    var parts = [];
    if (st.cctv !== null) parts.push("CCTV <b>" + fmt(st.cctv) + "대</b>");
    if (st.bells !== null) parts.push("비상벨 <b>" + fmt(st.bells) + "개</b>");
    if (st.lights !== null) parts.push("보안등 <b>" + fmt(st.lights) + "개</b>");
    if (st.keepers !== null) parts.push("안심지킴이집 <b>" + fmt(st.keepers) + "곳</b>");
    if (st.policeDist !== null) parts.push("파출소 <b>" + Core.fmtDist(st.policeDist) + "</b>");
    if (st.pharmacyDist !== null) parts.push("심야약국 <b>" + Core.fmtDist(st.pharmacyDist) + "</b>");
    return parts.map(function (p) { return "<span>" + p + "</span>"; }).join("");
  }

  function routeCard(cand, role) {
    var s = cand.score;
    var cls = role === "safe" ? "rt rt--safe" : "rt";
    var badge = role === "safe" ? "안심 경로" : "최단 경로";
    var title = role === "safe" ? (cand.kind === "via" ? "파출소 지나는 길" : "CCTV·비상벨 많은 길") : "가장 짧은 길";
    if (role === "safe" && cand.kind === "via" && cand.viaName) title = cand.viaName + " 앞을 지나는 길";
    return '<div class="' + cls + '" data-role="' + role + '">' +
      '<div class="rt__head"><span class="rt__badge">' + badge + "</span><b>" + esc(title) + "</b>" +
      '<span class="rt__score">안전 지수 <b>' + s.score + "</b>/100</span></div>" +
      '<div class="rt__meta"><span>도보 ' + Core.fmtTime(cand.time) + "</span><span>" + cand.km.toFixed(2) + "km</span><span>" + esc(s.grade.label) + "</span></div>" +
      '<div class="rt__stats">' + routeStatsLine(cand.stats) + "</div>" +
      "</div>";
  }

  function drawRouteLines(shortest, safest) {
    state.routeLines.forEach(function (l) { state.map.removeLayer(l); });
    state.routeLines = [];
    var all = [];
    function addLine(coords, color, weight, opacity, dash) {
      var latlngs = coords.map(function (c) { return [c[0], c[1]]; });
      all = all.concat(latlngs);
      var casing = L.polyline(latlngs, { color: "#060b16", weight: weight + 5, opacity: 0.7, interactive: false });
      var line = L.polyline(latlngs, { color: color, weight: weight, opacity: opacity, dashArray: dash || null, interactive: false });
      casing.addTo(state.map); line.addTo(state.map);
      state.routeLines.push(casing, line);
    }
    addLine(shortest.coords, "#9fb0d6", 4, 0.95);
    if (safest && safest !== shortest) addLine(safest.coords, "#ffc857", 5, 1);
    if (all.length) state.map.fitBounds(L.latLngBounds(all), { padding: [34, 34] });
  }

  function compareRoutes() {
    if (state.routeBusy) return;
    if (!state.from || !state.to) {
      var out0 = $("routeOut");
      out0.innerHTML = '<p class="route-empty">출발과 도착을 먼저 정해 주세요.</p>';
      mapStatus("출발과 도착을 먼저 정해 주세요.");
      return;
    }
    state.routeBusy = true;
    var btn = $("routeBtn"); btn.disabled = true;
    var out = $("routeOut");
    out.innerHTML = '<p class="route-empty">도보 경로를 불러오는 중…</p>';
    clearRouteLinesOnly();

    var from = state.from, to = state.to;
    fetchValhalla([from, to]).then(function (data) {
      var cands = parseCandidates(data);
      if (!cands.length) throw new Error("no route");
      cands.forEach(routeStats);
      var shortest = cands.slice().sort(function (a, b) { return a.km - b.km; })[0];
      var ranked = cands.slice().sort(function (a, b) { return (b.score.score - a.score.score) || (a.km - b.km); });
      var safest = ranked[0];

      if (safest === shortest) {
        var near = nearestPoliceToRoute(shortest);
        if (near) {
          return fetchValhalla([from, { lat: near.p[0] / 1e5, lng: near.p[1] / 1e5 }, to], 18000).then(function (viaData) {
            var viaCands = parseCandidates(viaData).filter(function (c) { return c.km <= shortest.km * 1.45; });
            if (viaCands.length) {
              var via = viaCands[0];
              via.kind = "via"; via.viaName = near.p[2];
              routeStats(via);
              if (via.score.score > shortest.score.score) {
                safest = via;
              }
            }
            return { shortest: shortest, safest: safest, cands: cands };
          }).catch(function () { return { shortest: shortest, safest: shortest, cands: cands }; });
        }
      }
      return { shortest: shortest, safest: safest, cands: cands };
    }).then(function (res) {
      state.routeResult = res;
      var shortest = res.shortest, safest = res.safest;
      var html = routeCard(shortest, "shortest");
      if (safest !== shortest) html += routeCard(safest, "safe");

      var verdict;
      if (safest !== shortest) {
        var diff = safest.score.score - shortest.score.score;
        var dk = (safest.km - shortest.km);
        var timeS = Math.round(safest.time - shortest.time);
        verdict = "<b>안심 경로</b>가 최단 경로보다 안전 지수가 " + diff + "점 높아요. " +
          (dk > 0.02 ? "거리는 " + dk.toFixed(2) + "km, 시간은 " + Core.fmtTime(Math.abs(timeS)) + " 더 걸려요." : "거리는 더 짧거나 같아요.");
      } else {
        verdict = "이 구간은 최단 경로와 다른 대안 경로를 찾지 못했어요. 최단 경로 기준으로 주변 시설을 보여 드려요.";
      }
      html += '<p class="route-verdict">' + verdict + "</p>" +
        '<p class="route-empty" style="font-size:11.5px">안전 지수는 경로 60m 안의 시설 수와 파출소·심야약국 거리로 계산합니다. 실제 조도와 범죄 발생률은 반영하지 않아요.</p>';
      out.innerHTML = html;
      drawRouteLines(shortest, safest);
      mapStatus("두 갈래 길을 지도에 그렸어요.");
    }).catch(function (err) {
      if (window.console) console.warn("밤길 route error", err);
      out.innerHTML = '<p class="route-empty">길찾기 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요. (네트워크가 끊겼거나 서버가 바쁠 수 있어요.)</p>';
      mapStatus("길찾기 서버에 연결하지 못했어요.");
    }).then(function () {
      state.routeBusy = false; btn.disabled = false;
    });
  }

  function clearRouteLinesOnly() {
    state.routeLines.forEach(function (l) { state.map.removeLayer(l); });
    state.routeLines = [];
  }

  /* ---------------- share & card ---------------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return false; });
    }
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
      return Promise.resolve(true);
    } catch (e) { return Promise.resolve(false); }
  }

  function shareApp() {
    var area = state.area;
    var text = "밤길 — 야간 안심 귀가 지도";
    if (area && !area.outside && area.score) {
      text = "우리 동네 밤길 안전도: " + area.score.grade.label + " " + area.score.score + "점 · " + (areaLabel(area.lat, area.lng, false));
    }
    var url = location.href;
    if (navigator.share) {
      navigator.share({ title: "밤길 — 야간 안심 귀가 지도", text: text, url: url }).catch(function () {});
    } else {
      copyText(text + " " + url).then(function (ok) { toast(ok ? "링크를 복사했어요." : "주소창의 링크를 복사해 주세요."); });
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCard() {
    var area = state.area;
    if (!area || area.outside || !area.score || !state.loaded.cctv) { toast("서울 안에서만 안전도 카드를 만들 수 있어요."); return false; }
    var cv = $("cardCanvas"), ctx = cv.getContext("2d");
    var W = 1080, H = 1350;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#0a1120"); g.addColorStop(0.6, "#101d34"); g.addColorStop(1, "#0a1424");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(140, 120, 20, 140, 120, 640);
    glow.addColorStop(0, "rgba(255,200,87,.26)"); glow.addColorStop(1, "rgba(255,200,87,0)");
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 700);

    // lantern mark
    ctx.save();
    ctx.translate(84, 88);
    ctx.fillStyle = "rgba(255,200,87,.16)"; ctx.beginPath(); ctx.arc(28, 34, 52, 0, 6.2832); ctx.fill();
    roundRect(ctx, 12, 12, 32, 42, 11); ctx.fillStyle = "#ffc857"; ctx.fill();
    ctx.fillStyle = "#0a1120"; ctx.beginPath(); ctx.arc(28, 33, 7, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = "#ffc857"; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(28, 2); ctx.lineTo(28, 12); ctx.moveTo(8, 62); ctx.lineTo(48, 62); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#eef3fb"; ctx.textBaseline = "alphabetic";
    ctx.font = "800 46px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillText("밤길", 168, 108);
    ctx.font = "500 24px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillStyle = "#8494b0";
    ctx.fillText("야간 안심 귀가 지도", 168, 142);

    ctx.fillStyle = "#ffc857";
    ctx.font = "700 34px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillText(areaLabel(area.lat, area.lng, false), 84, 244);

    // score
    var sc = area.score;
    ctx.fillStyle = "#eef3fb";
    ctx.font = "800 208px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillText(String(sc.score), 78, 452);
    var wNum = ctx.measureText(String(sc.score)).width;
    ctx.fillStyle = "#8494b0"; ctx.font = "500 44px -apple-system, sans-serif";
    ctx.fillText("/ 100", 78 + wNum + 18, 448);

    var gradeColors = { great: ["#5fe3b6", "#0c1a14"], good: ["rgba(95,227,182,.16)", "#5fe3b6"], fair: ["rgba(255,200,87,.16)", "#ffc857"], thin: ["rgba(255,138,115,.16)", "#ff8a73"] };
    var gc = gradeColors[sc.grade.key] || gradeColors.fair;
    ctx.font = "700 34px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    var gw = ctx.measureText(sc.grade.label).width + 56;
    roundRect(ctx, 84, 488, gw, 66, 33); ctx.fillStyle = gc[0]; ctx.fill();
    ctx.fillStyle = gc[1]; ctx.fillText(sc.grade.label, 112, 531);

    // rows
    var y0 = 610, rowH = 86;
    sc.rows.forEach(function (row, i) {
      var y = y0 + i * rowH;
      ctx.fillStyle = COLOR[row.key] || "#ffc857";
      ctx.beginPath(); ctx.arc(98, y - 10, 12, 0, 6.2832); ctx.fill();
      ctx.fillStyle = "#eef3fb";
      ctx.font = "600 32px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
      ctx.fillText(row.label, 126, y);
      var val;
      if (row.value === null || row.pts === null) val = "자료 없음";
      else if (row.key === "police" || row.key === "pharmacy") val = "가장 가까운 곳 " + Core.fmtDist(row.value);
      else val = row.radius + "m 안 " + fmt(row.value) + row.unit;
      var pts = row.pts === null ? "—" : row.pts + " / " + row.max + "점";
      ctx.fillStyle = "#b9c6dd";
      ctx.font = "500 26px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
      ctx.fillText(val, 470, y);
      ctx.fillStyle = "#eef3fb";
      ctx.font = "700 28px -apple-system, sans-serif";
      var tw = ctx.measureText(pts).width;
      ctx.fillText(pts, W - 84 - tw, y);
      // hairline
      ctx.strokeStyle = "rgba(148,170,210,.16)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(84, y + 28); ctx.lineTo(W - 84, y + 28); ctx.stroke();
    });

    ctx.fillStyle = "#8494b0";
    ctx.font = "500 24px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillText("반경 300m 시설 수 기준 · 실제 체감 안전·범죄율과 다릅니다", 84, 1180);
    ctx.fillStyle = "#eef3fb";
    ctx.font = "700 30px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillText("밤길", 84, 1252);
    ctx.fillStyle = "#8494b0";
    ctx.font = "500 24px -apple-system, sans-serif";
    var link = "kmisuk9999.github.io/kKk/apps/bamgil/";
    var lw = ctx.measureText(link).width;
    ctx.fillText(link, W - 84 - lw, 1252);
    ctx.font = "500 22px -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    ctx.fillText("공공데이터 기준 · 2026-12-25 · 서울", 84, 1296);
    return true;
  }

  function openCardModal() {
    if (!drawCard()) return;
    var modal = $("cardModal");
    modal.hidden = false;
    var closeBtn = $("cardModalClose"); if (closeBtn) closeBtn.focus();
  }

  function closeCardModal() {
    var modal = $("cardModal"); if (modal) modal.hidden = true;
  }

  function saveCard() {
    var cv = $("cardCanvas");
    try {
      var a = document.createElement("a");
      a.href = cv.toDataURL("image/png");
      a.download = "bamgil-safety-card.png";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      toast("안전도 카드를 저장했어요.");
    } catch (e) { toast("이미지를 저장하지 못했어요."); }
  }

  function shareCard() {
    var cv = $("cardCanvas");
    if (!cv.toBlob) { shareApp(); return; }
    cv.toBlob(function (blob) {
      if (!blob) { shareApp(); return; }
      var file = new File([blob], "bamgil-safety-card.png", { type: "image/png" });
      var area = state.area;
      var text = "우리 동네 밤길 안전도 · " + (area && area.score ? area.score.grade.label + " " + area.score.score + "점" : "");
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: "밤길 안전도 카드", text: text }).catch(function () {});
      } else {
        copyText(text + " " + location.href).then(function (ok) { toast(ok ? "카드 링크를 복사했어요. 이미지는 '이미지 저장'으로 받으세요." : "이미지는 '이미지 저장'으로 받아 주세요."); });
      }
    }, "image/png");
  }

  /* ---------------- boot ---------------- */
  function wireUi() {
    // hero stats from meta
    var L = META.layers || {};
    var mapStat = { statCctv: "cctv", statBells: "bells", statPolice: "police", statKeepers: "keepers", statPharmacy: "pharmacy", statLights: "lights" };
    Object.keys(mapStat).forEach(function (id) {
      var el = $(id); if (el && L[mapStat[id]]) el.textContent = fmt(L[mapStat[id]].count);
    });
    Object.keys(LAYERS).forEach(function (k) {
      var c = document.querySelector('[data-count="' + k + '"]');
      if (c && L[k]) c.textContent = fmt(L[k].count) + "곳";
    });

    // hub chips
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-hub]"), function (b) {
      b.addEventListener("click", function () {
        state.map.setView([parseFloat(b.getAttribute("data-lat")), parseFloat(b.getAttribute("data-lng"))], 15);
      });
    });

    // GPS
    $("gpsBtn").addEventListener("click", function () { useGps(); });
    $("heroGps").addEventListener("click", function () {
      var sec = $("map-section"); if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      useGps();
    });

    // layer toggles
    Array.prototype.forEach.call(document.querySelectorAll(".layer-btn"), function (b) {
      b.addEventListener("click", function () {
        var key = b.getAttribute("data-layer");
        state.visible[key] = !state.visible[key];
        b.setAttribute("aria-pressed", state.visible[key] ? "true" : "false");
        drawMap();
        if (key === "lights") updateArea();
      });
    });

    // route
    $("fromSel").addEventListener("change", function () { handleSelect("from"); });
    $("toSel").addEventListener("change", function () { handleSelect("to"); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-pick]"), function (b) {
      b.addEventListener("click", function () {
        var which = b.getAttribute("data-pick");
        setPicking(state.picking === which ? null : which);
      });
    });
    $("routeBtn").addEventListener("click", compareRoutes);
    $("routeClear").addEventListener("click", clearRouteAll);

    // share & card
    $("shareBtn").addEventListener("click", shareApp);
    $("cardBtn").addEventListener("click", openCardModal);
    $("cardModalClose").addEventListener("click", closeCardModal);
    $("cardSave").addEventListener("click", saveCard);
    $("cardShare").addEventListener("click", shareCard);
    var modal = $("cardModal");
    modal.addEventListener("click", function (e) { if (e.target === modal) closeCardModal(); });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (state.picking) setPicking(null);
        if (!$("cardModal").hidden) closeCardModal();
      }
    });
  }

  function boot() {
    initMap();
    wireUi();

    var files = Object.keys(LAYERS);
    var done = 0;
    var textEl = $("loadingText");
    function step() {
      done++;
      if (textEl) textEl.textContent = "공공데이터를 불러오는 중… " + done + "/" + files.length;
    }
    // small layers first, then the big ones; show the map as soon as core layers are in
    var order = ["police", "pharmacy", "keepers", "cctv", "bells", "lights"];
    var chain = Promise.resolve();
    order.forEach(function (key) {
      chain = chain.then(function () {
        return loadLayer(key).then(function () {
          step();
          if (key === "keepers" || key === "cctv") { drawMap(); updateArea(); }
        });
      });
    });
    chain.then(function () {
      var loading = $("mapLoading");
      if (loading) loading.classList.add("hide");
      drawMap(); updateArea();
      setTimeout(function () { if (loading && loading.parentNode) loading.parentNode.removeChild(loading); }, 500);
    });

    if ("serviceWorker" in navigator && location.protocol === "https:") {
      window.addEventListener("load", function () { navigator.serviceWorker.register("./sw.js").catch(function () {}); });
    }

    // small read-only handle for the engine/E2E checks (no user data)
    window.__bamgil = { map: state.map, state: state, computeArea: computeArea, queryRadius: queryRadius };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
