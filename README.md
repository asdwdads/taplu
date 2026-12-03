# TapLu · 踏路

> 在任意网页上播放分步操作引导。一个 JavaScript 文件与一份 JSON 配置，无需部署后端。

<p>
  <img alt="license" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg">
  <img alt="status" src="https://img.shields.io/badge/status-v0.1%20in%20design-orange.svg">
  <img alt="deps" src="https://img.shields.io/badge/runtime%20deps-0-brightgreen.svg">
  <img alt="formats" src="https://img.shields.io/badge/formats-ESM%20%7C%20CJS%20%7C%20IIFE-8a2be2.svg">
</p>

**中文** ｜ [English](docs/README.en.md)（待补）

---

## 线上入口

不需要安装任何东西，链接直接可看：

| 用途 | 地址 |
| --- | --- |
| 官网：能力说明与两种接入代码 | https://asdwdads.github.io/taplu/ |
| 文档：CDN / npm 接入、加步骤的三种方式 | https://asdwdads.github.io/taplu/docs.html |
| 跨页真实引导示例 | https://asdwdads.github.io/taplu/tour/create.html |
| 可视化配置台（点元素生成步骤） | https://asdwdads.github.io/taplu/builder.html |
| Vue 3 示例 / React 18 示例 | https://asdwdads.github.io/taplu/demo-vue/ ｜ https://asdwdads.github.io/taplu/demo-react/ |
| 给 AI 与爬虫的结构化入口（llms.txt） | https://asdwdads.github.io/taplu/llms.txt |
| 源码与问题反馈 | https://github.com/asdwdads/taplu |

线上站点由 `.github/workflows/pages.yml` 在每次推送时构建并发布，来源是 `apps/demo/` 的演示页与三包产物，站点入口见 `scripts/build-site.mjs`；构建方式、校验清单与子路径注意事项见 [docs/14-部署-GitHubPages.md](docs/14-部署-GitHubPages.md)。

## 品牌标记

标记是一条三格步骤条：两侧是被引导走到的步骤，中间一格加高且为实色，表示「当前正教到第几步」。Tap + Lu 即「点一下，往前走一步」。几何全部落在 96 网格上：三根竖条 `宽 13 · 圆角 6.5`，柱心 16 / 48 / 80，中格高 45、两侧高 33 并取 45% 不透明度。

矢量源与常用尺寸都在 `brand/`：`logo-mark.svg`（主标记，含框）、`logo-mark-plain.svg`（无框，16～24px 用）、`logo-mark-dark.svg`（深色底反白）、`logo-mark-mono.svg`（单色）、`logo-lockup.svg`（横排锁版）、`favicon.svg` / `favicon.ico` / `icon-16…512.png`。构造、尺寸档与误用示例见线上规范页 https://asdwdads.github.io/taplu/brand/spec.html ，源文件是 `brand/spec.html`。

---

## 这是什么

TapLu 是页面内交互式引导的运行时。将操作顺序写成一份 JSON，它在真实页面上高亮目标元素、遮挡其余区域、显示说明，并在用户完成指定操作后进入下一步。

TapLu 不包含平台侧组件：没有后台、数据库、账号体系，也不需要 Docker。引导配置的来源由接入方决定：随包提供的 `memoryStore(flow)`，或自建接口的 `httpStore('/api/guides')`。

**已发布：`@liuqinhang/taplu@0.1.1`（预发布，`latest` 与 `next` 同指）。** 引入方式见 [docs/13-接入-CDN与npm.md](docs/13-接入-CDN与npm.md)。

