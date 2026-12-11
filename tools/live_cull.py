#!/usr/bin/env python3
"""Cull — verify the live GitHub Pages deployment in a real browser.

    python3 tools/live_cull.py [url]

Drives the deployed app exactly as a visitor would: landing → 41-shot demo →
decisions → result → library → ZIP, and records console/page errors plus any
request that leaves the page.
"""
import json
import os
import sys
import tempfile
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import browser  # noqa: E402

URL = (sys.argv[1] if len(sys.argv) > 1 else "https://kmisuk9999-stack.github.io/kKk").rstrip("/")
SHOTS = os.environ.get("SHOTS", "/workspace/browser")
results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(f"{'PASS' if condition else 'FAIL'}  {name}" + (f"  — {detail}" if detail else ""))


def main():
    os.makedirs(SHOTS, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="cull-live-")
    with browser(1440, 940, scheme="dark", scale=1) as page:
        external = []
        page.on(
            "request",
            lambda r: external.append(r.url)
            if not r.url.startswith(URL) and not r.url.startswith(("blob:", "data:"))
            else None,
        )
        resp = page.goto(URL + "/apps/cull/", wait_until="load")
        check("live: page answers 200", resp is not None and resp.status == 200, str(resp.status if resp else None))
        page.wait_for_timeout(700)
        title = page.title()
        check("live: title", "Cull" in title, title)
        check("live: headline", "200번의 결정" in page.inner_text("h1"), page.inner_text("h1")[:60])
        errs = [m for m in page.messages if m.startswith("pageerror")]
        check("live: no page errors on load", not errs, " | ".join(errs)[:300])
        page.screenshot(path=f"{SHOTS}/cull-live-01-landing.png")

        page.click("#btn-sample")
        page.wait_for_selector("#view-review:not([hidden])", timeout=60000)
        page.wait_for_timeout(900)
        total = int(page.inner_text("#rv-total"))
        check("live: demo runs, 41 shots collapse to fewer decisions", 5 < total < 41, f"{total} decisions")
        kind = page.inner_text("#rv-kind")
        check("live: first card is a group", any(w in kind for w in ("같은 화면", "한 번에", "스크롤")), kind)
        check("live: card image painted",
              page.evaluate("() => { const i = document.querySelector('#rv-img'); return i.complete && i.naturalWidth > 100; }"))
        page.screenshot(path=f"{SHOTS}/cull-live-02-review.png")

        for i in range(total * 8):
            if page.is_hidden("#view-review"):
                break
            page.keyboard.press("ArrowLeft" if i % 3 else "ArrowRight")
            page.wait_for_timeout(35)
        page.wait_for_selector("#view-done:not([hidden])", timeout=30000)
        page.wait_for_timeout(800)
        deleted = int(page.inner_text("#done-deleted").replace(",", ""))
        kept = int(page.inner_text("#done-kept").replace(",", ""))
        decisions = int(page.inner_text("#done-decisions"))
        later_txt = page.inner_text("#done-later")
        later = int("".join(c for c in later_txt.split("장")[0] if c.isdigit()) or 0) if later_txt else 0
        check("live: every file accounted for exactly once", deleted + kept + later == 41,
              f"deleted {deleted} + kept {kept} + later {later} = {deleted + kept + later} of 41, decisions {decisions}/{total}")
        check("live: decisions match cards", decisions == total, f"{decisions} / {total}")
        rows = page.locator("#runs li").count()
        check("live: delete runs listed", rows > 0, f"{rows} runs")
        page.screenshot(path=f"{SHOTS}/cull-live-03-result.png")

        page.click("#btn-library")
        page.wait_for_selector("#view-library:not([hidden])")
        page.wait_for_timeout(600)
        tiles = page.locator(".tile").count()
        check("live: kept shots in library", tiles > 0, f"{tiles} tiles")

        with page.expect_download(timeout=30000) as dl_info:
            page.click("#lib-zip")
        download = dl_info.value
        zpath = os.path.join(tmp, "archive.zip")
        download.save_as(zpath)
        with zipfile.ZipFile(zpath) as z:
            names = z.namelist()
            bad = z.testzip()
            jpegs = [n for n in names if n.lower().endswith(".jpg")]
            head = z.read(jpegs[0])[:3] if jpegs else b""
        check("live: ZIP downloads and verifies", bad is None and len(jpegs) >= kept,
              f"{os.path.getsize(zpath)} bytes, {len(jpegs)} jpegs for {kept} kept, unzip ok={bad is None}")
        check("live: ZIP entries are JPEG", head == b"\xff\xd8\xff", str(head))
        check("live: ZIP keeps the folder path", any("/" in n for n in names), str(names[:3]))
        page.screenshot(path=f"{SHOTS}/cull-live-04-library.png")

        page.click("#lib-close")
        page.wait_for_timeout(300)
        page.click("#lang")
        page.wait_for_timeout(400)
        check("live: English switch", "Try the" in page.inner_text("#btn-sample"), page.inner_text("#btn-sample"))
        page.click("#lang")
        page.wait_for_timeout(300)

        pr = page.goto(URL + "/apps/cull/privacy.html", wait_until="load")
        check("live: privacy page 200", pr is not None and pr.status == 200, str(pr.status if pr else None))

        hub = page.goto(URL + "/hub/", wait_until="load")
        check("live: hub 200", hub is not None and hub.status == 200, str(hub.status if hub else None))
        cull_links = page.locator('a[href*="apps/cull"]').count()
        check("live: hub links Cull", cull_links > 0, f"{cull_links} links")

        errs = [m for m in page.messages if m.startswith("pageerror") or m.startswith("error")]
        check("live: no console errors in the whole run", not errs, " | ".join(errs)[:400])
        check("live: nothing about the photos leaves the page", not external, str(external[:3]))

    bad = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(bad)} passed · {len(bad)} failed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
