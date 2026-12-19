#!/usr/bin/env python3
"""Render Debrief's icon PNGs and its 1200x630 social card.

    python3 tools/make_debrief_assets.py

Original artwork only: a corrected paper with a violet tick on the studio's
warm paper, and a marked paper whose leak map shows where the marks went.
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "apps", "debrief")
ASSETS = os.path.join(APP, "assets")

PAPER = (247, 244, 238)
INK = (23, 22, 28)
INK2 = (72, 70, 84)
DIM = (120, 117, 136)
LINE = (226, 221, 212)
ACCENT = (91, 58, 140)
CARD = (255, 255, 255)
PANEL = (239, 235, 226)
SOFT = (230, 222, 244)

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
    serif = ImageFont.truetype(SERIF, 62)
    sans = ImageFont.truetype(SANS, 22)
    sans_s = ImageFont.truetype(SANS, 19)
    sans_xs = ImageFont.truetype(SANS, 16)
    sans_b = ImageFont.truetype(SANS_B, 18)
    mono = ImageFont.truetype(MONO, 16)
    mono_s = ImageFont.truetype(MONO, 14)
    mono_xs = ImageFont.truetype(MONO, 12)

    # right-hand panel: a marked paper and its leak map
    d.rectangle([780, 0, W, H], fill=PANEL)
    d.rounded_rectangle([818, 52, 1156, 578], radius=16, fill=CARD, outline=LINE, width=2)
    d.text((844, 78), "MATHS MOCK · PAPER 1", font=mono_xs, fill=DIM)
    d.text((844, 102), "52 / 80", font=ImageFont.truetype(SERIF, 54), fill=INK)
    d.text((1010, 132), "28 marks lost", font=sans_xs, fill=DIM)
    d.line([844, 172, 1130, 172], fill=LINE, width=2)
    rows = [("Algebra", "6 careless", ACCENT), ("Algebra", "3 misread", DIM),
            ("Trigonometry", "4 method", ACCENT), ("Probability", "4 concept", DIM),
            ("Graphs", "4 time", DIM)]
    y = 190
    for topic, why, col in rows:
        d.text((844, y), topic, font=sans_xs, fill=INK)
        w = d.textlength(why, font=mono_xs)
        d.text((1130 - w, y), why, font=mono_xs, fill=col)
        d.line([844, y + 26, 1130, y + 26], fill=LINE, width=1)
        y += 38
    d.rounded_rectangle([844, 392, 1130, 452], radius=12, fill=SOFT, outline=ACCENT, width=1)
    d.text((862, 404), "STILL RECOVERABLE · 21 DAYS LEFT", font=mono_xs, fill=ACCENT)
    d.text((862, 420), "+19 marks", font=ImageFont.truetype(SERIF, 22), fill=INK)
    d.text((844, 478), "Retries: day 1 · 3 · 7 · 16", font=mono_s, fill=INK2)
    d.text((844, 506), "Plan: careless drill, Algebra, then mixed", font=sans_xs, fill=INK2)
    d.text((844, 536), "One page sheet · calendar file", font=mono_xs, fill=DIM)

    d.text((66, 70), "DEBRIEF  ·  THE EXAM DEBRIEF DESK", font=mono, fill=ACCENT)
    d.text((66, 122), "Your last paper", font=serif, fill=INK)
    d.text((66, 192), "is a map to", font=serif, fill=INK)
    d.text((66, 262), "the next one.", font=serif, fill=INK)
    d.line([66, 352, 716, 352], fill=LINE, width=2)
    d.text((66, 372), "Tag every lost mark with a cause and a topic.", font=sans_s, fill=INK2)
    d.text((66, 400), "See the biggest leak, what is recoverable before", font=sans_s, fill=INK2)
    d.text((66, 428), "the next paper, the plan for the days left, and", font=sans_s, fill=INK2)
    d.text((66, 456), "the retry dates. Free, in the tab, five minutes.", font=sans_s, fill=INK2)
    d.rounded_rectangle([66, 500, 368, 556], radius=28, fill=ACCENT)
    d.text((94, 518), "Free desk · $19 kit", font=sans_s, fill=(255, 255, 255))
    d.text((66, 584), "No account · no paper upload · nothing leaves the browser · EN / 한국어", font=mono_s, fill=DIM)
    out = os.path.join(ASSETS, "og.png")
    img.save(out, optimize=True)
    print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    icons()
    og()
