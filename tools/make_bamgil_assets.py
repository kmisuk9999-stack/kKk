#!/usr/bin/env python3
"""밤길 icon PNGs (192/512/1024) and the 1200x630 social card.

    python3 tools/make_bamgil_assets.py
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import sync_playwright  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "apps", "bamgil", "assets")
os.makedirs(ASSETS, exist_ok=True)


def icons():
    svg = open(os.path.join(ASSETS, "icon.svg"), encoding="utf-8").read()
    html = ("<!doctype html><html><head><meta charset='utf-8'><style>html,body{margin:0;padding:0;background:transparent}"
            "svg{display:block;width:100vw;height:100vh}</style></head><body>" + svg + "</body></html>")
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as fh:
        fh.write(html); tmp = fh.name
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
            page = b.new_page()
            for size in (192, 512, 1024):
                page.set_viewport_size({"width": size, "height": size})
                page.goto("file://" + tmp)
                out = os.path.join(ASSETS, "icon-%d.png" % size)
                page.screenshot(path=out, omit_background=True)
                print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")
            b.close()
    finally:
        os.unlink(tmp)


OG_HTML = """<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
@font-face { font-family: "NotoKR"; src: url("file:///workspace/work/NotoSansKR.ttf"); font-weight: 400 800; }
html,body { margin:0; padding:0; }
.stage { position:relative; width:1200px; height:630px; overflow:hidden; background:#0a1120;
  font-family:"NotoKR","Apple SD Gothic Neo","Noto Sans KR",sans-serif; color:#eef3fb; }
.glow { position:absolute; left:-120px; top:-200px; width:820px; height:820px; border-radius:50%;
  background: radial-gradient(circle, rgba(255,200,87,.30), rgba(255,200,87,0) 62%); }
.glow2 { position:absolute; right:-160px; bottom:-260px; width:720px; height:720px; border-radius:50%;
  background: radial-gradient(circle, rgba(95,227,182,.16), rgba(95,227,182,0) 64%); }
.kicker { position:absolute; left:72px; top:66px; font-family: ui-monospace, Menlo, monospace; font-size:17px;
  letter-spacing:.18em; color:#ffc857; font-weight:700; }
h1 { position:absolute; left:68px; top:104px; margin:0; font-size:86px; line-height:1.06; letter-spacing:-.04em; font-weight:800; }
.lede { position:absolute; left:72px; top:330px; width:620px; font-size:24px; line-height:1.5; color:#b9c6dd; font-weight:500; }
.chips { position:absolute; left:72px; top:470px; display:flex; gap:10px; flex-wrap:wrap; width:680px; }
.chips span { border:1.5px solid rgba(148,170,210,.34); border-radius:999px; padding:9px 16px; font-size:19px; color:#eef3fb; font-weight:600; }
.chips b { color:#ffc857; margin-right:6px; }
.lamp { position:absolute; right:96px; top:92px; width:330px; height:330px; filter: drop-shadow(0 0 70px rgba(255,200,87,.4)); }
.foot { position:absolute; left:72px; bottom:42px; font-size:18px; color:#8494b0; letter-spacing:.02em; }
.url { position:absolute; right:72px; bottom:42px; font-size:18px; color:#b9c6dd; font-family: ui-monospace, Menlo, monospace; }
</style></head><body><div class="stage">
<div class="glow"></div><div class="glow2"></div>
<div class="kicker">SEOUL · NIGHT SAFE-WAY MAP</div>
<h1>집 가는 길,<br>밝은 쪽으로.</h1>
<p class="lede">CCTV, 안전비상벨, 지구대·파출소, 안심지킴이집,<br>심야약국, 보안등을 공공데이터로 한 장에.<br>최단 경로와 안심 경로를 비교합니다.</p>
<div class="chips"><span><b>43,596</b>CCTV</span><span><b>26,343</b>안전비상벨</span><span><b>99,032</b>공공 시설</span></div>
<svg class="lamp" viewBox="0 0 512 512" aria-hidden="true">
  <defs>
    <radialGradient id="g" cx=".5" cy=".46" r=".56"><stop offset="0" stop-color="#ffc857" stop-opacity=".45"/><stop offset=".55" stop-color="#ffc857" stop-opacity=".1"/><stop offset="1" stop-color="#ffc857" stop-opacity="0"/></radialGradient>
    <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#ffc24d"/></linearGradient>
  </defs>
  <circle cx="256" cy="244" r="232" fill="url(#g)"/>
  <path d="M206 136c0-44 100-44 100 0" fill="none" stroke="#ffc857" stroke-width="16" stroke-linecap="round"/>
  <rect x="184" y="128" width="144" height="40" rx="14" fill="#1d2f52" stroke="#ffc857" stroke-width="10"/>
  <rect x="168" y="162" width="176" height="206" rx="58" fill="url(#b)"/>
  <circle cx="256" cy="252" r="46" fill="#fff6d6"/><circle cx="256" cy="252" r="70" fill="#fff1c2" opacity=".22"/>
  <rect x="190" y="364" width="132" height="40" rx="15" fill="#1d2f52" stroke="#ffc857" stroke-width="10"/>
  <circle cx="178" cy="446" r="11" fill="#ffc857" opacity=".45"/><circle cx="245" cy="460" r="14" fill="#ffc857" opacity=".68"/><circle cx="318" cy="476" r="17" fill="#ffc857" opacity=".92"/>
</svg>
<div class="foot">밤길 · 야간 안심 귀가 지도</div>
<div class="url">kmisuk9999.github.io/kKk/apps/bamgil/</div>
</div></body></html>"""


def og():
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as fh:
        fh.write(OG_HTML); tmp = fh.name
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
            page = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
            page.goto("file://" + tmp)
            page.wait_for_timeout(400)
            out = os.path.join(ASSETS, "og.png")
            page.screenshot(path=out)
            print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")
            b.close()
    finally:
        os.unlink(tmp)


if __name__ == "__main__":
    icons()
    og()
