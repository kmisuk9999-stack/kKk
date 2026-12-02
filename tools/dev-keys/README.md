# Development licence key — demo only

`sieve-demo-private.pem` signs test licences for this prototype.

**Before charging anyone money, rotate it:**

```bash
python3 tools/rotate-keys.py
```

That writes a fresh key pair here and replaces the public JWK in `src/license.js`.
The private key must then live only in your checkout backend (for example a
Lemon Squeezy webhook), never in the published site.

Because this build verifies licences entirely offline, anyone who can read the
JavaScript can also bypass the paywall. That is an acceptable trade for a
privacy-first tool: the paid features are conveniences (large files, batch
export, saved workspaces), not data you would lose. If you later want a hard
gate, verify the licence in a free Cloudflare Worker before serving the Pro
bundle — see README.md, "Payments".
