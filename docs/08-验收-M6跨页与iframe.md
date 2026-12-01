# 08 · 验收：M6a 跨页编辑与同源 iframe 内预览

> 2026-12-01。M6a 修复配置台的两处断点：跨页串联只能手改 JSON；被引导的页面位于 iframe 中时无法配置与预览。

## 一、要证明的四件事

1. 配置台面板可填写「下一页」（flow key、路径、是否携带状态），导出的流程中 `next` 正确。
2. 被引导的页面位于同源 iframe 中时，可在该文档内拾取元素。
3. 预览时遮罩与气泡绘制在 **iframe 自身的文档中**（宿主页面不出现任何气泡）。
4. 无 iframe 的宿主页原有路径不受影响。

## 二、变更内容

| 文件 | 改动 |
| --- | --- |
| `packages/builder/src/draft.ts` | `BuilderDraft.next`、`setNext()`、`NextPatch`；`toFlow`/`fromFlow` 读写 `flow.next[0]` |
| `packages/builder/src/panel.ts` | `.tb-meta` 里加 `.tb-next` 三控件；`setMeta` 扩三个字段；列表底部加 `.tb-next-hint` 去向提示（空草稿也显示） |
| `packages/builder/src/index.ts` | `setMeta` 接跨页三字段；`BuilderOptions.playerUrl/playerCssUrl`；`ensurePlayer()` 注入播放器；`preview()` 走 iframe 分支 |
| `packages/builder/src/builder.css` | `.tb-next` / `.tb-next-title` / `.tb-next-hint` |
| `packages/core/src/picker/pick.ts` | 跨 realm 判定改为 `doc.defaultView.Element`（`asElement()`），修复 iframe 内点选元素无响应的问题 |
| `apps/demo/frame-target.html` | 纯净靶页面，不引入任何 TapLu 脚本 |
| `apps/demo/builder-frame.html` | iframe 宿主演示页，`createBuilder({ frame, playerUrl })` |
| `apps/demo/index.html`、`demo.css` | 门面页加入口与 `.btn.ghost` 样式 |

## 三、怎么跑

```bash
cd C:/Users/liule/Desktop/MavenProject/taplu
node scripts/dev-server.mjs            # 缺省 4173
```

- iframe 版：`http://127.0.0.1:4173/apps/demo/builder-frame.html`
- 宿主版（回归）：`http://127.0.0.1:4173/apps/demo/builder.html`

自验脚本位于仓库外：`C:/Users/liule/AppData/Local/Temp/taplu-m6-check.py`（playwright，必须 `channel="msedge"`）。

## 四、验收结果

| 项 | 结果 |
| --- | --- |
| iframe 里拾取 `#upload` | 生成「第 1 步」，候选 `attr:data-guide="upload"` → `id` → `css` |
| iframe 里拾取 `#next` | 生成「第 2 步」 |
| 填标题与正文 | 列表标题实时更新为「第一步：把名单传上来」 |
| 跨页三控件 | 填 `demo-frame-2` + `/apps/demo/frame-target.html` + carryState → 列表出现「走完这几步 → 到 …继续播放「demo-frame-2」」 |
| 导出 JSON | `next = [{"flowKey":"demo-frame-2","carryState":true,"route":"/apps/demo/frame-target.html"}]` |
| iframe 内预览 | `frame.evaluate` 读到气泡标题「第一步：把名单传上来」、`active = upload`、next 可见 |
| **宿主页面气泡数** | `0`（遮罩绘制在 iframe 内） |
| 预览推进 | 点击气泡「下一步」进第 2 步；点击「完成」→ iframe 内气泡 0、面板恢复 `flex` |
| 宿主版回归 | `builder.html` 加居中卡片 → 预览「第 1 步」→ 关闭后气泡 0 |
| 控制台 | `pageerror: []`、`console error: []` |

截图：`docs/assets/m6-frame-panel-1201-1640.png`、`m6-frame-preview-1201-1640.png`、`m6-frame-preview-step2-1201-1640.png`。

## 五、三点实现说明

1. **`instanceof Element` 在跨 realm 场景恒为假**。在 iframe 中点选元素时既无响应也无报错：`onClick` 中 `node instanceof Element` 判为 false 后直接 `return`，点击被忽略，采集也未发生。改用 `doc.defaultView.Element` 后恢复正常。该类缺陷无法由单元测试发现（jsdom 只有一个 realm），需在真实浏览器中验证。
2. **仅注入 JS 而不注入 CSS 时，气泡会被遮罩遮挡**。playwright 报告 `<path class="driver-overlay …"> subtree intercepts pointer events`：气泡已渲染，但层级位于遮罩之下，点击「下一步」实际命中遮罩。因此 `ensurePlayer` 必须成对注入 `taplu.css` 与 `taplu.iife.js`。
3. **空草稿时同样需要显示去向提示**。`renderList` 在 `steps.length === 0` 时提前 `return`，导致填写「下一页」后看不到去向提示，表现为未生效。现空态仅追加占位行，随后继续执行提示逻辑。

## 六、已知限制

- 仅支持**一条**跨页链路；多分支（按条件进入不同流程）尚未定义语法。
- 仅在**同源** iframe 中可用。跨源 iframe 无法获取 `contentDocument`，注入与拾取均不执行（不做静默降级，`ensurePlayer` 会抛错）。
- `playerUrl` 默认从宿主 `<script src>` 推断；宿主若由打包器内联（无 `<script src>`），需显式传入。
- iframe 内的进度仍使用 sessionStorage（与 iframe 同源时可用），跨源场景未覆盖。

## 七、下一步

- M6b：`@liuqinhang/vue` 适配层（薄包装 + `useGuide`），以及 Vue/React 示例。
- 多分支流程：在真实需求出现后再确定 `next` 的 `when` 结构。
