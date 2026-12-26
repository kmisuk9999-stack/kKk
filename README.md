# Sieve — SQL for the files on your desk

Sieve is a **local-first data workbench**: drop a CSV, TSV, JSON or NDJSON file and query it
with real SQL in the browser tab. Joins, aggregates, `CASE`, `LIKE`, charts, column profiles
and clean exports — with **no server, no upload, no account, no dependencies and no build step**.

**Live:** <https://kmisuk9999-stack.github.io/kKk/> — try it with the 6,000-row sample, no sign-up.

![The Sieve workbench](assets/app-preview.png)

- **Zero infrastructure cost.** It is a folder of static files. GitHub Pages, Cloudflare Pages
  and Vercel all host it for $0, and there is no database to keep alive.
- **Zero data risk.** Files never leave the tab. Open DevTools → Network, load a 20 MB CSV,
  and watch the request list stay empty.
- **Zero install, works offline.** A service worker caches the app after the first visit.
- **Real SQL, hand-written.** ~1,400 lines of tokenizer/parser/engine — no WASM download, no
  CDN, and error messages that point at the mistake.

---

## Quick start

```bash
# any static file server works
cd vibe-app-01
python3 -m http.server 8000
# → http://localhost:8000
```

Click **Explore 6,000 sample rows** to try it without a file.

The app has two routes:

| Route | What it is |
| --- | --- |
| `#/` | Landing page (marketing, pricing, FAQ) |
| `#/app` | The workbench (tables, SQL editor, results, charts, profile) |

---

### Screenshots

| | |
| --- | --- |
| ![Workbench](docs/screenshots/workbench-dark.png) | ![Chart](docs/screenshots/chart.png) |
| ![Profile](docs/screenshots/profile.png) | ![Light theme](docs/screenshots/workbench-light.png) |
| ![Landing](docs/screenshots/landing-dark.png) | ![Mobile](docs/screenshots/workbench-mobile.png) |

## What it does

**Load** — drag and drop anywhere, pick files, or paste a TSV/CSV from the clipboard. CSV, TSV,
semicolon- and pipe-separated files, JSON arrays, NDJSON/JSONL. Delimiter and header detection,
quoted fields with embedded commas/newlines/quotes, BOM, ragged-row warnings.

**Infer** — numbers (including `$1,290.50`), dates, booleans, and text. Leading-zero IDs like
`007` stay text. `NULL`, empty and `\N` become nulls.

**Query** — a real SQL engine with autocomplete for your tables and columns:

```sql
SELECT c.country,
       COUNT(DISTINCT o.customer_id) AS buyers,
       ROUND(AVG(o.units * o.unit_price), 2) AS avg_order_value
FROM orders o
JOIN customers c ON o.customer_id = c.customer_id
WHERE o.status = 'completed'
GROUP BY c.country
ORDER BY buyers DESC
LIMIT 12;
```

**Explore** — a virtualized grid (only the visible rows exist in the DOM), click-to-sort, arrow-key
navigation, ⌘C to copy a cell. Charts: bar, line, area, scatter, donut, with a column-type-aware
suggestion. Profile: fill rate, distinct count, min/max/mean and the top five values per column.

**Take it away** — CSV, TSV (for Sheets/Excel), JSON, Markdown table, `INSERT` statements, or
SVG/PNG charts. Everything is produced in the tab.

### Keyboard

| Key | Action |
| --- | --- |
| `⌘ / Ctrl + Enter` | Run the query |
| `⌘ / Ctrl + S` | Save the query |
| `⌘ / Ctrl + K` | Focus the editor |
| `Tab` | Accept an autocomplete suggestion |
| `↑ ↓ ← →`, `PgUp/PgDn`, `Home/End` | Move in the result grid |
| `⌘ / Ctrl + C` | Copy the selected cell |

Full SQL reference: [docs/sql-reference.md](docs/sql-reference.md).

---

## Deploy (all $0)

The site is 100% static. No build, no `node_modules`, no environment variables.

### Cloudflare Pages (recommended)

```bash
# once
npm i -g wrangler          # or use the dashboard's "Direct Upload"
wrangler pages deploy . --project-name sieve

# custom domain + automatic TLS + global CDN on the free plan
```

`_headers` already sets security headers and long-lived caching for `/assets/*`.

### GitHub Pages

```bash
git init && git add . && git commit -m "Sieve"
git branch -M main
git remote add origin git@github.com:<you>/sieve.git
git push -u origin main
# Settings → Pages → Deploy from branch: main / root
```

`.nojekyll` is included so file names starting with `_` are served. If you deploy to a subpath
(`user.github.io/sieve/`), keep every asset path relative — they already are (`./assets/...`).

### Vercel

```bash
npx vercel --prod        # "Other" framework preset, no build command, output = .
```

### Before you point a domain at it

1. The licence signing key was rotated on 2026-12-27 (`tools/rotate-keys.py`); the private
   key lives in `tools/dev-keys/`, is git-ignored and never published. Rotate again only
   after re-issuing the demo licence and any buyer licences.
