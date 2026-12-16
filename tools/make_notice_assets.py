#!/usr/bin/env python3
"""Render Notice's icon PNGs and its 1200x630 social card.

    python3 tools/make_notice_assets.py

Original artwork only: a clock ring, a hand at the notice deadline, and the
studio's warm paper palette.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "notice")
ASSETS = os.path.join(APP, "assets")

PAPER = (247, 245, 239)
INK = (23, 24, 26)
DIM = (110, 108, 100)
LINE = (222, 218, 208)
ACCENT = (125, 78, 18)
CARD = (255, 255, 255)

SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
SANS_B = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf"


def icons():
    svg = open(os.path.join(ASSETS, "icon.svg"), encoding="utf-8").read()
    html = ("<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent}"
            "svg{display:block;width:100vw;height:100vh}</style></head><body>" + svg + "</body></html>")
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as fh:
        fh.write(html)
        tmp = fh.name
    try:
        with browser() as page:
            for size in (192, 512, 1024):
                page.set_viewport_size({"width": size, "height": size})
                page.goto("file://" + tmp)
                out = os.path.join(ASSETS, "icon-%d.png" % size)
                page.screenshot(path=out, omit_background=True)
                print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")
    finally:
        os.unlink(tmp)


def og():
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    serif = ImageFont.truetype(SERIF, 70)
    serif_s = ImageFont.truetype(SERIF, 40)
    sans = ImageFont.truetype(SANS, 24)
    sans_s = ImageFont.truetype(SANS, 20)
    mono = ImageFont.truetype(MONO, 17)
    mono_s = ImageFont.truetype(MONO, 15)

    # a quiet right-hand panel: the notice clock drawn as a diagram
    d.rectangle([760, 0, W, H], fill=(241, 238, 228))
    cx, cy, r = 980, 300, 150
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=INK, width=5)
    for ang in (0, 90, 180, 270):
        import math
        a = math.radians(ang - 90)
        d.line([cx + (r - 26) * math.cos(a), cy + (r - 26) * math.sin(a),
                cx + (r - 6) * math.cos(a), cy + (r - 6) * math.sin(a)], fill=INK, width=5)
    d.line([cx, cy, cx, cy - 96], fill=ACCENT, width=9)
    d.line([cx, cy, cx + 66, cy + 40], fill=ACCENT, width=9)
    d.ellipse([cx - 9, cy - 9, cx + 9, cy + 9], fill=ACCENT)
    d.text((cx - 128, cy + 172), "NEXT CHARGE  1 MAR", font=mono_s, fill=DIM)
    d.text((cx - 128, cy + 198), "ACT BY  25 NOV", font=mono_s, fill=ACCENT)

    d.text((72, 76), "NOTICE  ·  THE RENEWAL CLOCK", font=mono, fill=ACCENT)
    d.text((72, 128), "The last day you", font=serif, fill=INK)
    d.text((72, 204), "can still cancel.", font=serif, fill=INK)
    d.line([72, 300, 660, 300], fill=LINE, width=2)
    d.text((72, 326), "Charge date − notice period − delivery days", font=sans, fill=(60, 60, 56))
    d.text((72, 360), "− minimum term. What a missed notice costs,", font=sans, fill=(60, 60, 56))
    d.text((72, 394), "the letter to send, and the record to keep.", font=sans, fill=(60, 60, 56))
    d.rectangle([72, 466, 372, 528], fill=ACCENT)
    d.text((96, 486), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((72, 566), "no account  ·  nothing uploaded  ·  kmisuk9999-stack.github.io/kKk/apps/notice/",
           font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
