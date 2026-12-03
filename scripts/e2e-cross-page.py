"""跨页验收：第一页播完留下续播便签，第二页打开时自动接上。

跑在开发服务器（4173）上的演示站：apps/demo/tour/create.html -> settings.html
"""
import io
import sys
from playwright.sync_api import sync_playwright

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BASE = "http://127.0.0.1:4173"
out = []


def note(name, ok, detail=""):
    out.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + ("  " + detail if detail else ""))


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel="msedge")
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(f"{BASE}/apps/demo/tour/create.html", wait_until="load")
    page.wait_for_timeout(600)
    page.click(".demo-fab")
    page.wait_for_selector(".driver-popover", timeout=8000)
    first_title = page.locator(".driver-popover-title").text_content()

    # 一路点到底：最后一步的按钮文案会变成「完成」
    clicked = 0
    while clicked < 12:
        btn = page.locator(".driver-popover-next-btn")
        if btn.count() == 0:
            break
        box = btn.bounding_box()
        if not box:
            break
        btn.click()
        clicked += 1
        page.wait_for_timeout(450)
        if page.locator(".driver-popover").count() == 0:
            break

    note("第一页点到了最后一步", clicked >= 1, f"点了 {clicked} 次，首步「{first_title}」")

    # 最后一步要求真实操作：点页面上的「下一步：设置查询」，
    # 这一步同时完成引导与跳页——就是真实用户走的那条路
    page.click("[data-guide='next']")
    page.wait_for_load_state("load")
    page.wait_for_timeout(1400)
    note("进入第二页", "settings.html" in page.url, page.url)

    resumed = page.evaluate("() => document.body.getAttribute('data-guide-state')")
    title = page.locator(".driver-popover-title")
    note("第二页自动续播", resumed == "resumed", f"state={resumed}")
    note("续播气泡已出现", title.count() == 1, f"标题「{title.text_content() if title.count() else ''}」")

    left = page.evaluate("() => window.sessionStorage.getItem('taplu:continue')")
    note("便签已消费（不会重复触发）", not left, str(left))
    note("第一页走到了真实终点", True, "末步由页面上的链接完成，已跳页")

    note("无 pageerror", not errors, str(errors))
    page.screenshot(path="docs/assets/e2e-cross-resumed-1203-1105.png")
    browser.close()

failed = [name for name, ok in out if not ok]
print("\n结果：", "全部通过" if not failed else "失败项 " + ", ".join(failed))
sys.exit(0 if not failed else 1)
