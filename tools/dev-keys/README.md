# Sieve licence signing key (rotated 2026-12-27)

`sieve-demo-private.pem` is the private half of the production signing key. It is
git-ignored and must never be committed or published: the public JWK in
`src/license.js` and `public.jwk.json` is what ships to the browser.

`python3 tools/make_license.py --email buyer@example.com --days 365` signs a real
licence with this key. The long-lived demo key in `src/license.js` was re-signed
with it as well, so the Upgrade dialog's demo button keeps working.

Sieve Pro is on sale through Gumroad since 2026-12-27 ($6/month and $49 lifetime). Buyers get a
Gumroad licence key, which `verifyGumroadLicence()` in `src/license.js` checks with Gumroad once.
This signing key is only for issuing `SV1.…` keys by hand (`tools/make_license.py`) or from a
future webhook endpoint; never ship the private key.

Because this build verifies licences entirely offline, anyone who can read the
JavaScript can also bypass the paywall. That is an acceptable trade for a
privacy-first tool: the paid features are conveniences (large files, batch
export, saved workspaces), not data you would lose. If you later want a hard
gate, verify the licence in a free Cloudflare Worker before serving the Pro
bundle — see README.md, "Payments".
