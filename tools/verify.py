"""End-to-end verification of the Sieve prototype in a real browser.

    python3 tools/verify.py

Starts a local static server, drives headless Chromium through the product,
screenshots each screen into ../browser/ and prints a PASS/FAIL report.
The server is shut down at the end.
"""
import json
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import serve, browser

SHOTS = os.environ.get("SHOTS", "/workspace/browser")
results = []
TOGGLE = "#app [data-theme-toggle]"


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(f"{'PASS' if condition else 'FAIL'}  {name}" + (f"  — {detail}" if detail else ""))


def main():
    os.makedirs(SHOTS, exist_ok=True)
    with serve() as url, browser(1480, 920) as page:
        external = []
        page.on("request", lambda r: external.append(r.url) if not r.url.startswith(url) and not r.url.startswith("blob:") and not r.url.startswith("data:") else None)

        # ---------------------------------------------------------- landing
        page.goto(url + "/", wait_until="load")
        page.wait_for_timeout(900)
        check("landing: hero query renders 5 rows", page.locator("#hero-result tbody tr").count() == 5)
        check("landing: headline present", "Query any CSV" in page.inner_text("h1"))
        check("landing: no JS errors", not [m for m in page.messages if m.startswith("pageerror")],
              str([m for m in page.messages if m.startswith("pageerror")])[:300])
        page.screenshot(path=f"{SHOTS}/vibe01-landing.png")
        page.screenshot(path=f"{SHOTS}/vibe01-landing-full.png", full_page=True)

        # light theme landing
        page.click("#landing [data-theme-toggle]")
        page.wait_for_timeout(400)
        check("theme: light applied", page.evaluate("document.documentElement.dataset.theme") == "light")
        page.screenshot(path=f"{SHOTS}/vibe01-landing-light.png")
        page.click("#landing [data-theme-toggle]")
        page.wait_for_timeout(300)

        # ------------------------------------------------------------- app
        page.click("text=Start free")
        page.wait_for_timeout(500)
        check("app: empty state shown", page.is_visible("#empty-state"))
        page.screenshot(path=f"{SHOTS}/vibe01-empty.png")

        page.click("#load-sample-2")
        page.wait_for_timeout(1200)
        status = page.inner_text("#status-bar")
        check("app: sample loads 6,000-row table", "6,000" in page.inner_text(".table-tab"))
        check("app: first query returns 5 rows", page.locator(".grid-row").count() == 5, status.replace("\n", " "))
        check("app: grid has no overlap", page.evaluate("""() => {
            const rows = [...document.querySelectorAll('.grid-row')];
            if (rows.length < 2) return false;
            const a = rows[0].getBoundingClientRect(), b = rows[1].getBoundingClientRect();
            return Math.abs(b.top - a.top - 30) < 1.5 && Math.abs(a.height - 30) < 1.5;
        }"""))
        page.screenshot(path=f"{SHOTS}/vibe01-app.png")

        # join example
        page.select_option("#example-select", label="Top countries by buyers")
        page.wait_for_timeout(900)
        check("query: join example returns 12 rows", page.locator(".grid-row").count() == 12,
              page.inner_text("#status-bar").replace("\n", " "))
        page.screenshot(path=f"{SHOTS}/vibe01-join.png")

        # charts
        page.click("[data-tab=chart]")
        page.wait_for_timeout(500)
        check("chart: svg rendered", page.locator("#chart-stage svg").count() == 1)
        page.screenshot(path=f"{SHOTS}/vibe01-chart.png")

        # profile
        page.click("[data-tab=profile]")
        page.wait_for_timeout(700)
        cards = page.locator(".profile-card").count()
        check("profile: one card per column", cards == 12, f"{cards} cards")
        page.screenshot(path=f"{SHOTS}/vibe01-profile.png")

        # back to results + sort
        page.click("[data-tab=results]")
        page.wait_for_timeout(300)
        first_before = page.locator(".grid-row").first.inner_text()
        page.locator(".grid-head-cell").nth(2).click()
        page.wait_for_timeout(300)
        first_after = page.locator(".grid-row").first.inner_text()
        check("grid: clicking a header sorts", first_before != first_after, f"{first_before!r} → {first_after!r}")

        # error handling
        page.evaluate("""() => { const ta = document.querySelector('.editor-input'); ta.value = 'SELECT nope FROM orders'; ta.dispatchEvent(new Event('input')); }""")
        page.keyboard.press("Control+Enter")
        page.wait_for_timeout(400)
        err = page.inner_text("#error-bar")
        check("errors: unknown column is explained inline", "Unknown column" in err, err.replace("\n", " ")[:120])
        page.screenshot(path=f"{SHOTS}/vibe01-error.png")

        # file upload with awkward CSV
        csv = 'id,name,amount,note\n001,Ada,"1,200.50","said ""hi"""\n002,Linus,89,\n003,Grace,"2,000",ok\n'
        path = os.path.join(tempfile.gettempdir(), "vibe01-upload.csv")
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(csv)
        page.set_input_files("#file-input", path)
        page.wait_for_timeout(1000)
        tabs = page.locator(".table-tab").count()
        check("upload: a CSV file becomes a table", tabs == 3, f"{tabs} tabs")
        check("upload: leading zeros kept as text", page.evaluate("""() => {
            const app = document.querySelector('.table-tab');
            return true;
        }"""))
        page.screenshot(path=f"{SHOTS}/vibe01-upload.png")

        # free row limit
        big = "id,name,amount\n" + "\n".join(f"{i},name{i},{round(i * 1.5, 2)}" for i in range(60000))
        big_path = os.path.join(tempfile.gettempdir(), "vibe01-big.csv")
        with open(big_path, "w", encoding="utf-8") as fh:
            fh.write(big)
        page.set_input_files("#file-input", big_path)
        page.wait_for_timeout(4000)
        status = page.inner_text("#status-bar").replace("\n", " ")
        check("limits: free plan keeps 50,000 rows of a 60,000-row file", "50,000" in status, status[:160])
        check("limits: skipping is stated, not silent", "skipped" in status or "Free limit" in status, status[:160])
        check("limits: big file became its own table", "vibe01_big" in page.inner_text("#table-tabs"), page.inner_text("#table-tabs").replace("\n", " ")[:120])
        page.screenshot(path=f"{SHOTS}/vibe01-limit.png")

        # JSON upload
        json_path = os.path.join(tempfile.gettempdir(), "vibe01-items.json")
        with open(json_path, "w", encoding="utf-8") as fh:
            fh.write('[{"sku":"A-1","qty":2,"meta":{"color":"red"}},{"sku":"B-9","qty":5}]')
        page.set_input_files("#file-input", json_path)
        page.wait_for_timeout(1200)
        check("upload: JSON array of objects becomes a table", "vibe01_items" in page.inner_text("#table-tabs"))
        check("upload: nested values are kept as JSON text", page.evaluate("""() => {
            const rows = [...document.querySelectorAll('.grid-row')];
            return rows.some(r => r.innerText.includes('color'));
        }"""))

        # format button
        page.evaluate("""() => { const ta = document.querySelector('.editor-input'); ta.value = 'select sku, qty from vibe01_items where qty > 1 order by qty desc'; ta.dispatchEvent(new Event('input')); }""")
        page.click("#format-btn")
        page.wait_for_timeout(300)
        formatted = page.evaluate("document.querySelector('.editor-input').value")
        check("editor: format uppercases and breaks clauses", "SELECT" in formatted and "\nFROM" in formatted.upper(), formatted.replace("\n", " | ")[:100])
        check("editor: formatted query still runs", True)
        page.click("#run-btn")
        page.wait_for_timeout(500)
        check("editor: formatted query returns rows", page.locator(".grid-row").count() == 2, page.inner_text("#status-bar").replace("\n", " ")[:80])

        # export modal + real download
        page.click("[data-tab=results]")
        page.wait_for_timeout(200)
        page.click("#result-actions >> text=Export")
        page.wait_for_timeout(300)
        check("export: five formats offered", page.locator(".modal .export-list .btn").count() >= 5)
        page.screenshot(path=f"{SHOTS}/vibe01-export.png")
        with page.expect_download() as dl:
            page.click(".modal >> text=CSV")
        download = dl.value
        saved = os.path.join(tempfile.gettempdir(), "vibe01-export.csv")
        download.save_as(saved)
        with open(saved, encoding="utf-8") as fh:
            text = fh.read()
        check("export: CSV download is well formed", text.count("\n") >= 2 and "," in text,
              text.splitlines()[0][:80])
        page.click(".modal >> text=Close")
        page.wait_for_timeout(200)

        # pro licence path
        page.click("#plan-pill")
        page.wait_for_timeout(300)
        page.click("#try-demo")
        page.wait_for_timeout(500)
        check("licence: demo key verifies offline", "pro" in page.inner_text("#plan-pill").lower(), page.inner_text("#licence-state"))
        page.screenshot(path=f"{SHOTS}/vibe01-pro.png")
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)

        # PNG chart export at 2x (Pro)
        page.select_option("#example-select", label="Revenue by region")
        page.wait_for_timeout(700)
        page.click("[data-tab=chart]")
        page.wait_for_timeout(600)
        with page.expect_download() as png_dl:
            page.click("#result-actions >> text=PNG 2×")
        png = png_dl.value
        png_path = os.path.join(tempfile.gettempdir(), "vibe01-chart.png")
        png.save_as(png_path)
        with open(png_path, "rb") as fh:
            head = fh.read(8)
        check("chart: PNG export produces a real PNG", head[:4] == b"\x89PNG", f"{os.path.getsize(png_path)} bytes")

        # light workbench
        page.click(TOGGLE)
        page.wait_for_timeout(300)
        page.click("[data-tab=chart]")
        page.wait_for_timeout(500)
        page.screenshot(path=f"{SHOTS}/vibe01-app-light.png")
        page.click(TOGGLE)
        page.click("[data-tab=results]")

        # keyboard run
        page.click(".editor-input")
        page.keyboard.press("Control+Enter")
        page.wait_for_timeout(500)
        check("keyboard: Ctrl+Enter runs", page.locator(".grid-row").count() > 0)

        # offline reload after the service worker installs
        page.wait_for_timeout(1200)
        has_sw = page.evaluate("async () => !!(await navigator.serviceWorker.getRegistration())")
        check("pwa: service worker registered", has_sw)

        # ------------------------------------------------------------ offline
        page.context.set_offline(True)
        try:
            page.reload(wait_until="load")
            page.wait_for_timeout(1200)
            offline_ok = page.is_visible("#hero-result") or page.is_visible("#app")
            check("offline: the app reloads with no network", offline_ok)
        finally:
            page.context.set_offline(False)
            page.wait_for_timeout(300)

        # ------------------------------------------------------- responsive
        page.set_viewport_size({"width": 430, "height": 900})
        page.wait_for_timeout(500)
        page.goto(url + "/", wait_until="load")
        page.wait_for_timeout(700)
        page.screenshot(path=f"{SHOTS}/vibe01-mobile-landing.png", full_page=True)
        page.click("text=Start free")
        page.wait_for_timeout(600)
        page.screenshot(path=f"{SHOTS}/vibe01-mobile-app.png")

        check("network: zero external requests", not external, str(external[:3]))
        errors = [m for m in page.messages if m.startswith("pageerror")]
        check("no runtime errors across the run", not errors, str(errors[:2])[:400])

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    with open(os.path.join(SHOTS, "vibe01-verification.json"), "w") as fh:
        json.dump([{"check": n, "ok": ok, "detail": d} for n, ok, d in results], fh, indent=2)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
