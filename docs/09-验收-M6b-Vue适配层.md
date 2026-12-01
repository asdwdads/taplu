# 09 · 验收：M6b Vue 适配层

> 2026-12-01。M6b 的第一件：`@taplu/vue`。目标不是「给 Vue 再写一份内核」，而是让同一条引导
> 活过组件卸载与路由切换，并且在组件里只是一组 `ref`。

## 一、要证明的四件事

1. `useGuide()` 返回的状态是响应式的：引导推进时 ref 跟着变。
2. 组件卸载后引导**继续**跑，只是不再更新（已卸载组件的）ref。
3. 重新挂载拿到的还是**同一个实例**，读到的是真实进度，而不是从第 1 步重来。
4. `vue` 与 `taplu` 都外置：IIFE 形态只有几 KB，页面先有全局 `Vue` 与 `TapLu` 就能用。

## 二、交付物

| 路径 | 说明 |
| --- | --- |
| `packages/vue/package.json` | `@taplu/vue`，`taplu` 为依赖、`vue` 为 peer + dev |
| `packages/vue/vite.config.ts` | 三形态 `vue.mjs` / `vue.cjs` / `vue.iife.js`，`external: ['taplu','vue']` |
| `packages/vue/src/useGuide.ts` | `getGuide` / `useGuide` / `disposeGuide`，模块级 `registry` |
| `packages/vue/src/index.ts` | 出口 |
| `packages/vue/src/useGuide.test.ts` | 3 个用例（见下） |
| `apps/demo-vue/index.html` | 不打包的示例：importmap 指到 `/packages/vue/dist/vue.mjs` 与 `/node_modules/vue/dist/vue.esm-browser.prod.js` |
| `apps/demo-vue/app.js`、`vue-demo.css` | 面板组件（可卸载）+ 被引导的假页面 |
| `scripts/verify-iife.mjs` | 增加 `@taplu/vue` 三产物校验与全局 `TapLuVue` 断言 |

## 三、怎么跑

```bash
cd C:/Users/liule/Desktop/MavenProject/taplu
node scripts/dev-server.mjs
# 示例：http://127.0.0.1:4173/apps/demo-vue/
```

页面刻意不打包：`<script type="importmap">` 把 `vue`、`taplu`、`@taplu/vue` 都指到本地 ESM
产物，等于在浏览器里同时验证「ESM 产物能被裸模块加载」这件事。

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
| 点「开始引导」 | `active=true`、进度 `1 / 3`、步骤标题与气泡标题一致 |
| 「卸载面板」 | 页面显示「面板已卸载」，**气泡仍在（1 个）**，引导没停 |
| 气泡「下一步」 | 进第 2 步；该步是 `action`，**next 按钮 `display:none`** |
| 真点 `#next` | 进第 3 步「第三步：发布」 |
| 点「完成」 | 气泡数 0，`active` 变 false |
| 「挂回面板」 | 状态显示已结束；再点「开始引导」→ `1 / 3` 重新开始 |
| 控制台 | `pageerror: []`、`console error: []` |

截图：`docs/assets/m6b-vue-1201-1650.png`。

## 五、三个值得记的点

1. **遮罩会吃掉面板上的点击**。验收脚本第一次想在引导进行中切面板，被 `.driver-overlay` 的
   SVG 拦住（playwright 报 `subtree intercepts pointer events`）。这不是 bug：遮罩本来就该挡住
   目标之外的一切。脚本改用 `element.click()` 绕过命中测试来模拟「程序化触发」。
2. **示例页不能用 TS 语法**。`apps/demo-vue/app.js` 是浏览器直接加载的裸 ESM，写了
   `import { type GuideFlow }` 会直接 `Unexpected identifier 'GuideFlow'`——这类文件只能写纯 JS。
3. **相对路径会跟着 URL 走**。示例页在 `/apps/demo-vue/`，写 `../packages/...` 会解析成
   `/apps/packages/...`（404）。dev server 的根是仓库根，所以静态资源一律用 `/packages/...`。

## 六、已知限制

- 只做了 Vue 3。React 需要另写 15 行左右的薄转发（同样的「实例在外、监听在内」结构），
  本版不做，避免为了对称而先造一个没验证过的 API。
- `useGuide` 不管 SSR 首屏的水合一致性：`active` 在服务端恒为 false，客户端拿到便签后会自己变 true。
- 没有做「同一页两条引导排队」的调度，仍是内核既有语义：单页单 flow。

## 七、下一步

- M6b 剩余：多分支 flow（等真实需求定 `when` 的形状）、React 示例。
- M7 候选：`@taplu/store-http` 的参考后端、`localStore`（跨会话只弹一次）。
