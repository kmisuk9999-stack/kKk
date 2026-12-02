"""Local verification harness: serve the app and drive it in headless Chromium.

Usage from another script:
    from harness import serve, browser
    with serve() as url, browser() as page:
        page.goto(url + "/test/")
"""
import os
import subprocess
import sys
import time
import socket
from contextlib import contextmanager

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = "/workspace/libs/usr/lib/x86_64-linux-gnu"

# Bind the dynamic loader to the bundled browser libraries.
if os.path.isdir(LIB):
    os.environ["LD_LIBRARY_PATH"] = LIB + ":" + os.environ.get("LD_LIBRARY_PATH", "")

sys.path.insert(0, os.path.expanduser("~/.local/lib/python3.12/site-packages"))
from playwright.sync_api import sync_playwright  # noqa: E402


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


@contextmanager
def serve(directory=ROOT):
    port = free_port()
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"],
        cwd=directory,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(60):
            try:
                socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.1)
        yield f"http://127.0.0.1:{port}"
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


@contextmanager
def browser(width=1440, height=900, scheme="dark", scale=2):
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"])
        ctx = b.new_context(viewport={"width": width, "height": height}, device_scale_factor=scale, color_scheme=scheme)
        page = ctx.new_page()
        page.messages = []
        page.on("console", lambda m: page.messages.append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: page.messages.append(f"pageerror: {e}\n{(getattr(e, 'stack', '') or '')[:1200]}"))
        try:
            yield page
        finally:
            b.close()
