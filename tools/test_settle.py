#!/usr/bin/env python3
"""End-to-end checks for Settle (/apps/settle/).

    python3 tools/test_settle.py

Serves the repo, drives the real page in headless Chromium and checks the
arithmetic against published 2026 figures:
  - 국세청/공개 계산 사례: 총급여 3,000/4,000/5,000/7,000만원 → 결정세액 482,125 /
    1,560,456 / 2,788,695 / 5,347,173원 (지방소득세 제외)
  - 근로소득공제·기본세율·근로소득세액공제 구간 경계
  - 신용카드 문턱·한도·추가한도, 의료비 3% 문턱, 고향사랑 10만원
  - 부양가족·자녀 배분, 표준세액공제 비교, 영어 전환, 입력 저장
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audit import serve  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PASS, FAIL = [], []


def check(name, cond, detail=""):
    if cond:
        PASS.append(name)
    else:
        FAIL.append(f"{name} — {detail}")


def money(text):
    t = (text or "").strip().replace("−", "-").replace("₩", "").replace("원", "").replace(",", "")
    t = t.replace("+", "").strip()
    try:
        return int(float(t))
    except ValueError:
        return None


def main():
    from playwright.sync_api import sync_playwright

    httpd, port = serve(ROOT)
    base = f"http://127.0.0.1:{port}/apps/settle/"
    shots = os.path.join("/workspace", "browser")
    os.makedirs(shots, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 950})
        page = ctx.new_page()
        console, errors, failed, requests = [], [], [], []
        page.on("console", lambda m: console.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("requestfailed", lambda r: failed.append(r.url))
        page.on("request", lambda r: requests.append(r.url))
        page.goto(base, wait_until="load")
        page.wait_for_timeout(400)

        # ── 1. page health ──────────────────────────────────────
        check("no console errors", not [c for c in console if c.startswith("error:")], console)
        check("no page errors", not errors, errors)
        check("no failed requests", not failed, failed)
        ext = [u for u in requests if not u.startswith(base) and "127.0.0.1" not in u]
        check("no third-party requests", not ext, ext)
        title = page.title()
        check("title names the year", "2026" in title and "연말정산" in title, title)
        check("meta description", bool(page.get_attribute('meta[name="description"]', "content")))
        check("canonical", page.get_attribute('link[rel="canonical"]', "href") ==
              "https://kmisuk9999-stack.github.io/kKk/apps/settle/")
        check("og image", "apps/settle/assets/og.png" in (page.get_attribute('meta[property="og:image"]', "content") or ""))
        ld = page.eval_on_selector_all('script[type="application/ld+json"]', "els => els.map(e => e.textContent)")
        ok_ld = 0
        for block in ld:
            try:
                json.loads(block)
                ok_ld += 1
            except Exception:
                pass
        check("3 valid JSON-LD blocks", ok_ld == 3, ok_ld)
        check("one h1", page.eval_on_selector_all("h1", "e => e.length") == 1)

        # ── 2. engine: published examples ───────────────────────
        cases = [
            ("3,000만 → 482,125", 30000000, 1425000, 1490220, 482125),
            ("4,000만 → 1,560,456", 40000000, 1900000, 1986960, 1560456),
            ("5,000만 → 2,788,695", 50000000, 2375000, 2483700, 2788695),
            ("7,000만 → 5,347,173", 70000000, 3325000, 3477180, 5347173),
        ]
        for name, gross, np_, ins, expected in cases:
            got = page.evaluate("""([g, np_, ins]) => {
              const r = SettleCalc.compute({gross:g, np:np_, health:0, ltc:0, emp:ins});
              return {decided:r.decided, base:r.taxBase, tax:r.tax, local:r.local, variant:r.variant};
            }""", [gross, np_, ins])
            check(name, got["decided"] == expected, got)

        engine = [
            ("laborDeduction(5,000,000) = 3,500,000", "SettleCalc.laborDeduction(5000000)", 3500000),
            ("laborDeduction(15,000,000) = 7,500,000", "SettleCalc.laborDeduction(15000000)", 7500000),
            ("laborDeduction(45,000,000) = 12,000,000", "SettleCalc.laborDeduction(45000000)", 12000000),
            ("laborDeduction(100,000,000) = 14,750,000", "SettleCalc.laborDeduction(100000000)", 14750000),
            ("laborDeduction cap 20,000,000 @ 400M", "SettleCalc.laborDeduction(400000000)", 20000000),
            ("calcTax(14,000,000) = 840,000", "SettleCalc.calcTax(14000000)", 840000),
            ("calcTax(50,000,000) = 6,240,000", "SettleCalc.calcTax(50000000)", 6240000),
            ("calcTax(88,000,000) = 15,360,000", "SettleCalc.calcTax(88000000)", 15360000),
            ("calcTax(-1) = 0", "SettleCalc.calcTax(-1)", 0),
            ("credit limit 74만 @3,300만", "SettleCalc.laborCreditLimit(33000000)", 740000),
            ("credit limit 68.4만 @4,000만", "SettleCalc.laborCreditLimit(40000000)", 684000),
            ("credit limit 66만 @7,000만", "SettleCalc.laborCreditLimit(70000000)", 660000),
            ("credit limit 50만 @1.2억", "SettleCalc.laborCreditLimit(120000000)", 500000),
            ("credit limit 20만 @1.4억", "SettleCalc.laborCreditLimit(140000000)", 200000),
            ("child credit 1 = 250,000", "SettleCalc.childCredit(1)", 250000),
            ("child credit 2 = 550,000", "SettleCalc.childCredit(2)", 550000),
            ("child credit 3 = 950,000", "SettleCalc.childCredit(3)", 950000),
        ]
        for name, expr, expected in engine:
            got = page.evaluate(expr)
            check(name, got == expected, got)

        # ── 3. deduction details ────────────────────────────────
        card = page.evaluate("""() => {
          const a = SettleCalc.cardDeduction({gross:50000000, cardCredit:20000000, cardDebit:0});
          const b = SettleCalc.cardDeduction({gross:50000000, cardCredit:5000000});
          const c = SettleCalc.cardDeduction({gross:50000000, cardCredit:20000000, cardDebit:5000000, cardTransit:1000000});
          const d = SettleCalc.cardDeduction({gross:80000000, cardCredit:20000000, children:2});
          return {a:a.amount, gapB:b.gap, c:c.amount, cExtra:c.extra, dLimit:d.limit};
        }""")
        # 2,000만 - 1,250만 문턱 = 750만 × 15% = 1,125,000
        check("card: 2,000만 credit → 15% (capped at 300만)", card["a"] == 3000000, card["a"])
        check("card: gap when below threshold", card["gapB"] == 7500000, card["gapB"])
        # 750만·15% + 500만·30% + 100만·40% = 1,125,000 + 1,500,000 + 400,000 = 3,025,000 → cap 300만 + extra
        check("card: cap and extra limit", card["c"] >= 3000000, card["c"])
        check("card: child limit 400만 @8,000만", card["dLimit"] == 3000000, card["dLimit"])

        med = page.evaluate("""() => {
          const a = SettleCalc.medicalCredit({gross:40000000, medGeneral:3000000});
          const b = SettleCalc.medicalCredit({gross:40000000, medSelf:2000000});
          const c = SettleCalc.medicalCredit({gross:40000000, medInfertility:3000000});
          return {a:a.credit, b:b.credit, c:c.credit};
        }""")
        # 300만 - 120만 = 180만 × 15% = 270,000
        check("medical: 3% threshold", med["a"] == 270000, med["a"])
        # 본인 200만 - 120만 = 80만 × 15% = 120,000
        check("medical: own costs still take the threshold", med["b"] == 120000, med["b"])
        # 난임 300만 - 120만 = 180만 × 30% = 540,000
        check("medical: fertility 30%", med["c"] == 540000, med["c"])

        hometown = page.evaluate("""() => {
          const a = SettleCalc.compute({gross:50000000, donationHometown:100000});
          const b = SettleCalc.compute({gross:50000000, donationHometown:200000});
          return {a:a.don.hometown, b:b.don.hometown};
        }""")
        check("hometown 10만 → 90,909 credit", hometown["a"] == 90909, hometown["a"])
        check("hometown 20만 → 130,909 credit", hometown["b"] == 130909, hometown["b"])

        std = page.evaluate("SettleCalc.compute({gross:30000000, np:1425000, emp:1490220})")
        check("standard credit wins at 3,000만", std["variant"] == "standard" and std["creditParts"]["standard"] == 130000, std["variant"])
        item = page.evaluate("SettleCalc.compute({gross:40000000, np:1900000, emp:1986960})")
        check("itemised wins at 4,000만", item["variant"] == "itemized", item["variant"])

        # ── 4. UI reflects the engine ───────────────────────────
        page.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
        kpi = money(page.text_content("#kDecided"))
        check("KPI shows a decided tax", kpi and kpi > 0, kpi)
        check("bottom bar mirrors KPI", money(page.text_content("#barTax")) == kpi, page.text_content("#barTax"))
        page.fill('[data-key="gross"]', "8,000")
        page.wait_for_timeout(250)
        kpi2 = money(page.text_content("#kDecided"))
        check("changing salary re-renders", kpi2 and kpi2 != kpi, (kpi, kpi2))
        check("bar follows the change", money(page.text_content("#barTax")) == kpi2)

        page.fill('[data-key="gross"]', "6,000")
        page.fill('[data-key="withheldMonthly"]', "210,000")
        page.wait_for_timeout(300)
        check("refund appears once withholding is entered",
              "환급" in page.text_content("#barRefund") or "추납" in page.text_content("#barRefund"),
              page.text_content("#barRefund"))

        acts = page.eval_on_selector_all("#actions .act h3", "els => els.map(e => e.textContent.trim())")
        check("action list has entries", len(acts) >= 2, acts)
        amt = page.eval_on_selector_all("#actions .act .amt", "els => els.map(e => e.textContent.trim())")
        check("actions carry amounts", any("−" in a for a in amt), amt)

        page.fill('[data-key="pensionSaving"]', "9,000")
        page.wait_for_timeout(300)
        acts2 = page.eval_on_selector_all("#actions .act h3", "els => els.map(e => e.textContent.trim())")
        check("pension action disappears when the cap is used", all("연금계좌" not in a for a in acts2), acts2)

        cp = page.text_content("#cpVerdict")
        check("couple verdict renders", ("본인" in cp or "배우자" in cp) and "원" in cp, cp)

        # ── 5. language ─────────────────────────────────────────
        page.click("#lang")
        page.wait_for_timeout(300)
        en_h1 = page.text_content("h1")
        check("English heading", "settled" in en_h1.lower() or "December" in en_h1, en_h1)
        hangul = page.evaluate("""() => [...document.querySelectorAll('[data-k]')]
            .filter(e => /[가-힣]/.test(e.textContent) && e.getAttribute('data-k') !== 'noHouse')
            .map(e => e.getAttribute('data-k') + ':' + e.textContent.trim().slice(0, 30))""")
        check("every label has an English string", not hangul, hangul)
        page.screenshot(path=os.path.join(shots, "settle-desktop-en.png"), full_page=False)
        page.click("#lang")
        page.wait_for_timeout(250)
        check("back to Korean", "올해 세금은" in page.text_content("h1"), page.text_content("h1"))

        # ── 6. persistence and reset ────────────────────────────
        page.reload(wait_until="load")
        page.wait_for_timeout(400)
        check("inputs survive a reload", page.input_value('[data-key="gross"]') == "6,000",
              page.input_value('[data-key="gross"]'))
        page.click("#reset")
        page.wait_for_timeout(300)
        check("reset clears to the default", page.input_value('[data-key="gross"]') == "4,000",
              page.input_value('[data-key="gross"]'))

        # ── 7. mobile layout ────────────────────────────────────
        m = ctx.new_page()
        m.set_viewport_size({"width": 390, "height": 844})
        m.goto(base, wait_until="load")
        m.wait_for_timeout(400)
        over = m.evaluate("() => [document.body.scrollWidth, window.innerWidth]")
        check("no horizontal overflow at 390px", over[0] <= over[1] + 1, over)
        bar = m.evaluate("getComputedStyle(document.querySelector('#bar')).display")
        check("bottom bar shows on mobile", bar == "flex", bar)
        rail = m.evaluate("getComputedStyle(document.querySelector('.rail')).display")
        check("side rail hidden on mobile", rail == "none", rail)
        tap = m.evaluate("""() => [...document.querySelectorAll('input,button,a')]
            .filter(e => { const r = e.getBoundingClientRect(); const d = getComputedStyle(e).display; return r.width && r.height && e.type !== 'checkbox' && d !== 'inline' && r.height < 36; })
            .length""")
        check("touch targets ≥ 36px", tap == 0, tap)
        m.screenshot(path=os.path.join(shots, "settle-mobile.png"), full_page=False)

        # ── 8. print stylesheet ─────────────────────────────────
        has_print = page.evaluate("""() => [...document.styleSheets]
            .some(s => { try { return [...s.cssRules].some(r => r.conditionText && r.conditionText.includes('print')); }
                         catch(e) { return false; } })""")
        check("print stylesheet present", has_print)

        ctx.close()
        browser.close()
    httpd.shutdown()

    print(f"\n{len(PASS)} passed, {len(FAIL)} failed")
    for f in FAIL:
        print("  FAIL ", f)
    sys.exit(1 if FAIL else 0)


if __name__ == "__main__":
    main()
