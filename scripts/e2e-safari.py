"""Safari 引擎冒烟：WebKit 在 390×844 视口下，气泡落位、按钮尺寸、点击推进。

Chromium 的触屏模拟不等于 Safari，这一条专测 WebKit。

    python -m playwright install webkit    # 首次需要
    python scripts/e2e-safari.py
"""
import io
import sys
from playwright.sync_api import sync_playwright

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BASE = "http://127.0.0.1:4173/apps/demo/tour/create.html"
W, H = 390, 844
out = []


def note(name, ok, detail=""):
    out.append((name, ok))
    print(("PASS " if ok else "FAIL ") + name + ("  " + detail if detail else ""))


with sync_playwright() as p:
    browser = p.webkit.launch(headless=True)
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=2)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(600)
    note("页面无横向溢出", page.evaluate("() => document.documentElement.scrollWidth") <= W + 1)

    page.click(".demo-fab")
    page.wait_for_selector(".driver-popover", timeout=8000)
    page.wait_for_timeout(400)

    rect = page.evaluate(
        """() => {
            const el = document.querySelector('.driver-popover')
            const r = el.getBoundingClientRect()
            return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
        }"""
    )
    inside = rect["left"] >= -1 and rect["top"] >= -1 and rect["right"] <= W + 1 and rect["bottom"] <= H + 1
    note("气泡落在视口内", inside, str({k: round(v, 1) for k, v in rect.items()}))

    btn = page.evaluate(
        """() => {
            const el = document.querySelector('.driver-popover-next-btn')
            const r = el.getBoundingClientRect()
            return { width: r.width, height: r.height }
        }"""
    )
    note("主按钮 ≥ 72×40", btn["width"] >= 72 and btn["height"] >= 40, f"{btn['width']}×{btn['height']}")

    before = page.locator(".driver-popover-title").text_content()
    page.click(".driver-popover-next-btn")
    page.wait_for_timeout(500)
    after = page.locator(".driver-popover-title").text_content()
    note("点击能推进", before != after, f"「{before}」→「{after}」")

    note("无 pageerror", not errors, str(errors))

    ctx.close()
    browser.close()

failed = [name for name, ok in out if not ok]
print("\n结果：", "全部通过" if not failed else "失败项 " + ", ".join(failed))
sys.exit(0 if not failed else 1)
