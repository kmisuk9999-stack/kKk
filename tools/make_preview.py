"""Capture the marketing screenshot used on the landing page."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from harness import serve, browser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

with serve() as url, browser(1440, 900, scale=2) as page:
    page.goto(url + "/#/app", wait_until="load")
    page.wait_for_timeout(700)
    page.click("#load-sample-2")
    page.wait_for_timeout(1200)
    page.select_option("#example-select", label="Top countries by buyers")
    page.wait_for_timeout(900)
    page.evaluate("""() => {
      document.getElementById('toasts').innerHTML = '';
      document.querySelectorAll('.toast').forEach(t => t.remove());
      // keep the first cell selected but out of focus
      document.activeElement && document.activeElement.blur();
    }""")
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(ROOT, "assets", "app-preview.png"))
    page.locator("#app").screenshot(path="/workspace/browser/vibe01-app-preview.png")
print("preview written")