2. Update the `<title>`/OG tags and the footer year if you want.

---

## Payments

The app is freemium, and the gate is entirely client-side:

| | Free | Pro |
| --- | --- | --- |
| Files | 50,000 rows | 500,000 rows |
| Saved queries | 3 | unlimited |
| Chart export | SVG | SVG + 2× PNG |
| Batch CSV export of every table | — | ✓ |
| Workspace backup/restore | — | ✓ |

### Licence format

```
SV1.<base64url(payload)>.<base64url(ECDSA P-256 signature)>
payload = {"v":1,"p":"sieve-pro","sub":"buyer@example.com","iat":1730000000,"exp":1761536000}
```

`src/license.js` imports only the **public** key and verifies with WebCrypto. That means the key
works offline, never phones home, and buying one reveals nothing about the buyer's files.

Try it: the Upgrade dialog has a **Use the demo licence** button, and
`tools/make_license.py` issues real keys with the production signing key (kept in
`tools/dev-keys/`, git-ignored):

```bash
python3 tools/make_license.py --email you@example.com --days 365
```

### Checkout (live since 2026-12-27)

> **Status: Sieve Pro is on sale through Gumroad.** Two products:
> - *Sieve Pro — Monthly*, $6/month — https://kismet43.gumroad.com/l/sieve-pro (product id `eUuVW6uRLu_aOr4rSdVLWw==`)
> - *Sieve Pro — Lifetime*, $49 once — https://kismet43.gumroad.com/l/sieve-pro-lifetime (product id `ObJAOlAQp4evklVOUhcdnA==`)
>
> Both have Gumroad licence keys switched on (Content → License key). The pricing card anchors
> (`#pricing-upgrade`, `#pricing-lifetime`) and the Upgrade dialog in `src/app.js` open the two
> Gumroad checkouts. `verifyGumroadLicence()` in `src/license.js` checks a Gumroad key with
> `api.gumroad.com/v2/licenses/verify` once, when the buyer presses Apply key, and the answer is
> kept in `localStorage`. Offline `SV1.…` keys still verify with the public key and never touch
> the network. The JSON-LD offers list Free, Pro Monthly and Pro Lifetime.

1. A signing endpoint (optional) still works the same way: a Cloudflare Worker that lives behind a
   checkout webhook, holding the private key as a secret and emailing an `SV1.…` key.

```js
// worker.js — signs a licence after Lemon Squeezy confirms payment
import { sign } from './sign.js';           // your P-256 private key lives here, as a secret

export default {
  async fetch(request, env) {
    const body = await request.json();
    if (request.headers.get('x-signature') !== await hmac(body, env.LS_SIGNING_SECRET)) {
      return new Response('bad signature', { status: 401 });
    }
    const email = body.data.attributes.user_email;
    const payload = { v: 1, p: 'sieve-pro', sub: email,
                      iat: Math.floor(Date.now() / 1000),
                      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365 * 5 };
    const token = await sign(payload, env.SIEVE_PRIVATE_KEY);
    await sendEmail(email, token);           // Resend/Postmark free tier
    return new Response('ok');
  },
};
```

2. `wrangler secret put SIEVE_PRIVATE_KEY` — the private key never ships to the browser.
   `tools/rotate-keys.py` generates the pair; it also rewrites the public JWK in `src/license.js`.
3. Gumroad's “Ping” webhook also works if you would rather email `SV1.…` keys than rely on
   Gumroad licence keys.

**Be honest about the gate.** Client-side licence checks can be bypassed by anyone who edits the
JavaScript. That is an acceptable trade for a privacy-first tool: the paid features are
conveniences (bigger files, batch export), not someone's data. If you later want a hard gate,
serve the Pro bundle only after a Cloudflare Worker validates the key — the architecture already
allows it because nothing in the app depends on a server today.

### Pricing notes

$6/month or $49 once is deliberately below the “subscription fatigue” line for a tool used weekly.
The free tier is genuinely useful, which is what makes word-of-mouth work; the paid tier sells to
people whose files are too big for a spreadsheet, not to people who are locked out.

### Getting the first users (and the first $100)

A free tool that people actually use is the only marketing that compounds. In order of effort:

1. **Ship one honest post per channel, once.** “Show HN: SQL for local CSV files, no upload”
   (Hacker News, weekday morning US time), r/dataisbeautiful and r/datasets (read the self-promo
   rules first — a tool post with a real demo usually survives), Lobsters, and the SQLite/DuckDB
   Discords. Lead with the demo, not the price.
2. **Answer the question people already ask.** Search “open big csv without excel”, “query csv
   online privacy”, “join two csv files” — write one short page per question under `/docs` that ends
   with the workbench preloaded with the sample data. Organic search is the only channel that keeps
   paying after the launch spike.
3. **Make sharing trivial.** A “copy query” button and a screenshot-friendly chart export already
   exist; the next step is a data-free share link that opens the app with the query, so a tweet
   carries a working demo without carrying anyone's data.
