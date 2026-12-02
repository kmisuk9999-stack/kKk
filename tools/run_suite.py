import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import serve, browser

with serve() as url, browser(1400, 1200) as page:
    page.goto(url + "/test/", wait_until="load")
    try:
        page.wait_for_function("window.__TESTS_DONE__ === true", timeout=90000)
    except Exception:
        print("TIMEOUT")
        print("\n".join(page.messages[-10:]))
        print(page.inner_text("body")[:1500])
        sys.exit(1)
    data = page.evaluate("window.__TEST_RESULTS__")
    print(f"total={data['total']} passed={data['passed']} failed={data['failed']}")
    for r in data["results"]:
        if not r["ok"]:
            print(f"[{r['group']}] {r['name']}\n    {r['error']}")
    if page.messages:
        print("--- console ---")
        for m in page.messages[:25]:
            print(m)
