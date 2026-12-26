# Data handling

**Sieve processes files on your device.** There is no backend for your data — this is a static
site and the browser does all the work.

## What happens to a file you open

1. The browser's File API hands the bytes to JavaScript running in the tab.
2. Sieve parses them in memory (CSV/JSON parser → typed columns → query engine).
3. While the tab is open, the parsed table lives in memory so you can query it.
4. Closing or reloading the tab discards it. Nothing is written to disk by the app.

No request carries the file, the file name, a query, or a result anywhere. You can confirm this:
open DevTools → Network, load a 20 MB CSV, run a query, export the result. The request list stays
empty apart from the page's own files.

## What is stored on your device

| Key (`localStorage`) | Contents |
| --- | --- |
| `sieve.v1.theme` | `dark` or `light` |
| `sieve.v1.licence` | the licence key you pasted, if any |
| `sieve.v1.savedQueries` | names and SQL text of queries you saved |
| `sieve.v1.history` | up to 40 recently run queries |

Clearing site data in the browser removes all of it. None of these values are sent anywhere.

## What is not collected

- No analytics, page-view counters, or error reporting.
- No cookies, no third-party scripts, no web fonts, no CDN requests.
- No account, email, or device identifier is required to use the app.
- No fingerprinting, no advertising identifiers.

## Licences

Sieve Pro is sold through Gumroad ($6 a month or $49 once). A Gumroad licence key
(XXXX-XXXX-XXXX-XXXX) is checked once, when you apply it, against
`https://api.gumroad.com/v2/licenses/verify`. That request carries the key and the product id and
nothing else — no file, table name or query. The result is kept in this browser, so a reload does
not ask again.

An offline key in the `SV1.…` format is verified locally with a public key (ECDSA P-256,
WebCrypto). Verifying it makes no network request and reports no usage. The email attached to a
key exists only inside the key you hold — the app never transmits it.

## Service worker

After the first visit the app caches its own files so it works offline. The cache contains only
Sieve's own HTML, CSS and JavaScript. Cross-origin requests are ignored.

## Contact

For this prototype, the person running the deployment is the contact. Before publishing, add a real
address here and in the site footer.
