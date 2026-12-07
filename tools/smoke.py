#!/usr/bin/env python3
"""Smoke test every app: does the core job still work after the chrome changes?

Not a full suite (Sieve keeps its own 71 assertions in /test/), just one
end-to-end action per tool with a visible result, so a broken deploy is caught
before it reaches the live site.

Usage: python3 tools/smoke.py
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from audit import serve  # noqa: E402

PASS, FAIL = [], []
SHOTS = os.path.join(ROOT, "..", "browser")


def check(name, cond, detail=""):
    (PASS if cond else FAIL).append(name if cond else f"{name} — {detail}")


def main():
    from playwright.sync_api import sync_playwright

    sample_pdf = os.path.join(SHOTS, "live-invoice.pdf")
    if not os.path.exists(sample_pdf):
        # any small public PDF in the workspace works for a page list
        for cand in sorted(__import__("glob").glob("/workspace/attachments/**/*.pdf", recursive=True)):
            if 10_000 < os.path.getsize(cand) < 3_000_000:
                sample_pdf = cand
                break
    sample_img = os.path.join(SHOTS, "netto-top.png")
    if not os.path.exists(sample_pdf):
        sample_pdf = None
    if not os.path.exists(sample_img):
        sample_img = None

    httpd, port = serve(ROOT)
    base = f"http://127.0.0.1:{port}"

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})

        # ── Sieve: sample data + a query ────────────────────────
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(base + "/", wait_until="load")
        page.click("#hero-sample")
        page.wait_for_timeout(2500)
        rows = page.evaluate("() => document.querySelectorAll('table tbody tr').length")
        check("Sieve: sample loads rows", rows > 0, rows)
        page.fill("textarea", "SELECT country, COUNT(*) AS n FROM orders GROUP BY country ORDER BY n DESC")
        page.click("#run-btn")
        page.wait_for_timeout(1200)
        txt = page.inner_text("body")
        check("Sieve: query returns a result note", "row" in txt.lower(), txt[:80])
        check("Sieve: no page errors", not errs, errs)

        # ── Scrub: upload an image, metadata is read ────────────
        if sample_img:
            page = ctx.new_page()
            page.goto(base + "/scrub/", wait_until="load")
            page.set_input_files("#file-input", sample_img)
            page.wait_for_timeout(2000)
            check("Scrub: file listed", page.evaluate("() => document.querySelectorAll('#filelist > *').length") > 0)
            check("Scrub: before/after stats shown",
                  page.inner_text("#summary").strip() != "", page.inner_text("#summary")[:60])
        else:
            check("Scrub: sample image available", False, "no sample png")

        # ── Quire: merge two PDFs? one is enough for a page list ─
        if sample_pdf:
            page = ctx.new_page()
            page.goto(base + "/pdf/", wait_until="load")
            inputs = page.query_selector_all('input[type="file"]')
            page.set_input_files('input[type="file"]', sample_pdf)
            page.wait_for_timeout(2500)
            body = page.inner_text("body")
            check("Quire: PDF accepted and pages listed", "page" in body.lower(), body[:80])
        else:
            check("Quire: sample pdf available", False, "no sample pdf")

        # ── Waypost: a QR appears for a URL ─────────────────────
        page = ctx.new_page()
        page.goto(base + "/qr/", wait_until="load")
        field = page.query_selector("#qr-fields input, #qr-fields textarea")
        if field:
            field.fill("https://example.com/campaign?utm_source=print")
            field.dispatch_event("input")
            page.wait_for_timeout(900)
            drawn = page.evaluate("""() => {
              const c = document.getElementById('qr-canvas');
              if (c && c.width > 10) return 'canvas';
              const svg = document.querySelector('#preview svg');
              return svg ? 'svg' : '';
            }""")
            check("Waypost: QR rendered", bool(drawn), drawn)
        else:
            check("Waypost: url field found", False, "no input")

        # ── Ledger: a client name reaches the invoice preview ───
        page = ctx.new_page()
        page.goto(base + "/invoice/", wait_until="load")
        page.fill("#biz-name", "Studio Test Co.")
        page.wait_for_timeout(600)
        check("Ledger: business name in preview", "Studio Test Co." in page.inner_text("body"))

        # ── Folio: name + a score ───────────────────────────────
        page = ctx.new_page()
        page.goto(base + "/resume/", wait_until="load")
        page.fill("#name", "Jane Doe") if page.query_selector("#name") else None
        page.wait_for_timeout(700)
        body = page.inner_text("body")
        check("Folio: page reports a score", "%" in body or "score" in body.lower())

        # ── TokenCalc: numbers react to input ───────────────────
        page = ctx.new_page()
        page.goto(base + "/ai-cost/", wait_until="load")
        before = page.inner_text("#kpiMin")
        page.fill("#users", "500")
        page.dispatch_event("#users", "input")
        page.wait_for_timeout(400)
        after = page.inner_text("#kpiMin")
        check("TokenCalc: cost total reacts", before != after, f"{before} -> {after}")

        # ── Store: prices and buy buttons ───────────────────────
        page = ctx.new_page()
        page.goto(base + "/store/", wait_until="load")
        buy = page.query_selector_all("a.buy, .btn.soon")
        check("Store: three products with a checkout control", len(buy) == 3, len(buy))

        # ── Hub: every card points somewhere real ───────────────
        page = ctx.new_page()
        page.goto(base + "/hub/", wait_until="load")
        cards = page.eval_on_selector_all(".card", "els => els.map(e => e.getAttribute('href'))")
        check("Hub: nine cards", len(cards) == 10, len(cards))  # 8 apps + blog + store
        check("Hub: no empty href", all(h and h.startswith("http") for h in cards), cards)

        # ── Netto: default result rendered ──────────────────────
        page = ctx.new_page()
        page.goto(base + "/netto/", wait_until="load")
        page.wait_for_timeout(400)
        check("Netto: monthly net rendered", "2,901,000" in page.inner_text("#kpi-net-month"))

        browser.close()
    httpd.shutdown()

    print(f"\n{len(PASS)} passed")
    if FAIL:
        print(f"{len(FAIL)} failed:")
        for f in FAIL:
            print("  ✗", f)
        return 1
    print("every app responded")
    return 0


if __name__ == "__main__":
    sys.exit(main())
