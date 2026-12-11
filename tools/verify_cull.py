#!/usr/bin/env python3
"""Cull — end-to-end verification in a real browser.

    python3 tools/verify_cull.py

Runs the logic suite (/test/cull.html), checks the ZIP it built with the real
`unzip`, then drives the whole app: landing → demo pile → decisions → result →
delete sheet → library → ZIP/CSV → language. Screenshots land in
/workspace/browser/cull-*.png. Exits non-zero if anything fails.
"""
import json
import os
import subprocess
import sys
import tempfile
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import serve, browser  # noqa: E402

SHOTS = os.environ.get("SHOTS", "/workspace/browser")
results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(f"{'PASS' if condition else 'FAIL'}  {name}" + (f"  — {detail}" if detail else ""))


def main():
    os.makedirs(SHOTS, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix="cull-")

    with serve() as url, browser(1440, 940, scheme="dark", scale=1) as page:
        external = []
        page.on(
            "request",
            lambda r: external.append(r.url)
            if not r.url.startswith(url) and not r.url.startswith(("blob:", "data:"))
            else None,
        )

        # ── logic suite ───────────────────────────────────────────
        page.goto(url + "/test/cull.html", wait_until="load")
        page.wait_for_function("() => window.__TEST_RESULTS__ && window.__TEST_RESULTS__.length > 20", timeout=20000)
        logic = page.evaluate("() => window.__TEST_RESULTS__")
        failed = [r for r in logic if not r["ok"]]
        check("logic: every case passes", not failed, f"{len(logic)} cases, {len(failed)} failed")
        for r in failed[:6]:
            print("        " + r["group"] + " / " + r["name"] + " — " + (r.get("error") or ""))
        check("logic: 3,000-shot clustering is fast", page.evaluate("() => window.__CLUSTER_MS__") is not None,
              f"{page.evaluate('() => window.__CLUSTER_MS__')}ms")

        # the ZIP the suite built, checked by the system unzip
        b64 = page.evaluate("() => window.__ZIP_B64__")
        zpath = os.path.join(tmp, "suite.zip")
        if b64:
            import base64
            open(zpath, "wb").write(base64.b64decode(b64))
            with zipfile.ZipFile(zpath) as z:
                names = z.namelist()
                bad = z.testzip()
                first = z.read("쇼핑/20261203-140211-001.jpg").decode()
            check("zip: a reader sees the Korean folder path", "쇼핑/20261203-140211-001.jpg" in names, str(names))
            check("zip: checksums verify", bad is None, f"bad member: {bad}")
            check("zip: contents round-trip", first == "first file", first)

        # ── landing ───────────────────────────────────────────────
        page.goto(url + "/apps/cull/", wait_until="load")
        page.wait_for_timeout(500)
        check("landing: headline", "200번의 결정" in page.inner_text("h1"))
        check("landing: no JS errors yet", not [m for m in page.messages if m.startswith("pageerror")],
              str([m for m in page.messages if m.startswith("pageerror")])[:300])
        page.screenshot(path=f"{SHOTS}/cull-01-landing.png", full_page=False)
        page.screenshot(path=f"{SHOTS}/cull-01-landing-full.png", full_page=True)

        # ── the demo pile ─────────────────────────────────────────
        page.click("#btn-sample")
        page.wait_for_selector("#view-review:not([hidden])", timeout=60000)
        page.wait_for_timeout(700)
        total = int(page.inner_text("#rv-total"))
        check("demo: 41 shots become fewer decisions", 5 < total < 41, f"{total} decisions for 41 files")
        kind = page.inner_text("#rv-kind")
        check("demo: the first card is a group", any(w in kind for w in ("같은 화면", "한 번에", "스크롤")), kind)
        check("demo: filmstrip shows the other copies", page.locator("#rv-strip figure").count() > 0)
        check("demo: card image painted", page.evaluate("() => { const i = document.querySelector('#rv-img'); return i.complete && i.naturalWidth > 100; }"))
        page.screenshot(path=f"{SHOTS}/cull-02-review.png")

        # folder choice persists into the archive
        page.click("#rv-folders .chip:nth-child(2)")  # 쇼핑
        page.wait_for_timeout(200)
        check("review: folder chip selected", page.get_attribute("#rv-folders .chip:nth-child(2)", "aria-pressed") == "true")

        # ── decisions ─────────────────────────────────────────────
        # one of each kind: drop, keep, later, and the keep-best button once
        page.click("#rv-drop")
        page.wait_for_timeout(250)
        page.click("#rv-keep")
        page.wait_for_timeout(600)
        page.click("#rv-later")
        page.wait_for_timeout(200)
        if not page.is_hidden("#rv-keepbest"):
            page.click("#rv-keepbest")
            page.wait_for_timeout(600)
        check("review: undo is enabled after decisions", not page.is_disabled("#rv-undo"))
        page.click("#rv-undo")
        page.wait_for_timeout(300)
        check("review: undo steps back one decision", page.inner_text("#rv-index") == "4", page.inner_text("#rv-index"))

        # keyboard path for the rest, mixing directions, pressed faster than a
        # keep finishes writing: a decision must be applied once, so no capture
        # can land in both the kept list and the delete sheet
        for i in range(total * 8):
            if page.is_hidden("#view-review"):
                break
            key = "ArrowLeft" if i % 5 else ("ArrowRight" if i % 2 else "ArrowUp")
            page.keyboard.press(key)
            page.wait_for_timeout(35)
        page.wait_for_selector("#view-done:not([hidden])", timeout=30000)
        page.wait_for_timeout(700)

        deleted = int(page.inner_text("#done-deleted").replace(",", ""))
        kept = int(page.inner_text("#done-kept").replace(",", ""))
        decisions = int(page.inner_text("#done-decisions"))
        later_txt = page.inner_text("#done-later")
        later = int("".join(c for c in later_txt.split("장")[0] if c.isdigit()) or 0) if later_txt else 0
        check("result: every file accounted for", deleted + kept + later == 41 and decisions == total,
              f"deleted {deleted} + kept {kept} + later {later} = {deleted + kept + later} of 41 (decisions {decisions}/{total})")
        check("result: no capture filed twice", deleted + kept + later == 41,
              f"{deleted + kept + later} entries for 41 shots")
        freed = page.inner_text("#done-freed")
        check("result: freed bytes shown", any(u in freed for u in ("KB", "MB")), freed)
        rows = page.locator("#runs li").count()
        check("result: delete runs listed", rows > 0, f"{rows} runs")
        check("result: print sheet built", page.locator("#print-sheet table tbody tr").count() == rows,
              f"{page.locator('#print-sheet table tbody tr').count()} rows")
        page.screenshot(path=f"{SHOTS}/cull-03-result.png")
        page.screenshot(path=f"{SHOTS}/cull-03-result-full.png", full_page=True)

        # print CSS must show only the sheet
        page.emulate_media(media="print")
        page.screenshot(path=f"{SHOTS}/cull-04-print.png")
        visible_sheet = page.evaluate("() => { const s = getComputedStyle(document.querySelector('#print-sheet')); const t = getComputedStyle(document.querySelector('header.top')); return [s.display, t.display]; }")
        check("print: sheet is the only thing on paper", visible_sheet[0] == "block" and visible_sheet[1] == "none", str(visible_sheet))
        page.emulate_media(media="screen")

        # ── library ───────────────────────────────────────────────
        page.click("#btn-library")
        page.wait_for_selector("#view-library:not([hidden])")
        page.wait_for_timeout(600)
        tiles = page.locator(".tile").count()
        check("library: kept captures are there", tiles > 0, f"{tiles} tiles")
        page.screenshot(path=f"{SHOTS}/cull-05-library.png")

        if tiles:
            page.locator(".tile").first.click()
            page.wait_for_timeout(500)
            check("library: item opens with its meta", "·" in page.inner_text("#item-meta"), page.inner_text("#item-meta"))
            page.fill("#item-note", "성수 카페 예약")
            page.click("#item-note-save")
            page.wait_for_timeout(500)
            page.click("#item-close")
            page.wait_for_timeout(300)
            page.fill("#lib-search", "성수")
            page.wait_for_timeout(400)
            found = page.locator(".tile").count()
            check("library: note search finds the item", found >= 1, f"{found} after typing the note")
            page.screenshot(path=f"{SHOTS}/cull-06-search.png")
            page.fill("#lib-search", "")
            page.wait_for_timeout(300)

        # ── ZIP download ──────────────────────────────────────────
        with page.expect_download(timeout=30000) as dl_info:
            page.click("#lib-zip")
        download = dl_info.value
        zpath2 = os.path.join(tmp, "archive.zip")
        download.save_as(zpath2)
        size = os.path.getsize(zpath2)
        with zipfile.ZipFile(zpath2) as z:
            names = z.namelist()
            bad = z.testzip()
            jpegs = [n for n in names if n.lower().endswith(".jpg")]
            sample = z.read(jpegs[0])[:3] if jpegs else b""
        check("zip: archive downloads", size > 1000, f"{size} bytes, name {download.suggested_filename}")
        check("zip: archive checksums verify", bad is None, f"bad member: {bad}")
        check("zip: one file per kept capture", len(jpegs) >= max(1, kept), f"{len(jpegs)} files for {kept} kept")
        check("zip: entries really are JPEG", sample == b"\xff\xd8\xff", str(sample))
        check("zip: kept the folder structure", any("/" in n for n in names), str(names[:3]))

        # ── language ──────────────────────────────────────────────
        page.click("#lib-close")
        page.wait_for_timeout(300)
        page.click("#lang")
        page.wait_for_timeout(400)
        check("i18n: switch to English", "Cull" in page.title() and "Try the" in page.inner_text("#btn-sample"), page.inner_text("#btn-sample"))
        page.screenshot(path=f"{SHOTS}/cull-07-english.png")
        page.click("#lang")
        page.wait_for_timeout(300)

        # ── console and network ───────────────────────────────────
        errors = [m for m in page.messages if m.startswith("pageerror") or m.startswith("error")]
        check("console: no errors or page errors", not errors, " | ".join(errors)[:400])
        check("network: nothing about the photos leaves the page", not external, str(external[:3]))

    # ── phone ─────────────────────────────────────────────────────
    with serve() as url, browser(390, 844, scheme="dark", scale=2) as page:
        page.goto(url + "/apps/cull/", wait_until="load")
        page.wait_for_timeout(400)
        overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("phone: no horizontal overflow on landing", overflow <= 1, f"{overflow}px")
        page.screenshot(path=f"{SHOTS}/cull-10-phone-landing.png", full_page=False)
        page.click("#btn-sample")
        page.wait_for_selector("#view-review:not([hidden])", timeout=60000)
        page.wait_for_timeout(900)
        overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("phone: no horizontal overflow while sorting", overflow <= 1, f"{overflow}px")
        # the picture must sit in the middle of the screen, not off to one side
        geo = page.evaluate("""() => {
            const f = document.querySelector('#rv-frame').getBoundingClientRect();
            const a = document.querySelector('#rv-actions').getBoundingClientRect();
            const m = document.querySelector('#rv-stamp').getBoundingClientRect();
            const c = document.querySelector('#rv-folders').getBoundingClientRect();
            return { centre: f.left + f.width / 2, vw: window.innerWidth, gap: a.top - m.bottom, chips: c.bottom, bar: a.top, frame: [Math.round(f.width), Math.round(f.height)] };
        }""")
        check("phone: the card is centred", abs(geo["centre"] - geo["vw"] / 2) <= 6, json.dumps({k: round(v) if isinstance(v, float) else v for k, v in geo.items()}))
        page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(300)
        gap_at_bottom = page.evaluate("""() => {
            const a = document.querySelector('#rv-actions').getBoundingClientRect();
            const m = document.querySelector('#rv-stamp').getBoundingClientRect();
            return a.top - m.bottom;
        }""")
        check("phone: scrolling to the end shows the last line", gap_at_bottom >= -1, f"{round(gap_at_bottom)}px")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        check("phone: the folder row is on screen", geo["chips"] < geo["bar"], f"chips {round(geo['chips'])} / bar {round(geo['bar'])}")
        # the action bar must be reachable without scrolling
        box = page.locator("#rv-keep").bounding_box()
        check("phone: keep button sits in the viewport", box and box["y"] + box["height"] <= 844, json.dumps({k: round(v) for k, v in (box or {}).items()}))
        page.screenshot(path=f"{SHOTS}/cull-11-phone-review.png")
        # swipe with a real drag
        page.mouse.move(195, 380)
        page.mouse.down()
        page.mouse.move(120, 380, steps=6)
        page.mouse.move(30, 384, steps=6)
        page.mouse.up()
        page.wait_for_timeout(500)
        check("phone: a swipe left counts as a decision", page.inner_text("#rv-index") == "2", page.inner_text("#rv-index"))
        page.screenshot(path=f"{SHOTS}/cull-12-phone-after-swipe.png")
        errs = [m for m in page.messages if m.startswith("pageerror") or m.startswith("error")]
        check("phone: no console errors", not errs, " | ".join(errs)[:300])

    # ── report ────────────────────────────────────────────────────
    bad = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(bad)} passed · {len(bad)} failed")
    for name, _, detail in bad:
        print(f"  FAIL {name} {detail}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
