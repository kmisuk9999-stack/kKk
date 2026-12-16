/* ------------------------------------------------------------------
   studio-shader.js — original WebGL hero surfaces for the kKk pages.

   Two hand-written GLSL fragment shaders (no library, no external call):
     data-sx-shader="wash"  slowly drifting ink-on-paper wash
     data-sx-shader="dots"  a halftone dot field whose radius breathes

   Usage:
     <canvas class="sx-shader" data-sx-shader="wash"
             data-ink="#23563f" data-paper="#f7f5f0"
             data-ink-dark="#8fd6ae" data-paper-dark="#12140f"
             data-alpha="0.9" aria-hidden="true"></canvas>

   Behaviour: capped resolution (DPR ≤ 1.25, max 1600px), ~30fps, stops
   when scrolled out of view or the tab is hidden, paints one still frame
   when the visitor prefers reduced motion, and falls back to a CSS wash
   (class .sx-shader--off) when WebGL is unavailable. Nothing is sent
   anywhere — this is one self-contained request-free script.
   ------------------------------------------------------------------ */
(function () {
  "use strict";

  var VERT = [
    "attribute vec2 a;",
    "void main(){ gl_Position = vec4(a, 0.0, 1.0); }"
  ].join("\n");

  var WASH = [
    "precision highp float;",
    "uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse;",
    "uniform vec3 u_ink; uniform vec3 u_paper; uniform float u_alpha;",
    "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }",
    "float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);",
    "  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y); }",
    "float fbm(vec2 p){ float v = 0.0; float a = 0.5; mat2 r = mat2(0.80, 0.60, -0.60, 0.80);",
    "  for(int i = 0; i < 4; i++){ v += a * noise(p); p = r * p * 2.03 + 7.13; a *= 0.5; } return v; }",
    "void main(){",
    "  vec2 uv = (gl_FragCoord.xy - 0.5*u_res) / u_res.y;",
    "  vec2 m = (u_mouse - 0.5) * vec2(1.0, -1.0);",
    "  float t = u_time * 0.04;",
    "  vec2 q = uv * 1.25 + vec2(t*0.5, -t*0.35) + m*0.10;",
    "  float w = fbm(q + vec2(0.0, t*0.7));",
    "  vec2 warp = vec2(fbm(q + vec2(1.7, 9.2) + w), fbm(q + vec2(8.3, 2.8) - w));",
    "  float cloud = fbm(q + 1.5*warp + vec2(-t, t*0.4));",
    "  float bloom = exp(-length(uv - vec2(-0.78 + 0.08*sin(t*2.2), -0.30)) * 1.15);",
    "  float ink = smoothstep(0.46, 0.86, cloud + 0.30*bloom);",
    "  float grain = (hash(gl_FragCoord.xy * 0.7 + floor(u_time*8.0)) - 0.5) * 0.045;",
    "  vec3 col = mix(u_paper, u_ink, clamp(ink * u_alpha, 0.0, 1.0));",
    "  col += grain;",
    "  gl_FragColor = vec4(col, 1.0);",
    "}"
  ].join("\n");

  var DOTS = [
    "precision highp float;",
    "uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse;",
    "uniform vec3 u_ink; uniform vec3 u_paper; uniform float u_alpha;",
    "float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }",
    "float noise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);",
    "  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y); }",
    "float fbm(vec2 p){ float v = 0.0; float a = 0.5; for(int i = 0; i < 3; i++){ v += a * noise(p); p = p * 2.02 + 4.7; a *= 0.5; } return v; }",
    "void main(){",
    "  float cell = u_res.y / 26.0;",
    "  vec2 g = gl_FragCoord.xy / cell;",
    "  vec2 id = floor(g);",
    "  vec2 f = fract(g) - 0.5;",
    "  float t = u_time * 0.55;",
    "  vec2 m = (u_mouse - 0.5) * vec2(1.0, -1.0);",
    "  float wave = sin(id.x*0.42 + t + 1.7*sin(id.y*0.33 + t*0.7)) * 0.5 + 0.5;",
    "  float field = fbm(id * 0.085 + vec2(t*0.16, -t*0.10) + m*0.6);",
    "  vec2 suv = g / vec2(u_res.x / cell, u_res.y / cell);",
    "  float swell = exp(-length(suv - vec2(0.86, 0.62) + m*0.08) * 3.2);",
    "  float r = mix(0.045, 0.46, clamp(wave*0.55 + field*0.55 + swell*0.55, 0.0, 1.0)) * u_alpha;",
    "  float d = smoothstep(r, r - 0.10, length(f));",
    "  vec3 col = mix(u_paper, u_ink, d);",
    "  col += (hash(gl_FragCoord.xy) - 0.5) * 0.02;",
    "  gl_FragColor = vec4(col, 1.0);",
    "}"
  ].join("\n");

  function hexToRgb(hex, fallback) {
    var h = String(hex || "").trim().replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return fallback;
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function init(canvas) {
    var mode = canvas.getAttribute("data-sx-shader") || "wash";
    var gl = null;
    try {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" }) ||
           canvas.getContext("experimental-webgl");
    } catch (_) { gl = null; }
    if (!gl) { canvas.classList.add("sx-shader--off"); return; }

    var vs = compile(gl, gl.VERTEX_SHADER, VERT);
    var fs = compile(gl, gl.FRAGMENT_SHADER, mode === "dots" ? DOTS : WASH);
    var prog = gl.createProgram();
    if (!vs || !fs || !prog) { canvas.classList.add("sx-shader--off"); return; }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      canvas.classList.add("sx-shader--off");
      return;
    }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, "u_res");
    var uTime = gl.getUniformLocation(prog, "u_time");
    var uMouse = gl.getUniformLocation(prog, "u_mouse");
    var uInk = gl.getUniformLocation(prog, "u_ink");
    var uPaper = gl.getUniformLocation(prog, "u_paper");
    var uAlpha = gl.getUniformLocation(prog, "u_alpha");

    var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    var dark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    var alpha = parseFloat(canvas.getAttribute("data-alpha") || "0.9");
    if (isNaN(alpha)) alpha = 0.9;

    function setColors() {
      var isDark = !!(dark && dark.matches);
      var inkHex = isDark && canvas.getAttribute("data-ink-dark") ? canvas.getAttribute("data-ink-dark") : canvas.getAttribute("data-ink");
      var paperHex = isDark && canvas.getAttribute("data-paper-dark") ? canvas.getAttribute("data-paper-dark") : canvas.getAttribute("data-paper");
      var ink = hexToRgb(inkHex, [0.14, 0.34, 0.25]);
      var paper = hexToRgb(paperHex, [0.97, 0.96, 0.94]);
      gl.uniform3f(uInk, ink[0], ink[1], ink[2]);
      gl.uniform3f(uPaper, paper[0], paper[1], paper[2]);
    }

    var mouse = { x: 0.5, y: 0.5 };
    var target = { x: 0.5, y: 0.5 };
    var time = 0;
    var last = 0;
    var visible = true;
    var running = false;
    var raf = 0;

    function draw(dt) {
      if (dt) {
        time += dt;
        mouse.x += (target.x - mouse.x) * 0.06;
        mouse.y += (target.y - mouse.y) * 0.06;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, time);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uAlpha, alpha);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      var w = Math.max(2, Math.round(rect.width * dpr));
      var h = Math.max(2, Math.round(rect.height * dpr));
      if (w > 1600) { h = Math.max(2, Math.round(h * 1600 / w)); w = 1600; }
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        if (reduce && reduce.matches) draw(0);
      }
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      raf = window.requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      if (now - last < 33) return;            // ~30fps ceiling
      var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      draw(dt);
    }

    function start() {
      if (running) return;
      if (reduce && reduce.matches) { draw(0); return; }
      running = true;
      last = 0;
      raf = window.requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    }

    setColors();
    resize();
    draw(0);
    start();

    if (window.ResizeObserver) {
      new ResizeObserver(function () { resize(); }).observe(canvas);
    } else {
      window.addEventListener("resize", resize, { passive: true });
    }

    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
      }, { threshold: 0.01 }).observe(canvas);
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { last = 0; }
    });

    window.addEventListener("pointermove", function (e) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = (e.clientX - rect.left) / rect.width;
      var y = 1 - (e.clientY - rect.top) / rect.height;
      if (x < -0.2 || x > 1.2 || y < -0.2 || y > 1.2) return;
      target.x = Math.max(0, Math.min(1, x));
      target.y = Math.max(0, Math.min(1, y));
    }, { passive: true });

    function onPref() {
      setColors();
      if (reduce && reduce.matches) { stop(); draw(0); }
      else { start(); }
    }
    if (reduce && reduce.addEventListener) reduce.addEventListener("change", onPref);
    if (dark && dark.addEventListener) dark.addEventListener("change", onPref);

    canvas.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      stop();
      canvas.classList.add("sx-shader--off");
    });
  }

  function boot() {
    var canvases = document.querySelectorAll("canvas[data-sx-shader]");
    Array.prototype.forEach.call(canvases, function (c) {
      try { init(c); } catch (_) { c.classList.add("sx-shader--off"); }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
