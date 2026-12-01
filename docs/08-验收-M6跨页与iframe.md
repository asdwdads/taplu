# 08 · 验收：M6a 跨页编辑与同源 iframe 内预览

> 2026-12-01。M6a 补的是配置台的两处断点：跨页只能手改 JSON；被引导的页面在 iframe 里就配不了也预览不了。

## 一、要证明的四件事

1. 配置台面板里能写「下一页」——flow key、路径、是否带上状态——导出的 flow 里 `next` 正确。
2. 被引导的页面在同源 iframe 里时，能从那里面拾取元素。
3. 预览时遮罩与气泡画在 **iframe 自己的文档里**（宿主页面上一个气泡都没有）。
4. 宿主页（没有 iframe）的老路径没有被改坏。

## 二、改了什么

| 文件 | 改动 |
| --- | --- |
| `packages/builder/src/draft.ts` | `BuilderDraft.next`、`setNext()`、`NextPatch`；`toFlow`/`fromFlow` 读写 `flow.next[0]` |
| `packages/builder/src/panel.ts` | `.tb-meta` 里加 `.tb-next` 三控件；`setMeta` 扩三个字段；列表底部加 `.tb-next-hint` 去向提示（空草稿也显示） |
| `packages/builder/src/index.ts` | `setMeta` 接跨页三字段；`BuilderOptions.playerUrl/playerCssUrl`；`ensurePlayer()` 注入播放器；`preview()` 走 iframe 分支 |
| `packages/builder/src/builder.css` | `.tb-next` / `.tb-next-title` / `.tb-next-hint` |
| `packages/core/src/picker/pick.ts` | 跨 realm 判定改 `doc.defaultView.Element`（`asElement()`），修「iframe 里点元素没反应」 |
| `apps/demo/frame-target.html` | 干净的靶页面，不引任何 TapLu 脚本 |
| `apps/demo/builder-frame.html` | iframe 宿主演示页，`createBuilder({ frame, playerUrl })` |
| `apps/demo/index.html`、`demo.css` | 门面页加入口与 `.btn.ghost` 样式 |

## 三、怎么跑

```bash
cd C:/Users/liule/Desktop/MavenProject/taplu
node scripts/dev-server.mjs            # 缺省 4173
```

- iframe 版：`http://127.0.0.1:4173/apps/demo/builder-frame.html`
- 宿主版（回归）：`http://127.0.0.1:4173/apps/demo/builder.html`

自验脚本在仓库外：`C:/Users/liule/AppData/Local/Temp/taplu-m6-check.py`（playwright，必须 `channel="msedge"`）。

## 四、验收结果

| 项 | 结果 |
| --- | --- |
| iframe 里拾取 `#upload` | 生成「第 1 步」，候选 `attr:data-guide="upload"` → `id` → `css` |
| iframe 里拾取 `#next` | 生成「第 2 步」 |
| 填标题与正文 | 列表标题实时更新为「第一步：把名单传上来」 |
| 跨页三控件 | 填 `demo-frame-2` + `/apps/demo/frame-target.html` + carryState → 列表出现「走完这几步 → 到 …接着放「demo-frame-2」」 |
| 导出 JSON | `next = [{"flowKey":"demo-frame-2","carryState":true,"route":"/apps/demo/frame-target.html"}]` |
| iframe 内预览 | `frame.evaluate` 读到气泡标题「第一步：把名单传上来」、`active = upload`、next 可见 |
| **宿主页面气泡数** | `0`（遮罩确实画在 iframe 里） |
| 预览推进 | 点气泡「下一步」进第 2 步；点「完成」→ iframe 内气泡 0、面板恢复 `flex` |
| 宿主版回归 | `builder.html` 加居中卡片 → 预览「第 1 步」→ 关闭后气泡 0 |
| 控制台 | `pageerror: []`、`console error: []` |

截图：`docs/assets/m6-frame-panel-1201-1640.png`、`m6-frame-preview-1201-1640.png`、`m6-frame-preview-step2-1201-1640.png`。

## 五、三个值得记的点

1. **`instanceof Element` 跨 realm 恒假**。在 iframe 里点元素，什么都不发生也不报错——因为 `onClick` 里 `node instanceof Element` 判假后直接 `return`，点击被吞了、采集也没发生。改成 `doc.defaultView.Element` 才对。这类 bug 单测抓不到（jsdom 里只有一个 realm），只能靠真浏览器。
2. **只注入 JS 不注入 CSS，气泡会被遮罩挡住**。playwright 报的是 `<path class="driver-overlay …"> subtree intercepts pointer events`：气泡其实画出来了，只是层级压在遮罩下面，点「下一步」点到的是遮罩。所以 `ensurePlayer` 必须 `taplu.css` 与 `taplu.iife.js` 成对注入。
3. **空草稿时也要显示去向提示**。`renderList` 在 `steps.length === 0` 时提前 `return`，导致刚填完「下一页」却看不到去向提示，像是没生效。现在空态只追加占位行，继续走到提示逻辑。

## 六、已知限制

- 只支持**一条**跨页链路；多分支（按条件去不同 flow）还没定义语法。
- 只在**同源** iframe 里可用。跨源 iframe 拿不到 `contentDocument`，注入与拾取都不做（不静默降级，`ensurePlayer` 会抛错）。
- `playerUrl` 缺省从宿主 `<script src>` 里猜；宿主若用打包器内联（没有 `<script src>`），需要显式传。
- iframe 里的进度仍走 sessionStorage（与 iframe 同源时可用），跨源场景没覆盖。

## 七、下一步

- M6b：`@taplu/vue` 适配层（薄包装 + `useGuide`），以及 Vue/React 示例。
- 多分支 flow：等真实需求出现再定 `next` 的 `when` 形状。
