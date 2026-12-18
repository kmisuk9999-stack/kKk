#!/usr/bin/env python3
"""Render Gate's icon PNGs and its 1200x630 social card.

    python3 tools/make_gate_assets.py

Original artwork only: a three o'clock face (the three hours that trigger
the compensation) on the studio's warm paper, and a departures board with
one late flight and the distance band it lands in.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "gate")
ASSETS = os.path.join(APP, "assets")

PAPER = (246, 243, 236)
INK = (22, 24, 28)
DIM = (115, 125, 136)
LINE = (226, 222, 212)
ACCENT = (28, 78, 107)
CARD = (255, 255, 255)
PANEL = (239, 235, 225)
SOFT = (219, 232, 240)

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
    serif = ImageFont.truetype(SERIF, 66)
    sans = ImageFont.truetype(SANS, 24)
    sans_s = ImageFont.truetype(SANS, 20)
    sans_xs = ImageFont.truetype(SANS, 17)
    sans_b = ImageFont.truetype(SANS_B, 18)
    mono = ImageFont.truetype(MONO, 17)
    mono_s = ImageFont.truetype(MONO, 15)
    mono_xs = ImageFont.truetype(MONO, 13)

    # right-hand panel: a departures card, one flight late, the band and the amount
    d.rectangle([800, 0, W, H], fill=PANEL)
    d.rounded_rectangle([840, 66, 1158, 564], radius=16, fill=CARD, outline=LINE, width=2)
    d.text((866, 92), "DEPARTURES · GATE B12", font=mono_xs, fill=DIM)
    d.text((866, 126), "AF 1024 · Paris CDG → Lisbon LIS", font=sans, fill=INK)
    d.text((866, 160), "ARRIVED 3 H 10 MIN LATE", font=mono_xs, fill=ACCENT)
    d.line([866, 186, 1132, 186], fill=LINE, width=2)
    d.text((866, 200), "€250", font=ImageFont.truetype(SERIF, 84), fill=INK)
    d.text((1040, 252), "per passenger", font=sans_xs, fill=DIM)
    d.text((866, 304), "1 470 KM · BAND 1 OF 3 · GREAT-CIRCLE", font=mono_xs, fill=DIM)
    for i, label in enumerate(["≤ 1 500 KM", "1 500–3 500", "> 3 500 KM"]):
        x = 866 + i * 90
        fill = ACCENT if i == 0 else PAPER
        d.rounded_rectangle([x, 330, x + 82, 360], radius=6, fill=fill, outline=ACCENT if i == 0 else LINE, width=1)
        d.text((x + 10, 340), label, font=ImageFont.truetype(MONO, 11), fill=(255, 255, 255) if i == 0 else DIM)
    d.rounded_rectangle([866, 388, 1090, 424], radius=18, fill=SOFT, outline=ACCENT, width=1)
    d.text((884, 398), "ART. 7(1)(a) · €250 DUE", font=mono_xs, fill=ACCENT)
    d.text((866, 454), "Technical fault", font=sans_xs, fill=INK)
    d.text((1090, 454), "✕ NOT EXTRAORDINARY", font=mono_xs, fill=ACCENT)
    d.text((866, 486), "Weather / ATC strike", font=sans_xs, fill=INK)
    d.text((1090, 486), "CAN BE — PROVE IT", font=mono_xs, fill=DIM)
    d.text((866, 524), "CLAIM LETTER · 14 DAYS TO PAY", font=mono_xs, fill=DIM)

    d.text((72, 72), "GATE  ·  THE FLIGHT DELAY DESK", font=mono, fill=ACCENT)
    d.text((72, 126), "A delayed flight", font=serif, fill=INK)
    d.text((72, 196), "is worth €250", font=serif, fill=INK)
    d.text((72, 266), "to €600.", font=serif, fill=INK)
    d.line([72, 356, 730, 356], fill=LINE, width=2)
    d.text((72, 376), "Which rule covers the route, the distance band,", font=sans_s, fill=(70, 78, 88))
    d.text((72, 404), "what the airline's excuse is worth, and the letter", font=sans_s, fill=(70, 78, 88))
    d.text((72, 432), "that asks for it — free in the tab.", font=sans_s, fill=(70, 78, 88))
    d.rounded_rectangle([72, 478, 372, 534], radius=28, fill=ACCENT)
    d.text((100, 496), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((72, 566), "EU261 · UK261 · Canada APPR · US DOT  ·  no account  ·  nothing uploaded", font=mono_s, fill=DIM)
    d.text((72, 590), "kmisuk9999-stack.github.io/kKk/apps/gate/", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
