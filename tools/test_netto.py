#!/usr/bin/env python3
"""End-to-end checks for Netto (/netto/).

Runs a local server, drives the real page in headless Chromium and asserts
the arithmetic against hand-worked values from the 2026 rules:
  - 과세표준 30,000,000 → 3,240,000 (국세청 예시)
  - 8단계 세율 경계 연속성
  - 근로소득공제 구간 경계 5,000,000 / 15,000,000 / 45,000,000
  - 3.3% 원천징수, 지방소득세 10%, 5월 정산 부호
Also checks SEO tags, mobile layout, saved scenarios, CSV and print.

Usage: python3 tools/test_netto.py
"""
import os
import re
import sys
import json

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

sys.path.insert(0, os.path.join(ROOT, "tools"))
from audit import serve  # noqa: E402

PASS, FAIL = [], []


def check(name, cond, detail=""):
    if cond:
        PASS.append(name)
    else:
        FAIL.append(f"{name} — {detail}")


def money(text):
    """'₩2,901,000' / '+₩3,118,500' / '−₩1,000' → int"""
    t = text.strip().replace("\u2212", "-").replace("\u20a9", "").replace("\uc6d0", "").replace(",", "").strip()
    t = t.replace("+", "")
    return int(float(t)) if re.match(r"^-?\d+(\.\d+)?$", t) else None


