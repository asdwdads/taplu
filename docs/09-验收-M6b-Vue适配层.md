# 09 · 验收：M6b Vue 适配层

> 2026-12-01。M6b 的首项交付为 `@liuqinhang/vue`。其目标不在为 Vue 重写内核，而在使同一条引导
> 在组件卸载与路由切换后继续运行，并在组件内表现为一组 `ref`。

## 一、要证明的四件事

1. `useGuide()` 返回的状态具有响应式：引导推进时 `ref` 同步更新。
2. 组件卸载后引导**继续**运行，仅不再更新已卸载组件的 `ref`。
3. 重新挂载后仍为**同一实例**，读取的是实际进度，而非从第 1 步重新开始。
4. `vue` 与 `taplu` 均外置：IIFE 形态体积仅数 KB，页面先具备全局 `Vue` 与 `TapLu` 即可使用。

## 二、交付物

| 路径 | 说明 |
| --- | --- |
| `packages/vue/package.json` | `@liuqinhang/vue`，`taplu` 为依赖、`vue` 为 peer + dev |
| `packages/vue/vite.config.ts` | 三形态 `vue.mjs` / `vue.cjs` / `vue.iife.js`，`external: ['taplu','vue']` |
| `packages/vue/src/useGuide.ts` | `getGuide` / `useGuide` / `disposeGuide`，模块级 `registry` |
| `packages/vue/src/index.ts` | 出口 |
| `packages/vue/src/useGuide.test.ts` | 3 个用例（见下） |
| `apps/demo-vue/index.html` | 不打包的示例：importmap 指到 `/packages/vue/dist/vue.mjs` 与 `/node_modules/vue/dist/vue.esm-browser.prod.js` |
| `apps/demo-vue/app.js`、`vue-demo.css` | 面板组件（可卸载）+ 被引导的假页面 |
| `scripts/verify-iife.mjs` | 增加 `@liuqinhang/vue` 三产物校验与全局 `TapLuVue` 断言 |

## 三、怎么跑

```bash
cd C:/Users/liule/Desktop/MavenProject/taplu
node scripts/dev-server.mjs
# 示例：http://127.0.0.1:4173/apps/demo-vue/
```

示例页有意不打包：`<script type="importmap">` 将 `vue`、`taplu`、`@liuqinhang/vue` 指向本地 ESM
产物，在浏览器中同时验证 ESM 产物可被裸模块加载。

## 四、验收结果

单测（`packages/vue/src/useGuide.test.ts`，3/3）：

| 用例 | 断言 |
| --- | --- |
| 挂载后启动 | `active` 转 true、`total=2`、`index=0`、`step.content.title=第一步`、假 renderer 收到 `s1` |
| 同 id 同实例 | 卸载后外部 `getGuide()` 仍能 `next()`（renderer 收到 `s2`），而已卸载组件的 `index` 冻结在 0；重新挂载后 `index=1` |
| `disposeGuide` 后重建 | 新实例与旧实例不是同一个 |

浏览器（playwright `channel="msedge"`，`apps/demo-vue/`）：

| 项 | 结果 |
| --- | --- |
| 点击「开始引导」 | `active=true`、进度 `1 / 3`、步骤标题与气泡标题一致 |
| 「卸载面板」 | 页面显示「面板已卸载」，**气泡仍在（1 个）**，引导未停止 |
| 气泡「下一步」 | 进第 2 步；该步是 `action`，**next 按钮 `display:none`** |
| 实际点击 `#next` | 进第 3 步「第三步：发布」 |
| 点击「完成」 | 气泡数 0，`active` 变 false |
| 「挂回面板」 | 状态显示已结束；再点击「开始引导」→ `1 / 3` 重新开始 |
| 控制台 | `pageerror: []`、`console error: []` |

截图：`docs/assets/m6b-vue-1201-1650.png`。

## 五、三点实现说明

1. **遮罩会拦截面板上的点击**。验收脚本首次需在引导进行中切换面板，被 `.driver-overlay` 的
   SVG 拦截（playwright 报告 `subtree intercepts pointer events`）。该行为符合设计：遮罩应拦截
   目标之外的所有点击。脚本改用 `element.click()` 绕过命中测试，模拟程序化触发。
2. **示例页不能使用 TS 语法**。`apps/demo-vue/app.js` 由浏览器直接加载为裸 ESM，写入
   `import { type GuideFlow }` 会直接报 `Unexpected identifier 'GuideFlow'`，此类文件只能使用纯 JS。
3. **相对路径按当前 URL 解析**。示例页位于 `/apps/demo-vue/`，写作 `../packages/...` 会解析为
   `/apps/packages/...`（404）。dev server 的根为仓库根，因此静态资源统一使用 `/packages/...`。

## 六、已知限制

- 仅实现 Vue 3。React 需另行编写约 15 行薄转发（同样采用「实例在外、监听在内」的结构），
  本版不做，以避免为对称性先行定义未经验证的 API。
- `useGuide` 不处理 SSR 首屏的水合一致性：`active` 在服务端恒为 false，客户端取得便签后变为 true。
- 未实现「同一页多条引导排队」的调度，仍沿用内核既有语义：单页单流程。

## 七、下一步

- M6b 剩余：多分支流程（按真实需求确定 `when` 的结构）、React 示例。
- M7 候选：`@liuqinhang/store-http` 的参考后端、`localStore`（跨会话仅提示一次）。
