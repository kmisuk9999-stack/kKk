#!/usr/bin/env python3
"""Cull — run the grouping on a real pile of screenshots and measure it.

    python3 tools/measure_real.py /workspace/browser [--limit 120]

Uploads real screenshots through the app's own file input (so every hash comes
from the shipped media.js), dumps the per-item fingerprints, then compares the
old 64-bit-only rule with the shipped three-fingerprint rule in Python and
writes /workspace/work/cull-real/result.json.
"""
import json
import os
import sys
from itertools import combinations

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import serve, browser  # noqa: E402

SRC = sys.argv[1] if len(sys.argv) > 1 else "/workspace/browser"
LIMIT = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 200
OUT = "/workspace/work/cull-real"
TMP = "/tmp/cull-real-pile"

GAP_MS = 180000


def popcount(v):
    v = v - ((v >> 1) & 0x55555555)
    v = (v & 0x33333333) + ((v >> 2) & 0x33333333)
    v = (v + (v >> 4)) & 0x0F0F0F0F
    return (v * 0x01010101) >> 24 & 0xFF


def ham16(a, b):
    return popcount(int(a[:8], 16) ^ int(b[:8], 16)) + popcount(int(a[8:16], 16) ^ int(b[8:16], 16))


def hamhex(a, b):
    if not a or not b or len(a) != len(b) or len(a) % 8:
        return 999
    t = 0
    for i in range(0, len(a), 8):
        t += popcount(int(a[i:i + 8], 16) ^ int(b[i:i + 8], 16))
    return t


def mad(a, b):
    if not a or not b or len(a) != len(b):
        return 999
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)


def groups(items, rule):
    n = len(items)
    parent = list(range(n))
    dup = set()

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)

    for i, j in combinations(range(n), 2):
        d = ham16(items[i]["hash"], items[j]["hash"])
        if rule == "old":
            if d <= 4:
                union(i, j)
                dup.update((i, j))
            elif d <= 10 and abs(items[i]["ts"] - items[j]["ts"]) <= GAP_MS:
                union(i, j)
        else:
            if d > 8:
                continue
            fine = hamhex(items[i].get("fine"), items[j].get("fine"))
            colour = mad(items[i].get("sig"), items[j].get("sig"))
            if d <= 2 and fine <= 8 and colour <= 1.2:
                union(i, j)
                dup.update((i, j))
            elif colour <= 2.5 and fine <= 24 and abs(items[i]["ts"] - items[j]["ts"]) <= GAP_MS:
                union(i, j)

    buckets = {}
    for i in range(n):
        buckets.setdefault(find(i), []).append(i)
    out = []
    for idxs in buckets.values():
        members = [items[i] for i in idxs]
        kind = "single" if len(members) == 1 else ("dup" if any(i in dup for i in idxs) else "series")
        out.append({"kind": kind, "names": sorted(m["name"] for m in members), "n": len(members)})
    out.sort(key=lambda c: (-c["n"], c["names"][0]))
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    files = sorted(
        f for f in os.listdir(SRC)
        if f.lower().endswith((".png", ".jpg", ".jpeg")) and not os.path.isdir(os.path.join(SRC, f))
    )[:LIMIT]
    pile = []
    for f in files:
        dst = os.path.join(TMP, f)
        if not os.path.exists(dst):
            os.link(os.path.join(SRC, f), dst) if False else None
        pile.append(os.path.join(SRC, f))
    print(f"{len(pile)} real screenshots from {SRC}")

    with serve() as url, browser(1200, 900, scheme="light", scale=1) as page:
        page.goto(url + "/apps/cull/", wait_until="load")
        page.set_input_files("#file-input", pile)
        page.wait_for_selector("#view-review:not([hidden])", timeout=600000)
        page.wait_for_timeout(1500)
        data = page.evaluate("""() => window.__CULL__.state.items.map((it) => ({
            name: it.name, w: it.w, h: it.h, bytes: it.bytes, ts: it.ts,
            hash: it.hash, fine: it.fine || null, sig: it.sig ? Array.from(it.sig) : null,
        }))""")
        decisions = page.inner_text("#rv-total")
        page.screenshot(path="/workspace/browser/cull-real-review.png")

    json.dump(data, open(os.path.join(OUT, "items.json"), "w"), ensure_ascii=False)
    print(f"items analysed: {len(data)}  ·  decisions the app shows: {decisions}")

    old = groups(data, "old")
    new = groups(data, "new")
    for label, gs in (("old 64-bit only", old), ("shipped three fingerprints", new)):
        multi = [g for g in gs if g["n"] > 1]
        merged = sum(g["n"] for g in multi)
        dups = [g for g in multi if g["kind"] == "dup"]
        print(f"\n{label}: {len(gs)} decisions, {len(multi)} groups covering {merged} files, "
              f"{sum(g['n'] - 1 for g in dups)} filed as exact duplicates")

    result = {
        "source": SRC,
        "files": len(data),
        "app_decisions": decisions,
        "old": {"decisions": len(old), "groups": [g for g in old if g["n"] > 1]},
        "new": {"decisions": len(new), "groups": [g for g in new if g["n"] > 1]},
        "items": [{k: v for k, v in it.items() if k != "sig"} for it in data],
        "sizes": [{"name": it["name"], "w": it["w"], "h": it["h"], "bytes": it["bytes"]} for it in data],
    }
    json.dump(result, open(os.path.join(OUT, "result.json"), "w"), ensure_ascii=False, indent=1)
    print(f"\nwrote {OUT}/result.json")


if __name__ == "__main__":
    main()
