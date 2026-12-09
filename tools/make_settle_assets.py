#!/usr/bin/env python3
"""Render Settle's icon, OG card and store screenshots.

    python3 tools/make_settle_assets.py

Outputs into apps/settle/assets/ (icon-192/512/1024, maskable, og.png)
and ../work/app-store/settle/screenshots/ (1290×2796 iPhone 6.7").
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audit import serve  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "apps", "settle", "assets")
STORE = os.path.join("/workspace", "work", "app-store", "settle", "screenshots")

ICON_WRAP = """<!DOCTYPE html><html><head><style>
  html,body {{ margin:0; background:transparent; }}
  svg {{ display:block; width:{w}px; height:{w}px; }}
</style></head><body>{svg}</body></html>"""

OG_HTML = """<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><style>
  * {{ box-sizing: border-box; }}
  html,body {{ margin:0; width:1200px; height:630px; }}
  body {{
    background:#f5f2e9 url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="a" cx="14%" cy="-10%" r="70%"><stop offset="0" stop-color="%231e5b3f" stop-opacity=".10"/><stop offset="1" stop-color="%231e5b3f" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="url(%23a)"/></svg>');
    font-family:-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif; color:#1a231d;
    display:grid; grid-template-columns: 700px 1fr; gap:44px; padding:60px 60px; align-items:center;
  }}
  .k {{ font-family:ui-monospace,Menlo,monospace; font-size:13px; letter-spacing:.2em; text-transform:uppercase; color:#1e5b3f; margin:0 0 18px; }}
  h1 {{ font-family:"Iowan Old Style",Palatino,"Nanum Myeongjo",serif; font-weight:400; font-size:60px; line-height:1.07; letter-spacing:-.025em; margin:0 0 20px; }}
  h1 em {{ font-style:normal; border-bottom:4px solid rgba(168,132,47,.5); }}
  p {{ font-size:21px; line-height:1.55; color:#46524b; margin:0; max-width:620px; }}
  .card {{ background:#fffdf6; border:1px solid #e0d9c7; border-radius:22px; padding:30px 32px; align-self:center; }}
  .lab {{ font-family:ui-monospace,Menlo,monospace; font-size:11px; letter-spacing:.16em; text-transform:uppercase; color:#7c867e; margin:0 0 8px; }}
  .big {{ font-family:"Iowan Old Style",Palatino,serif; font-size:58px; line-height:1; letter-spacing:-.02em; }}
  .big small {{ font-family:-apple-system,sans-serif; font-size:20px; color:#7c867e; margin-left:4px; }}
  .row {{ display:flex; justify-content:space-between; font-size:16px; color:#46524b; padding:7px 0; border-bottom:1px dashed #e0d9c7; }}
  .row b {{ color:#1a231d; }}
  .ref {{ margin-top:16px; }}
  .ref .big {{ font-size:40px; color:#1e5b3f; }}
  .stamp {{ display:inline-block; font-family:ui-monospace,monospace; font-size:11px; letter-spacing:.14em; color:#a8382a; border:1px solid #a8382a; border-radius:4px; padding:3px 7px; transform:rotate(-2deg); margin-top:18px; opacity:.85; }}
</style></head><body>
  <div>
    <p class="k">2026년 귀속 · 12월 31일 마감</p>
    <h1>올해 세금은,<br><em>12월 31일에</em><br>정해집니다.</h1>
    <p>로그인도, 서버 전송도 없이 브라우저에서만. 남은 기간에 무엇을 하면 세금이 얼마나 줄어드는지 금액으로 보여줍니다.</p>
    <span class="stamp">SETTLE · 정산</span>
  </div>
  <div class="card">
    <p class="lab">올해 낼 소득세</p>
    <div class="big">1,560,456<small>원</small></div>
    <div class="ref">
      <div class="row"><span>지방소득세 포함</span><b>1,716,501원</b></div>
      <div class="row"><span>실효세율</span><b>3.9%</b></div>
      <div class="row"><span>월평균</span><b>130,038원</b></div>
    </div>
    <div class="ref">
      <p class="lab" style="margin-top:14px">12월 31일 전 절세 여지</p>
      <div class="big">−1,485,000<small>원</small></div>
    </div>
  </div>
</body></html>"""


OG_HTML = OG_HTML.replace("{{", "{").replace("}}", "}")


def main():
    from playwright.sync_api import sync_playwright

    os.makedirs(ASSETS, exist_ok=True)
    os.makedirs(STORE, exist_ok=True)
    svg = open(os.path.join(ASSETS, "icon.svg"), encoding="utf-8").read()
    httpd, port = serve(ROOT)
    base = f"http://127.0.0.1:{port}/apps/settle/"

    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])

        # ── icons ────────────────────────────────────────────
        for size in (1024, 512, 192):
            page = b.new_page(viewport={"width": size, "height": size})
            page.set_content(ICON_WRAP.format(w=size, svg=svg))
            page.screenshot(path=os.path.join(ASSETS, f"icon-{size}.png"), omit_background=True)
            page.close()

        # maskable: 80% inside the safe circle
        page = b.new_page(viewport={"width": 512, "height": 512})
        page.set_content(
            "<!DOCTYPE html><html><head><style>html,body{margin:0;background:#153f2c;}"
            "body{display:grid;place-items:center;width:512px;height:512px}"
            "svg{width:410px;height:410px;display:block}</style></head><body>"
            + svg + "</body></html>"
        )
        page.screenshot(path=os.path.join(ASSETS, "icon-maskable-512.png"))
        page.close()

        # ── OG card ──────────────────────────────────────────
        page = b.new_page(viewport={"width": 1200, "height": 630})
        page.set_content(OG_HTML)
        page.wait_for_timeout(180)
        page.screenshot(path=os.path.join(ASSETS, "og.png"))
        page.close()

        # ── store screenshots (iPhone 6.7", 1290×2796) ────────
        ctx = b.new_context(viewport={"width": 430, "height": 932}, device_scale_factor=3,
                            is_mobile=True, has_touch=True, locale="ko-KR")
        page = ctx.new_page()
        page.goto(base, wait_until="load")
        page.wait_for_timeout(400)
        page.evaluate("""async () => {
          const set = (k, v) => {
            const el = document.querySelector('[data-key="'+k+'"]');
            if (!el) return;
            if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
            el.dispatchEvent(new Event('input', {bubbles: true}));
            el.dispatchEvent(new Event('change', {bubbles: true}));
          };
          set('gross', '6,000');
          set('cardCredit', '1,800');
          set('cardDebit', '900');
          set('cardTransit', '72');
          set('pensionSaving', '300');
          set('insurance', '72');
          set('medSelf', '86');
          set('withheldMonthly', '210,000');
          set('children', '1');
          set('childrenEligible', '1');
          document.querySelectorAll('details.group').forEach(d => d.open = false);
          document.querySelector('details.group').open = true;
          window.scrollTo(0, 0);
        }""")
        page.wait_for_timeout(500)
        page.screenshot(path=os.path.join(STORE, "01-hero.png"))

        page.evaluate("document.querySelector('#result').scrollIntoView({block:'start'})")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(STORE, "02-result.png"))

        page.evaluate("document.querySelector('#actionsCard').scrollIntoView({block:'start'})")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(STORE, "03-actions.png"))

        page.evaluate("document.querySelector('.couple').scrollIntoView({block:'start'})")
        page.wait_for_timeout(350)
        page.screenshot(path=os.path.join(STORE, "04-household.png"))

        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(STORE, "05-basis.png"))

        # ── English view, desktop, for the write-up ───────────
        page2 = b.new_page(viewport={"width": 1280, "height": 900})
        page2.goto(base, wait_until="load")
        page2.click("#lang")
        page2.wait_for_timeout(300)
        page2.screenshot(path=os.path.join(STORE, "desktop-en.png"), full_page=True)
        page2.close()

        ctx.close()
        b.close()
    print("assets done")


if __name__ == "__main__":
    main()
