#!/usr/bin/env python3
"""Render Excess's icon PNGs and its 1200x630 social card.

    python3 tools/make_excess_assets.py

Original artwork only: a claim sheet with the excess line drawn across it and a
five-year rebuild table, on the studio's warm paper.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "excess")
ASSETS = os.path.join(APP, "assets")

PAPER = (246, 243, 234)
INK = (23, 24, 15)
INK2 = (74, 74, 60)
DIM = (122, 122, 104)
LINE = (222, 217, 204)
ACCENT = (76, 91, 21)
CARD = (255, 255, 255)
PANEL = (237, 232, 219)
SOFT = (230, 234, 208)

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
    serif = ImageFont.truetype(SERIF, 60)
    sans = ImageFont.truetype(SANS, 22)
    sans_s = ImageFont.truetype(SANS, 19)
    sans_xs = ImageFont.truetype(SANS, 16)
    sans_b = ImageFont.truetype(SANS_B, 18)
    mono = ImageFont.truetype(MONO, 16)
    mono_s = ImageFont.truetype(MONO, 14)
    mono_xs = ImageFont.truetype(MONO, 12)

    # right-hand panel: the claim sheet and its rebuild table
    d.rectangle([780, 0, W, H], fill=PANEL)
    d.rounded_rectangle([818, 46, 1156, 584], radius=16, fill=CARD, outline=LINE, width=2)
    d.text((844, 70), "AUTO · REAR BUMPER DENT", font=mono_xs, fill=DIM)
    d.text((844, 92), "£450", font=ImageFont.truetype(SERIF, 52), fill=INK)
    d.text((1006, 124), "excess £250", font=sans_xs, fill=DIM)
    d.line([844, 162, 1130, 162], fill=LINE, width=2)
    rows = [("Year 1  +£432", True), ("Year 2  +£256", True), ("Year 3  +£192", True),
            ("Year 4  +£128", False), ("Year 5  +£112", False)]
    y = 176
    for label, load in rows:
        if load:
            d.rounded_rectangle([844, y, 1130, y + 28], radius=7, fill=PANEL)
        d.text((856, y + 6), label, font=mono_s, fill=ACCENT if load else INK2)
        y += 36
    d.text((844, 356), "TOTAL EXTRA  £1,120", font=mono_s, fill=INK)
    d.rounded_rectangle([844, 390, 1130, 462], radius=12, fill=SOFT, outline=ACCENT, width=1)
    d.text((862, 404), "BREAK-EVEN DAMAGE", font=mono_xs, fill=ACCENT)
    d.text((862, 422), "£1,370 · PAY IT YOURSELF", font=ImageFont.truetype(SERIF, 22), fill=INK)
    d.text((844, 486), "Payout £200 · excess £250", font=mono_s, fill=INK2)
    d.text((844, 512), "Claim costs £920 more over 5 years", font=sans_xs, fill=INK2)
    d.text((844, 544), "Evidence · 10 questions · letter · .ics", font=mono_xs, fill=DIM)

    d.text((64, 70), "EXCESS  ·  THE CLAIM DESK", font=mono, fill=ACCENT)
    d.text((64, 118), "The dent is £450.", font=serif, fill=INK)
    d.text((64, 184), "The claim is £1,370.", font=serif, fill=INK)
    d.line([64, 272, 716, 272], fill=LINE, width=2)
    d.text((64, 294), "The insurer pays the repair minus the excess.", font=sans_s, fill=INK2)
    d.text((64, 322), "The no-claims discount and the loading pay the rest.", font=sans_s, fill=INK2)
    d.text((64, 350), "Price the rebuild, find the break-even, and build", font=sans_s, fill=INK2)
    d.text((64, 378), "the claim pack. Free, in the browser, two minutes.", font=sans_s, fill=INK2)
    d.rounded_rectangle([64, 438, 386, 494], radius=28, fill=ACCENT)
    d.text((92, 455), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((64, 542), "No account · no policy upload · nothing leaves the browser · EN / 한국어", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
