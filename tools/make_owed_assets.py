#!/usr/bin/env python3
"""Render Owed's icon PNGs and its 1200x630 social card.

    python3 tools/make_owed_assets.py

Original artwork only: a payslip with the worked bar longer than the paid bar,
on the studio's warm paper.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "owed")
ASSETS = os.path.join(APP, "assets")

PAPER = (244, 242, 234)
INK = (16, 20, 19)
INK2 = (64, 72, 74)
DIM = (111, 121, 123)
LINE = (216, 214, 202)
ACCENT = (13, 92, 87)
CARD = (255, 255, 255)
PANEL = (234, 230, 219)
SOFT = (217, 235, 232)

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
    sans_xs = ImageFont.truetype(SANS, 16)
    mono = ImageFont.truetype(MONO, 16)
    mono_s = ImageFont.truetype(MONO, 14)
    mono_xs = ImageFont.truetype(MONO, 12)
    serif_s = ImageFont.truetype(SERIF, 22)

    # right-hand panel: the payslip and the week ledger
    d.rectangle([780, 0, W, H], fill=PANEL)
    d.rounded_rectangle([818, 46, 1156, 584], radius=16, fill=CARD, outline=LINE, width=2)
    d.text((844, 70), "WEEK OF 9 NOV · $18 AN HOUR", font=mono_xs, fill=DIM)
    d.text((844, 92), "45 h worked", font=ImageFont.truetype(SERIF, 40), fill=INK)
    d.text((844, 140), "40 h paid", font=ImageFont.truetype(SERIF, 40), fill=ACCENT)
    d.line([844, 196, 1130, 196], fill=LINE, width=2)
    rows = [("40 h x $18  =  $720", INK2), ("5 h x $27  =  $135", ACCENT),
            ("Payslip paid  =  $720", INK2), ("Terms pay  =  $855", INK2)]
    y = 214
    for label, col in rows:
        d.text((848, y), label, font=mono_s, fill=col)
        y += 32
    d.text((844, 348), "DIFFERENCE", font=mono_xs, fill=DIM)
    d.text((844, 366), "$135 a week", font=ImageFont.truetype(SERIF, 34), fill=INK)
    d.rounded_rectangle([844, 424, 1130, 494], radius=12, fill=SOFT, outline=ACCENT, width=1)
    d.text((862, 438), "A YEAR AT THIS PACE", font=mono_xs, fill=ACCENT)
    d.text((862, 456), "$7,020 · unpaid overtime", font=serif_s, fill=INK)
    d.text((844, 516), "Ledger · 12 proof items · 3 letters · .ics", font=mono_xs, fill=DIM)
    d.text((844, 544), "Free, no account, nothing uploaded", font=mono_xs, fill=DIM)

    d.text((64, 70), "OWED  ·  THE PAY-CHECK DESK", font=mono, fill=ACCENT)
    d.text((64, 118), "You worked 45 hours.", font=serif, fill=INK)
    d.text((64, 182), "The payslip paid 40.", font=serif, fill=INK)
    d.line([64, 266, 716, 266], fill=LINE, width=2)
    d.text((64, 288), "Type your rate, your overtime terms and the hours", font=sans_s, fill=INK2)
    d.text((64, 316), "you worked. Owed finds the difference, week by week,", font=sans_s, fill=INK2)
    d.text((64, 344), "and builds the proof list, three letters and the dates.", font=sans_s, fill=INK2)
    d.rounded_rectangle([64, 396, 386, 452], radius=28, fill=ACCENT)
    d.text((92, 413), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((64, 500), "No account · no payslip upload · nothing leaves the browser · EN / 한국어", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
