#!/usr/bin/env python3
"""Render Itemize's icon PNGs and its 1200x630 social card.

    python3 tools/make_itemize_assets.py

Original artwork only: an itemized bill with one flagged line and a warning
mark, on the studio's warm paper.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "itemize")
ASSETS = os.path.join(APP, "assets")

PAPER = (245, 243, 236)
INK = (15, 20, 28)
INK2 = (63, 73, 89)
DIM = (110, 122, 140)
LINE = (216, 213, 201)
ACCENT = (30, 74, 138)
CARD = (255, 255, 255)
PANEL = (233, 231, 222)
SOFT = (219, 230, 245)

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
    serif = ImageFont.truetype(SERIF, 56)
    sans_s = ImageFont.truetype(SANS, 19)
    mono = ImageFont.truetype(MONO, 16)
    mono_s = ImageFont.truetype(MONO, 14)
    mono_xs = ImageFont.truetype(MONO, 12)
    serif_s = ImageFont.truetype(SERIF, 22)

    # right-hand panel: the bill and the ledger
    d.rectangle([780, 0, W, H], fill=PANEL)
    d.rounded_rectangle([818, 44, 1156, 586], radius=16, fill=CARD, outline=LINE, width=2)
    d.text((844, 68), "ITEMIZED BILL · ER-20418 · 18 NOV 2026", font=mono_xs, fill=DIM)
    d.text((844, 92), "$6,232 billed", font=ImageFont.truetype(SERIF, 36), fill=INK)
    d.text((844, 138), "$3,576 in dispute", font=ImageFont.truetype(SERIF, 36), fill=ACCENT)
    d.line([844, 194, 1130, 194], fill=LINE, width=2)
    rows = [("99285  ED visit level 5    UPCODED", "1,950", ACCENT),
            ("71046  Chest X-ray       DUPLICATE", "486", ACCENT),
            ("TR-1   Trauma room       NOT SEEN", "1,140", ACCENT),
            ("96374  IV push                    ", "0", INK2),
            ("80053  Metabolic panel             ", "0", INK2),
            ("93010  ECG                         ", "0", INK2)]
    y = 212
    for label, val, col in rows:
        d.text((848, y), label, font=mono_s, fill=col)
        d.text((1130, y), val, font=mono_s, fill=col, anchor="ra")
        y += 30
    d.text((844, 404), "CORRECTED TOTAL", font=mono_xs, fill=DIM)
    d.text((844, 422), "$2,656", font=ImageFont.truetype(SERIF, 34), fill=INK)
    d.rounded_rectangle([960, 408, 1130, 472], radius=12, fill=SOFT, outline=ACCENT, width=1)
    d.text((976, 420), "EOB ALLOWED", font=mono_xs, fill=ACCENT)
    d.text((976, 438), "$2,370 · your share $474", font=serif_s, fill=INK)
    d.text((844, 506), "6 letters · deadline calendar · .ics · JSON case", font=mono_xs, fill=DIM)
    d.text((844, 534), "Free, no account, nothing uploaded", font=mono_xs, fill=DIM)
    d.text((844, 560), "itemize · kmisuk9999-stack.github.io/kKk/apps/itemize/", font=mono_xs, fill=DIM)

    d.text((64, 68), "ITEMIZE  ·  THE HOSPITAL BILL AUDIT DESK", font=mono, fill=ACCENT)
    d.text((64, 116), "The bill says $6,232.", font=serif, fill=INK)
    d.text((64, 180), "The EOB says $2,370 allowed.", font=serif, fill=INK)
    d.line([64, 262, 716, 262], fill=LINE, width=2)
    d.text((64, 284), "Type the lines from your itemized bill and the allowed,", font=sans_s, fill=INK2)
    d.text((64, 312), "paid and patient-share columns from your EOB. Itemize", font=sans_s, fill=INK2)
    d.text((64, 340), "flags the errors, totals the dispute, writes the letters.", font=sans_s, fill=INK2)
    d.rounded_rectangle([64, 392, 386, 448], radius=28, fill=ACCENT)
    d.text((92, 409), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((64, 496), "No account · no bill upload · nothing leaves the browser · EN / 한국어", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
