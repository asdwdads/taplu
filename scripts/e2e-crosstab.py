"""跨标签页协调：两个标签页同时播同一条流程时，后开始的那个应当接管，先开始的让出。

跑在开发服务器（4173）上：
    python scripts/e2e-crosstab.py
"""
import io
import sys
from playwright.sync_api import sync_playwright

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BASE = "http://127.0.0.1:4173/apps/demo/tour/create.html"
out = []


def note(name, ok, detail=""):
    out.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + ("  " + detail if detail else ""))


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel="msedge")
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    first = ctx.new_page()
    errors = []
    first.on("pageerror", lambda e: errors.append("first: " + str(e)))

    first.goto(BASE, wait_until="load")
    first.wait_for_timeout(500)
    first.click(".demo-fab")
    first.wait_for_selector(".driver-popover", timeout=8000)
    note("第一个标签页开始播放", first.locator(".driver-popover").count() == 1)

    second = ctx.new_page()
    second.on("pageerror", lambda e: errors.append("second: " + str(e)))
    second.goto(BASE, wait_until="load")
    second.wait_for_timeout(500)
    second.click(".demo-fab")
    second.wait_for_selector(".driver-popover", timeout=8000)
    second.wait_for_timeout(600)

    note("第二个标签页开始播放", second.locator(".driver-popover").count() == 1)

    first.wait_for_timeout(500)
    left = first.locator(".driver-popover").count()
    state = first.evaluate("() => document.body.getAttribute('data-guide-state')")
    note("第一个标签页让出（气泡收起）", left == 0, f"气泡 {left} 个")
    note("让出记为 interrupted", state == "interrupted", f"data-guide-state={state}")

    progress = first.evaluate(
        "() => window.sessionStorage.getItem('taplu:progress') || window.localStorage.getItem('taplu:local:data') || ''"
    )
    note("进度没有被记成「看过」", '"status":"started"' in progress, progress[:160])

    note("第二个标签页仍在播放", second.locator(".driver-popover").count() == 1)
    note("无 pageerror", not errors, str(errors))

    ctx.close()
    browser.close()

failed = [name for name, ok in out if not ok]
print("\n结果：", "全部通过" if not failed else "失败项 " + ", ".join(failed))
sys.exit(0 if not failed else 1)
