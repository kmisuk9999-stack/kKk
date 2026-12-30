/*
  고요STT core — 로컬 오디오 처리기.
  · STFT 스펙트럼 잡음 억제(의사결정 기반 위너 필터)
  · OfflineAudioContext 필터 체인(저역·고역 컷, 명료도 EQ, 험 노치, 컴프레서)
  · 피크 노멀라이제이션, 16비트 WAV 인코딩, 파형 피크, 구간 측정
  · IndexedDB 기록 보관, 내보내기 도우미
  전부 브라우저 안에서 실행된다. 서버 요청 없음.
*/
(function (global) {
  'use strict';
  var MG = global.MG = global.MG || {};

  // ---------------------------------------------------------------- utils
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    if (m >= 60) return Math.floor(m / 60) + ':' + pad2(m % 60) + ':' + pad2(s);
    return m + ':' + pad2(s);
  }
  function fmtClock(sec) { // 00:00
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return pad2(m) + ':' + pad2(s);
  }
  function fmtBytes(n) {
    if (n == null) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }
  function fmtDb(v) {
    if (!isFinite(v) || v <= -89.5) return '−∞ dB';
    var s = (v > 0 ? '+' : '') + v.toFixed(1);
    return s.replace('-', '−') + ' dB';
  }
  function fmtDbAbs(v) { // −12.4 dB
    if (!isFinite(v) || v <= -89.5) return '−∞ dB';
    return v.toFixed(1).replace('-', '−') + ' dB';
  }
  function stamp(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fileStamp(d) {
    d = d || new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  Object.assign(MG, { clamp: clamp, tick: tick, fmtTime: fmtTime, fmtClock: fmtClock, fmtBytes: fmtBytes, fmtDb: fmtDb, fmtDbAbs: fmtDbAbs, stamp: stamp, fileStamp: fileStamp, esc: esc, uid: uid });

  // ---------------------------------------------------------------- FFT (radix-2, in place)
  function FFT(n) {
    this.n = n;
    var bits = Math.round(Math.log2(n));
    this.rev = new Uint32Array(n);
    for (var i = 0; i < n; i++) {
      var x = i, r = 0;
      for (var b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
      this.rev[i] = r;
    }
    this.cos = new Float64Array(n / 2);
    this.sin = new Float64Array(n / 2);
    for (var k = 0; k < n / 2; k++) {
      this.cos[k] = Math.cos(2 * Math.PI * k / n);
      this.sin[k] = Math.sin(2 * Math.PI * k / n);
    }
  }
  FFT.prototype.forward = function (re, im) {
    var n = this.n, rev = this.rev, cos = this.cos, sin = this.sin, i, j, k, t;
    for (i = 0; i < n; i++) {
      j = rev[i];
      if (j > i) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (var size = 2; size <= n; size <<= 1) {
      var half = size >> 1, step = n / size;
      for (i = 0; i < n; i += size) {
        for (j = 0, k = 0; j < half; j++, k += step) {
          var c = cos[k], s = sin[k], a = i + j, b2 = a + half;
          t = re[b2] * c + im[b2] * s;
          var u = im[b2] * c - re[b2] * s;
          re[b2] = re[a] - t; im[b2] = im[a] - u;
          re[a] += t; im[a] += u;
        }
      }
    }
  };
  FFT.prototype.inverse = function (re, im) {
    var n = this.n, i;
    for (i = 0; i < n; i++) im[i] = -im[i];
    this.forward(re, im);
    for (i = 0; i < n; i++) { re[i] /= n; im[i] = -im[i] / n; }
  };

  // analysis = synthesis = sqrt(hann); w² = hann and hann sums to 1 at 50% overlap
  function sqrtHann(n) {
    var w = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
      w[i] = Math.sqrt(Math.max(0, h));
    }
    return w;
  }

  // ---------------------------------------------------------------- measurement
  function computeFrameRms(samples, frameSize, hop) {
    var count = Math.floor((samples.length - frameSize) / hop) + 1;
    if (count < 1) count = 0;
    var out = new Float32Array(count);
    for (var f = 0; f < count; f++) {
      var off = f * hop, acc = 0;
      for (var i = 0; i < frameSize; i++) { var v = samples[off + i]; acc += v * v; }
      out[f] = Math.sqrt(acc / frameSize);
    }
    return out;
  }

  /**
   * 소음 구간(에너지 하위 12% 프레임)과 말소리 구간(상위 20% 프레임)의 레벨을 잰다.
   * 프레임 에너지 기반 추정치다.
   */
  function measure(samples, sampleRate) {
    var frameSize = Math.min(1024, Math.max(512, Math.round((sampleRate || 44100) * 0.023)));
    var hop = frameSize >> 1;
    var rms = computeFrameRms(samples, frameSize, hop);
    var peak = 0, i;
    for (i = 0; i < samples.length; i++) { var a = Math.abs(samples[i]); if (a > peak) peak = a; }
    if (!rms.length) {
      return { noiseDb: -120, speechDb: -120, snrDb: 0, peakDb: -120, rmsDb: -120, duration: samples.length / sampleRate };
    }
    var sorted = Float32Array.from(rms).sort();
    var n = sorted.length;
    var nNoise = Math.max(1, Math.floor(n * 0.12));
    var nSpeech = Math.max(1, Math.floor(n * 0.20));
    var pn = 0, ps = 0, pt = 0;
    for (i = 0; i < nNoise; i++) pn += sorted[i] * sorted[i];
    for (i = n - nSpeech; i < n; i++) ps += sorted[i] * sorted[i];
    for (i = 0; i < n; i++) pt += sorted[i] * sorted[i];
    pn /= nNoise; ps /= nSpeech; pt /= n;
    var noiseDb = 10 * Math.log10(pn + 1e-24);
    var speechDb = 10 * Math.log10(ps + 1e-24);
    return {
      noiseDb: noiseDb,
      speechDb: speechDb,
      snrDb: speechDb - noiseDb,
      peakDb: 20 * Math.log10(peak + 1e-12),
      rmsDb: 10 * Math.log10(pt + 1e-24),
      duration: samples.length / sampleRate
    };
  }

  // ---------------------------------------------------------------- noise profile
  /**
   * 조용한 프레임(하위 15%)의 평균 크기 스펙트럼을 잡음 프로파일로 삼는다.
   * 중앙값의 절반보다 조용한 프레임만 쓰고, 그런 프레임이 거의 없으면 하위 5%로 후퇴한다.
   */
  function analyzeNoise(samples, sampleRate) {
    var N = 1024, H = 512;
    var rms = computeFrameRms(samples, N, H);
    var total = rms.length;
    if (!total) return null;
    var order = new Array(total);
    for (var t = 0; t < total; t++) order[t] = t;
    order.sort(function (a, b) { return rms[a] - rms[b]; });
    var k = Math.max(1, Math.floor(total * 0.15));
    var median = rms[order[total >> 1]];
    var picked = [];
    for (var i = 0; i < k; i++) { var fi = order[i]; if (rms[fi] <= median * 0.5 + 1e-9) picked.push(fi); }
    if (picked.length < Math.max(2, total * 0.02)) {
      picked = order.slice(0, Math.max(1, Math.floor(total * 0.05)));
    }
    var maxPick = 500;
    if (picked.length > maxPick) {
      var step = picked.length / maxPick, slim = [];
      for (var j = 0; j < maxPick; j++) slim.push(picked[Math.floor(j * step)]);
      picked = slim;
    }
    var fft = new FFT(N), re = new Float32Array(N), im = new Float32Array(N), w = sqrtHann(N);
    var bins = N / 2 + 1;
    var acc = new Float64Array(bins);
    for (var p = 0; p < picked.length; p++) {
      var off = picked[p] * H;
      for (var n = 0; n < N; n++) { var idx = off + n; re[n] = (idx < samples.length ? samples[idx] : 0) * w[n]; im[n] = 0; }
      fft.forward(re, im);
      for (var b = 0; b < bins; b++) acc[b] += re[b] * re[b] + im[b] * im[b];
    }
    var noiseMag = new Float32Array(bins);
    for (var b2 = 0; b2 < bins; b2++) noiseMag[b2] = Math.sqrt(acc[b2] / picked.length) * 1.15;
    // 주파수 방향 5빈 스무딩
    var sm = new Float32Array(bins);
    for (var b3 = 0; b3 < bins; b3++) {
      var sum = 0, cnt = 0;
      for (var d = -2; d <= 2; d++) { var bb = b3 + d; if (bb >= 0 && bb < bins) { sum += noiseMag[bb]; cnt++; } }
      sm[b3] = sum / cnt;
    }
    var noiseRms = 0;
    for (var q = 0; q < picked.length; q++) noiseRms += rms[picked[q]] * rms[picked[q]];
    noiseRms = Math.sqrt(noiseRms / picked.length);
    return {
      noiseMag: sm,
      frameCount: picked.length,
      totalFrames: total,
      noiseSeconds: picked.length * H / sampleRate,
      totalSeconds: samples.length / sampleRate,
      noiseRmsDb: 20 * Math.log10(noiseRms + 1e-12)
    };
  }

  // ---------------------------------------------------------------- spectral denoise
  /**
   * 의사결정 기반(decision-directed) 위너 게인.
   * gamma = |X|² / (alpha·N)², xi = a·G_prev²·gamma_prev + (1-a)·max(gamma-1, 0), G = xi/(1+xi)
   * 게인은 floorGain~1로 제한, 주파수 방향 3점 스무딩, 50% 겹침 OLA.
   */
  async function spectralDenoise(samples, noiseMag, opts, onProgress) {
    var N = 1024, H = 512, half = N / 2 + 1;
    var a = 0.98, kappa = 0.02;
    var a2 = opts.alpha * opts.alpha;
    var floorGain = opts.floorGain;
    var len = samples.length;
    var out = new Float32Array(len);
    if (len < N) { out.set(samples); return out; }
    var w = sqrtHann(N), fft = new FFT(N);
    var re = new Float32Array(N), im = new Float32Array(N);
    var gainPrev = new Float32Array(half); gainPrev.fill(1);
    var gammaPrev = new Float32Array(half); gammaPrev.fill(1);
    var g = new Float32Array(half), gs = new Float32Array(half);
    // 끝부분도 윈도가 완전히 겹치도록 0을 채운 프레임까지 돌린다
    var frames = Math.floor(len / H) + 1;
    var chunk = 96;
    for (var f = 0; f < frames; f++) {
      var off = f * H, i, k;
      for (i = 0; i < N; i++) { var idx = off + i; re[i] = (idx < len ? samples[idx] : 0) * w[i]; im[i] = 0; }
      fft.forward(re, im);
      for (k = 0; k < half; k++) {
        var p = re[k] * re[k] + im[k] * im[k];
        var nk = noiseMag[k] * noiseMag[k] * a2 + 1e-18;
        var gamma = p / nk;
        var xi = a * gainPrev[k] * gainPrev[k] * gammaPrev[k] + (1 - a) * Math.max(gamma - 1, 0);
        if (xi < 0) xi = 0;
        var gg = xi / (1 + xi);
        if (gg < floorGain) gg = floorGain; else if (gg > 1) gg = 1;
        g[k] = gg;
        gammaPrev[k] = gamma; gainPrev[k] = gg;
      }
      for (k = 0; k < half; k++) {
        var l = k > 0 ? g[k - 1] : g[k], r = k < half - 1 ? g[k + 1] : g[k];
        gs[k] = 0.25 * l + 0.5 * g[k] + 0.25 * r;
      }
      gs[0] = g[0]; gs[half - 1] = g[half - 1];
      for (k = 0; k < half; k++) { re[k] *= gs[k]; im[k] *= gs[k]; }
      for (k = 1; k < half - 1; k++) { re[N - k] = re[k]; im[N - k] = -im[k]; }
      fft.inverse(re, im);
      for (i = 0; i < N; i++) { var o = off + i; if (o < len) out[o] += re[i] * w[i]; }
      if ((f & (chunk - 1)) === chunk - 1) {
        if (onProgress) onProgress((f + 1) / frames);
        await tick();
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- OfflineAudioContext chain
  async function enhance(samples, sampleRate, opts) {
    var OAC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OAC) throw new Error('이 브라우저는 OfflineAudioContext를 지원하지 않습니다.');
    var ctx = new OAC(1, samples.length, sampleRate);
    var buf = ctx.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var node = src;
    function chain(filter) { node.connect(filter); node = filter; }
    if (opts.hpHz >= 20) {
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = Math.min(opts.hpHz, sampleRate * 0.4); hp.Q.value = 0.707; chain(hp);
    }
    if (opts.lpHz >= 1000) {
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(opts.lpHz, sampleRate * 0.45); lp.Q.value = 0.707; chain(lp);
    }
    if (opts.hum && sampleRate > 16000) {
      [60, 120].forEach(function (f) {
        var n = ctx.createBiquadFilter(); n.type = 'notch'; n.frequency.value = f; n.Q.value = 8; chain(n);
      });
    }
    if (opts.presence) {
      var lo = ctx.createBiquadFilter(); lo.type = 'peaking'; lo.frequency.value = 280; lo.Q.value = 0.9; lo.gain.value = -1.5; chain(lo);
      var mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 3000; mid.Q.value = 0.9; mid.gain.value = 3.5; chain(mid);
    }
    if (opts.compress) {
      var c = ctx.createDynamicsCompressor();
      c.threshold.value = -24; c.knee.value = 24; c.ratio.value = 3.5; c.attack.value = 0.004; c.release.value = 0.16;
      chain(c);
    }
    node.connect(ctx.destination);
    src.start(0);
    var rendered = await ctx.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  }

  function normalizePeak(samples, targetDb) {
    var target = Math.pow(10, (targetDb == null ? -1 : targetDb) / 20);
    var peak = 0, i;
    for (i = 0; i < samples.length; i++) { var a = Math.abs(samples[i]); if (a > peak) peak = a; }
    if (peak < 1e-5) return { peak: peak, gain: 1 };
    var gain = Math.min(target / peak, 7.94); // 최대 +18 dB
    for (i = 0; i < samples.length; i++) samples[i] *= gain;
    return { peak: peak, gain: gain };
  }

  // ---------------------------------------------------------------- settings
  var PRESETS = {
    gentle: { strength: 20, hpHz: 70, lpHz: 10000, presence: true, compress: false, hum: true },
    balanced: { strength: 55, hpHz: 90, lpHz: 8000, presence: true, compress: true, hum: true },
    strong: { strength: 85, hpHz: 120, lpHz: 6500, presence: true, compress: true, hum: true }
  };

  function resolveSettings(s) {
    s = s || {};
    var strength = clamp(s.strength == null ? 55 : +s.strength, 0, 100);
    // 추가 필터(압축·정규화)가 소음을 다시 들어 올리지 않도록 약한 억제에서도 바닥을 -12 dB로 잡는다
    var floorDb = -(12 + (strength / 100) * 22);          // −12 … −34 dB
    var alpha = 0.2 + (strength / 100) * 2.4;             // 0.2 … 2.6
    return {
      strength: strength,
      alpha: strength <= 0 ? 0 : alpha,
      floorDb: floorDb,
      floorGain: Math.pow(10, floorDb / 20),
      hpHz: clamp(s.hpHz == null ? 90 : +s.hpHz, 20, 400),
      lpHz: clamp(s.lpHz == null ? 8000 : +s.lpHz, 1000, 20000),
      presence: !!s.presence,
      compress: !!s.compress,
      hum: !!s.hum
    };
  }

  function mixToMono(audioBuffer) {
    var n = audioBuffer.length, ch = audioBuffer.numberOfChannels;
    var mono = new Float32Array(n), c, i;
    for (c = 0; c < ch; c++) {
      var d = audioBuffer.getChannelData(c);
      for (i = 0; i < n; i++) mono[i] += d[i];
    }
    if (ch > 1) for (i = 0; i < n; i++) mono[i] /= ch;
    return mono;
  }

  /**
   * 전체 파이프라인: 모노 변환 → 잡음 프로파일 → 스펙트럼 억제 → 필터·압축 → 피크 보정 → 측정
   */
  async function processAudio(audioBuffer, settings, onProgress) {
    var sr = audioBuffer.sampleRate;
    var mono = mixToMono(audioBuffer);
    if (mono.length < sr * 0.2) throw new Error('오디오가 너무 짧습니다. 0.2초 이상 녹음해 주세요.');
    var prof = resolveSettings(settings);
    function prog(phase, p, label) { if (onProgress) onProgress({ phase: phase, p: p, label: label }); }
    prog('analyze', 0.02, '조용한 구간에서 잡음 성분을 재는 중');
    await tick();
    var before = measure(mono, sr);
    var noise = analyzeNoise(mono, sr);
    prog('denoise', 0.05, '스펙트럼 잡음 억제');
    await tick();
    var denoised;
    if (prof.alpha > 0 && noise) {
      denoised = await spectralDenoise(mono, noise.noiseMag, prof, function (p) { prog('denoise', 0.05 + p * 0.66, '스펙트럼 잡음 억제'); });
    } else {
      denoised = mono.slice();
    }
    prog('enhance', 0.76, '저역·고역 컷, 명료도 EQ, 압축');
    await tick();
    var enhanced = await enhance(denoised, sr, prof);
    normalizePeak(enhanced, -1);
    var after = measure(enhanced, sr);
    prog('done', 1, '완료');
    return {
      samples: enhanced,
      sampleRate: sr,
      before: before,
      after: after,
      noiseFrames: noise ? noise.frameCount : 0,
      noiseSeconds: noise ? noise.noiseSeconds : 0,
      noiseRmsDb: noise ? noise.noiseRmsDb : null,
      profile: prof
    };
  }

  // ---------------------------------------------------------------- WAV + peaks
  function encodeWav(samples, sampleRate) {
    var len = samples.length;
    var buffer = new ArrayBuffer(44 + len * 2);
    var v = new DataView(buffer);
    function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, len * 2, true);
    var o = 44, i, s;
    for (i = 0; i < len; i++) {
      s = samples[i];
      if (s < -1) s = -1; else if (s > 1) s = 1;
      v.setInt16(o, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7FFF), true);
      o += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  function computePeaks(samples, buckets) {
    var min = new Float32Array(buckets), max = new Float32Array(buckets);
    var n = samples.length;
    if (!n) return { min: min, max: max };
    var per = n / buckets;
    for (var b = 0; b < buckets; b++) {
      var s = Math.floor(b * per), e = Math.min(n, Math.floor((b + 1) * per));
      if (e <= s) e = Math.min(n, s + 1);
      var mn = 0, mx = 0;
      for (var i = s; i < e; i++) { var v = samples[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      min[b] = mn; max[b] = mx;
    }
    return { min: min, max: max };
  }

  // ---------------------------------------------------------------- IndexedDB store
  var DB_NAME = 'malgyeol', DB_VER = 1, STORE = 'records';
  var memFallback = [];
  var useMemory = false;
  var dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('IndexedDB 없음')); return; }
      var req;
      try { req = global.indexedDB.open(DB_NAME, DB_VER); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          var s = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          s.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB 열기 실패')); };
      req.onblocked = function () { reject(new Error('IndexedDB 차단됨')); };
    }).catch(function (e) { useMemory = true; throw e; });
    return dbPromise;
  }

  function runTx(mode, fn) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode), store = tx.objectStore(STORE), result;
        var req = fn(store);
        if (req) req.onsuccess = function () { result = req.result; };
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = function () { reject(tx.error || new Error('저장 실패')); };
        tx.onabort = function () { reject(tx.error || new Error('저장 취소')); };
      });
    });
  }

  var Store = {
    available: function () { return !useMemory; },
    async add(rec) {
      rec.createdAt = rec.createdAt || Date.now();
      rec.updatedAt = rec.createdAt;
      try {
        var id = await runTx('readwrite', function (s) { return s.add(rec); });
        rec.id = id;
        await Store.prune();
        return id;
      } catch (e) {
        useMemory = true;
        rec.id = 'm' + uid();
        memFallback.unshift(rec);
        return rec.id;
      }
    },
    async list() {
      try {
        var all = await runTx('readonly', function (s) { return s.getAll(); });
        return (all || []).sort(function (a, b) { return b.createdAt - a.createdAt; });
      } catch (e) {
        return memFallback.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
      }
    },
    async get(id) {
      try { return await runTx('readonly', function (s) { return s.get(id); }); }
      catch (e) { return memFallback.find(function (r) { return r.id === id; }); }
    },
    async update(id, patch) {
      try {
        var cur = await runTx('readonly', function (s) { return s.get(id); });
        if (!cur) return false;
        Object.assign(cur, patch, { updatedAt: Date.now() });
        await runTx('readwrite', function (s) { return s.put(cur); });
        return true;
      } catch (e) {
        var m = memFallback.find(function (r) { return r.id === id; });
        if (m) { Object.assign(m, patch, { updatedAt: Date.now() }); return true; }
        return false;
      }
    },
    async remove(id) {
      try { await runTx('readwrite', function (s) { return s.delete(id); }); return true; }
      catch (e) { memFallback = memFallback.filter(function (r) { return r.id !== id; }); return true; }
    },
    async prune(maxItems, maxBytes) {
      maxItems = maxItems || 60; maxBytes = maxBytes || 180 * 1024 * 1024;
      var all;
      try { all = await runTx('readonly', function (s) { return s.getAll(); }); } catch (e) { return; }
      all.sort(function (a, b) { return b.createdAt - a.createdAt; });
      var bytes = 0, drop = [];
      all.forEach(function (r, i) {
        var size = (r.audio && r.audio.size) || 0;
        bytes += size;
        if (i >= maxItems || bytes > maxBytes) drop.push(r.id);
      });
      if (drop.length) {
        try { await runTx('readwrite', function (s) { drop.forEach(function (id) { s.delete(id); }); return null; }); } catch (e) { /* 무시 */ }
      }
    },
    async clear() {
      try { await runTx('readwrite', function (s) { return s.clear(); }); } catch (e) { memFallback = []; }
    }
  };
  MG.Store = Store;

  // ---------------------------------------------------------------- export helpers
  function fmtSrtTime(sec) {
    var ms = Math.max(0, Math.round((sec || 0) * 1000));
    var h = Math.floor(ms / 3600000); ms -= h * 3600000;
    var m = Math.floor(ms / 60000); ms -= m * 60000;
    var s = Math.floor(ms / 1000); ms -= s * 1000;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s) + ',' + ('00' + ms).slice(-3);
  }

  function normalizeSegments(segments, duration) {
    var out = [];
    (segments || []).forEach(function (s) {
      var text = String(s.text || '').replace(/\s+/g, ' ').trim();
      if (!text) return;
      var start = Math.max(0, +s.start || 0);
      var end = s.end == null ? null : +s.end;
      out.push({ start: start, end: end, text: text });
    });
    out.sort(function (a, b) { return a.start - b.start; });
    for (var i = 0; i < out.length; i++) {
      var next = out[i + 1];
      if (out[i].end == null || out[i].end <= out[i].start) {
        out[i].end = next ? next.start : out[i].start + 2.5;
      }
      if (next && out[i].end > next.start) out[i].end = next.start;
      if (out[i].end <= out[i].start) out[i].end = out[i].start + 0.6;
    }
    if (duration && out.length) {
      var last = out[out.length - 1];
      if (last.end > duration) last.end = Math.max(last.start + 0.3, duration);
    }
    return out;
  }

  /**
   * 텍스트가 편집됐으면 문장/줄 단위로 나눠 전체 길이에 고르게 시간을 배분한다.
   */
  function segmentsForText(text, segments, duration) {
    var baseText = (segments || []).map(function (s) { return s.text; }).join(' ').replace(/\s+/g, ' ').trim();
    var cur = String(text || '').replace(/\s+/g, ' ').trim();
    var segs = normalizeSegments(segments, duration);
    if (segs.length && baseText === cur) return segs;
    var lines = String(text || '').split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (lines.length < 2) {
      var parts = String(text || '').match(/[^.!?。？！\n]+[.!?。？！]?/g) || [];
      lines = parts.map(function (l) { return l.trim(); }).filter(Boolean);
    }
    if (!lines.length) return [];
    var total = duration || Math.max(1, lines.length * 2.5);
    var each = total / lines.length;
    return lines.map(function (l, i) { return { start: i * each, end: (i + 1) * each, text: l }; });
  }

  function toSrt(segments) {
    return (segments || []).map(function (s, i) {
      return (i + 1) + '\n' + fmtSrtTime(s.start) + ' --> ' + fmtSrtTime(s.end) + '\n' + s.text + '\n';
    }).join('\n');
  }

  function toTxt(title, text) {
    var head = title ? title + '\n' + stamp(new Date()) + '\n\n' : '';
    return head + String(text || '').trim() + '\n';
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  async function copyText(text) {
    if (!text) return false;
    try {
      if (navigator.clipboard && global.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* 아래 대체 경로 */ }
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select(); ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e2) { return false; }
  }

  function toast(msg, kind) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.className = 'toast'; }, 2600);
  }

  Object.assign(MG, {
    FFT: FFT, measure: measure, analyzeNoise: analyzeNoise, spectralDenoise: spectralDenoise, enhance: enhance,
    normalizePeak: normalizePeak, resolveSettings: resolveSettings, PRESETS: PRESETS, mixToMono: mixToMono, processAudio: processAudio,
    encodeWav: encodeWav, computePeaks: computePeaks, segmentsForText: segmentsForText, normalizeSegments: normalizeSegments,
    toSrt: toSrt, toTxt: toTxt, fmtSrtTime: fmtSrtTime, downloadBlob: downloadBlob, copyText: copyText, toast: toast
  });
})(window);
