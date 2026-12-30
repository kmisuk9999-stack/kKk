/*
  고요STT app — 화면 연결, 원터치 녹음 자동 파이프라인, 플레이어, 기록.
*/
(function () {
  'use strict';
  var MG = window.MG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var ROUTES = ['home', 'clean', 'stt', 'auto', 'notes', 'guide'];
  var SETTINGS_KEY = 'malgyeol.settings.v1';

  var defaults = {
    lang: 'ko', homePreset: 'balanced',
    cleanPreset: 'balanced', strength: 55, hp: 90, lp: 8000, presence: true, compress: true, hum: true,
    model: 'base', fileLang: 'ko'
  };
  function loadSettings() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return Object.assign({}, defaults, JSON.parse(raw));
    } catch (e) { /* 저장소 못 쓰면 기본값 */ }
    return Object.assign({}, defaults);
  }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (e) { /* 무시 */ }
  }

  var state = {
    route: 'home',
    settings: loadSettings(),
    audio: null,                                              // 현재 불러온 오디오 세션
    clean: { file: null, name: '', buffer: null, processing: false, lastRecordId: null },
    home: { mode: 'idle', dict: null, dictationError: null, segments: [], clock: { activeMs: 0, segStart: 0, running: false }, mr: null, stream: null, chunks: [], mime: '', ac: null, analyser: null, meterData: null, meterRaf: 0, level: 0, finalizing: false, pipelineStarted: false, stopTimeout: 0, rawBlob: null, lastRec: null, lastSession: null },
    stt: { dict: null, active: false, segments: [], startTime: 0, file: null, busy: false, lastRec: null, timer: 0 },
    notes: { list: [], selected: null, audioUrl: null }
  };

  // ================================================================ routing
  function currentRoute() {
    var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    return ROUTES.indexOf(h) >= 0 ? h : 'home';
  }
  function applyRoute(r) {
    state.route = r;
    $$('.view').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== r; });
    $$('[data-route]').forEach(function (a) {
      var on = a.getAttribute('data-route') === r;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (r === 'notes') refreshNotes();
    if (r === 'stt') updateSttFileLabel();
    if (r === 'home' && playerHome) playerHome.redraw();
    if (r === 'clean' && playerClean) playerClean.redraw();
    try { window.scrollTo(0, 0); } catch (e) { /* 무시 */ }
  }
  function go(r) { if (location.hash === '#/' + r) applyRoute(r); else location.hash = '#/' + r; }

  // ================================================================ audio helpers
  function revokeSession(s) {
    if (!s) return;
    try { if (s.origUrl) URL.revokeObjectURL(s.origUrl); } catch (e) {}
    try { if (s.cleanUrl) URL.revokeObjectURL(s.cleanUrl); } catch (e) {}
  }
  function recalcPeaks(session) {
    if (!session) return;
    var buckets = 480;
    if (!session.origPeaks && session.origBuffer) session.origPeaks = MG.computePeaks(MG.mixToMono(session.origBuffer), buckets);
    if (!session.cleanPeaks && session.cleanSamples) session.cleanPeaks = MG.computePeaks(session.cleanSamples, buckets);
  }
  function decodeBlob(blob) {
    var AC = window.AudioContext || window.webkitAudioContext;
    var ac = new AC();
    return blob.arrayBuffer().then(function (ab) {
      return new Promise(function (resolve, reject) {
        var p = ac.decodeAudioData(ab, resolve, reject);
        if (p && p.then) p.then(resolve, reject);
      });
    }).then(function (buf) { ac.close().catch(function () {}); return buf; }, function (err) { ac.close().catch(function () {}); throw new Error('브라우저가 이 오디오를 열지 못했습니다. wav·mp3·m4a 형식으로 바꿔 보세요.'); });
  }
  function summarizeStats(res) {
    return {
      noiseBefore: res.before.noiseDb, noiseAfter: res.after.noiseDb,
      speechBefore: res.before.speechDb, speechAfter: res.after.speechDb,
      snrBefore: res.before.snrDb, snrAfter: res.after.snrDb,
      peakBefore: res.before.peakDb, peakAfter: res.after.peakDb
    };
  }
  function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1); }
  function statBox(k, v, d, cls) {
    return '<div class="stat ' + (cls || '') + '"><span class="k">' + MG.esc(k) + '</span><span class="v">' + MG.esc(v) + '</span><span class="d">' + MG.esc(d) + '</span></div>';
  }
  function normalizeStats(st) {
    if (!st) return null;
    if (st.before && st.after) {
      return {
        noiseBefore: st.before.noiseDb, noiseAfter: st.after.noiseDb,
        speechBefore: st.before.speechDb, speechAfter: st.after.speechDb,
        snrBefore: st.before.snrDb, snrAfter: st.after.snrDb,
        peakBefore: st.before.peakDb, peakAfter: st.after.peakDb
      };
    }
    return st;
  }
  function buildStatsHtml(raw) {
    var st = normalizeStats(raw);
    if (!st || st.noiseBefore == null) return '';
    var dn = st.noiseAfter - st.noiseBefore, dsnr = st.snrAfter - st.snrBefore;
    return '' +
      statBox('소음 구간', MG.fmtDbAbs(st.noiseAfter), '처리 전 ' + MG.fmtDbAbs(st.noiseBefore) + ' · ' + (dn <= 0 ? '−' : '+') + Math.abs(dn).toFixed(1) + ' dB', dn < -1 ? 'good' : '') +
      statBox('말소리 구간', MG.fmtDbAbs(st.speechAfter), '처리 전 ' + MG.fmtDbAbs(st.speechBefore)) +
      statBox('말소리 대비 소음', (dsnr >= 0 ? '+' : '−') + Math.abs(dsnr).toFixed(1) + ' dB', '전 ' + st.snrBefore.toFixed(1) + ' → 후 ' + st.snrAfter.toFixed(1) + ' dB', dsnr > 1 ? 'good' : '') +
      statBox('최대 레벨(피크)', MG.fmtDb(st.peakAfter), '처리 전 ' + MG.fmtDb(st.peakBefore));
  }

  // ================================================================ waveform drawing + player
  function drawWave(canvas, d) {
    var cw = canvas.clientWidth, chh = canvas.clientHeight;
    if (cw < 10 || chh < 10) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.round(cw * dpr), ph = Math.round(chh * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, chh);
    ctx.fillStyle = '#f3f1ea';
    ctx.fillRect(0, 0, cw, chh);
    var padT = 6, padB = 20, gap = 8;
    var laneH = Math.max(12, (chh - padT - padB - gap) / 2);
    function lane(peaks, yTop, color) {
      if (!peaks) return;
      var mid = yTop + laneH / 2, amp = laneH / 2 * 0.94, n = peaks.max.length;
      ctx.fillStyle = color;
      for (var x = 0; x < cw; x++) {
        var b = Math.min(n - 1, Math.floor(x / cw * n));
        var y1 = mid - peaks.max[b] * amp, y2 = mid - peaks.min[b] * amp;
        if (y2 - y1 < 1) { y1 = mid - 0.5; y2 = mid + 0.5; }
        ctx.fillRect(x, y1, 1, y2 - y1);
      }
    }
    lane(d.orig, padT, 'rgba(23,35,31,.30)');
    lane(d.clean, padT + laneH + gap, '#17614f');
    // 시간 눈금
    ctx.fillStyle = '#6c7b75';
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'alphabetic';
    var dur = d.duration || 0;
    if (dur > 0) {
      var ticks = cw < 420 ? 3 : 5, i, tx;
      for (i = 0; i <= ticks; i++) {
        tx = i / ticks * cw;
        ctx.fillRect(Math.min(cw - 1, Math.max(0, tx)), chh - padB - 1, 1, 3);
        var label = MG.fmtTime(dur * i / ticks);
        var lx = i === 0 ? tx + 2 : (i === ticks ? tx - 2 : tx);
        if (i === 0) ctx.textAlign = 'left';
        else if (i === ticks) ctx.textAlign = 'right';
        else ctx.textAlign = 'center';
        ctx.fillText(label, Math.min(cw - 1, Math.max(0, lx)), chh - 4);
      }
    }
    if (d.progress != null) {
      var px = Math.max(0, Math.min(cw - 1, d.progress * cw));
      ctx.fillStyle = '#a85c14';
      ctx.fillRect(px - 1, 0, 2, chh - padB);
    }
  }

  function makePlayer(ui) {
    var audio = new Audio();
    audio.preload = 'auto';
    var src = 'clean', data = null, loaded = false, raf = 0;
    function urlFor(s) { return data ? (s === 'orig' ? data.origUrl : data.cleanUrl) : null; }
    function syncAB() {
      $$('[data-src]', ui.abEl).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-src') === src); });
    }
    function draw() {
      if (!data || !ui.canvas) return;
      var pr = data.duration ? audio.currentTime / data.duration : 0;
      drawWave(ui.canvas, { orig: data.origPeaks, clean: data.cleanPeaks, duration: data.duration, progress: audio.currentTime > 0.02 ? Math.min(1, pr) : null });
    }
    function updateTime() {
      if (ui.timeEl) ui.timeEl.textContent = MG.fmtTime(audio.currentTime) + ' / ' + MG.fmtTime(data ? data.duration : 0);
    }
    function updateBtn() {
      if (!ui.playBtn) return;
      if (!audio.paused) ui.playBtn.textContent = '❚❚ 일시정지';
      else if (data && audio.currentTime > 0.05 && audio.currentTime < data.duration - 0.05) ui.playBtn.textContent = '▶ 계속';
      else ui.playBtn.textContent = '▶ 재생';
    }
    function loop() {
      draw(); updateTime();
      if (!audio.paused) raf = requestAnimationFrame(loop); else raf = 0;
    }
    audio.addEventListener('play', function () { cancelAnimationFrame(raf); loop(); updateBtn(); });
    audio.addEventListener('pause', function () { updateBtn(); draw(); updateTime(); });
    audio.addEventListener('ended', function () { updateBtn(); draw(); updateTime(); });
    audio.addEventListener('loadedmetadata', updateTime);
    audio.addEventListener('error', function () { if (audio.src) MG.toast('오디오를 재생하지 못했습니다', 'err'); });

    function load(url, keepTime, autoplay) {
      var t = keepTime ? audio.currentTime : 0, wasPlaying = autoplay != null ? autoplay : !audio.paused;
      var onMeta = function () {
        audio.removeEventListener('loadedmetadata', onMeta);
        if (t > 0) { try { audio.currentTime = Math.min(t, Math.max(0, (audio.duration || t) - 0.02)); } catch (e) {} }
        if (wasPlaying) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); }
        updateTime(); draw(); updateBtn();
      };
      audio.addEventListener('loadedmetadata', onMeta);
      loaded = true;
      audio.src = url;
      audio.load();
    }

    if (ui.playBtn) ui.playBtn.addEventListener('click', function () {
      if (!data) return;
      if (!loaded) { load(urlFor(src), false, true); return; }
      if (audio.paused) {
        if (audio.ended || (data && audio.currentTime >= data.duration - 0.05)) { try { audio.currentTime = 0; } catch (e) {} }
        var p = audio.play(); if (p && p.catch) p.catch(function () { MG.toast('재생을 시작하지 못했습니다', 'err'); });
      } else audio.pause();
    });
    if (ui.abEl) ui.abEl.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-src]'); if (!b) return;
      var s = b.getAttribute('data-src');
      if (s === src) return;
      src = s; syncAB();
      if (data) load(urlFor(src), true);
    });
    if (ui.canvas) ui.canvas.addEventListener('pointerdown', function (ev) {
      if (!data) return;
      var rect = ui.canvas.getBoundingClientRect();
      var r = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      var seek = function () { try { audio.currentTime = r * (audio.duration || data.duration); } catch (e) {} draw(); updateTime(); };
      if (!loaded) { load(urlFor(src), false, false); audio.addEventListener('loadedmetadata', function h() { audio.removeEventListener('loadedmetadata', h); seek(); }); }
      else if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', function h2() { audio.removeEventListener('loadedmetadata', h2); seek(); });
    });

    return {
      setData: function (d) {
        data = d; src = 'clean'; syncAB(); loaded = false;
        try { audio.pause(); } catch (e) {}
        audio.removeAttribute('src'); audio.load();
        if (ui.playBtn) ui.playBtn.textContent = '▶ 재생';
        updateTime(); draw();
      },
      setSrc: function (s) { if (s === src) return; src = s; syncAB(); if (data) load(urlFor(src), true); },
      redraw: function () { draw(); updateTime(); },
      audio: audio
    };
  }

  var playerHome, playerClean;

  // ================================================================ HOME: recorder
  var home = state.home;
  var recBtn, recPause, recTimer, recState, liveText, pipeCard, pipeTitle, pipeElapsed, pipeBar, pipeErr, pipeActions, homeResult;

  function recElapsed() {
    var c = home.clock;
    return (c.activeMs + (c.running ? performance.now() - c.segStart : 0)) / 1000;
  }
  function clockPause() { if (home.clock.running) { home.clock.activeMs += performance.now() - home.clock.segStart; home.clock.running = false; } }
  function clockResume() { home.clock.segStart = performance.now(); home.clock.running = true; }

  function setRecMode(mode) {
    home.mode = mode;
    recBtn.classList.toggle('recording', mode === 'recording');
    recBtn.classList.toggle('paused', mode === 'paused');
    recBtn.classList.toggle('busy', mode === 'busy' || mode === 'off');
    recBtn.setAttribute('aria-label', mode === 'recording' ? '정지하고 바로 정리' : mode === 'paused' ? '녹음 계속' : '녹음 시작');
    recPause.hidden = !(mode === 'recording' || mode === 'paused');
    recPause.textContent = mode === 'paused' ? '계속 녹음' : '일시정지';
    recPause.disabled = false;
  }
  function recErrorText(err) {
    var name = err && err.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return '마이크 권한이 거부되었습니다. 주소창 옆의 마이크 아이콘에서 허용으로 바꾼 뒤 다시 눌러 주세요.';
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return '마이크를 찾지 못했습니다. 기기에 마이크가 연결되어 있는지 확인해 주세요.';
    if (name === 'NotReadableError') return '다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫고 다시 눌러 주세요.';
    if (name === 'TypeError') return '이 브라우저에서는 마이크를 쓸 수 없습니다. HTTPS 주소인지 확인해 주세요.';
    return '녹음을 시작하지 못했습니다: ' + (err && err.message ? err.message : err);
  }
  function showRecError(err) {
    console.warn('rec error', err);
    recState.textContent = recErrorText(err);
    recState.classList.add('err');
    setRecMode('idle');
    MG.toast('마이크를 열지 못했습니다', 'err');
  }
  function pickMime() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    var cands = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < cands.length; i++) if (MediaRecorder.isTypeSupported(cands[i])) return cands[i];
    return '';
  }
  function renderLive(interim) {
    var finals = home.segments.map(function (s) { return s.text; }).join(' ');
    if (!finals && !interim) {
      liveText.textContent = home.mode === 'recording' || home.mode === 'paused' ? '듣는 중…' : '녹음을 시작하면 말한 내용이 여기에 바로 나타납니다.';
      return;
    }
    liveText.innerHTML = MG.esc(finals) + (interim ? (finals ? ' ' : '') + '<span class="interim">' + MG.esc(interim) + '</span>' : '');
  }
  function startHomeDictation() {
    home.dictationError = null;
    if (!MG.speechSupported) { home.dict = null; return; }
    home.dict = MG.createDictation({
      lang: $('#home-lang').value,
      segments: home.segments,
      clock: recElapsed,
      onUpdate: function (u) { renderLive(u && u.interim || ''); },
      onError: function (code) {
        if (code === 'not-allowed' || code === 'service-not-allowed') home.dictationError = 'blocked';
        else if (code === 'network') home.dictationError = 'network';
        else if (code === 'language-not-supported') home.dictationError = 'lang';
      }
    });
    home.dict.start();
  }

  async function startRecording(auto) {
    if (home.mode !== 'idle') return;
    recState.classList.remove('err');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      showRecError(new Error('이 브라우저는 녹음을 지원하지 않습니다. 크롬·엣지·사파리 최신 버전을 써 주세요.'));
      return;
    }
    recState.textContent = '마이크를 여는 중…';
    recBtn.classList.add('busy');
    var constraints = { audio: { echoCancellation: $('#rec-echo').checked, noiseSuppression: $('#rec-ns').checked, autoGainControl: $('#rec-agc').checked, channelCount: 1 } };
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia(constraints); }
    catch (e) { showRecError(e); return; }

    var mime = pickMime(), mr;
    try { mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
    catch (e2) { try { mr = new MediaRecorder(stream); } catch (e3) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e4) {} showRecError(e3); return; } }

    home.stream = stream; home.mr = mr; home.chunks = [];
    home.mime = mr.mimeType || mime || 'audio/webm';
    home.finalizing = false; home.pipelineStarted = false; home.rawBlob = null;
    mr.ondataavailable = function (ev) { if (ev.data && ev.data.size) home.chunks.push(ev.data); };
    mr.onstop = function () { onRecorderStop(); };
    mr.onerror = function (ev) { showRecError((ev && ev.error) || new Error('녹음 오류')); };

    // 입력 레벨 미터
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      home.ac = new AC();
      if (home.ac.state === 'suspended') { try { home.ac.resume(); } catch (e) {} }
      home.analyser = home.ac.createAnalyser();
      home.analyser.fftSize = 1024; home.analyser.smoothingTimeConstant = 0.75;
      home.ac.createMediaStreamSource(stream).connect(home.analyser);
      home.meterData = new Uint8Array(home.analyser.fftSize);
    } catch (e) { home.analyser = null; }

    // 자동 파이프라인 초기화
    resetPipeline();
    homeResult.hidden = true;
    home.segments = [];
    home.clock.activeMs = 0; home.clock.running = true; home.clock.segStart = performance.now();
    recTimer.textContent = '00:00';
    home.dict = null;
    startHomeDictation();

    try { mr.start(250); } catch (e) { try { mr.start(); } catch (e2) { showRecError(e2); return; } }
    setRecMode('recording');
    recBtn.classList.remove('busy');
    recState.textContent = '녹음 중 — 버튼을 누르면 정지하고 바로 정리합니다';
    renderLive('');
    startMeterLoop();
    startTimerLoop();
    if (auto) MG.toast('바로 녹음을 시작합니다', 'ok');
  }

  function pauseRecording() {
    if (home.mode !== 'recording') return;
    try { home.mr.pause(); } catch (e) {}
    clockPause();
    if (home.dict) home.dict.abort();
    home.dict = null;
    renderLive('');
    setRecMode('paused');
    recState.textContent = '일시정지됨 — 계속 녹음 버튼을 누르면 이어서 녹음합니다';
  }
  function resumeRecording() {
    if (home.mode !== 'paused') return;
    try { home.mr.resume(); } catch (e) {}
    clockResume();
    startHomeDictation();
    setRecMode('recording');
    recState.textContent = '녹음 중 — 버튼을 누르면 정지하고 바로 정리합니다';
    startMeterLoop();
    startTimerLoop();
  }

  function stopRecording() {
    if (home.mode !== 'recording' && home.mode !== 'paused') return;
    if (home.mode === 'recording') clockPause();
    if (home.dict) { try { home.dict.stop(); } catch (e) {} }
    setRecMode('busy');
    recBtn.classList.add('busy');
    recState.textContent = '녹음을 마무리하는 중…';
    stopMeterLoop();
    var started = false;
    try {
      if (home.mr && home.mr.state !== 'inactive') { home.mr.stop(); started = true; }
    } catch (e) { started = false; }
    clearTimeout(home.stopTimeout);
    home.stopTimeout = setTimeout(function () { if (!home.finalizing) onRecorderStop(); }, 900);
    if (!started) onRecorderStop();
  }

  async function onRecorderStop() {
    if (home.finalizing) return;
    home.finalizing = true;
    clearTimeout(home.stopTimeout);
    try {
      var blob = new Blob(home.chunks || [], { type: home.mime || 'audio/webm' });
      try { if (home.stream) home.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      try { if (home.ac) home.ac.close(); } catch (e) {}
      home.ac = null; home.analyser = null; home.stream = null;
      // 마지막 음성 인식 확정 결과를 잠깐 기다린다
      await new Promise(function (r) { setTimeout(r, 700); });
      if (!blob.size) {
        recState.textContent = '녹음된 내용이 없습니다. 다시 눌러 녹음해 주세요.';
        recState.classList.add('err');
        setRecMode('idle');
        return;
      }
      home.rawBlob = blob;
      await runHomePipeline(blob);
    } catch (err) {
      console.warn('stop error', err);
      recState.textContent = '녹음을 마무리하지 못했습니다: ' + (err && err.message ? err.message : err);
      recState.classList.add('err');
      setRecMode('idle');
    } finally {
      home.finalizing = false;
    }
  }

  function homeSettings() {
    var p = MG.PRESETS[state.settings.homePreset] || MG.PRESETS.balanced;
    return { strength: p.strength, hpHz: p.hpHz, lpHz: p.lpHz, presence: p.presence, compress: p.compress, hum: p.hum };
  }

  function resetPipeline() {
    pipeCard.hidden = true;
    pipeErr.hidden = true; pipeErr.textContent = '';
    pipeActions.hidden = true;
    pipeBar.style.width = '0%';
    pipeTitle.textContent = '정리하는 중…';
    pipeElapsed.textContent = '';
    $$('#pipe-steps li').forEach(function (li) { li.className = ''; var s = li.querySelector('small'); if (s) s.textContent = '대기'; });
    home.pipelineStarted = false;
  }
  function stepEl(name) { return $('#pipe-steps li[data-step="' + name + '"]'); }
  function setStep(name, cls, sub) {
    var li = stepEl(name); if (!li) return;
    li.className = cls;
    if (sub != null) li.querySelector('small').textContent = sub;
  }

  async function runHomePipeline(blob) {
    home.pipelineStarted = true;
    var t0 = performance.now();
    pipeCard.hidden = false;
    homeResult.hidden = true;
    resetPipeline();
    pipeCard.hidden = false;
    var ticker = setInterval(function () { pipeElapsed.textContent = ((performance.now() - t0) / 1000).toFixed(1) + '초'; }, 100);
    function fail(stepName, err) {
      console.warn('pipeline error', err);
      var msg = err && err.message ? err.message : String(err);
      if (stepName) setStep(stepName, 'err', msg);
      pipeErr.hidden = false;
      pipeErr.textContent = '정리하지 못했습니다: ' + msg;
      pipeActions.hidden = false;
      pipeTitle.textContent = '정리하지 못했습니다';
    }
    try {
      // ① 잡음 제거·명료화
      setStep('clean', 'run', '오디오를 읽는 중');
      var audioBuffer;
      try { audioBuffer = await decodeBlob(blob); }
      catch (e) { fail('clean', e); return; }
      var res;
      try {
        res = await MG.processAudio(audioBuffer, homeSettings(), function (p) {
          if (p.phase === 'analyze') { setStep('clean', 'run', '조용한 구간에서 잡음 성분 재는 중'); }
          else if (p.phase === 'denoise') { setStep('clean', 'run', '스펙트럼 잡음 억제 ' + Math.round(p.p * 100) + '%'); pipeBar.style.width = Math.round(p.p * 70) + '%'; }
          else if (p.phase === 'enhance') { setStep('clean', 'run', '저역·고역 컷, EQ, 압축'); pipeBar.style.width = '80%'; }
        });
      } catch (e) { fail('clean', e); return; }
      var dn = res.after.noiseDb - res.before.noiseDb;
      setStep('clean', 'done', '소음 구간 ' + MG.fmtDbAbs(res.before.noiseDb) + ' → ' + MG.fmtDbAbs(res.after.noiseDb) + ' (' + signed(dn) + ' dB)');

      // ② WAV
      setStep('wav', 'run', '16비트 WAV로 인코딩');
      await MG.tick();
      var wavBlob = MG.encodeWav(res.samples, res.sampleRate);
      var session = {
        name: '녹음 ' + MG.stamp(), source: 'record',
        origBuffer: audioBuffer, origBlob: blob, origUrl: URL.createObjectURL(blob),
        cleanSamples: res.samples, cleanBlob: wavBlob, cleanUrl: URL.createObjectURL(wavBlob),
        sampleRate: res.sampleRate, stats: { before: res.before, after: res.after }, duration: res.after.duration, profile: res.profile
      };
      revokeSession(state.audio);
      state.audio = session;
      recalcPeaks(session);
      setStep('wav', 'done', MG.fmtBytes(wavBlob.size) + ' · ' + (res.sampleRate / 1000).toFixed(1) + ' kHz 모노');
      pipeBar.style.width = '88%';

      // ③ 텍스트 변환 (녹음 중 실시간으로 받아 둔 확정 결과)
      var segs = MG.normalizeSegments(home.segments, session.duration);
      var text = segs.map(function (s) { return s.text; }).join(' ').trim();
      var textState = 'done', textSub = '', whisperOffer = false;
      if (!MG.speechSupported) {
        textState = 'skip'; whisperOffer = true;
        textSub = '이 브라우저는 실시간 받아쓰기를 지원하지 않습니다 — 로컬 Whisper로 변환하세요';
      } else if (home.dictationError) {
        textState = 'skip'; whisperOffer = true;
        textSub = home.dictationError === 'blocked' ? '브라우저 음성 인식이 막혀 있습니다 — 로컬 Whisper로 변환하세요' : (home.dictationError === 'network' ? '음성 인식 서비스에 연결하지 못했습니다 — 로컬 Whisper로 변환하세요' : '음성 인식 언어를 쓸 수 없습니다 — 로컬 Whisper로 변환하세요');
      } else if (!text) {
        textState = 'skip'; whisperOffer = true;
        textSub = '인식된 말이 없습니다 — 로컬 Whisper로 변환할 수 있습니다';
      } else {
        textSub = segs.length + '개 구간 · ' + text.length + '자';
      }
      setStep('text', textState, textSub);
      pipeBar.style.width = '92%';

      // ④ 저장 + 복사
      setStep('save', 'run', '기기 기록에 저장하는 중');
      var title = '녹음 ' + MG.stamp();
      var rec = { kind: 'recording', title: title, text: text, segments: segs, lang: $('#home-lang').value, duration: session.duration, stats: summarizeStats(res), audio: wavBlob, mime: 'audio/wav' };
      var id = null;
      try { id = await MG.Store.add(rec); } catch (e) {}
      home.lastRec = { id: id, segments: segs, duration: session.duration, title: title };
      home.lastSession = session;
      renderHomeResult(rec, session, { textState: textState, whisperOffer: whisperOffer, id: id });

      var copied = false;
      if (text) { try { copied = await MG.copyText(text); } catch (e) {} }
      updateCopyBtn($('#res-copy'), copied);
      setStep('save', 'done', (id ? '기록에 저장됨' : '기록 저장은 못 했지만 결과는 유지됩니다') + (text ? (copied ? ' · 텍스트가 클립보드에 복사됨' : ' · 복사 버튼을 누르면 복사') : ''));
      pipeBar.style.width = '100%';
      refreshNotesCount();
      var secs = ((performance.now() - t0) / 1000).toFixed(1);
      pipeTitle.textContent = '정리 끝 — ' + secs + '초 만에 완료';
      recState.textContent = '버튼을 누르면 바로 녹음을 시작합니다';
      recState.classList.remove('err');
      recTimer.textContent = '00:00';
      renderLive('');
      setRecMode('idle');
      recBtn.classList.remove('busy');
    } catch (err) {
      fail(null, err);
      setRecMode('idle');
    } finally {
      clearInterval(ticker);
      pipeElapsed.textContent = ((performance.now() - t0) / 1000).toFixed(1) + '초';
    }
  }

  function updateCopyBtn(btn, copied) {
    btn.textContent = copied ? '복사됨 ✓' : '텍스트 복사';
    btn.classList.toggle('copied', !!copied);
    clearTimeout(btn._t);
    if (copied) btn._t = setTimeout(function () { btn.textContent = '텍스트 복사'; }, 2400);
  }

  function renderHomeResult(rec, session, info) {
    $('#res-title').textContent = rec.title;
    $('#res-sub').textContent = MG.fmtTime(session.duration) + ' · ' + (session.sampleRate / 1000).toFixed(1) + ' kHz 모노 · WAV ' + MG.fmtBytes(session.cleanBlob.size) + (info.id ? ' · 기기에 저장됨' : '');
    $('#res-stats').innerHTML = buildStatsHtml(session.stats);
    var ta = $('#res-text');
    ta.value = rec.text || '';
    $('#res-lang-note').textContent = rec.text ? '녹음 중 브라우저 내장 음성 인식으로 받아쓴 뒤 정리본 기준으로 시각을 맞췄습니다. 문장을 고치면 저장된 기록에도 반영됩니다.' : '텍스트가 비어 있습니다. 아래 버튼으로 기기에서 도는 Whisper 변환을 시작할 수 있습니다.';
    $('#res-whisper').hidden = !info.whisperOffer;
    $('#res-note').textContent = '';
    homeResult.hidden = false;
    playerHome.setData({ origUrl: session.origUrl, cleanUrl: session.cleanUrl, duration: session.duration, origPeaks: session.origPeaks, cleanPeaks: session.cleanPeaks });
    playerHome.redraw();
    try { homeResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
  }

  function startHomeWhisper() {
    if (!state.audio) return;
    go('stt');
    setTimeout(function () { runWhisper(); }, 60);
  }

  // -------- meter + timer
  function drawMeterFrame(level) {
    var cv = $('#rec-meter');
    if (!cv) return;
    var cw = cv.clientWidth || 300, chh = cv.clientHeight || 44;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(chh * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(chh * dpr); }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, chh);
    ctx.fillStyle = '#f3f1ea'; ctx.fillRect(0, 0, cw, chh);
    var trackX = 12, trackW = cw - 24, midY = chh / 2;
    ctx.fillStyle = '#e3e7df';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(trackX, midY - 7, trackW, 14, 7); else ctx.rect(trackX, midY - 7, trackW, 14);
    ctx.fill();
    var w = Math.max(6, level * trackW);
    ctx.fillStyle = level > 0.8 ? '#a3382e' : (level > 0 ? '#17614f' : '#d3d9d1');
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(trackX, midY - 7, w, 14, 7); else ctx.rect(trackX, midY - 7, w, 14);
    ctx.fill();
  }
  function startMeterLoop() {
    stopMeterLoop();
    function frame() {
      var level = 0;
      if (home.analyser && home.meterData) {
        home.analyser.getByteTimeDomainData(home.meterData);
        var sum = 0;
        for (var i = 0; i < home.meterData.length; i++) { var v = (home.meterData[i] - 128) / 128; sum += v * v; }
        level = Math.min(1, Math.sqrt(sum / home.meterData.length) * 3.4);
      }
      home.level = level;
      drawMeterFrame(level);
      if (home.mode === 'recording' || home.mode === 'paused') home.meterRaf = requestAnimationFrame(frame);
    }
    home.meterRaf = requestAnimationFrame(frame);
  }
  function stopMeterLoop() { if (home.meterRaf) cancelAnimationFrame(home.meterRaf); home.meterRaf = 0; }
  function startTimerLoop() {
    clearInterval(home.timerId);
    home.timerId = setInterval(function () {
      if (home.mode !== 'recording' && home.mode !== 'paused') { clearInterval(home.timerId); return; }
      recTimer.textContent = MG.fmtClock(recElapsed());
    }, 200);
  }

  // ================================================================ CLEAN view
  var clean = state.clean;
  var cleanStatus, cleanRun, cleanBar, cleanBarWrap, cleanResult, cleanStats;

  function showElErr(sel, msg) {
    var el = $(sel); if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ''; } else { el.hidden = false; el.textContent = msg; }
  }
  function loadCleanFile(file) {
    if (!file) return;
    clean.file = file; clean.name = file.name || '오디오';
    showElErr('#clean-err', '');
    cleanResult.hidden = true;
    cleanStatus.textContent = '오디오를 읽는 중…';
    cleanRun.disabled = true;
    decodeBlob(file).then(function (buf) {
      clean.buffer = buf;
      $('#clean-info').hidden = false;
      $('#ci-name').textContent = clean.name;
      $('#ci-len').textContent = MG.fmtTime(buf.duration) + ' (' + buf.duration.toFixed(1) + '초)';
      $('#ci-fmt').textContent = (buf.sampleRate / 1000).toFixed(1) + ' kHz · ' + (buf.numberOfChannels > 1 ? '스테레오' : '모노') + ' · ' + MG.fmtBytes(file.size);
      cleanRun.disabled = false;
      cleanStatus.textContent = '‘잡음 정리 실행’을 누르면 시작합니다.';
    }).catch(function (err) {
      clean.buffer = null;
      showElErr('#clean-err', '오디오를 열지 못했습니다: ' + (err && err.message ? err.message : err));
      cleanStatus.textContent = '파일을 읽지 못했습니다.';
    });
  }
  function readCleanSettings() {
    return { strength: +$('#clean-strength').value, hpHz: +$('#clean-hp').value, lpHz: +$('#clean-lp').value, presence: $('#clean-presence').checked, compress: $('#clean-compress').checked, hum: $('#clean-hum').checked };
  }
  function applyCleanControls(s) {
    $('#clean-strength').value = s.strength; $('#out-strength').textContent = s.strength;
    $('#clean-hp').value = s.hpHz; $('#out-hp').textContent = s.hpHz + ' Hz';
    $('#clean-lp').value = s.lpHz; $('#out-lp').textContent = (s.lpHz / 1000).toFixed(s.lpHz % 1000 ? 2 : 1).replace(/\.0$/, '') + ' kHz';
    $('#clean-presence').checked = !!s.presence; $('#clean-compress').checked = !!s.compress; $('#clean-hum').checked = !!s.hum;
    $$('#clean-preset button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-preset') === state.settings.cleanPreset); });
  }
  function markCleanCustom() { $$('#clean-preset button').forEach(function (b) { b.classList.remove('on'); }); }
  function runClean() {
    if (!clean.buffer || clean.processing) return;
    if (!clean.file) return;
    clean.processing = true;
    cleanRun.disabled = true;
    cleanBarWrap.hidden = false;
    cleanBar.style.width = '0%';
    showElErr('#clean-err', '');
    var t0 = performance.now();
    var settings = readCleanSettings();
    MG.processAudio(clean.buffer, settings, function (p) {
      cleanBar.style.width = Math.round(p.p * 100) + '%';
      cleanStatus.textContent = p.label + '…';
    }).then(function (res) {
      var wavBlob = MG.encodeWav(res.samples, res.sampleRate);
      var session = {
        name: clean.name, source: 'file',
        origBuffer: clean.buffer, origBlob: clean.file, origUrl: URL.createObjectURL(clean.file),
        cleanSamples: res.samples, cleanBlob: wavBlob, cleanUrl: URL.createObjectURL(wavBlob),
        sampleRate: res.sampleRate, stats: { before: res.before, after: res.after }, duration: res.after.duration, profile: res.profile
      };
      revokeSession(state.audio);
      state.audio = session;
      recalcPeaks(session);
      cleanResult.hidden = false;
      $('#clean-res-sub').textContent = clean.name + ' · ' + MG.fmtTime(session.duration) + ' · WAV ' + MG.fmtBytes(wavBlob.size) + ' (' + (res.sampleRate / 1000).toFixed(1) + ' kHz 모노)';
      cleanStats.innerHTML = buildStatsHtml(session.stats);
      playerClean.setData({ origUrl: session.origUrl, cleanUrl: session.cleanUrl, duration: session.duration, origPeaks: session.origPeaks, cleanPeaks: session.cleanPeaks });
      cleanBar.style.width = '100%';
      var secs = ((performance.now() - t0) / 1000).toFixed(1);
      cleanStatus.textContent = '정리 완료 (' + secs + '초). 결과를 아래에서 비교해 보세요.';
      updateSttFileLabel();
      try { cleanResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    }).catch(function (err) {
      console.warn('clean error', err);
      showElErr('#clean-err', '정리하지 못했습니다: ' + (err && err.message ? err.message : err));
      cleanStatus.textContent = '정리를 끝내지 못했습니다.';
    }).then(function () {
      clean.processing = false; cleanRun.disabled = false;
    });
  }
  function saveCleanRecord() {
    var s = state.audio;
    if (!s || !s.cleanBlob) return;
    var title = s.name || '오디오';
    var rec = { kind: 'file', title: title, text: '', segments: [], lang: '', duration: s.duration, stats: summarizeStats({ before: s.stats.before, after: s.stats.after }), audio: s.cleanBlob, mime: 'audio/wav' };
    MG.Store.add(rec).then(function () {
      MG.toast('기록에 저장했습니다', 'ok');
      refreshNotesCount();
    });
  }

  // ================================================================ STT view
  var stt = state.stt;
  var sttResult, sttText, sttSegs, sttSavedNote, sttRun, sttProgress, sttBar, sttBarWrap, sttError;

  function renderSttResult(info) {
    // info: { title, sub, text, segments, duration, kind, recordId }
    sttResult.hidden = false;
    $('#stt-res-title').textContent = info.title || '받아쓴 텍스트';
    $('#stt-res-sub').textContent = info.sub || '';
    if (document.activeElement !== sttText || sttText.value !== info.text) sttText.value = info.text || '';
    sttSegs.innerHTML = (info.segments || []).map(function (s) {
      return '<div class="seg-row"><time>' + MG.fmtTime(s.start) + '</time><span>' + MG.esc(s.text) + '</span></div>';
    }).join('');
    stt.lastRec = { id: info.recordId || null, segments: info.segments || [], duration: info.duration || 0, title: info.title || '받아쓰기' };
    sttSavedNote.textContent = info.recordId ? '기기에 자동 저장되었습니다. 문장을 고치면 저장된 기록에도 반영됩니다.' : '';
  }
  function sttJoinedText() { return stt.segments.map(function (s) { return s.text; }).join(' ').trim(); }
  function sttClock() { return (performance.now() - stt.startTime) / 1000; }

  function startSttDictation() {
    if (!MG.speechSupported) return;
    stt.segments = [];
    stt.startTime = performance.now();
    sttResult.hidden = false;
    $('#stt-res-title').textContent = '마이크 받아쓰기';
    $('#stt-res-sub').textContent = '듣는 중…';
    sttText.value = '';
    sttSegs.innerHTML = '';
    sttSavedNote.textContent = '';
    stt.lastRec = null;
    stt.interim = '';
    stt.dict = MG.createDictation({
      lang: $('#stt-lang').value,
      segments: stt.segments,
      clock: sttClock,
      onUpdate: function (u) {
        if (u && u.interim != null) {
          stt.interim = u.interim;
          var finals = sttJoinedText();
          $('#stt-interim').innerHTML = MG.esc(finals) + (u.interim ? (finals ? ' ' : '') + '<span class="muted">' + MG.esc(u.interim) + '</span>' : '');
          if (finals || u.interim) $('#stt-interim').style.color = '';
        }
        if (u && u.segment) {
          if (document.activeElement !== sttText) sttText.value = sttJoinedText();
          sttSegs.innerHTML = stt.segments.map(function (s) {
            return '<div class="seg-row"><time>' + MG.fmtTime(s.start) + '</time><span>' + MG.esc(s.text) + '</span></div>';
          }).join('');
          refreshSttState();
        }
      },
      onError: function (code) {
        if (code === 'not-allowed' || code === 'service-not-allowed') { stt.blocked = true; $('#stt-state').textContent = '마이크·음성 인식 권한이 거부되었습니다.'; }
        else if (code === 'network') { $('#stt-state').textContent = '음성 인식 서비스에 연결하지 못했습니다.'; }
        else { $('#stt-state').textContent = '음성 인식 오류: ' + code; }
      },
      onEnd: function () { if (!stt.active) finishSttDictation(); }
    });
    stt.active = true; stt.blocked = false;
    stt.finishing = false;
    stt.dict.start();
    $('#stt-rec').textContent = '■ 받아쓰기 멈춤';
    $('#stt-interim').textContent = '듣는 중…';
    refreshSttState();
    clearInterval(stt.timer);
    stt.timer = setInterval(refreshSttState, 500);
  }
  function refreshSttState() {
    if (!stt.active) return;
    $('#stt-state').textContent = '듣는 중 ' + MG.fmtClock(sttClock()) + ' · 확정 ' + stt.segments.length + '구간';
  }
  function stopSttDictation() {
    if (!stt.active) return;
    stt.active = false;
    clearInterval(stt.timer);
    $('#stt-rec').textContent = '● 받아쓰기 시작';
    if (stt.dict) stt.dict.stop();
    $('#stt-state').textContent = '마무리하는 중…';
    setTimeout(finishSttDictation, 750);
  }
  function finishSttDictation() {
    if (stt.active || !stt.dict || stt.finishing) return;
    stt.finishing = true;
    stt.active = false;
    clearInterval(stt.timer);
    var text = sttJoinedText();
    var dur = sttClock();
    $('#stt-rec').textContent = '● 받아쓰기 시작';
    stt.dict = null;
    if (!stt.segments.length) {
      $('#stt-state').textContent = '멈춤 · 인식된 말이 없습니다';
      sttResult.hidden = true;
      stt.finishing = false;
      return;
    }
    var segs = MG.normalizeSegments(stt.segments, dur);
    $('#stt-state').textContent = '멈춤 · ' + segs.length + '구간 · ' + text.length + '자';
    var title = '마이크 ' + MG.stamp();
    MG.Store.add({ kind: 'dictation', title: title, text: text, segments: segs, lang: $('#stt-lang').value, duration: dur, stats: null, audio: null }).then(function (id) {
      renderSttResult({ title: title, sub: MG.fmtTime(dur) + ' · 브라우저 내장 음성 인식 · ' + segs.length + '구간', text: text, segments: segs, duration: dur, recordId: id });
      refreshNotesCount();
      stt.finishing = false;
    }, function () { stt.finishing = false; });
  }

  function updateSttFileLabel() {
    var el = $('#stt-file-name'); if (!el) return;
    if (stt.file && stt.file.buffer) { el.textContent = '선택한 파일: ' + stt.file.name + ' (' + MG.fmtTime(stt.file.buffer.duration) + ')'; sttRun.disabled = false; }
    else if (state.audio) { el.textContent = '불러온 오디오 사용: ' + state.audio.name + ' (' + MG.fmtTime(state.audio.duration) + ')'; sttRun.disabled = false; }
    else { el.textContent = '불러온 오디오가 없습니다.'; sttRun.disabled = !(stt.file && stt.file.buffer); }
  }
  function pickSttFile(file) {
    if (!file) return;
    $('#stt-error').hidden = true;
    $('#stt-progress').textContent = '오디오를 읽는 중…';
    decodeBlob(file).then(function (buf) {
      stt.file = { name: file.name, buffer: buf };
      updateSttFileLabel();
      $('#stt-progress').textContent = '준비됨 — ‘브라우저에서 받아쓰기 시작’을 누르세요.';
    }).catch(function (err) {
      stt.file = null;
      $('#stt-error').hidden = false;
      $('#stt-error').textContent = '오디오를 열지 못했습니다: ' + (err && err.message ? err.message : err);
      $('#stt-progress').textContent = '파일을 읽지 못했습니다.';
      updateSttFileLabel();
    });
  }

  async function runWhisper() {
    if (stt.busy) return;
    var buf = null, label = '';
    if (stt.file && stt.file.buffer) { buf = stt.file.buffer; label = stt.file.name; }
    else if (state.audio) {
      var useClean = $('#stt-use-clean').checked && state.audio.cleanSamples;
      if (useClean) {
        var AC = window.AudioContext || window.webkitAudioContext;
        var ac = new AC();
        buf = ac.createBuffer(1, state.audio.cleanSamples.length, state.audio.sampleRate);
        buf.getChannelData(0).set(state.audio.cleanSamples);
        try { ac.close(); } catch (e) {}
        label = state.audio.name + ' (정리본)';
      } else { buf = state.audio.origBuffer; label = state.audio.name + ' (원본)'; }
    }
    if (!buf) return;
    stt.busy = true;
    sttRun.disabled = true;
    $('#stt-unload').hidden = true;
    sttError.hidden = true;
    sttBarWrap.hidden = false;
    sttBar.style.width = '0%';
    sttProgress.textContent = '16 kHz 모노로 준비하는 중…';
    var t0 = performance.now();
    try {
      var samples16k = await MG.resample16k(buf);
      var modelKey = $('#stt-model').value, lang = $('#stt-file-lang').value;
      sttProgress.textContent = '모델을 준비하는 중… (처음에는 내려받느라 시간이 걸립니다)';
      var res = await MG.whisper.transcribe(samples16k, {
        modelKey: modelKey, lang: lang,
        onDownload: function (d) {
          if (d.total > 0) {
            var pct = Math.min(100, Math.round(d.loaded / d.total * 100));
            sttBar.style.width = pct + '%';
            sttProgress.textContent = '모델 내려받는 중 ' + pct + '% (' + MG.fmtBytes(d.loaded) + ' / ' + MG.fmtBytes(d.total) + ')';
          }
        },
        onStage: function () {
          sttBar.style.width = '100%';
          sttProgress.textContent = '기기에서 변환하는 중… (' + MG.fmtTime(samples16k.length / 16000) + ' 오디오 · ' + (MG.whisper.device === 'webgpu' ? 'WebGPU' : 'WASM') + ')';
        }
      });
      var text = (res.text || res.segments.map(function (s) { return s.text; }).join(' ')).trim();
      var secs = ((performance.now() - t0) / 1000).toFixed(1);
      var title = '받아쓰기 ' + MG.stamp();
      var id = null;
      try { id = await MG.Store.add({ kind: 'whisper', title: title, text: text, segments: res.segments, lang: lang, duration: res.duration, stats: null, audio: null }); } catch (e) {}
      renderSttResult({ title: title, sub: label + ' · ' + MG.fmtTime(res.duration) + ' · ' + res.model + ' (' + (res.device === 'webgpu' ? 'WebGPU' : 'WASM') + ') · ' + secs + '초', text: text, segments: res.segments, duration: res.duration, recordId: id });
      sttProgress.textContent = text ? ('변환 완료 — ' + res.segments.length + '개 구간, ' + text.length + '자 (' + secs + '초)') : '변환이 끝났지만 말이 인식되지 않았습니다.';
      $('#stt-unload').hidden = false;
      refreshNotesCount();
      try { sttResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    } catch (err) {
      console.warn('whisper error', err);
      var msg = err && err.message ? err.message : String(err);
      sttError.hidden = false;
      sttError.textContent = '로컬 Whisper 변환에 실패했습니다: ' + msg + '\n확인할 것: 인터넷 연결(첫 모델 다운로드), 브라우저 메모리, 더 작은 모델(tiny). 계속 안 되면 PC 스크립트(local-transcribe.py)를 쓰세요.';
      sttProgress.textContent = '변환하지 못했습니다.';
    } finally {
      stt.busy = false;
      sttRun.disabled = false;
    }
  }

  // ================================================================ export wiring
  function wireExports(opts) {
    // opts: { copy, txt, srt, get: () => { title, text, segments, duration } }
    function baseName() {
      var g = opts.get();
      return (g.title || 'malgyeol').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) + '_' + MG.fileStamp();
    }
    if (opts.copy) opts.copy.addEventListener('click', async function () {
      var g = opts.get();
      if (!g.text) { MG.toast('복사할 텍스트가 없습니다', 'err'); return; }
      var ok = await MG.copyText(g.text);
      if (ok) { updateCopyBtn(opts.copy, true); MG.toast('텍스트를 클립보드에 복사했습니다', 'ok'); }
      else MG.toast('복사하지 못했습니다. 텍스트를 길게 눌러 직접 복사해 주세요', 'err');
    });
    if (opts.txt) opts.txt.addEventListener('click', function () {
      var g = opts.get();
      if (!g.text) { MG.toast('내보낼 텍스트가 없습니다', 'err'); return; }
      MG.downloadBlob(new Blob([MG.toTxt(g.title, g.text)], { type: 'text/plain;charset=utf-8' }), baseName() + '.txt');
    });
    if (opts.srt) opts.srt.addEventListener('click', function () {
      var g = opts.get();
      var segs = MG.segmentsForText(g.text, g.segments, g.duration);
      if (!g.text || !segs.length) { MG.toast('자막으로 만들 텍스트가 없습니다', 'err'); return; }
      MG.downloadBlob(new Blob([MG.toSrt(segs)], { type: 'text/plain;charset=utf-8' }), baseName() + '.srt');
    });
  }

  // ================================================================ NOTES
  async function refreshNotesCount() {
    try {
      var list = await MG.Store.list();
      var badge = $('#nav-notes-count');
      if (list.length) { badge.hidden = false; badge.textContent = list.length > 99 ? '99+' : String(list.length); }
      else badge.hidden = true;
    } catch (e) {}
  }
  function kindInfo(kind) {
    if (kind === 'recording') return ['녹음', 'k-rec'];
    if (kind === 'file') return ['파일 정리', 'k-file'];
    if (kind === 'dictation') return ['받아쓰기', 'k-dict'];
    if (kind === 'whisper') return ['Whisper', 'k-whisper'];
    return ['기록', ''];
  }
  async function refreshNotes() {
    try { state.notes.list = await MG.Store.list(); } catch (e) { state.notes.list = []; }
    renderNotesList();
    refreshNotesCount();
    if (state.notes.selected != null) {
      var still = state.notes.list.find(function (r) { return String(r.id) === String(state.notes.selected); });
      if (still) { if ($('#note-detail').hidden) openNote(still.id); }
      else closeNote();
    }
  }
  function renderNotesList() {
    var wrap = $('#notes-list');
    if (!state.notes.list.length) {
      wrap.innerHTML = '<div class="empty">아직 저장된 기록이 없습니다.<br>녹음하거나 파일을 받아쓰면 여기에 자동으로 쌓입니다.</div>';
      return;
    }
    wrap.innerHTML = state.notes.list.map(function (r) {
      var ki = kindInfo(r.kind);
      var meta = MG.stamp(new Date(r.createdAt)) + (r.duration ? ' · ' + MG.fmtTime(r.duration) : '') + (r.stats ? ' · 소음 ' + signed(r.stats.noiseAfter - r.stats.noiseBefore) + ' dB' : '');
      var snip = (r.text || '').replace(/\s+/g, ' ').trim().slice(0, 70) || (r.audio ? '텍스트 없음 · 정리된 WAV 보관 중' : '텍스트 없음');
      return '<button type="button" class="note-btn' + (String(state.notes.selected) === String(r.id) ? ' on' : '') + '" data-id="' + MG.esc(r.id) + '">' +
        '<span class="note-kind ' + ki[1] + '">' + ki[0] + '</span><b class="note-title">' + MG.esc(r.title || '제목 없음') + '</b>' +
        '<span class="note-meta">' + MG.esc(meta) + '</span><span class="note-snip">' + MG.esc(snip) + '</span></button>';
    }).join('');
  }
  function closeNote() {
    state.notes.selected = null;
    var det = $('#note-detail');
    det.hidden = true; det.innerHTML = '';
    if (state.notes.audioUrl) { try { URL.revokeObjectURL(state.notes.audioUrl); } catch (e) {} state.notes.audioUrl = null; }
    renderNotesList();
  }
  function openNote(id) {
    var r = state.notes.list.find(function (x) { return String(x.id) === String(id); });
    if (!r) return;
    state.notes.selected = r.id;
    renderNotesList();
    var det = $('#note-detail');
    det.hidden = false;
    if (state.notes.audioUrl) { try { URL.revokeObjectURL(state.notes.audioUrl); } catch (e) {} state.notes.audioUrl = null; }
    var audioHtml = '';
    if (r.audio) {
      state.notes.audioUrl = URL.createObjectURL(r.audio);
      audioHtml = '<audio class="nd-audio" controls preload="metadata" src="' + state.notes.audioUrl + '"></audio>';
    }
    var ki = kindInfo(r.kind);
    det.innerHTML =
      '<div class="detail-head"><input class="nd-title" id="nd-title" aria-label="기록 제목" value="' + MG.esc(r.title || '') + '" /><button class="icon-btn" id="nd-close" type="button" aria-label="닫기">✕</button></div>' +
      '<p class="muted tiny" id="nd-meta">' + ki[0] + ' · ' + MG.esc(MG.stamp(new Date(r.createdAt))) + (r.duration ? ' · ' + MG.fmtTime(r.duration) : '') + ' · 이 기기에만 저장됨</p>' +
      (r.stats ? '<div class="stat-row" style="margin-top:10px">' + buildStatsHtml(r.stats) + '</div>' : '') +
      audioHtml +
      '<label class="sr-only" for="nd-text">기록 텍스트</label>' +
      '<textarea id="nd-text" rows="9" placeholder="텍스트가 없습니다. 직접 적을 수 있습니다."></textarea>' +
      '<div class="nd-actions">' +
        '<button id="nd-copy" class="btn primary sm" type="button">텍스트 복사</button>' +
        '<button id="nd-txt" class="btn ghost sm" type="button">.txt</button>' +
        '<button id="nd-srt" class="btn ghost sm" type="button">.srt</button>' +
        (r.audio ? '<button id="nd-wav" class="btn ghost sm" type="button">WAV 다운로드</button>' : '') +
        '<button id="nd-del" class="btn danger sm" type="button">삭제</button>' +
        '<span class="muted tiny" id="nd-saved"></span>' +
      '</div>';
    $('#nd-text').value = r.text || '';
    var cur = { ref: r };
    function persist() {
      var text = $('#nd-text').value;
      var title = $('#nd-title').value.trim() || r.title || '제목 없음';
      var segs = MG.segmentsForText(text, r.segments || [], r.duration || 0);
      r.text = text; r.title = title; r.segments = segs;
      MG.Store.update(r.id, { text: text, title: title, segments: segs }).then(function () {
        var s = $('#nd-saved'); if (s) { s.textContent = '저장됨'; clearTimeout(s._t); s._t = setTimeout(function () { if (s) s.textContent = ''; }, 1800); }
        renderNotesList();
      });
    }
    var deb = 0;
    $('#nd-text').addEventListener('input', function () { clearTimeout(deb); deb = setTimeout(persist, 700); });
    $('#nd-title').addEventListener('change', persist);
    $('#nd-close').addEventListener('click', closeNote);
    wireExports({
      copy: $('#nd-copy'), txt: $('#nd-txt'), srt: $('#nd-srt'),
      get: function () { return cur.ref; }
    });
    if ($('#nd-wav')) $('#nd-wav').addEventListener('click', function () {
      MG.downloadBlob(r.audio, (r.title || 'malgyeol').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) + '_clean.wav');
    });
    var del = $('#nd-del'), armed = false, armT = 0;
    del.addEventListener('click', function () {
      if (!armed) {
        armed = true; del.textContent = '한 번 더 누르면 삭제';
        armT = setTimeout(function () { armed = false; del.textContent = '삭제'; }, 3000);
        return;
      }
      clearTimeout(armT);
      MG.Store.remove(r.id).then(function () {
        closeNote(); refreshNotes(); MG.toast('기록을 삭제했습니다', 'ok');
      });
    });
  }

  // ================================================================ text persistence for home/stt editors
  function wireEditor(ta, getRef) {
    var t = 0;
    ta.addEventListener('input', function () {
      clearTimeout(t);
      t = setTimeout(function () {
        var ref = getRef(); if (!ref || ref.id == null) return;
        var text = ta.value;
        var segs = MG.segmentsForText(text, ref.segments || [], ref.duration || 0);
        ref.segments = segs;
        MG.Store.update(ref.id, { text: text, segments: segs });
      }, 800);
    });
  }

  // ================================================================ init
  function initControls() {
    var s = state.settings;
    // home
    $('#home-lang').value = s.lang;
    $$('#home-preset button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-preset') === s.homePreset); });
    $('#speech-support').textContent = MG.speechSupported ? '실시간 받아쓰기 사용 가능' : '이 브라우저는 실시간 받아쓰기 미지원 — 텍스트는 로컬 Whisper로 변환';
    if (!MG.speechSupported) $('#speech-support').style.color = 'var(--amber)';
    // clean
    var p = MG.PRESETS[s.cleanPreset] || MG.PRESETS.balanced;
    applyCleanControls(s.cleanPreset ? { strength: s.strength, hpHz: s.hp, lpHz: s.lp, presence: s.presence, compress: s.compress, hum: s.hum } : p);
    // stt
    $('#stt-model').value = s.model;
    $('#stt-file-lang').value = s.fileLang;
    if (!MG.speechSupported) { $('#stt-unsupported').hidden = false; $('#stt-rec').disabled = true; }
  }

  function init() {
    // DOM refs
    recBtn = $('#rec-btn'); recPause = $('#rec-pause'); recTimer = $('#rec-timer'); recState = $('#rec-state'); liveText = $('#live-text');
    pipeCard = $('#pipe-card'); pipeTitle = $('#pipe-title'); pipeElapsed = $('#pipe-elapsed'); pipeBar = $('#pipe-bar'); pipeErr = $('#pipe-err'); pipeActions = $('#pipe-actions');
    homeResult = $('#home-result');
    cleanStatus = $('#clean-status'); cleanRun = $('#clean-run'); cleanBar = $('#clean-bar'); cleanBarWrap = $('#clean-bar-wrap'); cleanResult = $('#clean-result'); cleanStats = $('#clean-stats');
    sttResult = $('#stt-result'); sttText = $('#stt-text'); sttSegs = $('#stt-segs'); sttSavedNote = $('#stt-saved-note'); sttRun = $('#stt-run'); sttProgress = $('#stt-progress'); sttBar = $('#stt-bar'); sttBarWrap = $('#stt-bar-wrap'); sttError = $('#stt-error');

    playerHome = makePlayer({ canvas: $('#res-wave'), playBtn: $('#res-play'), abEl: $('#res-ab'), timeEl: $('#res-time') });
    playerClean = makePlayer({ canvas: $('#clean-wave'), playBtn: $('#clean-play'), abEl: $('#clean-ab'), timeEl: $('#clean-time') });

    initControls();
    updateSttFileLabel();
    try { drawMeterFrame(0); } catch (e) {}

    // routing
    window.addEventListener('hashchange', function () {
      if (state.route === 'stt' && stt.active) stopSttDictation();
      applyRoute(currentRoute());
    });
    applyRoute(currentRoute());

    // home recorder
    recBtn.addEventListener('click', function () {
      if (home.mode === 'idle') startRecording(false);
      else if (home.mode === 'recording') stopRecording();
      else if (home.mode === 'paused') resumeRecording();
    });
    recPause.addEventListener('click', function () {
      if (home.mode === 'recording') pauseRecording();
      else if (home.mode === 'paused') resumeRecording();
    });
    $('#home-lang').addEventListener('change', function () { state.settings.lang = this.value; saveSettings(); });
    $$('#home-preset button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.settings.homePreset = b.getAttribute('data-preset'); saveSettings();
        $$('#home-preset button').forEach(function (x) { x.classList.toggle('on', x === b); });
      });
    });
    $('#pipe-retry').addEventListener('click', function () {
      if (home.rawBlob && home.mode === 'idle') { runHomePipeline(home.rawBlob); }
    });
    $('#res-play') && null;
    $('#res-again').addEventListener('click', function () {
      homeResult.hidden = true;
      try { recBtn.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    });
    $('#res-wav').addEventListener('click', function () {
      var s = state.audio; if (!s || !s.cleanBlob) return;
      var base = s.source === 'record' ? 'malgyeol_' + MG.fileStamp() : (s.name || 'audio').replace(/\.[^.]+$/, '') + '_' + MG.fileStamp();
      MG.downloadBlob(s.cleanBlob, base + '_clean.wav');
    });
    $('#res-whisper').addEventListener('click', startHomeWhisper);
    wireExports({
      copy: $('#res-copy'), txt: $('#res-txt'), srt: $('#res-srt'),
      get: function () { return { title: home.lastRec ? home.lastRec.title : '녹음', text: $('#res-text').value, segments: home.lastRec ? home.lastRec.segments : [], duration: home.lastRec ? home.lastRec.duration : 0 }; }
    });
    wireEditor($('#res-text'), function () { return home.lastRec; });

    // clean view
    $('#pick-file').addEventListener('click', function () { $('#file-input').click(); });
    $('#file-input').addEventListener('change', function () { if (this.files && this.files[0]) loadCleanFile(this.files[0]); this.value = ''; });
    var drop = $('#drop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'dragend'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) {
      e.preventDefault(); drop.classList.remove('over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) loadCleanFile(e.dataTransfer.files[0]);
    });
    $$('#clean-preset button').forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-preset');
        var p = MG.PRESETS[key];
        state.settings.cleanPreset = key;
        state.settings.strength = p.strength; state.settings.hp = p.hpHz; state.settings.lp = p.lpHz;
        state.settings.presence = p.presence; state.settings.compress = p.compress; state.settings.hum = p.hum;
        saveSettings();
        applyCleanControls(p);
      });
    });
    function onCleanSlider() {
      var s = readCleanSettings();
      state.settings.strength = s.strength; state.settings.hp = s.hpHz; state.settings.lp = s.lpHz;
      state.settings.presence = s.presence; state.settings.compress = s.compress; state.settings.hum = s.hum;
      state.settings.cleanPreset = '';
      $('#out-strength').textContent = s.strength;
      $('#out-hp').textContent = s.hpHz + ' Hz';
      $('#out-lp').textContent = (s.lpHz / 1000).toFixed(s.lpHz % 1000 ? 2 : 1) + ' kHz';
      markCleanCustom();
      saveSettings();
    }
    ['#clean-strength', '#clean-hp', '#clean-lp'].forEach(function (id) { $(id).addEventListener('input', onCleanSlider); });
    ['#clean-presence', '#clean-compress', '#clean-hum'].forEach(function (id) { $(id).addEventListener('change', onCleanSlider); });
    cleanRun.addEventListener('click', runClean);
    $('#clean-wav').addEventListener('click', function () {
      var s = state.audio; if (!s || !s.cleanBlob) return;
      var base = (s.name || 'audio').replace(/\.[^.]+$/, '');
      MG.downloadBlob(s.cleanBlob, base + '_clean.wav');
    });
    $('#clean-save').addEventListener('click', saveCleanRecord);

    // stt view
    $('#stt-rec').addEventListener('click', function () { if (stt.active) stopSttDictation(); else startSttDictation(); });
    $('#stt-lang').addEventListener('change', function () { if (stt.active) { stopSttDictation(); } });
    $('#stt-file-pick').addEventListener('click', function () { $('#stt-file-input').click(); });
    $('#stt-file-input').addEventListener('change', function () { if (this.files && this.files[0]) pickSttFile(this.files[0]); this.value = ''; });
    $('#stt-model').addEventListener('change', function () { state.settings.model = this.value; saveSettings(); });
    $('#stt-file-lang').addEventListener('change', function () { state.settings.fileLang = this.value; saveSettings(); });
    sttRun.addEventListener('click', function () { runWhisper(); });
    $('#stt-unload').addEventListener('click', function () { MG.whisper.unload(); $('#stt-unload').hidden = true; sttProgress.textContent = '모델을 메모리에서 내렸습니다. 다음 변환 때 다시 준비합니다.'; MG.toast('모델을 메모리에서 내렸습니다', 'ok'); });
    wireExports({
      copy: $('#stt-copy'), txt: $('#stt-txt'), srt: $('#stt-srt'),
      get: function () { return { title: stt.lastRec ? stt.lastRec.title : '받아쓰기', text: sttText.value, segments: stt.lastRec ? stt.lastRec.segments : [], duration: stt.lastRec ? stt.lastRec.duration : 0 }; }
    });
    wireEditor(sttText, function () { return stt.lastRec; });

    // auto view
    $('#copy-auto-url').addEventListener('click', async function () {
      var url = $('#auto-url').textContent.trim();
      var ok = await MG.copyText(url);
      var b = this;
      b.textContent = ok ? '복사됨 ✓' : '복사 실패';
      clearTimeout(b._t);
      b._t = setTimeout(function () { b.textContent = '복사'; }, 2400);
    });

    // notes
    $('#notes-list').addEventListener('click', function (ev) {
      var b = ev.target.closest('.note-btn'); if (!b) return;
      var id = b.getAttribute('data-id');
      var cur = state.notes.list.find(function (x) { return String(x.id) === id; });
      if (cur) openNote(cur.id);
    });

    // resize redraw
    var rz = 0;
    window.addEventListener('resize', function () {
      clearTimeout(rz);
      rz = setTimeout(function () { playerHome.redraw(); playerClean.redraw(); if (state.route === 'home' && (home.mode === 'recording' || home.mode === 'paused')) { /* meter auto */ } }, 120);
    });

    refreshNotesCount();

    // 서비스 워커: 앱 껍데기를 캐시해 오프라인에서도 열리게 한다
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* 등록 실패해도 앱은 그대로 동작 */ });
      });
    }

    // ?autostart=1 → 즉시 녹음
    var q = new URLSearchParams(location.search);
    if (q.get('autostart') === '1') {
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
      if (currentRoute() !== 'home') { location.hash = '#/home'; }
      setTimeout(function () { startRecording(true); }, 350);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
