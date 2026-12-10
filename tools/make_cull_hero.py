#!/usr/bin/env python3
"""Capture the landing hero shot from the app itself (the demo pile's first card).

    python3 tools/make_cull_hero.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import serve, browser  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "apps", "cull", "assets", "hero-shot.jpg")

with serve() as url, browser(560, 1100, scheme="dark", scale=2) as page:
    page.goto(url + "/apps/cull/", wait_until="load")
    page.click("#btn-sample")
    page.wait_for_selector("#view-review:not([hidden])", timeout=60000)
    page.wait_for_timeout(1200)
    frame = page.locator("#rv-frame")
    png = "/tmp/cull-hero.png"
    frame.screenshot(path=png)

from PIL import Image  # noqa: E402

img = Image.open(png).convert("RGB")
if img.width > 540:
    img = img.resize((540, round(img.height * 540 / img.width)), Image.LANCZOS)
img.save(OUT, "JPEG", quality=82, optimize=True)
print("wrote", OUT, img.size, os.path.getsize(OUT), "bytes")
