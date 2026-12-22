#!/usr/bin/env python3
"""Render Bureau's icon PNGs and its 1200x630 social card.

    python3 tools/make_bureau_assets.py

Original artwork only: a credit report with one disputed item and a clock,
on the studio's warm paper.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "bureau")
ASSETS = os.path.join(APP, "assets")

PAPER = (246, 243, 236)
INK = (20, 15, 15)
INK2 = (70, 59, 58)
DIM = (122, 106, 103)
LINE = (216, 211, 198)
ACCENT = (161, 55, 46)
CARD = (255, 255, 255)
PANEL = (233, 228, 215)
SOFT = (243, 217, 212)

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
    serif = ImageFont.truetype(SERIF, 58)
    sans_s = ImageFont.truetype(SANS, 19)
    mono = ImageFont.truetype(MONO, 16)
    mono_s = ImageFont.truetype(MONO, 14)
    mono_xs = ImageFont.truetype(MONO, 12)
    serif_s = ImageFont.truetype(SERIF, 22)

    # right-hand panel: the report and the letters
    d.rectangle([780, 0, W, H], fill=PANEL)
    d.rounded_rectangle([818, 44, 1156, 586], radius=16, fill=CARD, outline=LINE, width=2)
    d.text((844, 68), "CREDIT REPORT · 10 DEC 2026", font=mono_xs, fill=DIM)
    d.text((844, 92), "$1,148 paid", font=ImageFont.truetype(SERIF, 38), fill=INK)
    d.text((844, 140), "still open on 3 bureaus", font=ImageFont.truetype(SERIF, 30), fill=ACCENT)
    d.line([844, 192, 1130, 192], fill=LINE, width=2)
    rows = [("EQ  Equifax      letter 1", "200", ACCENT),
            ("EX  Experian     letter 2", "200", ACCENT),
            ("TU  TransUnion   letter 3", "200", ACCENT),
            ("    Furnisher    letter 4", "200", ACCENT),
            ("DOFD  15 Mar 2021", "", INK2),
            ("180 days + 7 years", "", INK2),
            ("Period ends 11 Sep 2028", "", INK2)]
    y = 210
    for label, val, col in rows:
        d.text((848, y), label, font=mono_s, fill=col)
        y += 28
    d.text((844, 424), "CLOCKS", font=mono_xs, fill=DIM)
    d.text((844, 442), "30 days · 45 with free report", font=mono_s, fill=INK2)
    d.text((844, 464), "5 business days · 4 business days", font=mono_s, fill=INK2)
    d.rounded_rectangle([844, 498, 1130, 560], radius=12, fill=SOFT, outline=ACCENT, width=1)
    d.text((860, 510), "6 LETTERS · DEADLINE CALENDAR", font=mono_xs, fill=ACCENT)
    d.text((860, 528), ".ics · CSV · JSON case file", font=serif_s, fill=INK)

    d.text((64, 68), "BUREAU  ·  THE CREDIT REPORT ERROR DESK", font=mono, fill=ACCENT)
    d.text((64, 116), "Paid in 2023.", font=serif, fill=INK)
    d.text((64, 180), "Still open on all three.", font=serif, fill=INK)
    d.line([64, 262, 716, 262], fill=LINE, width=2)
    d.text((64, 284), "Put in the item and the dates it carries. Bureau sets the", font=sans_s, fill=INK2)
    d.text((64, 312), "7-year period from the first missed payment (plus 180 days", font=sans_s, fill=INK2)
    d.text((64, 340), "for a collection), totals the dispute, writes the letters.", font=sans_s, fill=INK2)
    d.rounded_rectangle([64, 392, 386, 448], radius=28, fill=ACCENT)
    d.text((92, 409), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((64, 496), "No account · no report upload · nothing leaves the browser · EN / 한국어", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