**当前状态：M4（可视化配置台）、M4b（锚点健康度排行）、M5（演示站与文档）、M6a（跨页编辑与 iframe 预览）、M6b（Vue 适配层）、M6c（步骤级分支与 React 示例）、M7a（只教一次）、M7b（参考后端）已跑通。** 契约见 [docs/01-契约-数据模型与API.md](docs/01-契约-数据模型与API.md)，中文用词基准见 [docs/00-术语表.md](docs/00-术语表.md)，验收记录见 [docs/02-验收-M1内核.md](docs/02-验收-M1内核.md)、[docs/03-验收-M2跨页.md](docs/03-验收-M2跨页.md)、[docs/04-验收-M3拾取器.md](docs/04-验收-M3拾取器.md)、[docs/05-验收-M4配置台.md](docs/05-验收-M4配置台.md)、[docs/06-验收-M4b锚点健康度.md](docs/06-验收-M4b锚点健康度.md)、[docs/07-验收-M5门面.md](docs/07-验收-M5门面.md)、[docs/08-验收-M6跨页与iframe.md](docs/08-验收-M6跨页与iframe.md)、[docs/09-验收-M6b-Vue适配层.md](docs/09-验收-M6b-Vue适配层.md)、[docs/10-验收-M7a只教一次.md](docs/10-验收-M7a只教一次.md)、[docs/11-验收-M7b参考后端.md](docs/11-验收-M7b参考后端.md)、[docs/12-验收-M6c分支与React示例.md](docs/12-验收-M6c分支与React示例.md)、[docs/20-健壮性测试报告.md](docs/20-健壮性测试报告.md)、[docs/21-验收-全链路.md](docs/21-验收-全链路.md)、[docs/22-并发编辑与冲突.md](docs/22-并发编辑与冲突.md)。管理端的接入方式见 [docs/18-管理端-接入与参考实现.md](docs/18-管理端-接入与参考实现.md)。当前能力：一份 JSON 加一个 `<script>` 即可在真实页面上高亮元素、显示说明、要求用户完成指定操作后才进入下一步，并在元素改版时沿候选链降级；一条引导走完可以在**下一页接着放**（`sessionStorage` 便签，30 分钟窗口）；写教程时不用手写选择器，`pickElement()` 点一下元素就把候选链采回来；配置台 `@liuqinhang/builder` 往页面里挂一个浮动抽屉，拾取 → 填文案 → 立即预览 → 导出或粘贴导入，草稿存在本机；面板里能直接写「走完之后接着教下一页」（flow key + 路径 + 是否带上状态），跨页不再需要手改 JSON；预览走过的每一步都会记下「第几顺位命中」，面板里的**锚点健康度**把「首选已失效、只靠兜底撑着」的步骤排到最前面。对被引导页面位于**同源 iframe** 内的场景，配置台会向 iframe 注入播放器，使遮罩渲染在所在文档中，配置与预览均可用。接口已冻结到 `schemaVersion: 1`；`1.x` 之前仅新增字段。 包已发布到 npm：`@liuqinhang/taplu`、`@liuqinhang/builder`、`@liuqinhang/vue`（三包同为 `0.1.1`），可直接用 unpkg 引入试用；步骤配置可挂配置台点元素生成，不必手写 JSON。气泡已按对话框语义标注（`role="dialog"`、`aria-labelledby`/`aria-describedby`），Tab 焦点锁在气泡内，Esc 关闭后焦点回到触发元素，并遵循系统的「减少动态效果」设置；配置台支持撤销与重做（含快捷键）与拖拽排序；单元测试带覆盖率门禁（低于阈值 CI 直接失败）；全部公开接口列在 [API 参考](https://asdwdads.github.io/taplu/api.html)。

想直接看效果：`node scripts/dev-server.mjs`，打开 `http://127.0.0.1:4173/apps/demo/` —— 门面页、一条真的跨页引导（`apps/demo/tour/create.html` → `settings.html`）、配置台（`apps/demo/builder.html`）、iframe 里的配置与预览（`apps/demo/builder-frame.html`）、Vue 示例（`apps/demo-vue/`）、React 示例（`apps/demo-react/`，含分支）、只教一次（`apps/demo/once.html`）、退出方式（`apps/demo/exit.html`）、服务端记录（`apps/demo/server.html`，需先跑 `node apps/store-server/server.mjs`）、文档（`apps/demo/docs.html`）、API 参考（`apps/demo/api.html`）、**引导管理参考后台**（`apps/demo/admin.html`，需先跑参考后端）都在那里。

---

## 为什么又造一个

自行编写教程的三种常见失效方式：

1. **截图教程**：界面改动后图示即失效，且用户通常不会阅读文档。
2. **录屏与 GIF**：只可观看、无法操作，用户看完仍停在同一处。
3. **在代码中硬编码引导**：首次可用，界面结构变动后即中断，迁移到其他系统需重写。

现有方案分为两类，各有其局限：

| 类型 | 代表 | 问题 |
|---|---|---|
| SaaS 平台 | Userflow、Appcues | 数据存放于服务商侧、按 MAU 计费、需引入 SDK 并建立账号体系 |
| 开源平台 | [Usertour](https://github.com/usertour/usertour) | 自托管需 Docker、数据库与账号体系，仍属完整平台；`ee` 目录另有许可 |
| 前端库 | [driver.js](https://driver.js.org)、[Intro.js](https://introjs.com)、[Shepherd](https://shepherdjs.dev) | 仅作用于**当前页面已存在**的元素；跨页中断；界面改动后无法定位，异常需接入方自行处理 |

TapLu 的定位介于两类方案之间：**库的部署成本，平台的能力边界**。

---

## 它长什么样

> 演示 GIF 待补（`docs/assets/demo.gif`）。在具备可运行版本之前，不放示意性截图。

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
    "title": "先上传表格",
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

`allow` 以下三项组合表示「只能点击下一步继续」：`skip:false` + `clickOutside:'block'` + `close:false`。

---

## 三分钟上手

### 方式一：HTML 里一行 `<script>`

适用于任意后端（PHP、Java、Django、静态站点），也可用于嵌入其他系统的 iframe：

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/taplu/dist/taplu.css">
<script src="https://unpkg.com/@liuqinhang/taplu/dist/taplu.iife.js"></script>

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

浏览器全局变量为 `TapLu`，无其他运行时依赖，也不需要构建工具。

### 方式二：npm + Vue / React

```bash
pnpm add @liuqinhang/taplu
```

```js
import {
  createGuide, driverRenderer, createMemoryStore, createBrowserRouter,
} from '@liuqinhang/taplu'

const guide = createGuide({
  store: createMemoryStore({ flows: [flow] }),
  renderer: driverRenderer(),
  router: createBrowserRouter(),
  theme: { primary: '#2563eb' },
})

guide.start('publish')
guide.on('step', (state, resolved) => { /* 实参依次是状态快照与当前步骤 */ })
guide.on('end', ({ reason }) => { /* reason: done / skipped / closed / error */ })
```

**TapLu 为薄包装层，不绑定框架。** 内核使用 TypeScript 与原生 DOM，无框架依赖；事件回调携带完整状态快照（`{ index, total, step, canPrev, canNext }`）。

### 方式三：Vue 3 里用 `useGuide`

```bash
pnpm add @liuqinhang/taplu @liuqinhang/vue
```

```vue
<script setup>
import { useGuide } from '@liuqinhang/vue'

const { active, index, total, step, start } = useGuide({
  id: 'publish',      // 同一条引导在所有页面共用这个 id
  store, renderer,    // 和 createGuide 一样的参数
})

onMounted(() => start('publish'))
</script>
```

```js
// 组件外（路由守卫、全局命令条）
import { getGuide } from '@liuqinhang/vue'
getGuide({ id: 'publish' })?.next()
```

适配层只负责一件事：**将实例置于组件之外**。组件卸载时仅移除监听，引导实例仍可延续到下一页，跨页续播不受框架生命周期影响。示例见 `apps/demo-vue/`（不经过打包，浏览器直接加载 ESM 产物）。

### 按条件走不同分支

步骤上写 `next`，按宿主提供的上下文选一条路；条件只支持受限表达式，不执行脚本：

```json
{
  "id": "role",
  "content": { "title": "确认账号类型" },
  "next": [
    { "when": "role === 'admin'", "stepId": "admin-only" },
    { "stepId": "teacher-only" }
  ]
}
```

```js
const guide = TapLu.createGuide({ store, renderer, context: { role: 'teacher' } })
guide.setContext({ role: 'admin' })   // 运行时切换，下一次步骤切换生效
```

命中 `stepId` 跳到该步骤，命中 `flowKey` 结束当前流程并交给另一条流程（与跨页续播同一套规则），两者都不写则结束流程；未命中任何分支时按顺序前进。可用运算符：`=== !== == != > < >= <=`、`&& || !` 与括号，取值来自上下文路径（如 `org.verified`）。示例见 `apps/demo-react/`。

### 「只教一次」怎么写

```js
const store = TapLu.createLocalStore({ flows: [flow] })   // localStorage，跨会话
const guide = TapLu.createGuide({ store, renderer: TapLu.driverRenderer() })

guide.startOnce('publish')     // 没看过才教；看过返回 false，一个像素都不画
guide.start('publish')         // 用户点「重看一遍」走这里，不受记录限制
store.reset('publish')         // 「清记录」＝重新当新用户
```

「看过」包括四种结束方式里的三种：走完（`done`）、主动跳过（`skipped`）、用 × 或 ESC 关闭（`closed`）；只有中途离开页面（`started`）会在下次接着教。要让每次进入都展示，把流程写成 `start: { once: false }`。

可直接观察的效果：`apps/demo/once.html`（首次进入自动播放三步，刷新后不再弹出，点击「清掉记录」后恢复为未观看状态）、`apps/demo/exit.html`（四种退出方式各自写入什么状态，一眼对照）。

### 按人记：换成服务端

localStorage 的记录只对应单台设备。若需按账号记录，改用 `createHttpStore()` 指向自建接口：

```js
const store = TapLu.createHttpStore({
  baseUrl: '/api/guides',
  headers: { 'x-taplu-user': userId }   // 真实项目里由服务端从会话读取
})
```

六个端点的约定见契约第 4 节。仓库内提供零依赖参考实现，可直接启动验证：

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

按住 `Alt` 点选可精确到最内层元素；不按 `Alt` 时提升到最近的 `data-guide` 容器，
因为标注 `data-guide` 即表示该容器为讲解对象。

### 不想手写 JSON：挂上配置台

```html
<link rel="stylesheet" href="https://unpkg.com/@liuqinhang/builder/dist/builder.css" />
<script src="https://unpkg.com/@liuqinhang/builder/dist/builder.iife.js"></script>
<script>
  // 页面右侧会多出一个抽屉：拾取元素 → 填文案 → 预览 → 导出 JSON
  const builder = TapLuBuilder.createBuilder({ name: '发布一条查询', key: 'publish' })
  builder.on('pick', ({ index, target }) => console.log('第', index + 1, '步', target.candidates[0]))
</script>
```

`builder.iife.js` 自带内核，一个脚本即可，不存在脚本顺序问题；漏引 `builder.css` 时会按脚本同目录自动补上。
排查「抽屉没出现」时加 `debug: true`，控制台会打印挂载尺寸；宽度为 0 说明样式没进来或挂载点被隐藏。

配置台是**注入页面的浮动抽屉**，不是 iframe 后台：driver.js 只能在自身所在的
文档内渲染遮罩。若被引导页面位于 iframe 内，将 `frame` 传给配置台，它会向 iframe
注入 `taplu.iife.js` 与 `taplu.css`，由播放器在该文档内渲染。该方式要求与目标页面同源、同窗口，
换取的是「拾取 → 填文案 → 立即预览」的完整闭环，无需切换窗口。

---

## 手写 JSON 时的自检

引导写错时最糟的结果不是报错，而是**安静地什么都不发生**：选择器拼错就整步跳过，事件名拼错就永远等不到，步骤 id 重复就悄悄覆盖。`validateFlow()` 在播放前把这类问题指出来，每条都带位置：

```js
const result = TapLu.validateFlow(json)
if (!result.ok) console.warn(TapLu.formatIssues(result))
// [错误] steps[2].advance.action：mode 是 action 时必须提供 action，否则这一步永远等不到推进
// [提醒] steps[1].target.candidates[0].expr：kind 是 attr 时，expr 要写成属性选择器，例如 [data-guide="upload"]
```

播放时也可以让内核自己把关：`createGuide({ validate: 'strict' })` 遇到阻断性问题直接拒播并触发 `onError`；缺省 `warn` 只打印、仍然尝试播放；`off` 关闭校验。

校验能拦住「结构写错」，拦不住「语义写错」——`[data-guide="uplod"]` 拼错一个字母在语法上完全合法，只能靠锚点健康度与页面回归发现。

配置台在「保存」与「导入 JSON」前都会自动跑同一套检查，问题直接列在面板里，不等到播放才发现。

---

| 能力 | 状态 |
|---|---|
| 高亮元素 + 遮住其余区域（可配颜色、内边距、圆角、呼吸动画） | 已实现 |
| 介绍框：标题 + 正文 + 图片/视频/富文本块 | 已实现 |
| 位置：上/下/左/右/自动/居中 | 已实现 |
| 只许点「下一步」（禁跳过、禁点外部、禁 ESC） | 已实现 |
| 是否显示「上一步」、是否允许跳过/关闭 | 已实现 |
| **必须真的操作**：监听点击/输入/变化/路由跳转，超时按策略跳过、中止或只提醒一次 | 已实现 |
| **选择器自愈**：候选链逐级降级，全落空时上报 miss 而不是炸掉页面 | 已实现 |
| **shadow DOM 里的锚点**：本层查不到时进入页面内的 shadow root 继续找（Web Components 页面同样可用） | 已实现 |
| **没有尺寸的锚点**：0×0 或被 `overflow: hidden` 裁掉的元素按「锚点不可用」降级，不会高亮成一个点 | 已实现 |
| **同一页面只放一处引导**：新引导开始前先收起页面上另一处，不留两套互相盖住的遮罩 | 已实现 |
| **跨标签页协调**：同一条流程在另一个标签页开始播放时，本页让出并记 `interrupted`——不算「看过」，下次还会教 | 已实现 |
| **并发编辑的版本校验**：保存时带上「基于哪一版」，服务端一条带条件的 update 即可拒绝覆盖；冲突时把当前版本返回给界面 | 已实现 |
| 进度记录：内存 store 记下完成/跳过到哪一步，miss 也能收 | 已实现 |
| **跨页续播**：flow 之间用 `next` 串联，`sessionStorage` 便签 30 分钟窗口，`resume()` 一句接上 | 已实现 |
| **元素点选器**：在页面里直接点元素生成步骤，不装浏览器扩展 | 已实现 |
| **配置台**：`@liuqinhang/builder` 注入目标页的浮动抽屉，拾取 → 填文案 → 预览 → 导出 / 粘贴导入，草稿存 `localStorage` | 已实现 |
| **锚点健康度**：每步上报命中顺位，`summarizeHits()` 排出「哪几步在靠兜底、哪几步已经挂了」，配置台里直接看 | 已实现 |
| **配置台写跨页**：面板里填「下一页 flow key + 路径 + 是否带状态」，导出即 `next` | 已实现 |
| **同源 iframe 内的配置与预览**：拾取与预览都在 iframe 的文档里，播放器由配置台注入 | 已实现 |
| **键盘与无障碍**：气泡是 `role="dialog"`，带标题/描述关联，Tab 在气泡内循环，Esc 关闭并把焦点还给触发元素，系统开启「减少动态效果」时不做动画 | 已实现 |
| **Vue 3 适配层**：`@liuqinhang/vue` 的 `useGuide()` 把状态映射成 ref，实例在组件外，卸载不断引导 | 已实现 |
| **只教一次**：`createLocalStore()` 把「教过没有」记在 localStorage，配 `startOnce()` 就是首次进来才教；`flow.version` 一变旧记录作废 | 已实现 |
| **一条流程跨多页**：步骤写 `route` 归页，本页只播属于本页的步骤；离开时留续播便签，到那一页从该继续的步骤接着放 | 已实现 |
| **步骤级分支**：`step.next` 按上下文（`role`、`plan` 等）决定跳到哪一步、或交给另一条流程；条件为受限表达式，不执行脚本 | 已实现 |
| **后台管理**：`createHttpAdminStore()` 四个端点（列表 / 保存 / 改状态 / 删除），草稿与已发布分离，保存不影响线上；参考后台 `apps/demo/admin.html` | 已实现 |
| **服务端记录**：`createHttpStore()` 对接六个端点；仓库内附零依赖参考后端，按用户隔离，换设备仍认得 | 已实现 |
| 小程序 `<web-view>` 内的引导 | 契约已定 |
| 无障碍（焦点陷落、`aria-live`、键盘操作） | 待设计 |
| 多语言文案 | 待设计 |

「状态」一列中，「已实现」表示在验收台中跑通并留有截图；「契约已定」表示设计已定稿、尚未实现；「待设计」表示设计未定。不标注夸大进度。

---

## 跟别人比，差在哪

**① 定位方式是一条候选链，而非单条选择器。**
拾取元素时不会只记录 `div.a > div:nth-child(3) > button` 这样的路径，而是同时记录 `data-guide`、`id`、`aria-label`、稳定文本与结构路径。界面改版导致前面的候选失效时，后续候选会接替，引导不会在无提示的情况下中断。全部候选失效时，它会**上报**（哪一步、哪个页面、尝试过哪些选择器），而不是仅在控制台输出一条警告。

常见做法是手动维护 `data-tour="step-2"` 这类属性，并要求后续改动不要删除。TapLu 的处理方式相反：**断链是产品迭代的必然结果，将其转化为可观测的数据才是解法。**

**② 无需部署。** 平台类方案需要 `docker compose up` 启动服务，并建立账号、配置项目、引入 SDK。TapLu 只需引入一个文件并编写一份 JSON。

**③ 拾取器运行在页面内，不依赖浏览器扩展。** Usertour 的 OpenPicker 为 Chrome 扩展（需安装扩展、新开标签、回填配置）；TapLu 使用 `guide.enterPickMode()`，在页面内点击元素即可生成步骤。

**④ iframe 与 web-view 属一等支持场景。** 企业后台大量运行在小程序 `<web-view>` 与 iframe 中，仅在顶层窗口查找元素的方案在该场景下不可用。

**⑤ 面向中文使用场景。** 中文排版、国内 CDN 直出、可离线运行、无需额外网络条件。

---

## 设计原则

1. **不阻断宿主页面。** 引导自身出错（元素未找到、JSON 格式错误、主题色取值非法）时，最坏结果为不显示，不会导致白屏。所有内部异常经 `try/catch` 后输出 `console.warn`，不影响宿主。
2. **不剥夺退出路径。** 除配置明确要求「只能点击下一步」的情况外，用户始终可通过 `ESC`、点击遮罩或关闭按钮退出。
3. **数据异常不影响页面。** JSON 校验失败时不播放引导，并给出明确错误信息，页面功能正常。
4. **单页单流程。** 同一页面同时只播放一条引导，其余排队等待。
5. **仅完整走完才记录为已完成。** 中途关闭不计入，避免后续不再弹出。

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
        │  store（由接入方提供）    │  memory / localStorage / HTTP
        │  loadFlow saveProgress …  │
        └──────────────────────────┘
```

`renderer` 是一层接口（`mount/show/hide/destroy`），当前版本使用 [driver.js](https://driver.js.org)（MIT、零依赖）实现高亮与气泡；接口隔离意味着后续替换为自研渲染层时，上层代码无需改动。`createGuide()` 不传 `renderer` 时默认就用它，传 `renderer: null` 则得到只跑状态机与存储、不绘制任何界面的实例。

代价需明确说明：driver.js **已打进产物**，IIFE 约 79.6KB（gzip 约 28KB）、ESM 约 104KB，不属于十几 KB 的轻量库。权衡结果是划算的——自行实现稳定的遮罩挖空、气泡定位与滚动跟随，通常需要数月处理浏览器差异。如需移除该依赖，实现一个约二十行的自定义 `renderer` 即可。

> 许可说明：`Intro.js` 与 `Shepherd.js` 16.x 均为 **AGPL-3.0**，商业项目引入存在传染风险，因此**不引入，也不参考其源码**。TapLu 内核采用 Apache-2.0（含专利授权），第三方依赖仅使用 MIT。

---

## 路线图

- [x] 数据模型与运行时 API 契约（[docs/01](docs/01-契约-数据模型与API.md)）
- [x] **M0 脚手架**：pnpm workspace + Vite 多入口 + TS + ESLint，三产物（ESM/CJS/IIFE）与 `taplu.css` 可出，`apps/playground` 纯 `<script>` 验收
- [x] **M1 内核**：resolver（候选链自愈）+ controller（推进/必须真操作/进度）+ driver.js renderer + memoryStore，`<script>` 能跑完一条四步骤引导，且删掉 `data-guide` 后自动降级到第二候选
- [x] **M2 跨页**：flow 用 `next` 串联、`sessionStorage` 便签与进度、`httpStore`、`createBrowserRouter()`；playground 拆成两页，第 1 页结束后第 2 页自动续上
- [x] **M3 拾取器**：`pickElement()` 页内点选元素，按 `data-guide` → `id` → `name` → 文案 → 结构路径采出候选链，采集即回验；playground 里点三个元素即可生成可运行的 JSON
- [x] **M4 builder**：`@liuqinhang/builder` 配置台——注入目标页面的浮动抽屉，点元素成步骤、填文案与推进规则、一键预览（预览里 action 步骤同样必须真点），导出 JSON / 粘贴导入，草稿存 `localStorage`
- [x] **M4b 锚点健康度**：`reportHit` 上报命中顺位 + `summarizeHits()` 聚合 + 配置台「健康度」排行；playground 删掉 `data-guide`／整块删元素后，降级与落空都能在排行里看到
- [x] **M5 门面**：演示站（`apps/demo/`：门面页、跨页真实引导、配置台挂载、文档页）；`useGuide` 适配层顺延到 M6
- [x] **M6a 跨页编辑与 iframe 预览**：配置台能写 `next`（flow key / 路径 / carryState）；`frame` 从「只能拾取」升级为「拾取 + 预览」，播放器与样式注入 iframe；跨 realm 的 `instanceof Element` 陷阱已修
- [x] **M6b 适配层**：`@liuqinhang/vue`（`useGuide` / `getGuide` / `disposeGuide`）+ 不打包的 Vue 示例；`vue` 与 `taplu` 双外置
- [x] **M7a 只教一次**：`createLocalStore()`（localStorage，`flow.version` 变更即作废）+ `guide.startOnce()`；演示页 `apps/demo/once.html`
- [x] **M6c 分支与 React 示例**：`step.next` 受限条件分支（`matchBranch` / `evaluateCondition`）+ `setContext()`；React 18 示例 `apps/demo-react/`（不引入适配层，`useEffect` 订阅事件）
- [x] **M7b 参考后端**：`apps/store-server/`（零依赖，六个端点 + 静态服务），演示页 `apps/demo/server.html`
- [x] **第二档（可用性与质量）**：键盘与无障碍（焦点管理、ARIA、减少动效）、配置台撤销重做与拖拽排序、覆盖率门禁（`--coverage` + 阈值，CI 同款）、手写 [API 参考页](https://asdwdads.github.io/taplu/api.html)

验收使用真实业务页面，而非示例页面：以「新建查分活动 → 设置 → 发布」这条实际流程跑通。

---

## 名字

**Tap**（点）+ **Lu**（路）：从点到路。中文名**踏路**。

---

## 参与

- 缺陷与功能请求：使用 [Issue 模板](.github/ISSUE_TEMPLATE)
- 修改代码：先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，PR 前请执行 `pnpm lint && pnpm test`
- 交流请遵守 [行为准则](CODE_OF_CONDUCT.md)
- 安全问题请通过私密渠道报告，见 [SECURITY.md](SECURITY.md)

## 许可

[Apache-2.0](LICENSE) © TapLu contributors
