/*
  고요STT stt — 받아쓰기 두 갈래.
  1) 브라우저 내장 음성 인식(Web Speech API)으로 마이크 실시간 받아쓰기.
     → 오디오가 브라우저 회사의 음성 인식 서비스로 전송될 수 있다. UI에 명시한다.
  2) 로컬 Whisper(Transformers.js + ONNX Runtime Web)로 오디오 파일을 기기 안에서 변환.
     → 모델만 처음 한 번 허깅페이스에서 내려받아 브라우저 캐시에 두고, 추론은 기기에서 한다.
*/
(function (global) {
  'use strict';
  var MG = global.MG = global.MG || {};
  var SRClass = global.SpeechRecognition || global.webkitSpeechRecognition;

  MG.speechSupported = !!SRClass;

  var LANG_BCP = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', es: 'es-ES' };
  var LANG_WHISPER = { ko: 'korean', en: 'english', ja: 'japanese', zh: 'chinese', es: 'spanish' };
  MG.LANG_BCP = LANG_BCP;

  /**
   * 실시간 받아쓰기 세션. segments 배열에 확정된 구간을 쌓는다.
   * clock() 은 녹음 시작 후 경과 초(일시정지를 뺀 실제 녹음 시간)를 돌려주는 함수.
   */
  function createDictation(opts) {
    var lang = opts.lang || 'ko';
    var segments = opts.segments || [];
    var clock = opts.clock || function () { return 0; };
    var onUpdate = opts.onUpdate || function () {};
    var onError = opts.onError || function () {};
    var onEnd = opts.onEnd || function () {};
    var active = false, blocked = false, rec = null, seen = {}, finalized = {}, interim = '';

    function elapsed() { try { return Math.max(0, clock()); } catch (e) { return 0; } }

    function spawn() {
      var r;
      try { r = new SRClass(); } catch (e) { onError('init'); return; }
      r.lang = LANG_BCP[lang] || lang;
      r.continuous = true;
      r.interimResults = true;
      r.maxAlternatives = 1;
      var localSeen = {}, localFin = {};
      r.onresult = function (ev) {
        var itr = '';
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var res = ev.results[i];
          var txt = ((res[0] && res[0].transcript) || '').trim();
          if (localSeen[i] == null) localSeen[i] = elapsed();
          if (res.isFinal) {
            if (txt && !localFin[i]) {
              localFin[i] = true;
              var start = Math.min(localSeen[i], elapsed());
              segments.push({ start: start, end: elapsed(), text: txt });
              onUpdate({ interim: '', segment: segments[segments.length - 1] });
            }
          } else if (txt) {
            itr += txt + ' ';
          }
        }
        interim = itr.trim();
        onUpdate({ interim: interim });
      };
      r.onerror = function (ev) {
        var code = ev && ev.error;
        if (code === 'no-speech' || code === 'aborted') return;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          blocked = true; active = false;
          onError(code);
          return;
        }
        onError(code || 'unknown');
      };
      r.onend = function () {
        if (active && !blocked) {
          setTimeout(function () { if (active) spawn(); }, 250);
        } else if (!active) {
          onEnd();
        }
      };
      try { r.start(); } catch (e) { onError('start'); return; }
      rec = r;
    }

    return {
      segments: segments,
      start: function () {
        if (!SRClass) { onError('unsupported'); return false; }
        active = true; blocked = false;
        spawn();
        return true;
      },
      stop: function () { active = false; try { if (rec) rec.stop(); } catch (e) {} },
      abort: function () { active = false; try { if (rec) rec.abort(); } catch (e) {} },
      isActive: function () { return active; },
      interim: function () { return interim; }
    };
  }
  MG.createDictation = createDictation;

  // ---------------------------------------------------------------- 16 kHz mono resample (Whisper input)
  async function resample16k(audioBuffer) {
    var mono = MG.mixToMono(audioBuffer);
    var sr = audioBuffer.sampleRate;
    if (sr === 16000) return mono;
    var OAC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    var outLen = Math.max(1, Math.ceil(mono.length * 16000 / sr));
    var ctx = new OAC(1, outLen, 16000);
    var b = ctx.createBuffer(1, mono.length, sr);
    b.getChannelData(0).set(mono);
    var src = ctx.createBufferSource();
    src.buffer = b; src.connect(ctx.destination); src.start(0);
    var rendered = await ctx.startRendering();
    return new Float32Array(rendered.getChannelData(0));
  }
  MG.resample16k = resample16k;

  // ---------------------------------------------------------------- local Whisper (Transformers.js v3)
  var TX_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

  var whisper = {
    mod: null,
    pipe: null,
    pipeKey: null,
    device: null,
    models: {
      tiny: { id: 'onnx-community/whisper-tiny', label: 'whisper-tiny', size: 40 },
      base: { id: 'onnx-community/whisper-base', label: 'whisper-base', size: 80 },
      small: { id: 'onnx-community/whisper-small', label: 'whisper-small', size: 270 }
    },
    loadModule: async function () {
      if (this.mod) return this.mod;
      this.mod = await import(TX_URL);
      return this.mod;
    },
    unload: function () { this.pipe = null; this.pipeKey = null; this.device = null; },
    getPipeline: async function (modelKey, onProgress) {
      var m = this.models[modelKey];
      if (!m) throw new Error('알 수 없는 모델입니다: ' + modelKey);
      if (this.pipe && this.pipeKey === modelKey) return this.pipe;
      this.pipe = null; this.pipeKey = null;
      var mod = await this.loadModule();
      var env = mod.env;
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      var files = {};
      var cb = function (p) {
        if (!p) return;
        if (p.file && (p.status === 'progress' || p.status === 'done')) {
          files[p.file] = { loaded: p.status === 'done' ? (p.total || p.loaded || 0) : (p.loaded || 0), total: p.total || files[p.file] && files[p.file].total || 0 };
        } else if (p.file && p.loaded != null) {
          files[p.file] = { loaded: p.loaded, total: p.total || p.loaded };
        }
        var loaded = 0, total = 0;
        for (var f in files) { loaded += files[f].loaded || 0; total += files[f].total || 0; }
        if (onProgress) onProgress({ loaded: loaded, total: total, file: p.file, status: p.status });
      };
      var device = 'wasm';
      try {
        if (navigator.gpu) {
          var ad = await navigator.gpu.requestAdapter();
          if (ad) device = 'webgpu';
        }
      } catch (e) { device = 'wasm'; }

      var pipe;
      if (device === 'webgpu') {
        try {
          pipe = await mod.pipeline('automatic-speech-recognition', m.id, {
            device: 'webgpu',
            dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
            progress_callback: cb
          });
        } catch (e) {
          device = 'wasm';
        }
      }
      if (!pipe) {
        pipe = await mod.pipeline('automatic-speech-recognition', m.id, {
          device: 'wasm',
          dtype: 'q8',
          progress_callback: cb
        });
      }
      this.pipe = pipe;
      this.pipeKey = modelKey;
      this.device = device;
      return pipe;
    },
    /**
     * samples16k: Float32Array(16 kHz mono). onDownload({loaded,total}) → 모델 내려받기 진행률,
     * onStage('transcribe') → 다운로드 끝, 변환 시작.
     */
    transcribe: async function (samples16k, opts) {
      opts = opts || {};
      var modelKey = opts.modelKey || 'base';
      var lang = opts.lang || 'auto';
      var onDownload = opts.onDownload || function () {};
      var onStage = opts.onStage || function () {};
      var pipe = await this.getPipeline(modelKey, onDownload);
      onStage('transcribe');
      var args = { return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 };
      if (lang && lang !== 'auto') args.language = LANG_WHISPER[lang] || lang;
      if (opts.task) args.task = opts.task;
      var out = await pipe(samples16k, args);
      var raw = (out && out.chunks && out.chunks.length) ? out.chunks : [];
      var segments = [];
      var duration = samples16k.length / 16000;
      raw.forEach(function (c) {
        var text = String(c.text || '').replace(/\s+/g, ' ').trim();
        if (!text) return;
        var ts = c.timestamp || [];
        var start = ts[0] != null ? ts[0] : null;
        var end = ts[1] != null ? ts[1] : null;
        if (start == null) start = segments.length ? segments[segments.length - 1].end : 0;
        segments.push({ start: start, end: end, text: text });
      });
      segments = MG.normalizeSegments(segments, duration);
      var text = (out && out.text ? String(out.text) : segments.map(function (s) { return s.text; }).join(' ')).replace(/\s+/g, ' ').trim();
      return { text: text, segments: segments, device: this.device, model: modelKey, duration: duration };
    }
  };
  MG.whisper = whisper;
})(window);
