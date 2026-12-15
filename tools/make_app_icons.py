#!/usr/bin/env python3
"""Render an app's icon.svg into the PNG sizes a manifest and a home screen ask for.

Usage:  python3 tools/make_app_icons.py apps/panel
"""
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZES = [192, 512, 1024]


def main(app_dir):
    svg_path = os.path.join(ROOT, app_dir, "assets", "icon.svg")
    svg = open(svg_path, encoding="utf-8").read()
    # A plain page that draws the SVG at exactly the size we want, edge to edge.
    page_html = (
        "<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent}"
        "svg{display:block;width:100vw;height:100vh}</style></head><body>"
        + svg + "</body></html>"
    )
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as fh:
        fh.write(page_html)
        tmp = fh.name
    try:
        with browser() as page:
            for size in SIZES:
                page.set_viewport_size({"width": size, "height": size})
                page.goto("file://" + tmp)
                out = os.path.join(ROOT, app_dir, "assets", "icon-%d.png" % size)
                page.screenshot(path=out, omit_background=True)
                print("wrote", os.path.relpath(out, ROOT), os.path.getsize(out) // 1024, "KB")
    finally:
        os.unlink(tmp)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "apps/panel")