4. **Price for the second visit.** $6/month is an easy yes for someone using it weekly; lifetime
   $49 converts the people who hate subscriptions. Both are one Lemon Squeezy product.

Realistic maths: 5,000 launch visitors → ~600 who load a file → ~40 who hit the row limit → 2–4
licences. The free tier has to be good enough that the other 560 tell someone.

---

## How it is built

```
index.html                 landing + workbench markup (one page, hash routing)
assets/styles.css          design tokens, dark/light themes, responsive layout
src/main.js                theme, routing, lazy workbench, service worker
src/app.js                 workbench state: load → query → grid/chart/profile → export
src/samples.js             deterministic 6,000-order / 900-customer sample
src/store.js               localStorage settings, saved queries, plan limits
src/license.js             offline ECDSA licence verification (WebCrypto)
src/sql/tokenizer.js       SQL lexer (strings, quoted identifiers, comments)
src/sql/parser.js          recursive-descent parser → AST
src/sql/engine.js          compiler + executor: joins, grouping, aggregates, ordering
src/data/csv.js            RFC-4180-ish parser, delimiter detection
src/data/table.js          type inference, header handling, column profiling
src/ui/editor.js           highlighted SQL editor + autocomplete + formatter
src/ui/grid.js             virtualized result grid
src/ui/chart.js            dependency-free SVG charts (+ SVG→PNG)
src/ui/exporters.js        CSV/TSV/JSON/Markdown/SQL serializers
sw.js                      offline cache (network-first, cache fallback)
tools/                     verification harness, licence tools, screenshot generator
test/                      browser test suite (71 assertions)
```

No framework, no bundler, no transpiler: the browser loads ES modules directly. That keeps the
payload small (~120 KB of source, ~35 KB gzipped) and the deploy a file copy.

### Performance (measured on this machine, headless Chromium)

| Operation | Time |
| --- | --- |
| Parse 6,000-row CSV + infer types | ~60 ms |
| `GROUP BY` over 6,000 rows | 12–26 ms |
| Join 6,000 orders × 900 customers, grouped | 17–48 ms |
| Parse + load 60,000-row CSV (50k kept on Free) | ~0.6 s |

Simple equality joins use a hash join; everything else falls back to a nested loop.

---

## Tests

### 1. Unit/engine suite (runs in the browser)

```bash
python3 -m http.server 8000
# open http://localhost:8000/test/
```

71 assertions across the tokenizer, parser, engine, CSV parser, type inference, profiling and the
sample queries. The page prints a green/red report and exposes `window.__TEST_RESULTS__`.

### 2. End-to-end verification (headless Chromium)

```bash
python3 tools/verify.py        # needs playwright; writes screenshots to ../browser/
```

It starts a local server, drives the real UI, and checks 32 things: landing renders, sample loads,
queries return the right row counts, the grid does not overlap, sorting works, SQL errors are
explained, CSV/JSON upload, the Free row limit truncates loudly, formatting, every export format
downloads real files, the licence verifies offline, PNG export is a valid PNG, keyboard shortcuts, service-worker registration, an offline reload,
zero external requests, and no runtime errors. It exits non-zero if
anything fails and writes `vibe01-verification.json` next to the screenshots.

Last run: **71/71 unit assertions, 32/32 end-to-end checks** — the screenshot set above and
`docs/verification-report.json` come from that run..

---

## Privacy

- No analytics, no fonts or scripts from a CDN, no cookies, no fingerprinting.
- Files are read with the File API and parsed in memory; closing the tab discards them.
- Preferences (theme, saved queries, history, licence) live in `localStorage`.
- The licence is checked with a public key; there is no “activation” request.
- The service worker fetches nothing from third parties and ignores cross-origin requests.

The short version is also in the app (`#/privacy`) and in [docs/privacy.md](docs/privacy.md).

---

## Known limitations (on purpose)

- Read-only: `SELECT` only. `INSERT/UPDATE/DELETE/CREATE` are rejected with a clear message.
- No CTEs, subqueries, window functions, `UNION`, `RIGHT`/`FULL JOIN`.
- `ORDER BY` nulls sort last on `ASC`, first on `DESC` (SQLite convention).
- Selecting a non-aggregated column with `GROUP BY` returns the first row of the group
  (MySQL-style permissiveness) rather than erroring.
- No `.xlsx`, Parquet, or gzipped files yet — those need a zip/WASM layer and would break the
  “zero dependency, offline” promise for a 2 MB download.
- Practical ceiling ~500,000 rows per table, bounded by tab memory.
- Licence verification is client-side and therefore bypassable (see *Payments*).

## Roadmap

1. Excel (`.xlsx`) import via a small self-hosted zip reader.
2. Query tabs + `UNION ALL` of multiple files.
3. Shareable, data-free links that carry only the query text.
4. Optional SQLite export (`.db`) for results.
5. A tiny Cloudflare Worker that issues licences and emails them — no third-party SaaS.

## License

The source is yours to run and modify. The name and logo are placeholders for the prototype —
rename before launch. Third-party fonts are not used; only system fonts.
