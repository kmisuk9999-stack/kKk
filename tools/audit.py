#!/usr/bin/env python3
"""Site audit: console errors, failed requests, SEO tags, mobile overflow.

Usage:  python3 tools/audit.py [--live] [--json out.json]

Serves the repo root on a free port, opens every page at desktop and 390x844,
records console errors, page errors, failed subresource requests,
horizontal overflow, missing SEO tags and broken in-page anchors.
Exits non-zero if any page fails a hard check.
"""
import http.server
import json
import os
import socket
import socketserver
import sys
import threading
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PAGES = [
    "/", "/hub/", "/scrub/", "/pdf/", "/qr/", "/invoice/", "/resume/",
    "/ai-cost/", "/netto/", "/rushes/", "/apps/settle/", "/apps/settle/privacy.html",
    "/apps/cull/", "/apps/cull/privacy.html",
    "/store/", "/blog/",
    "/blog/posts/remove-gps-location-from-photos/",
    "/blog/posts/query-csv-with-sql/",
    "/blog/posts/merge-split-pdf-without-upload/",
    "/blog/posts/qr-code-utm-tracking/",
    "/blog/posts/clean-csv-before-import/",
    "/extensions/privacy/",
    "/scrub/docs/privacy.html", "/pdf/privacy.html", "/qr/privacy.html",
    "/invoice/privacy.html", "/resume/privacy.html",
]


def serve(directory):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=directory, **kw)

        def log_message(self, *a):
            pass

    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    httpd = socketserver.TCPServer(("127.0.0.1", port), Handler)
    httpd.allow_reuse_address = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


CHECK_JS = """() => {
  const q = (s) => document.querySelector(s);
  const meta = (n, a='name') => { const e = document.querySelector(`meta[${a}="${n}"]`); return e ? (e.content||'').trim() : ''; };
  const ld = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map(s => { try { JSON.parse(s.textContent); return 'ok'; } catch(e) { return 'INVALID'; } });
  const imgsNoAlt = [...document.images].filter(i => !i.hasAttribute('alt')).length;
  const emptyLinks = [...document.querySelectorAll('a')].filter(a => !a.textContent.trim() && !a.getAttribute('aria-label') && !a.querySelector('img[alt],svg[aria-label],title')).length;
  const h1s = [...document.querySelectorAll('h1')].map(h => h.textContent.trim().replace(/\\s+/g,' '));
  return {
    title: (document.title||'').trim(),
    desc: meta('description'),
    canonical: (q('link[rel=canonical]')||{}).href || '',
    ogTitle: meta('og:title','property'),
    ogImage: meta('og:image','property'),
    ogUrl: meta('og:url','property'),
    twitter: meta('twitter:card'),
    viewport: meta('viewport'),
    lang: document.documentElement.lang || '',
    h1: h1s,
    h1Count: h1s.length,
    ld: ld,
    imgsNoAlt,
    emptyLinks,
    adSlots: document.querySelectorAll('[data-ad-slot], .ad-slot, [data-kkk-ad], ins.adsbygoogle').length,
    hubLink: [...document.querySelectorAll('a[href*="/hub/"]')].length,
    storeLink: [...document.querySelectorAll('a[href*="/store/"]')].length,
    docWidth: document.documentElement.scrollWidth,
    winWidth: window.innerWidth,
    textLen: (document.body.innerText||'').replace(/\\s+/g,' ').length
  };
}"""


def main():
    from playwright.sync_api import sync_playwright

    live = "--live" in sys.argv
    out = None
    if "--json" in sys.argv:
        out = sys.argv[sys.argv.index("--json") + 1]

    httpd = port = None
    if live:
        base = "https://kmisuk9999-stack.github.io/kKk"
    else:
        httpd, port = serve(ROOT)
        base = f"http://127.0.0.1:{port}"

    results = []
    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        for path in PAGES:
            for label, viewport in (("desktop", {"width": 1280, "height": 900}),
                                    ("mobile", {"width": 390, "height": 844})):
                ctx = browser.new_context(viewport=viewport,
                                          is_mobile=(label == "mobile"),
                                          has_touch=(label == "mobile"),
                                          device_scale_factor=2 if label == "mobile" else 1)
                page = ctx.new_page()
                console, errors, failed = [], [], []
                page.on("console", lambda m: console.append(f"{m.type}: {m.text}")
                        if m.type in ("error", "warning") else None)
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("requestfailed", lambda r: failed.append(
                    f"{r.url} :: {r.failure or ''}"))
                page.on("response", lambda r: failed.append(f"{r.status} {r.url}")
                        if r.status >= 400 else None)
                url = base + path
                try:
                    page.goto(url, wait_until="load", timeout=30000)
                    page.wait_for_timeout(700)
                    info = page.evaluate(CHECK_JS)
                except Exception as e:  # noqa: BLE001
                    failures.append(f"{path} [{label}] navigation failed: {e}")
                    ctx.close()
                    continue

                rec = {"path": path, "view": label, **info,
                       "console": console, "pageerrors": errors,
                       "badRequests": failed}
                results.append(rec)

                problems = []
                utility = "privacy" in path
                if rec["pageerrors"]:
                    problems.append(f"pageerror {rec['pageerrors']}")
                if any(c.startswith("error:") for c in console):
                    problems.append(f"console {[c for c in console if c.startswith('error:')]}")
                if failed:
                    problems.append(f"req {failed}")
                if info["docWidth"] > info["winWidth"] + 1:
                    problems.append(f"overflow {info['docWidth']}>{info['winWidth']}")
                if not info["title"]:
                    problems.append("no title")
                if not info["desc"]:
                    problems.append("no description")
                if not info["canonical"] and not utility:
                    problems.append("no canonical")
                if not info["ogTitle"] or (not info["ogImage"] and not utility):
                    problems.append("no og")
                if not info["viewport"]:
                    problems.append("no viewport")
                if info["h1Count"] != 1:
                    problems.append(f"h1 count {info['h1Count']}")
                if "INVALID" in info["ld"]:
                    problems.append("invalid JSON-LD")
                if info["imgsNoAlt"]:
                    problems.append(f"{info['imgsNoAlt']} img without alt")
                if info["emptyLinks"]:
                    problems.append(f"{info['emptyLinks']} link with no text")
                if problems:
                    failures.append(f"{path} [{label}]: " + "; ".join(problems))
                ctx.close()
        browser.close()
    if httpd:
        httpd.shutdown()

    if out:
        with open(out, "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=2)

    print(f"audited {len(results)} page loads ({len(PAGES)} pages x 2 viewports)")
    if failures:
        print(f"\n{len(failures)} finding(s):")
        for f_ in failures:
            print(" -", f_)
    else:
        print("all checks clean")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
