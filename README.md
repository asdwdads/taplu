# TapLu · 踏路

> 给任何网页加一层「一步步教用户怎么操作」的引导。一个 JS 文件 + 一份 JSON，零部署。

<p>
  <img alt="license" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg">
  <img alt="status" src="https://img.shields.io/badge/status-v0.1%20in%20design-orange.svg">
  <img alt="deps" src="https://img.shields.io/badge/runtime%20deps-0-brightgreen.svg">
  <img alt="formats" src="https://img.shields.io/badge/formats-ESM%20%7C%20CJS%20%7C%20IIFE-8a2be2.svg">
</p>

**中文** ｜ [English](docs/README.en.md)（待补）

---

## 这是什么

TapLu 是一个**页面内交互式引导**的运行时：你把「先点这里、再填这个、然后点发布」写成一份 JSON，它负责在真实页面上高亮元素、挡住其余部分、弹出解说、等用户真的点了才走下一步。

它不假装自己是平台：没有后台、没有数据库、不用注册账号、不用 Docker。配置从哪来由你决定——一起来的 `memoryStore(flow)`，或者你自己的接口 `httpStore('/api/guides')`。

**当前状态：M4（可视化配置台）、M4b（锚点健康度排行）、M5（演示站与文档）、M6a（跨页编辑与 iframe 预览）、M6b（Vue 适配层）、M7a（只教一次）、M7b（参考后端）已跑通。** 契约见 [docs/01-契约-数据模型与API.md](docs/01-契约-数据模型与API.md)，验收记录见 [docs/02-验收-M1内核.md](docs/02-验收-M1内核.md)、[docs/03-验收-M2跨页.md](docs/03-验收-M2跨页.md)、[docs/04-验收-M3拾取器.md](docs/04-验收-M3拾取器.md)、[docs/05-验收-M4配置台.md](docs/05-验收-M4配置台.md)、[docs/06-验收-M4b锚点健康度.md](docs/06-验收-M4b锚点健康度.md)、[docs/07-验收-M5门面.md](docs/07-验收-M5门面.md)、[docs/08-验收-M6跨页与iframe.md](docs/08-验收-M6跨页与iframe.md)、[docs/09-验收-M6b-Vue适配层.md](docs/09-验收-M6b-Vue适配层.md)、[docs/10-验收-M7a只教一次.md](docs/10-验收-M7a只教一次.md)、[docs/11-验收-M7b参考后端.md](docs/11-验收-M7b参考后端.md)。现在能做的：一份 JSON + 一个 `<script>`，在真实页面上高亮元素、弹解说、只在用户真点了目标才走下一步、元素改版时沿候选链降级；一条引导走完可以在**下一页接着放**（`sessionStorage` 便签，30 分钟窗口）；写教程时不用手写选择器，`pickElement()` 点一下元素就把候选链采回来；配置台 `@taplu/builder` 往页面里挂一个浮动抽屉，拾取 → 填文案 → 立即预览 → 导出或粘贴导入，草稿存在本机；面板里能直接写「走完之后接着教下一页」（flow key + 路径 + 是否带上状态），跨页不再需要手改 JSON；预览走过的每一步都会记下「第几顺位命中」，面板里的**锚点健康度**把「首选已失效、只靠兜底撑着」的步骤排到最前面。被引导的页面在**同源 iframe** 里也能配置与预览——配置台会往 iframe 注入一份播放器，让遮罩画在它自己的文档里。0.1.0 之前请勿在生产环境依赖。

想直接看效果：`node scripts/dev-server.mjs`，打开 `http://127.0.0.1:4173/apps/demo/` —— 门面页、一条真的跨页引导（`apps/demo/tour/create.html` → `settings.html`）、配置台（`apps/demo/builder.html`）、iframe 里的配置与预览（`apps/demo/builder-frame.html`）、Vue 示例（`apps/demo-vue/`）、只教一次（`apps/demo/once.html`）、服务端记录（`apps/demo/server.html`，需先跑 `node apps/store-server/server.mjs`）、文档（`apps/demo/docs.html`）都在那里。

---

## 为什么又造一个

写教程的三种死法：

1. **截图教程**——产品一改版，图就过期了，而且用户根本不看文档。
2. **录屏/GIF**——只能看不能做，用户看完还是卡在同一步。
3. **在代码里硬编码一套引导**——第一次能跑，第二次产品改结构就断，且换一个系统要重写。

市面上已有的东西，两条路都走偏了：

