#!/usr/bin/env python3
"""Render Opener's icon PNGs and its 1200x630 social card.

    python3 tools/make_opener_assets.py

Original artwork only: a wine speech bubble with two lines and a handle dot,
a struck-through wallpaper card and one built line, on the studio's warm paper.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "opener")
ASSETS = os.path.join(APP, "assets")

PAPER = (250, 246, 242)
INK = (26, 21, 23)
DIM = (125, 112, 117)
LINE = (226, 216, 211)
ACCENT = (140, 47, 69)
CARD = (255, 255, 255)
PANEL = (243, 236, 231)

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
    serif = ImageFont.truetype(SERIF, 68)
    sans = ImageFont.truetype(SANS, 24)
    sans_s = ImageFont.truetype(SANS, 20)
    sans_xs = ImageFont.truetype(SANS, 17)
    mono = ImageFont.truetype(MONO, 17)
    mono_s = ImageFont.truetype(MONO, 15)
    mono_xs = ImageFont.truetype(MONO, 13)

    # right-hand panel: a profile card with wallpaper struck out and a handle lit up
    d.rectangle([790, 0, W, H], fill=PANEL)
    d.rounded_rectangle([840, 74, 1146, 556], radius=16, fill=CARD, outline=LINE, width=2)
    d.ellipse([866, 98, 906, 138], fill=PANEL, outline=LINE, width=2)
    d.rounded_rectangle([920, 104, 1030, 112], radius=4, fill=LINE)
    d.rounded_rectangle([920, 120, 986, 126], radius=3, fill=LINE)
    d.text((866, 164), "ABOUT ME · 143 CHARS", font=mono_xs, fill=DIM)

    wall = ["I love to laugh and travel.", "Looking for my partner in crime.", "Work hard, play hard.", "Good vibes only — no drama."]
    y = 198
    for i, ln in enumerate(wall):
        d.text((866, y), ln, font=sans_xs, fill=DIM)
        w = d.textlength(ln, font=sans_xs)
        d.line([866, y + 11, 866 + w, y + 11], fill=ACCENT, width=2)
        y += 28
    d.rounded_rectangle([866, 318, 1060, 350], radius=16, fill=(252, 238, 241), outline=ACCENT, width=2)
    d.text((883, 326), "HANDLES · 0 OF 4 LINES", font=mono_xs, fill=ACCENT)

    d.line([866, 374, 1120, 374], fill=LINE, width=2)
    d.text((866, 392), "Ask me about the night market on 5th —", font=sans_xs, fill=INK)
    d.text((866, 416), "I'll argue the best dumplings in the city.", font=sans_xs, fill=INK)
    d.text((866, 454), "Normal Sunday: coffee at Rival.", font=sans_xs, fill=INK)
    d.rounded_rectangle([866, 488, 946, 514], radius=13, fill=(252, 238, 241), outline=ACCENT, width=1)
    d.text((884, 495), "STORY", font=mono_xs, fill=ACCENT)
    d.rounded_rectangle([954, 488, 1034, 514], radius=13, fill=(252, 238, 241), outline=ACCENT, width=1)
    d.text((972, 495), "CLAIM", font=mono_xs, fill=ACCENT)
    d.rounded_rectangle([1042, 488, 1110, 514], radius=13, fill=(252, 238, 241), outline=ACCENT, width=1)
    d.text((1056, 495), "TIME", font=mono_xs, fill=ACCENT)

    d.text((72, 76), "OPENER  ·  THE PROFILE A STRANGER CAN REPLY TO", font=mono, fill=ACCENT)
    d.text((72, 126), "A profile a stranger", font=serif, fill=INK)
    d.text((72, 202), "can reply to.", font=serif, fill=INK)
    d.line([72, 298, 720, 298], fill=LINE, width=2)
    d.text((72, 322), "Six kinds of handle. Forty clichés, each with a swap.", font=sans, fill=(72, 62, 66))
    d.text((72, 356), "Six answers in, three drafts out. The photo order.", font=sans, fill=(72, 62, 66))
    d.text((72, 390), "And the first message — one detail, one question.", font=sans, fill=(72, 62, 66))
    d.rounded_rectangle([72, 458, 372, 520], radius=31, fill=ACCENT)
    d.text((102, 478), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((72, 560), "no account  ·  no photo upload  ·  nothing leaves the tab", font=mono_s, fill=DIM)
    d.text((72, 584), "kmisuk9999-stack.github.io/kKk/apps/opener/", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