def main():
    from playwright.sync_api import sync_playwright

    httpd, port = serve(ROOT)
    base = f"http://127.0.0.1:{port}/netto/"
    shots = os.path.join(ROOT, "..", "browser")
    os.makedirs(shots, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 950})
        page = ctx.new_page()
        console, errors, failed, requests = [], [], [], []
        page.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("requestfailed", lambda r: failed.append(r.url))
        page.on("request", lambda r: requests.append(r.url))

        page.goto(base, wait_until="load")
        page.wait_for_timeout(500)
        page.click("details.advanced summary")   # open the optional deductions

        # ── 1. page health ──────────────────────────────────────
        check("no console errors", not [c for c in console if c.startswith("error:")], console)
        check("no page errors", not errors, errors)
        check("no failed requests", not failed, failed)
        ext = [u for u in requests if not u.startswith(base) and "127.0.0.1" not in u]
        check("no third-party requests", not ext, ext)
        title = page.title()
        check("title has 3.3%", "3.3%" in title, title)
        check("meta description", bool(page.get_attribute('meta[name="description"]', "content")))
        check("canonical", page.get_attribute('link[rel="canonical"]', "href", ) ==
              "https://kmisuk9999-stack.github.io/kKk/netto/")
        check("og image set", "netto/assets/og.png" in page.get_attribute('meta[property="og:image"]', "content"))
        ld = page.eval_on_selector_all('script[type="application/ld+json"]', "els => els.map(e => e.textContent)")
        ok_ld = 0
        for block in ld:
            try:
                json.loads(block)
                ok_ld += 1
            except Exception:
                pass
        check("3 valid JSON-LD blocks", ok_ld == 3, ok_ld)

        # ── 2. default arithmetic ───────────────────────────────
        net_month = money(page.text_content("#kpi-net-month"))
        check("default monthly net ₩2,901,000", net_month == 2901000, net_month)
        check("default gross ₩3,000,000", money(page.text_content("#kpi-gross-month")) == 3000000)
        check("default withholding ₩99,000", money(page.text_content("#kpi-wh-month")) == 99000)
        settle = money(page.text_content("#kpi-may"))
        check("default May settlement ₩3,118,500", settle == 3118500, settle)
        health = money(page.text_content("#kpi-health"))
        # 3,000,000 × 7.19% = 215,700 ; LTC 13.14% = 28,343 → 28,340
        check("default health ₩244,040", health == 244040, health)

        # ── 3. tax engine against published values ──────────────
        cases = [
            ("calcTax(30,000,000) = 3,240,000", "calcTax(30000000)", 3240000),
            ("calcTax(14,000,000) = 840,000", "calcTax(14000000)", 840000),
            ("calcTax(50,000,000) = 6,240,000", "calcTax(50000000)", 6240000),
            ("calcTax(88,000,000) = 15,360,000", "calcTax(88000000)", 15360000),
            ("calcTax(0) = 0", "calcTax(0)", 0),
            ("calcTax(negative) = 0", "calcTax(-1000)", 0),
            ("laborDeduction(5,000,000) = 3,500,000", "laborDeduction(5000000)", 3500000),
            ("laborDeduction(15,000,000) = 7,500,000", "laborDeduction(15000000)", 7500000),
            ("laborDeduction(45,000,000) = 12,000,000", "laborDeduction(45000000)", 12000000),
            ("laborDeduction(100,000,000) = 14,750,000", "laborDeduction(100000000)", 14750000),
            ("laborDeduction cap 20,000,000 @400M", "laborDeduction(400000000)", 20000000),
            ("laborTaxCredit cap 740,000 @20M salary", "laborTaxCredit(5000000, 20000000)", 740000),
        ]
        for name, expr, want in cases:
            got = page.evaluate(f"() => window.Netto.{expr}")
            check(name, got == want, got)

        # bracket continuity: no jump at any boundary
        jumps = page.evaluate("""() => {
          const b = window.Netto.constants.BRACKETS, out = [];
          for (let i = 0; i < b.length - 1; i++) {
            const edge = b[i].limit;
            const d = Math.abs(window.Netto.calcTax(edge + 1) - window.Netto.calcTax(edge));
            if (d > 1) out.push([edge, d]);
          }
          return out;
        }""")
        check("tax curve continuous at every bracket", jumps == [], jumps)

        # ── 4. deductions change the answer ─────────────────────
        page.fill("#dependents", "2")
        page.dispatch_event("#dependents", "input")
        settle2 = money(page.text_content("#kpi-may"))
        check("2 dependents lowers the May bill", settle2 is not None and settle2 < settle, (settle, settle2))
        # 300만 기본공제 → 30,000,000 세액감소 = 3,000,000 × 15% = 450,000 × 1.1 = 495,000
        check("each 1.5M deduction saves 247,500", settle - settle2 == 495000, settle - settle2)
        page.fill("#dependents", "0")
        page.dispatch_event("#dependents", "input")

        # ── 5. unit toggle keeps the meaning ────────────────────
        page.check('input[name="unit"][value="year"]')
        page.wait_for_timeout(120)
        check("month → year converts to 36,000,000",
              page.input_value("#income") == "36,000,000", page.input_value("#income"))
        check("annual view keeps the same May bill",
              money(page.text_content("#kpi-may")) == 3118500, page.text_content("#kpi-may"))
        page.check('input[name="unit"][value="month"]')
        page.wait_for_timeout(120)
        check("year → month converts back",
              page.input_value("#income") == "3,000,000", page.input_value("#income"))

        # ── 6. presets and comma formatting ─────────────────────
        page.click('#presets button[data-month="5000000"]')
        page.wait_for_timeout(100)
        check("preset fills 5,000,000", page.input_value("#income") == "5,000,000", page.input_value("#income"))
        page.fill("#income", "3333333")
        page.dispatch_event("#income", "input")
        check("typing formats with commas", page.input_value("#income") == "3,333,333", page.input_value("#income"))

        # ── 7. freelancer with expenses and retirement ──────────
        page.click("#reset")
        page.wait_for_timeout(100)
        page.fill("#expense", "6000000")
        page.dispatch_event("#expense", "input")
        page.fill("#retirement", "3000000")
        page.dispatch_event("#retirement", "input")
        page.wait_for_timeout(120)
        s3 = money(page.text_content("#kpi-may"))
        # 기대: 과세표준 36,000,000 − 6,000,000 − 1,500,000 = 28,500,000 → 3,015,000
        #      − 연금계좌 450,000 = 2,565,000 ; 지방 256,500 ; 원천 1,188,000 → +1,633,500
        check("expenses + retirement: May bill 1,633,500", s3 == 1633500, s3)

        # ── 8. 직장인 + 부업 mode ───────────────────────────────
        page.click("#reset")
        page.wait_for_timeout(100)
        page.check('input[name="mode"][value="B"]')
        page.wait_for_timeout(150)
        check("salary field visible in mode B", page.is_visible("#salary"))
        page.fill("#salary", "40,000,000")
        page.dispatch_event("#salary", "input")
        page.wait_for_timeout(150)
        check("mode B labels the big number as 부업 income",
              "부업" in page.text_content("#kpi-scope"), page.text_content("#kpi-scope"))
        check("mode B keeps the gross line intact",
              page.text_content("#kpi-gross-month").strip() != "", page.text_content("#kpi-gross-month"))
        s4 = money(page.text_content("#kpi-may"))
        check("mode B May bill 6,063,750", s4 == 6063750, s4)
        rows_txt = page.inner_text("#steps")
        check("mode B shows the combined tax 8,760,000", "8,760,000" in rows_txt)
        check("mode B shows the side-job increment 6,592,500", "6,592,500" in rows_txt)
        check("mode B has no duplicate total row", rows_txt.count("5월 정산") == 1)
        check("mode B still shows a monthly net", money(page.text_content("#kpi-net-month")) == 2901000)
        # 건보: 보수외소득 36,000,000 − 20,000,000 = 16,000,000 /12 = 1,333,333 × 7.19% = 95,866.6
        #      → 95,860 + LTC 12,597 → 12,590 = 108,450
        h4 = money(page.text_content("#kpi-health"))
        check("mode B health ₩108,450", h4 == 108450, h4)

        # ── 9. low income → refund ──────────────────────────────
        page.click("#reset")
        page.wait_for_timeout(100)
        page.fill("#income", "100000")
        page.dispatch_event("#income", "input")
        page.wait_for_timeout(150)
        refund = money(page.text_content("#kpi-may"))
        check("below the basic deduction → refund", refund is not None and refund < 0, refund)
        check("refund verdict mentions 환급", "돌려받" in page.text_content("#verdict-main"),
              page.text_content("#verdict-main"))

        # ── 10. saved scenarios survive a reload ───────────────
        page.click("#reset")
        page.wait_for_timeout(100)
        page.click("#save")
        page.wait_for_timeout(100)
        saved = page.eval_on_selector_all("#saved-list .row", "els => els.length")
        check("scenario saved", saved == 1, saved)
        page.reload(wait_until="load")
        page.wait_for_timeout(400)
        saved2 = page.eval_on_selector_all("#saved-list .row", "els => els.length")
        check("scenario persists after reload", saved2 == 1, saved2)
        page.click("#saved-list button[data-load='0']")
        page.wait_for_timeout(150)
        check("loading a scenario restores the income",
              page.input_value("#income") in ("36,000,000", "3,000,000"), page.input_value("#income"))

        # ── 11. CSV ────────────────────────────────────────────
        page.click("#reset")
        page.wait_for_timeout(100)
        with page.expect_download() as dl:
            page.click("#csv")
        download = dl.value
        path = download.path()
        text = open(path, encoding="utf-8-sig").read()
        check("CSV has a header row", text.splitlines()[0].startswith("항목,금액"), text.splitlines()[:1])
        check("CSV has the settlement row", "5월 정산" in text, text[:120])
        download.save_as(os.path.join(ROOT, "..", "browser", "netto-export.csv"))

        # ── 11b. print opens the collapsed sections ─────────────
        page.evaluate("() => { window.print = () => { window.__printed = true; }; }")
        page.click("#print")
        page.wait_for_timeout(200)
        opened = page.evaluate("() => [...document.querySelectorAll('details')].every(d => d.open)")
        check("print opens every details block", opened)
        check("print handler runs", page.evaluate("() => window.__printed === true"))
        check("print note has a date", page.text_content("#print-date").strip() != "", page.text_content("#print-date"))

        # ── 12. labels for every control ───────────────────────
        unlabelled = page.evaluate("""() => [...document.querySelectorAll('input, select, textarea')]
              .filter(el => {
                if (el.type === 'hidden') return false;
                if (el.getAttribute('aria-label')) return false;
                if (el.closest('label')) return false;
                return !document.querySelector(`label[for="${el.id}"]`);
              }).map(el => el.id || el.name)""")
        check("every input has a label", unlabelled == [], unlabelled)

        # ── 13. answers the page exists to give are rendered ────
        body = page.inner_text("body")
        for needle in ["3.3%만 떼면 세금을 다 낸 건가요", "2026년 귀속 종합소득세 세율", "세금 일정", "계산 과정"]:
            check(f"page contains “{needle}”", needle in body)
        check("links to the hub", page.query_selector_all('a[href*="/kKk/hub/"]').__len__() >= 2)
        check("links to the store", page.query_selector_all('a[href*="/kKk/store/"]').__len__() >= 2)

        # desktop screenshot
        page.click("#reset")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(shots, "netto-desktop.png"), full_page=True)
        page.screenshot(path=os.path.join(shots, "netto-top.png"))

        # ── 14. mobile ────────────────────────────────────────
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True,
                                   has_touch=True, device_scale_factor=2)
        mp = mctx.new_page()
        merr = []
        mp.on("pageerror", lambda e: merr.append(str(e)))
        mp.goto(base, wait_until="load")
        mp.wait_for_timeout(500)
        overflow = mp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        check("mobile: no horizontal overflow", overflow <= 1, overflow)
        check("mobile: summary bar visible", mp.is_visible(".mbar"))
        check("mobile: summary bar shows the net pay", "2,901,000" in mp.text_content("#mbar-net"))
        mp.screenshot(path=os.path.join(shots, "netto-mobile.png"), full_page=True)
        check("mobile: no page errors", not merr, merr)

        browser.close()

    httpd.shutdown()

    print(f"\n{len(PASS)} passed")
    if FAIL:
        print(f"{len(FAIL)} failed:")
        for f in FAIL:
            print("  ✗", f)
        return 1
    print("all Netto checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
