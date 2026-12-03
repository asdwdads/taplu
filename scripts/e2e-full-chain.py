"""全链路验收（需要本机装了 playwright）：配置台拾取 → 保存草稿 → 发布 → 陌生访客播放 → 锚点改版降级 → 断链上报。

跑在参考后端上，页面、接口、落盘在同一进程，验证的是「保存的东西」与「播放读的东西」是同一份：

    node apps/store-server/server.mjs &          # 缺省 4180
    python scripts/e2e-full-chain.py

依赖：pip install playwright && playwright install msedge
"""
import io
import json
import sys
from playwright.sync_api import sync_playwright

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BASE = "http://127.0.0.1:4180"
FLOW = {"key": "e2e-full-chain"}

steps_out = []


def note(name, ok, detail=""):
    steps_out.append((name, ok, detail))
    print(("PASS " if ok else "FAIL ") + name + ("  " + detail if detail else ""))


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel="msedge")
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    # ---------- 1. 配置台：拾取两个锚点并保存 ----------
    page.goto(f"{BASE}/apps/demo/admin.html", wait_until="load")
    page.wait_for_timeout(600)
    page.click("#btn-new")
    page.wait_for_selector(".taplu-builder", timeout=8000)
    note("打开配置台", page.locator(".taplu-builder").count() == 1)

    picked = []
    for selector in ["#btn-new", "#btn-reload"]:
        page.click(".taplu-builder button:has-text('拾取锚点')")
        page.wait_for_timeout(300)
        page.click(selector, force=True)
        page.wait_for_timeout(500)
        picked.append(selector)
    count_steps = page.locator(".taplu-builder .tb-item, .taplu-builder .tb-step").count()
    note("拾取两个锚点", count_steps >= 2, f"步骤数 {count_steps}")

    page.click(".taplu-builder button:has-text('保存')")
    page.wait_for_timeout(1500)

    # 保存后从服务端读出真实的 key：不靠脚本假设，直接问接口
    saved = page.evaluate(
        """async (base) => {
            const res = await fetch(base + '/api/guides/admin/flows')
            const body = await res.json()
            const rows = body.records || []
            rows.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
            return rows[0] ? { key: rows[0].key, status: rows[0].status, steps: (rows[0].flow?.steps || []).length } : null
        }""",
        BASE,
    )
    FLOW["key"] = (saved or {}).get("key") or FLOW["key"]
    note("保存草稿", bool(saved), json.dumps(saved, ensure_ascii=False))

    # ---------- 2. 草稿不该被播放端读到 ----------
    draft_visible = page.evaluate(
        """async (base) => {
            const res = await fetch(base + '/api/guides/flows')
            const body = await res.json()
            return (body.flows || []).some((flow) => flow.key === 'USER_KEY_PLACEHOLDER')
        }""".replace("USER_KEY_PLACEHOLDER", FLOW["key"]),
        BASE,
    )
    note("草稿对播放端不可见", draft_visible is False)

    # ---------- 3. 发布 ----------
    row = page.locator("#table tbody tr").first
    row.locator("button:has-text('发布')").click()
    page.wait_for_timeout(1200)
    published = page.evaluate(
        """async (base) => {
            const res = await fetch(base + '/api/guides/flows')
            const body = await res.json()
            const hit = (body.flows || []).find((flow) => flow.key === 'USER_KEY_PLACEHOLDER')
            return hit ? { steps: hit.steps.length, title: hit.steps[0].content?.title ?? '' } : null
        }""".replace("USER_KEY_PLACEHOLDER", FLOW["key"]),
        BASE,
    )
    note("发布后播放端可读", bool(published), json.dumps(published, ensure_ascii=False))

    # ---------- 4. 陌生访客播放（新上下文，无 localStorage 记录） ----------
    visitor = browser.new_context(viewport={"width": 1280, "height": 900})
    vpage = visitor.new_page()
    verrors = []
    vpage.on("pageerror", lambda e: verrors.append(str(e)))
    vpage.goto(f"{BASE}/apps/demo/admin.html", wait_until="load")
    vpage.wait_for_timeout(400)
    vpage.add_style_tag(url="/packages/core/dist/taplu.css")
    vpage.add_script_tag(url="/packages/core/dist/taplu.iife.js")
    vpage.evaluate(
        """async (key) => {
            const guide = TapLu.createGuide({
              store: TapLu.createHttpStore({ baseUrl: '/api/guides' }),
              renderer: TapLu.driverRenderer(),
            })
            window.__e2e = guide
            await guide.start(key)
        }""",
        FLOW["key"],
    )
    vpage.wait_for_timeout(800)
    title = vpage.locator(".driver-popover-title").text_content()
    note("陌生访客播放第一步", bool(title), f"标题「{title}」")

    # ---------- 5. 锚点改版：删掉首选属性，应降级到下一个候选 ----------
    downgrade = vpage.evaluate(
        """async () => {
            const target = document.querySelector('#btn-new')
            const attrs = Array.from(target.attributes).map((a) => a.name)
            // 把首选候选依赖的属性去掉（拾取器优先用 id，其次结构/文案）
            target.id = 'btn-new-renamed'
            window.__e2e.destroy()
            const guide = TapLu.createGuide({
              store: TapLu.createHttpStore({ baseUrl: '/api/guides' }),
              renderer: TapLu.driverRenderer(),
            })
            window.__e2e = guide
            const hits = []
            guide.on('hit', (report) => hits.push(report.hitLevel))
            await guide.start('USER_KEY_PLACEHOLDER')
            await new Promise((r) => setTimeout(r, 600))
            return { attrs, hits, element: document.querySelector('.driver-active-element')?.id ?? null }
        }""".replace("USER_KEY_PLACEHOLDER", FLOW["key"]),
    )
    note("改版后仍能定位（降级成功）", bool(downgrade["element"]), json.dumps(downgrade, ensure_ascii=False))

    # ---------- 6. 锚点彻底消失：应上报 miss ----------
    miss = vpage.evaluate(
        """async () => {
            document.querySelector('#btn-new-renamed')?.remove()
            window.__e2e.destroy()
            const guide = TapLu.createGuide({
              store: TapLu.createHttpStore({ baseUrl: '/api/guides' }),
              renderer: TapLu.driverRenderer(),
              continueOnMiss: true,
              waitForElementMs: 300,
            })
            window.__e2e = guide
            const misses = []
            guide.on('miss', (report) => misses.push(report.stepId))
            await guide.start('USER_KEY_PLACEHOLDER')
            await new Promise((r) => setTimeout(r, 800))
            guide.destroy()
            return misses
        }""".replace("USER_KEY_PLACEHOLDER", FLOW["key"]),
    )
    note("锚点消失上报 miss", len(miss) >= 1, f"miss 步骤 {miss}")

    note("无 pageerror", not errors and not verrors, f"{errors} {verrors}")

    browser.close()

failed = [name for name, ok, _ in steps_out if not ok]
print("\n结果：", "全部通过" if not failed else "失败项 " + ", ".join(failed))
sys.exit(0 if not failed else 1)
