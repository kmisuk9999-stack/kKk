#!/usr/bin/env python3
"""One-off: bring the existing pages up to the same standard as /netto/.

Adds, per page:
  * the shared stylesheet + ad loader
  * a visible ad slot (house card until an AdSense id exists)
  * the "more from the studio" band linking /hub/ and /store/
  * missing SEO head tags (canonical, og:url/image, twitter) and JSON-LD
Idempotent: a page that already has the band is skipped.
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SITE = "https://kmisuk9999-stack.github.io/kKk"

BAND = """<!-- studio band: cross-links to the hub and the paid store -->
<section class="kkk-band" aria-labelledby="kkk-band-title">
  <div class="kkk-band__inner">
    <div>
      <p class="kkk-band__label">More from the studio</p>
      <h2 class="kkk-band__title" id="kkk-band-title">Nine tools, one static site</h2>
      <p class="kkk-band__pitch">Every app here runs in the tab, costs nothing, and keeps your files where they already are.</p>
    </div>
    <div>
      <ul>
        <li><a href="{site}/hub/">All nine tools</a> <span>a line on each, and what it is for</span></li>
        <li><a href="{site}/store/">Halftone Studio</a> <span>paid PDFs and sheets for one-person teams</span></li>
        <li><a href="{site}/blog/">Offprint</a> <span>free guides to the same work</span></li>
      </ul>
      <p class="kkk-band__paid">{pairs}</p>
    </div>
  </div>
</section>
"""

AD = """<aside class="kkk-ad" data-kkk-ad="{slot}" aria-label="From the studio">
  <div class="kkk-ad__box">
    <span class="kkk-ad__label">From the studio</span>
    <a class="kkk-ad__house" href="{href}">
      <strong>{title}</strong>
      <em>{sub}</em>
    </a>
  </div>
