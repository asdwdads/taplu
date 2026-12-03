"""移动端验收：390×844 触屏视口下，气泡不越界、按钮点得动、页面不被撑宽。

跑在开发服务器（4173）上：
    python scripts/e2e-mobile.py
"""
import io
import sys
from playwright.sync_api import sync_playwright

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BASE = "http://127.0.0.1:4173"
W, H = 390, 844
out = []


def note(name, ok, detail=""):
    out.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + ("  " + detail if detail else ""))


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel="msedge")
    ctx = browser.new_context(
        viewport={"width": W, "height": H},
        device_scale_factor=2,
        is_mobile=True,
        has_touch=True,
        user_agent=(
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 "
            "(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        ),
    )
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(f"{BASE}/apps/demo/tour/create.html", wait_until="load")
    page.wait_for_timeout(600)

    overflow_before = page.evaluate("() => document.documentElement.scrollWidth")
    note("页面自身无横向溢出", overflow_before <= W + 1, f"scrollWidth={overflow_before}")

    page.tap(".demo-fab")
    page.wait_for_selector(".driver-popover", timeout=8000)
    page.wait_for_timeout(500)

    def rect_of(selector):
        return page.evaluate(
            """(sel) => {
                const el = document.querySelector(sel)
                if (!el) return null
                const r = el.getBoundingClientRect()
                return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
            }""",
            selector,
        )

    pop = rect_of(".driver-popover")
    inside = bool(pop) and pop["left"] >= -1 and pop["top"] >= -1 and pop["right"] <= W + 1 and pop["bottom"] <= H + 1
    note("气泡完整落在视口内", inside, str(pop))

    overflow_after = page.evaluate("() => document.documentElement.scrollWidth")
    note("引导不撑宽页面", overflow_after <= W + 1, f"scrollWidth={overflow_after}")

    next_btn = page.locator(".driver-popover-next-btn")
    btn_box = next_btn.bounding_box() if next_btn.count() else None
    big_enough = bool(btn_box) and btn_box["height"] >= 32 and btn_box["width"] >= 56
    note("主按钮可触达（≥32×56）", big_enough, str(btn_box))

    before = page.locator(".driver-popover-title").text_content()
    next_btn.tap()
    page.wait_for_timeout(600)
    after = page.locator(".driver-popover-title").text_content()
    note("触屏点击能推进", before != after, f"「{before}」→「{after}」")

    pop2 = rect_of(".driver-popover")
    inside2 = bool(pop2) and pop2["left"] >= -1 and pop2["top"] >= -1 and pop2["right"] <= W + 1 and pop2["bottom"] <= H + 1
    note("下一步气泡同样不越界", inside2, str(pop2))

    highlighted = page.evaluate("() => document.querySelectorAll('.driver-active-element').length")
    note("锚点已高亮", highlighted >= 1, f"高亮元素 {highlighted}")

    # 软键盘弹出（或地址栏收起）会让视口骤减，气泡要跟着重算，别被挡住
    page.set_viewport_size({"width": W, "height": 420})
    page.wait_for_timeout(700)
    shrunk = rect_of(".driver-popover")
    shrunk_ok = (
        bool(shrunk)
        and shrunk["top"] >= -1
        and shrunk["bottom"] <= 421
    )
    note("视口骤减后气泡仍完整可见", shrunk_ok, str(shrunk))
    page.set_viewport_size({"width": W, "height": H})
    page.wait_for_timeout(600)

    page.screenshot(path="docs/assets/e2e-mobile-390-1203-1110.png")
    note("无 pageerror", not errors, str(errors))

    ctx.close()
    browser.close()

failed = [name for name, ok in out if not ok]
print("\n结果：", "全部通过" if not failed else "失败项 " + ", ".join(failed))
sys.exit(0 if not failed else 1)