| 类型 | 代表 | 问题 |
|---|---|---|
| SaaS 平台 | Userflow、Appcues | 数据在别人服务器、按 MAU 收费、要埋 SDK 和账号体系 |
| 开源平台 | [Usertour](https://github.com/usertour/usertour) | 自托管要 Docker + 数据库 + 账号，仍然是一整个平台；`ee` 目录另有许可 |
| 前端库 | [driver.js](https://driver.js.org)、[Intro.js](https://introjs.com)、[Shepherd](https://shepherdjs.dev) | 只能玩**当前页面上已经存在**的元素；跨页就断；元素一改版就找不到，报错还得你自己兜 |

TapLu 想占的位置是这中间那一格：**库的部署成本，平台的能力边界**。

---

## 它长什么样

> 演示 GIF 待补（`docs/assets/demo.gif`）。在能跑之前不放假的截图。

一个引导步骤由这些东西组成：

```jsonc
{
  "id": "click-upload",
  "target": {                       // 目标元素：不是一条写死的选择器，而是一条候选链
    "candidates": [
      { "kind": "attr", "expr": "data-guide=\"upload\"", "weight": 100 },
      { "kind": "id",   "expr": "wz-drop",               "weight": 80 },
      { "kind": "text", "expr": "点击或拖拽 Excel 到这里", "weight": 40 }
    ],
    "expect": { "tag": "div" }
  },
  "placement": "bottom",
  "content": {
    "title": "先上传你的表格",
    "body": "第一行要是表头，日期和姓名各占一列就行。",
    "blocks": [{ "type": "image", "src": "/guide/upload.png" }]
  },
  "highlight": { "mask": true, "padding": 8, "radius": 10, "pulse": true },
  "advance": {
    "mode": "action",                 // 必须真的操作了才走
    "action": { "event": "change", "target": "@self", "timeoutMs": 20000, "onTimeout": "skip" }
  },
  "allow": { "skip": false, "previous": true, "clickOutside": "block", "close": true }
}
```

`allow` 那几行合起来就是「只能点下一步才能继续」：`skip:false` + `clickOutside:'block'` + `close:false`。

---

## 三分钟上手

### 方式一：HTML 里一行 `<script>`

任何后端都行——PHP、Java、Django、静态站、甚至一个挂在别人系统里的 iframe：

```html
<link rel="stylesheet" href="https://unpkg.com/taplu/dist/taplu.css">
<script src="https://unpkg.com/taplu/dist/taplu.iife.js"></script>

<script>
  var flow = { schemaVersion: 1, key: 'publish', version: 1, steps: [
    { id: 'welcome', placement: 'center', content: { title: '先看三步', body: '上传 → 设置 → 发布' } },
    { id: 'upload', target: { candidates: [
        { kind: 'attr', expr: 'data-guide="upload"', weight: 100 },
        { kind: 'id', expr: 'drop-zone', weight: 80 }
      ] }, content: { title: '第一步：传名单', body: '第一行是表头' } }
  ] }

  var guide = TapLu.createGuide({
    store: TapLu.createMemoryStore({ flows: [flow] }),
    renderer: TapLu.driverRenderer(),
    router: TapLu.createBrowserRouter()
  })

  guide.start('publish')
</script>
```

全局变量就是 `TapLu`，没有别的依赖，也不需要构建工具。

### 方式二：npm + Vue / React

```bash
pnpm add taplu
```

```js
import {
  createGuide, driverRenderer, createMemoryStore, createBrowserRouter,
} from 'taplu'

const guide = createGuide({
  store: createMemoryStore({ flows: [flow] }),
  renderer: driverRenderer(),
  router: createBrowserRouter(),
  theme: { primary: '#2563eb' },
})

guide.start('publish')
guide.on('step', ({ state, resolved }) => { /* 一行转成 ref 就行 */ })
guide.on('end', ({ reason }) => { /* 只有 reason === 'done' 才该写"已完成" */ })
```

**TapLu 只做薄包装，不绑框架。** 内核是纯 TS + DOM，零框架依赖，事件回调带完整快照（`{ index, total, step, canPrev, canNext }`）。

### 方式三：Vue 3 里用 `useGuide`

```bash
pnpm add taplu @taplu/vue
```

```vue
<script setup>
import { useGuide } from '@taplu/vue'

const { active, index, total, step, start } = useGuide({
  id: 'publish',      // 同一条引导在所有页面共用这个 id
  store, renderer,    // 和 createGuide 一样的参数
})

onMounted(() => start('publish'))
</script>
```

```js
// 组件外（路由守卫、全局命令条）
import { getGuide } from '@taplu/vue'
getGuide({ id: 'publish' })?.next()
```

适配层只做一件事：**把实例放在组件外面**。组件卸载只摘监听，引导继续等下一页——跨页续播因此不会被框架生命周期切断。示例见 `apps/demo-vue/`（不打包，浏览器直接加载 ESM 产物）。

### 「只教一次」怎么写

```js
const store = TapLu.createLocalStore({ flows: [flow] })   // localStorage，跨会话
const guide = TapLu.createGuide({ store, renderer: TapLu.driverRenderer() })

guide.startOnce('publish')     // 没看过才教；看过返回 false，一个像素都不画
guide.start('publish')         // 用户点「重看一遍」走这里，不受记录限制
store.reset('publish')         // 「清记录」＝重新当新用户
```

看得到的效果：`apps/demo/once.html`（第一次进来自动教三步，刷新后不再弹，点「清掉记录」又变新人）。

### 按人记：换成服务端

localStorage 只认设备。要让记录跟着账号走，把 store 换成 `createHttpStore()`，指向自己的接口：

```js
const store = TapLu.createHttpStore({
  baseUrl: '/api/guides',
  headers: { 'x-taplu-user': userId }   // 真实项目里由服务端从会话读取
})
```

六个端点的约定见契约第 4 节。仓库里带了一份零依赖的参考实现，可以直接跑起来看：

```bash
node apps/store-server/server.mjs          # 等价于 pnpm serve:api
# http://127.0.0.1:4180/apps/demo/server.html
```

### 写教程时：点元素，不用手写选择器

```js
// 在真实页面上点一下要讲的元素，候选链自动采回来并立刻回验
const picked = await pickElement()          // 点不到（Esc）返回 null
if (picked) {
  const step = toStep(picked.element, { content: { title: '第一步：传名单' } })
  steps.push(step)                          // step.target 里已经是 4~5 条候选
}
```

按住 `Alt` 点选可以精确到最里层元素；不按则提升到最近的 `data-guide` 容器——
因为作者标了 `data-guide`，就是想讲那整块。

### 不想手写 JSON：挂上配置台

```html
<link rel="stylesheet" href="https://unpkg.com/taplu/dist/taplu.css" />
<link rel="stylesheet" href="https://unpkg.com/@taplu/builder/dist/builder.css" />
<script src="https://unpkg.com/taplu/dist/taplu.iife.js"></script>
<script src="https://unpkg.com/@taplu/builder/dist/builder.iife.js"></script>
<script>
  // 页面右侧会多出一个抽屉：拾取元素 → 填文案 → 预览 → 导出 JSON
  const builder = TapLuBuilder.createBuilder({ name: '发布一条查询', key: 'publish' })
  builder.on('pick', ({ index, target }) => console.log('第', index + 1, '步', target.candidates[0]))
</script>
```

配置台是**注入到页面里的浮动抽屉**，不是 iframe 后台：driver.js 只能在它所在的
document 里画遮罩。若要配置 iframe 里的页面，就把 `frame` 交给它——它会往 iframe
注入一份 `taplu.iife.js` 与 `taplu.css`，让播放器在那边自己画。代价是它和被引导的页面同源同窗口，
好处是「拾取 → 填文案 → 立刻预览」是一条闭环，不用来回切换。

---

## 能做什么

| 能力 | 状态 |
|---|---|
| 高亮元素 + 遮住其余区域（可配颜色、内边距、圆角、呼吸动画） | 已实现 |
| 介绍框：标题 + 正文 + 图片/视频/富文本块 | 已实现 |
| 位置：上/下/左/右/自动/居中 | 已实现 |
| 只许点「下一步」（禁跳过、禁点外部、禁 ESC） | 已实现 |
| 是否显示「上一步」、是否允许跳过/关闭 | 已实现 |
| **必须真的操作**：监听点击/输入/变化/路由跳转，超时按策略跳过、中止或只提醒一次 | 已实现 |
| **选择器自愈**：候选链逐级降级，全落空时上报 miss 而不是炸掉页面 | 已实现 |
| 进度记录：内存 store 记下完成/跳过到哪一步，miss 也能收 | 已实现 |
| **跨页续播**：flow 之间用 `next` 串联，`sessionStorage` 便签 30 分钟窗口，`resume()` 一句接上 | 已实现 |
| **元素点选器**：在页面里直接点元素生成步骤，不装浏览器扩展 | 已实现 |
| **配置台**：`@taplu/builder` 注入目标页的浮动抽屉，拾取 → 填文案 → 预览 → 导出 / 粘贴导入，草稿存 `localStorage` | 已实现 |
| **锚点健康度**：每步上报命中顺位，`summarizeHits()` 排出「哪几步在靠兜底、哪几步已经挂了」，配置台里直接看 | 已实现 |
| **配置台写跨页**：面板里填「下一页 flow key + 路径 + 是否带状态」，导出即 `next` | 已实现 |
| **同源 iframe 内的配置与预览**：拾取与预览都在 iframe 的文档里，播放器由配置台注入 | 已实现 |
| **Vue 3 适配层**：`@taplu/vue` 的 `useGuide()` 把状态映射成 ref，实例在组件外，卸载不断引导 | 已实现 |
| **只教一次**：`createLocalStore()` 把「教过没有」记在 localStorage，配 `startOnce()` 就是首次进来才教；`flow.version` 一变旧记录作废 | 已实现 |
| **服务端记录**：`createHttpStore()` 对接六个端点；仓库内附零依赖参考后端，按用户隔离，换设备仍认得 | 已实现 |
| 小程序 `<web-view>` 内的引导 | 契约已定 |
| 无障碍（焦点陷落、`aria-live`、键盘操作） | 待设计 |
| 多语言文案 | 待设计 |

「状态」这一栏写「已实现」代表 playground 里跑过并留了截图、「契约已定」代表设计定稿但还没写，「待设计」代表还没想清楚——不做进度表演。

---

## 跟别人比，差在哪

**① 选择器不是一条，是一条链。**
点选器记录元素时，不只记一条 `div.a > div:nth-child(3) > button`，而是同时记住 `data-guide`、`id`、`aria-label`、稳定文本、结构路径。产品改版后结构变了，前面的候选失效，后面的接上——引导不会一声不响地断在半路。真的全失效了，它会**上报**（哪一步、哪个页面、试过哪些选择器），而不是只在控制台打一行没人看的 warn。

竞品的做法通常是让你手动写 `data-tour="step-2"` 并祈祷后人别删。我们把这件事反过来：**断链是产品迭代的必然，把它变成可观测的数据才是解法。**

**② 零部署。** 平台级的竞品要你 `docker compose up` 起一套服务，还要建账号、配项目、装 SDK。TapLu 是「下载一个文件、写一份 JSON」。

**③ 拾取器在页面里，不在浏览器扩展里。** Usertour 的 OpenPicker 是 Chrome 扩展（装扩展 → 开新标签 → 回填配置），我们是 `guide.enterPickMode()`，点一下就生成步骤。

**④ iframe / web-view 是一等公民。** 企业后台大量活在小程序 `<web-view>` 和 iframe 里，那些「在顶层窗口找元素」的方案在那里全废。

**⑤ 中文场景。** 文案排版、直出国内 CDN、离线可用、不需要翻墙。

---

## 设计原则

1. **绝不阻断宿主页面。** 引导自己出错（元素找不到、JSON 格式不对、主题色写错）时，最坏结果是不出现，不是白屏。所有内部异常 `try/catch` 后 `console.warn` 并与宿主无关。
2. **绝不锁死用户。** 除非配置明确要求「只能点下一步」，用户永远有路可退——`ESC`、点遮罩、关按钮。
3. **数据坏了不白屏。** JSON 校验失败 → 不播放 + 一条清晰的报错，页面照常能用。
4. **一页一 flow。** 同一页面同时只播放一条，其余排队。
5. **只有真的走完才写「已完成」。** 中途关闭不算，避免用户下次再也不弹。

---

## 架构

```
            宿主页面（HTML / Vue / React / iframe / web-view）
                              │
                    ┌─────────▼──────────┐
                    │   controller       │  生命周期、队列、跨页、进度
                    └────┬──────────┬────┘
                         │          │
              ┌──────────▼──┐   ┌───▼──────────┐
              │  resolver   │   │  renderer    │   ← driver.js 在这里（可替换）
              │ 候选链自愈  │   │ 遮罩/气泡/滚动│
              └──────┬──────┘   └──────────────┘
                     │
        ┌────────────▼─────────────┐
        │  store（你提供）          │  memory / localStorage / HTTP
        │  loadFlow saveProgress …  │
        └──────────────────────────┘
```

`renderer` 是一层接口（`mount/show/hide/destroy`），第一版用 [driver.js](https://driver.js.org)（MIT、零依赖）实现高亮与气泡；接口隔开意味着将来换自研渲染层不动上层一行。

代价写在明处：driver.js **已被打进产物**，所以 IIFE 是 61.25KB（gzip 21.01KB）、ESM 78.60KB（gzip 23.14KB），而不是「十几 KB 的小库」。我们认为这笔账划算——自己写一套稳定可靠的遮罩挖洞 + 气泡定位 + 滚动跟随，至少要踩两个月浏览器差异。想甩掉它，实现一个二十行的自定义 `renderer` 即可。

> 顺带说明许可选择：`Intro.js` 与 `Shepherd.js` 16.x 都是 **AGPL-3.0**，商业项目引入会有传染风险，因此**不引入、不参考其源码**。TapLu 内核用 Apache-2.0（带专利授权），第三方只碰 MIT。

---

## 路线图

- [x] 数据模型与运行时 API 契约（[docs/01](docs/01-契约-数据模型与API.md)）
- [x] **M0 脚手架**：pnpm workspace + Vite 多入口 + TS + ESLint，三产物（ESM/CJS/IIFE）与 `taplu.css` 可出，`apps/playground` 纯 `<script>` 验收
- [x] **M1 内核**：resolver（候选链自愈）+ controller（推进/必须真操作/进度）+ driver.js renderer + memoryStore，`<script>` 能跑完一条四步骤引导，且删掉 `data-guide` 后自动降级到第二候选
- [x] **M2 跨页**：flow 用 `next` 串联、`sessionStorage` 便签与进度、`httpStore`、`createBrowserRouter()`；playground 拆成两页，第 1 页结束后第 2 页自动续上
- [x] **M3 拾取器**：`pickElement()` 页内点选元素，按 `data-guide` → `id` → `name` → 文案 → 结构路径采出候选链，采集即回验；playground 里点三个元素即可生成可运行的 JSON
- [x] **M4 builder**：`@taplu/builder` 配置台——注入目标页面的浮动抽屉，点元素成步骤、填文案与推进规则、一键预览（预览里 action 步骤同样必须真点），导出 JSON / 粘贴导入，草稿存 `localStorage`
- [x] **M4b 锚点健康度**：`reportHit` 上报命中顺位 + `summarizeHits()` 聚合 + 配置台「健康度」排行；playground 删掉 `data-guide`／整块删元素后，降级与落空都能在排行里看到
- [x] **M5 门面**：演示站（`apps/demo/`：门面页、跨页真实引导、配置台挂载、文档页）；`useGuide` 适配层顺延到 M6
- [x] **M6a 跨页编辑与 iframe 预览**：配置台能写 `next`（flow key / 路径 / carryState）；`frame` 从「只能拾取」升级为「拾取 + 预览」，播放器与样式注入 iframe；跨 realm 的 `instanceof Element` 陷阱已修
- [x] **M6b 适配层**：`@taplu/vue`（`useGuide` / `getGuide` / `disposeGuide`）+ 不打包的 Vue 示例；`vue` 与 `taplu` 双外置
- [x] **M7a 只教一次**：`createLocalStore()`（localStorage，`flow.version` 变更即作废）+ `guide.startOnce()`；演示页 `apps/demo/once.html`
- [ ] **M6c 生态**：React 示例、多分支 flow（等真实需求定 `when` 的形状）
- [x] **M7b 参考后端**：`apps/store-server/`（零依赖，六个端点 + 静态服务），演示页 `apps/demo/server.html`

验收样例不用玩具页面：拿真实系统的「新建查分活动 → 设置 → 发布」这条线跑通。

---

## 名字

**Tap**（点）+ **Lu**（路）：点着点着，路就出来了。中文写作**踏路**。

---

## 参与

- 提 Bug / 要功能：用 [Issue 模板](.github/ISSUE_TEMPLATE)
- 改代码：先看 [CONTRIBUTING.md](CONTRIBUTING.md)，PR 前请跑 `pnpm lint && pnpm test`
- 交流请遵守 [行为准则](CODE_OF_CONDUCT.md)
- 安全问题请走私密渠道，见 [SECURITY.md](SECURITY.md)

## 许可

[Apache-2.0](LICENSE) © TapLu contributors