</aside>
"""

PAGES = {
    "index.html": {
        "url": f"{SITE}/",
        "pairs": 'Pairs with the paid playbook: <a href="' + SITE + '/store/#p1">The Local Analyst — 49 pages of SQL and CSV, $9</a>',
        "ad": dict(slot="inline", href=f"{SITE}/store/#p1",
                   title="The Local Analyst — the SQL &amp; CSV playbook",
                   sub="49 pages, 37 queries you will actually reuse. $9 on the store page."),
        "css": "./shared/kkk.css",
        "js": "./shared/kkk.js",
        "og_image": f"{SITE}/assets/og.png",
        "ld": {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": "Sieve",
            "alternateName": "Sieve — SQL for the files on your desk",
            "url": f"{SITE}/",
            "applicationCategory": "BusinessApplication",
            "operatingSystem": "Any browser",
            "browserRequirements": "Requires JavaScript",
            "isAccessibleForFree": True,
            "description": "Query CSV, TSV, JSON and NDJSON files with real SQL in the browser. Joins, aggregates, charts, profiling and clean exports, with no upload and no account.",
            "featureList": ["SQL over local files", "Joins and aggregates", "Charts", "Column profiling", "CSV/JSON/SQL export", "Offline after first load"],
            "offers": [
                {"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "USD"},
                {"@type": "Offer", "name": "Pro", "price": "6", "priceCurrency": "USD", "description": "500k rows, unlimited saved queries, batch export, workspace backup"}
            ],
            "publisher": {"@type": "Organization", "name": "Halftone Studio", "url": f"{SITE}/hub/"},
        },
    },
    "scrub/index.html": {
        "url": f"{SITE}/scrub/",
        "pairs": 'If this is work for a feed or a listing: <a href="' + SITE + '/store/#p3">The Link in Bio Ledger</a> tracks what it earns — $7',
        "ad": dict(slot="inline", href=f"{SITE}/store/#p3",
                   title="The Link in Bio Ledger — creator revenue tracker",
                   sub="Months, platforms, payouts and tax set-aside in one sheet. $7."),
    },
    "pdf/index.html": {
        "url": f"{SITE}/pdf/",
        "pairs": 'Paperwork that keeps growing? <a href="' + SITE + '/store/#p1">The Local Analyst</a> covers the CSV side of the same job — $9',
        "ad": dict(slot="inline", href=f"{SITE}/store/",
                   title="Halftone Studio — three working documents",
                   sub="SQL &amp; CSV playbook, short-form system, creator ledger. From $7."),
    },
    "qr/index.html": {
        "url": f"{SITE}/qr/",
        "pairs": 'Measuring what the code brings in? <a href="' + SITE + '/store/#p3">The Link in Bio Ledger</a> keeps the numbers — $7',
        "ad": dict(slot="inline", href=f"{SITE}/store/#p3",
                   title="The Link in Bio Ledger — creator revenue tracker",
                   sub="Track channels, not vibes. XLSX with 9 sheets, $7."),
    },
    "invoice/index.html": {
        "url": f"{SITE}/invoice/",
        "pairs": 'Invoices sent, money not tracked? <a href="' + SITE + '/store/#p3">The Link in Bio Ledger</a> keeps payouts and tax set-aside — $7',
        "ad": dict(slot="inline", href=f"{SITE}/store/#p3",
                   title="The Link in Bio Ledger — creator revenue tracker",
                   sub="Payouts, platform fees and tax set-aside in one workbook. $7."),
    },
    "resume/index.html": {
        "url": f"{SITE}/resume/",
        "pairs": 'For the freelance side of the same week: <a href="' + SITE + '/store/">three working documents, from $7</a>',
        "ad": dict(slot="inline", href=f"{SITE}/store/",
                   title="Halftone Studio — working documents",
                   sub="A SQL playbook, a short-form system, a revenue ledger. From $7."),
    },
    "ai-cost/index.html": {
        "url": f"{SITE}/ai-cost/",
        "pairs": 'Pricing an AI product? <a href="' + SITE + '/store/#p1">The Local Analyst</a> covers the data work behind it — $9',
        "ad": dict(slot="inline", href=f"{SITE}/store/",
                   title="Halftone Studio — three working documents",
                   sub="For the one-person team that ships. From $7."),
        "css": "../shared/kkk.css",
        "js": "../shared/kkk.js",
        "og_image": f"{SITE}/ai-cost/assets/og.png",
        "ld": {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": "TokenCalc",
            "url": f"{SITE}/ai-cost/",
            "applicationCategory": "DeveloperApplication",
            "operatingSystem": "Any browser",
            "isAccessibleForFree": True,
            "inLanguage": "en",
            "description": "Compare LLM API costs across Claude, GPT, Gemini and DeepSeek with prompt caching, then check the gross margin of the AI product being priced.",
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        },
    },
    "store/index.html": {
        "url": f"{SITE}/store/",
        "pairs": 'Paying for these already? <a href="' + SITE + '/hub/">The nine free tools</a> do the work they describe',
        "ad": dict(slot="inline", href=f"{SITE}/hub/",
                   title="Nine free tools, no accounts",
                   sub="Every document here has a free browser tool that pairs with it."),
        "css": "../shared/kkk.css",
        "js": "../shared/kkk.js",
        "og_image": f"{SITE}/store/img/og.png",
    },
    "hub/index.html": {
        "url": f"{SITE}/hub/",
        "pairs": 'Paid, and honest about it: <a href="' + SITE + '/store/">three finished documents from $7</a>',
        "ad": dict(slot="inline", href=f"{SITE}/store/",
                   title="Halftone Studio — working documents for one-person teams",
                   sub="PDFs, sheets and Notion pages. No courses, no subscriptions."),
        "css": "./shared/kkk.css",
        "js": "./shared/kkk.js",
    },
}


def head_block(page, html):
    """Insert missing head tags, then the shared stylesheet."""
    url = page["url"]
    adds = []
    if 'rel="canonical"' not in html:
        adds.append(f'<link rel="canonical" href="{url}" />')
    if 'property="og:url"' not in html:
        adds.append(f'<meta property="og:url" content="{url}" />')
    if 'property="og:image"' not in html and page.get("og_image"):
        adds.append(f'<meta property="og:image" content="{page["og_image"]}" />\n'
                    '<meta property="og:image:width" content="1200" />\n'
                    '<meta property="og:image:height" content="630" />')
    if 'name="twitter:card"' not in html:
        adds.append('<meta name="twitter:card" content="summary_large_image" />')
    if page.get("ld") and "application/ld+json" not in html:
        import json
        adds.append('<script type="application/ld+json">\n'
                    + json.dumps(page["ld"], ensure_ascii=False, indent=2) + "\n</script>")

    css = page.get("css")
    if css and css not in html:
        css_tag = f'<link rel="stylesheet" href="{css}" />'
        # put the shared sheet right after the last local stylesheet link
        m = list(re.finditer(r'<link rel="stylesheet" href="[^"]+"[^>]*>', html))
        if m:
            pos = m[-1].end()
            html = html[:pos] + "\n" + css_tag + html[pos:]
        else:
            html = html.replace("</head>", css_tag + "\n</head>")

    if adds:
        html = html.replace("</head>", "\n".join(adds) + "\n</head>")
    return html


def body_block(page, html, path):
    if "kkk-band" in html:
        return html
    where = html.rfind("<footer")
    assert where > 0, path
    prefix = "../" if not path.startswith("index.html") else ""
    band = BAND.format(site=SITE, pairs=page["pairs"])
    ad = AD.format(**page["ad"])
    js = page.get("js")
    script = f'<script src="{js}" defer></script>\n' if js and js not in html else ""
    block = ad + band + script
    return html[:where] + block + html[where:]


def strip_hidden_ads(html):
    """Remove the old placeholder divs; the new aside replaces them."""
    html = re.sub(r'\s*<div class="ad-slot"[^>]*data-ad="[^"]*"[^>]*></div>', "", html)
    html = re.sub(r'\s*<div class="ad-slot"[^>]*hidden[^>]*><div class="ad-slot__inner"></div></div>', "", html)
    return html


def main():
    for path, page in PAGES.items():
        full = os.path.join(ROOT, path)
        html = open(full, encoding="utf-8").read()
        before = html
        page.setdefault("css", "../shared/kkk.css")
        page.setdefault("js", "../shared/kkk.js")
        html = strip_hidden_ads(html)
        html = head_block(page, html)
        html = body_block(page, html, path)
        if html != before:
            open(full, "w", encoding="utf-8").write(html)
            print("updated", path)
        else:
            print("unchanged", path)


if __name__ == "__main__":
    main()
