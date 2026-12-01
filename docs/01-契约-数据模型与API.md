# 契约：数据模型与 API（v0.1 草案）

> 这是本项目的**契约文档**。代码照着它填，不照着代码改它。
> 项目定名 **TapLu**（中文「踏路」）：npm 包名 `taplu` + `@taplu/*`，浏览器全局变量 `TapLu`，仓库目录 `taplu/`。
> 本文档一句话定位：**一个包 + 一份 JSON，就能在任何网页上跑交互式引导；不装浏览器扩展、不部署后端、`<script>` 直用和 npm 导入同时成立。**

---

## 1. 边界：做什么，不做什么

### 做

- 内核：播放、步骤编排、目标解析（含自愈降级）、跨页续播、进度记录、错误兜底。
- Builder：在页面里点选元素生成步骤、配文案/图片/风格、实时预览、导入导出 JSON。
- 适配器：存储（localStorage / 内存 / REST）、渲染（driver.js）、路由（宿主路由钩子）。
- 双形态产物：ESM / CJS / IIFE。

### 不做（第一版）

- 不做账号体系、不做后台管理界面、不做「平台」。
- 不做 checklist / survey / banner / resource center（Usertour 那些）。若以后要，另起包，内核不掺。
- 不做 A/B、不做漏斗分析。只记「哪步看过、哪步卡住、哪步被跳过」。
- **包装策略：只做薄包装**（框架无关内核，主人 2026-11-30 定）。Vue/React 适配层不进第一版；但事件 API 必须按“能一行转 `ref`”的形状设计——回调带完整 `GuideState` 快照，不暴露内核内部对象（见 5.3）。

### 刻意的取舍

| 取舍 | 理由 |
|---|---|
| 引导内容用 JSON，不用代码生成 | JSON 可存、可 diff、可给运营改、可被 AI 生成 |
| 内核不解析 URL 判断“当前在哪个页面” | 宿主路由千奇百怪（history / hash / 小程序 web-view），由宿主注入 `router` 钩子 |
| 目标解析放内核，不放渲染层 | 换渲染器不该改变“找到哪个元素”的语义 |
| 未命中默认跳过而不是卡死 | 引导不能把用户锁死在页面里 |

---

## 2. 名词

| 词 | 含义 |
|---|---|
| **flow** | 一条引导线，例如「发布查询（普通）」。有 key、有步骤列表、有启动条件 |
| **step** | flow 里的一步：指向某个元素（或不指向）、显示一段说明、决定怎么进入下一步 |
| **target** | 步骤要指向的页面元素，用**候选选择器数组**表达（不是单条选择器，这是自愈的基础） |
| **advance** | 进入下一步的方式：点按钮 / 自动 / 等用户真操作（事件） |
| **store** | 存取 flow 和进度的适配器。内核不关心数据存在哪 |
| **renderer** | 负责画出来的适配器。默认实现基于 driver.js |
| **controller** | 全局单例，管生命周期、跨页、进度。框架无关 |

---

## 3. 数据模型

### 3.1 GuideFlow

```ts
interface GuideFlow {
  schemaVersion: 1
  key: string                 // 全局唯一，建议 kebab-case：publish-normal
  version: number             // 内容版本号，用于判断进度是否失效
  name: string                // 「发布查询（普通）」
  description?: string
  start: GuideStart
  theme?: Partial<GuideTheme> // 不填用默认主题
  steps: GuideStep[]          // 至少 1 步
  next?: GuideLink            // 跨页串联（见 3.5）
  meta?: Record<string, unknown>  // 宿主自定义，内核原样保留
}
```

### 3.2 GuideStart

```ts
interface GuideStart {
  route?: string                    // 只在这个路由下才可能启动，如 /next/create
  trigger: 'manual' | 'first-visit' | 'element' | 'event'
  element?: GuideTarget             // trigger=element 时：元素出现即启动
  event?: string                    // trigger=event 时：宿主 dispatch 的事件名
  once?: boolean                    // 默认 true：同一用户只自动弹一次
  delayMs?: number                  // 默认 0
  waitSeconds?: number              // 元素出现后延迟，Usertour 那种“先让人看一眼”
}
```

### 3.3 GuideStep

```ts
interface GuideStep {
  id: string
  // 指向元素。null/缺省 = 居中弹窗（无锚点，比如欢迎页）
  target?: GuideTarget | null
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto'  // 默认 auto
  content: GuideContent
  highlight?: GuideHighlight
  advance?: GuideAdvance
  allow?: GuideAllow
  // 这一步属于哪个路由。跨页时用它判断“该不该在这里显示”
  route?: GuideRouteMatch
  // 元素找不到时的行为
  onMiss?: 'skip' | 'center' | 'abort'   // 默认 skip
  // 宿主自定义字段，内核原样带回事件里
  meta?: Record<string, unknown>
}
```

### 3.4 GuideTarget（自愈的核心）

```ts
interface GuideTarget {
  // 候选选择器，按优先级从「最稳」到「最脆」排列。内核逐级尝试。
  candidates: GuideSelector[]
  // 命中后做一次内容校验，防止选到同名但不对的元素
  expect?: {
    tag?: string          // 'button'
    textIncludes?: string // '下一步'
  }
  // 期望命中数量。默认 {min:1,max:1}
  match?: { min: number; max: number }
  // 采集时的快照，仅用于上报与人工排查，不参与匹配
  snapshot?: {
    tag?: string
    text?: string
    rect?: { w: number; h: number }
    collectedAt?: string
  }
}

interface GuideSelector {
  kind: 'attr' | 'id' | 'name' | 'text' | 'path' | 'css'
  expr: string           // attr: 'data-guide="publish-btn"' 的完整属性选择器 / path: CSS 结构路径
  scope?: string         // 可选：在其内部查找，如 '.set-rail'
  weight?: number        // 可选覆盖默认优先级
}
```

**优先级默认顺序**（builder 生成时按这个排，开发者手写也建议按这个）：

```
data-guide / data-tour 属性  →  id  →  name  →  文本指纹  →  结构路径
   (最稳)                                            (最脆，兜底)
```

**为什么不是一条选择器**：结构路径只描述“元素今天在哪”，一次改版就断。候选链让它在断的时候自动降级，并且**把降级这件事上报出去**，让作者知道该补一个 `data-guide` 了。

### 3.5 跨页：GuideLink

一步之内不跨页。跨页靠 flow 之间串联：

```ts
interface GuideLink {
  flowKey: string          // 下一页接着播哪条
  route?: string           // 期望到达的路由，到达后才续播
  carryState?: boolean     // 默认 true：把 stepIndex 之外的状态（如“已完成第 X 步”）带过去
}
```

跨页续播规则（M2 已实现，代码在 `controller.ts` 的 `handoff()` 与 `resume()`）：

1. 当前 flow **正常走完**（`reason === 'done'`）且写了 `next` 时：
   - `next` 里的 `route` 没写，或者就是当前页 → **本页立刻接着放**下一条 flow；
   - 写了别的 `route` → 往 `sessionStorage` 写一张便签 `{flowKey, route, carry, at}`，等翻页再用。
2. 到了那一页，宿主调一句 `guide.resume()`（或传入 `router` 并保持 `autoResume` 默认开，路由变化时自动续）：
   `route` 匹配且窗口未过期 → 接着放，并**消费掉便签**（只能续一次）。
3. 窗口 30 分钟（`continueWindowMs` 可改，0 表示不过期），过期便签在读取时自动丢弃——避免用户第二天打开突然弹引导。
4. 宿主主动 `guide.start(key)` 时优先级高于续播：传了 key 就按传的来。
5. 路由匹配规则：`undefined`/空串 = 哪一页都算；以 `*` 结尾 = 前缀匹配（`/p/*` 命中 `/p/abc`）；其余 = 忽略查询串、锚点与结尾斜杠后精确比较。**不做隐式前缀**，避免 `/p/abc` 把 `/p/abcdef` 也吃了。
6. `carryState: true`（缺省）时，便签里带上上一条 flow 的 `meta`，宿主可以用 `guide.pending()?.carry` 取（例如「刚才那个活动 id」）。

### 3.6 GuideContent

```ts
interface GuideContent {
  title?: string
  body?: string                 // 纯文本或 markdown 子集：段落 / 加粗 / 斜体 / 行内码 / 链接 / 有序无序列表
  blocks?: GuideBlock[]         // 更自由的结构（可选，与 body 二选一或叠加）
}

type GuideBlock =
  | { type: 'text'; markdown: string }
  | { type: 'image'; src: string; alt?: string; width?: number | string; link?: { url: string; newTab?: boolean } }
  | { type: 'video'; src: string; poster?: string }
  | { type: 'html'; html: string }   // 逃生舱，默认关闭，需 createGuide({ allowHtml: true })
```

### 3.7 GuideHighlight

```ts
interface GuideHighlight {
  mask?: boolean        // 默认 true：遮罩其余区域
  padding?: number      // 默认 8，高亮框相对元素外扩
  radius?: number       // 默认 8
  maskColor?: string    // 默认 'rgba(0,0,0,.55)'
  scrollIntoView?: boolean // 默认 true
  pulse?: boolean       // 默认 false，呼吸光圈
}
```

### 3.8 GuideAdvance

```ts
interface GuideAdvance {
  mode: 'click' | 'action' | 'auto'
  // mode=action：等用户在目标上的真实操作，检测到才前进
  action?: {
    event: 'click' | 'input' | 'change' | 'navigate'
    target?: GuideTarget        // 不填 = 当前 step 的 target
    timeoutMs?: number          // 默认 20000
    onTimeout: 'skip' | 'abort' | 'hint'   // 默认 hint：显示“跳过这一步”
  }
  autoDelayMs?: number          // mode=auto
}
```

### 3.9 GuideAllow

```ts
interface GuideAllow {
  skip?: boolean                              // 默认 true，显示“跳过引导”
  previous?: boolean                          // 默认 true，显示“上一步”
  clickOutside?: 'ignore' | 'skip' | 'block'  // 点遮罩：忽略 / 跳过本步 / 完全挡住（默认 block）
  close?: boolean                             // 默认 true，右上角 ×
  keyboard?: boolean                          // 默认 true：←/→/Esc
}
```

> `clickOutside: 'block'` + `close:false` + `skip:false` = 「只能点下一步走完」，客户演示最常用。

### 3.10 GuideRouteMatch

```ts
interface GuideRouteMatch {
  path: string                 // '/next/settings'
  match?: 'exact' | 'prefix'   // 默认 prefix
}
```

### 3.11 GuideTheme

```ts
interface GuideTheme {
  overlayColor: string
  overlayOpacity: number
  stagePadding: number
  stageRadius: number
  popover: {
    width: number
    bg: string
    color: string
    radius: number
    shadow: string
    fontFamily?: string
  }
  buttons: {
    primaryBg: string
    primaryColor: string
    ghostColor: string
    radius: number
  }
  arrow: boolean
}
```

### 3.12 GuideProgress

```ts
interface GuideProgress {
  flowKey: string
  flowVersion: number
  stepIndex: number
  status: 'started' | 'done' | 'skipped' | 'aborted'
  updatedAt: number
  // 只有 status='done' 且 once=true 才算“再也不弹”
}
```

### 3.13 一份完整 JSON

```json
{
  "schemaVersion": 1,
  "key": "publish-normal",
  "version": 1,
  "name": "发布查询（普通）",
  "start": { "route": "/next/create", "trigger": "first-visit", "once": true },
  "steps": [
    {
      "id": "welcome",
      "target": null,
      "placement": "center",
      "content": {
        "title": "跟着走一遍，三分钟发一个查询",
        "body": "先上传一份表格，再设置家长要填什么。中途会自动存草稿，随时可以离开。"
      },
      "allow": { "previous": false }
    },
    {
      "id": "drop",
      "target": {
        "candidates": [
          { "kind": "attr", "expr": "[data-guide=\"wz-drop\"]" },
          { "kind": "id", "expr": "#wz-drop" },
          { "kind": "path", "expr": ".wz-upload .wz-drop" }
        ],
        "expect": { "tag": "div", "textIncludes": "点击或拖拽" },
        "snapshot": { "tag": "div", "text": "点击或拖拽 Excel 到这里", "rect": { "w": 640, "h": 180 } }
      },
      "placement": "bottom",
      "content": {
        "title": "这里上传表格",
        "body": "支持 .xls / .xlsx / .csv，单文件不超过 10MB。第一行当表头，最多 2 万行。",
        "blocks": [{ "type": "image", "src": "/static/guide/upload-tip.png", "width": 320 }]
      },
      "allow": { "clickOutside": "block" }
    },
    {
      "id": "next",
      "target": {
        "candidates": [
          { "kind": "attr", "expr": "[data-guide=\"wz-next\"]" },
          { "kind": "id", "expr": "#wz-next" }
        ],
        "expect": { "tag": "button", "textIncludes": "下一步" }
      },
      "content": { "title": "点这里进入设置", "body": "下一步是设置家长要填什么。" },
      "advance": { "mode": "action", "action": { "event": "click", "timeoutMs": 20000, "onTimeout": "hint" } }
    }
  ],
  "next": { "flowKey": "publish-settings", "route": "/next/settings" }
}
```

---

## 4. Store 适配器契约

```ts
interface GuideStore {
  loadFlow(key: string): GuideFlow | null | Promise<GuideFlow | null>
  getProgress(flowKey: string): GuideProgress | null | Promise<GuideProgress | null>
  saveProgress(progress: GuideProgress): void | Promise<void>
  // 选择器全部落空时的上报（可选实现；不实现就只走 onMiss 回调）
  reportMiss?(miss: GuideMissReport): void | Promise<void>
  // 每步解析成功后的「第几顺位命中」（可选实现；不实现就不做锚点健康度）
  reportHit?(hit: GuideHitReport): void | Promise<void>
}

// 列 flow 清单不是播放必需的，只有 httpStore 额外提供 listFlows(page?)
interface GuideFlowSummary {
  key: string
  name: string
  version: number
  route?: string
}

interface GuideMissReport {
  flowKey: string
  stepVersion: number   // 对应 GuideFlow.version，用来判断「这条上报是不是旧版本留下的」
  stepId: string
  route: string
  triedSelectors: string[]      // 全部没命中的候选
  hitLevel: number              // 落空固定为 -1
  snapshot?: string
  at: number
}

interface GuideHitReport {
  flowKey: string
  flowVersion: number
  stepId: string
  route: string
  hitLevel: number       // 0 = 首选命中；n = 靠第 n+1 条候选兜住
  candidateCount: number // 这一步配了几条候选
  at: number
}
```

> 两个上报是同一条链的两端：`reportHit` 说「这次靠兜底过了」，`reportMiss` 说「这次没过」。
> 只记 miss 会漏掉最危险的那一类——**首选已经失效、但候选链还撑着，页面看起来一切正常**。

内置实现：

| 实现 | 包 | 说明 |
|---|---|---|
| `createMemoryStore()` | core | 默认。不持久化，测试和 demo 用；`misses` / `hits` 数组可直接读出 |
| `createSessionStore()` | core | sessionStorage：进度、miss、hit 跟着标签页走，30 分钟 TTL；无痕模式下自动退回内存 |
| `createLocalStore()` | core | localStorage：进度不再随标签页消失（「这台设备教过了」），`reset(key?)` 清记录；`flow.version` 变了旧进度自动作废；无痕模式下自动退回内存 |
| `createHttpStore({baseUrl})` | core | 通用 REST：`GET {base}/flows?page=`、`GET {base}/flows/{key}`、`GET {base}/progress/{key}`、`POST {base}/progress`、`POST {base}/miss`、`POST {base}/hit`。任何一次失败都静默降级，不抛给宿主 |
| `createContinuationStore()` | core | 跨页续播便签，缺省存 sessionStorage（`taplu:continue`） |

> 默认用哪个 store，取决于你要回答哪个问题：
> - 「这一趟做到哪一步了」→ `createSessionStore()`（跨页续播就是它，关标签页作废）。
> - 「这台设备教过了没有」→ `createLocalStore()`（配 `guide.startOnce(key)`，就是「首次进来才教一遍」）。
> - 「这个人教过了没有」→ `createHttpStore()`（服务端按用户记，换设备也认）。

---

## 5. 运行时 API

### 5.1 createGuide

```ts
const guide = createGuide({
  store?: GuideStore,             // 默认 memoryStore()
  renderer?: GuideRenderer,       // 默认 driverRenderer()
  router?: GuideRouter,           // 推荐提供，否则跨页续播不可用
  theme?: Partial<GuideTheme>,    // 全局主题，flow.theme 覆盖它
  allowHtml?: boolean,            // 默认 false
  debug?: boolean,                // 默认 false，打印解析过程
  continueOnMiss?: boolean,       // 默认 true，未命中跳过该步
  waitForElementMs?: number,      // 默认 3000
  continuation?: ContinuationStore, // 默认 sessionStorage 便签
  continueWindowMs?: number,      // 默认 30 分钟，0 = 不过期
  autoResume?: boolean,           // 默认 true：路由变化时自动续上匹配的便签
  onMiss?: (report: GuideMissReport) => void,
  onError?: (err: Error) => void,
})

interface GuideRouter {
  getRoute(): string
  onChange(cb: (route: string) => void): () => void   // 返回取消订阅函数
}

// 内置：createBrowserRouter()（pathname + search，监听 popstate/hashchange）
//      createStaticRouter('/fixed')（测试与单页场景）
```

### 5.2 控制

```ts
guide.start(key?: string): Promise<boolean>   // 不传 key 时先试续播，再报错
guide.resume(): Promise<boolean>              // 只做续播：没便签/路由不对就返回 false 且不画东西
guide.pending(): PendingContinuation | null   // 看一眼便签（不消费）
guide.startFlow(flow: GuideFlow): Promise<void>   // 直接给 JSON，不经 store
guide.next(): Promise<void>
guide.prev(): Promise<void>
guide.skip(reason?: string): Promise<void>
guide.stop(reason?: 'done' | 'skipped' | 'aborted' | 'error'): Promise<void>
guide.destroy(): Promise<void>      // 摘掉遮罩、监听、DOM
guide.state: GuideState             // 只读快照
guide.getProgress(key: string): Promise<GuideProgress | null>
guide.startOnce(key?: string): Promise<boolean>  // 只看没看过的那一次；看过返回 false 且不画
guide.resetProgress(key: string): Promise<void>   // “再看一遍”
```

### 5.3 状态与事件

```ts
interface GuideState {
  active: boolean
  flowKey: string | null
  stepIndex: number
  total: number
  step: GuideStep | null
  canPrev: boolean
  canNext: boolean
}

guide.on('change', (state: GuideState) => void)                    // 每次状态变化
guide.on('step',   (state: GuideState, resolved: ResolvedStep) => void)
guide.on('miss',   (report: GuideMissReport) => void)
guide.on('end',    (result: { flowKey: string; reason: 'done'|'skipped'|'closed'|'error' }) => void)
guide.on('error',  (err: Error, ctx: object) => void)
guide.off('step', handler)

// 另一种写法：不要类型判断，直接收完整事件（含 type 与 resolved）
guide.on((event: GuideEvent) => void)
```

两种订阅形态并存：`on(type, handler)` 给只关心一种事件的人（实参见上，`step` 额外给 `resolved`），`on(handler)` 给要统一处理的人。两者都返回退订函数，`off(type, handler)` 与返回值等价。事件顺序为 `change` → `step`。

> 事件回调必须带**完整状态快照**，不暴露内核内部对象。这是以后写 `useGuide` 时能一行转成 `ref` 的前提。

### 5.4 双形态

```html
<!-- IIFE：全局 TapLu -->
<script src="https://unpkg.com/taplu/dist/taplu.iife.js"></script>
<script>
  var guide = TapLu.createGuide({
    store: TapLu.createMemoryStore({ flows: [flow] }),
    renderer: TapLu.driverRenderer()
  })
  guide.start('publish-normal')
</script>
```

```js
// ESM
import { createGuide, createMemoryStore, driverRenderer } from 'taplu'
// CJS
const { createGuide, createMemoryStore, driverRenderer } = require('taplu')
```

### 5.5 适配层：`@taplu/vue`

适配层不是第二套内核。它只做一件事：把**同一条引导的唯一实例**和**组件生命周期**接上。

```ts
import { getGuide, useGuide, disposeGuide } from '@taplu/vue'

// 组件里
const { active, index, total, step, start, next, prev, stop } = useGuide({
  id: 'publish',        // 缓存键，同一条引导在所有页面共用这个 id（缺省 'default'）
  store, renderer,      // 与 createGuide 的参数一致
  autoResume: true,     // 挂载时若有跨页便签就续上，缺省 true
})

// 组件外（路由守卫、全局命令条）
getGuide({ id: 'publish' })?.next()
```

三层职责固定：

| 层 | 谁 | 生命周期 |
| --- | --- | --- |
| 内核 | `createGuide()`（`taplu`） | 由调用方 create/destroy |
| 实例登记 | `@taplu/vue` 的模块级 `registry`（按 `id` 缓存） | 跨路由存活，只有 `disposeGuide(id)` 才销毁 |
| 组件绑定 | `useGuide()` | `onMounted` 挂监听、`onBeforeUnmount` **只摘监听** |

规则：

1. **`useGuide` 从不 `destroy` 实例**。组件卸载只是不再更新 ref——引导本身还在等下一页，
   跨页续播因此不会被 React/Vue 的生命周期切断。
2. **同 `id` 必得同实例**。状态用 `shallowRef` + `guide.state()` 兜底初值，所以后挂载的
   组件看到的是真实进度，不是从第 1 步重来。
3. **SSR 安全**：`typeof window === 'undefined'` 时 `getGuide()` 返回 `null`，hook 返回
   全部为空的 refs 与空操作函数，不抛错。
4. **`vue` 是 peerDependency**，不进包体；IIFE 形态下需要页面先有全局 `Vue` 与 `TapLu`
   （产物把两者都外置了，`vue.iife.js` 只有 1.6 KB）。

---

## 6. Renderer 适配器契约

渲染层被关在这个接口后面，将来要换掉 driver.js 不影响上层。

```ts
interface GuideRenderer {
  mount(host: HTMLElement): void
  // element 已由内核解析好；null 表示居中弹窗
  show(step: ResolvedStep, ctx: ShowContext): Promise<void>
  hide(): Promise<void>
  destroy(): void
}

interface ResolvedStep {
  step: GuideStep
  element: HTMLElement | null
  hitLevel: GuideSelector['kind'] | null   // 该步用了第几级选择器命中
}

interface ShowContext {
  index: number       // 0-based
  total: number
  canPrev: boolean
  canNext: boolean
  theme: GuideTheme
  onNext(): void
  onPrev(): void
  onSkip(): void
  onClose(): void
}
```

默认实现 `driverRenderer` 用 driver.js 承载：`highlight()` 画遮罩挖洞、`popover` 注入我们的内容结构、`allowClose`/`showButtons`/`disableActiveInteraction` 映射 `allow` 字段。**必须**：把 driver.js 的 `onHighlightStarted` 等钩子里抛的异常吞掉，只 `console.warn`。

---

## 7. 目标解析与自愈

算法（每步执行一次）：

```
for sel of target.candidates:
  nodes = safeQuery(sel)                      # 异常 -> 记为未命中
  nodes = nodes.filter(n => matchesExpect(n, target.expect))
  if target.match.min <= nodes.length <= target.match.max:
     if 只有 1 个 or 取第一个可见的:
        return { element, hitLevel: sel.kind }
# 全部落空
onMiss(report)                                # 含 triedSelectors
if step.onMiss == 'center'  -> 居中弹这一步
if step.onMiss == 'abort'   -> 结束整条 flow
else                        -> 跳过这一步（continueOnMiss）
```

约束：

- `safeQuery` 必须 try/catch，非法选择器不能抛到宿主。
- 元素必须可见：判定只看 `isConnected`、`display`、`visibility`，**不看 `getBoundingClientRect`**（jsdom 无布局，靠 rect 会把所有元素判成不可见，单元测试与 SSR 预览全废）。
- 元素可能在 iframe 内：同源 iframe 要把 `document` 换成 iframe 的 document 再查（一等公民，写进内核）。
- 元素可能在弹窗里且尚未打开：支持 `waitForElement`（`advance` 之前最多等 N 秒）。
- 命中后若用了非第一级选择器，**也上报**（`reportHit`，带 `hitLevel`），这是「该补 data-guide 了」的信号，见 7.2。

### 7.1 拾取器（反向操作）

解析是 `GuideTarget → Element`，拾取是 `Element → GuideTarget`。两者共用同一套查询与可见性判定，
所以「点出来的步骤」与「播放时的解析」不会各说各话。

```ts
pickElement(options?: PickModeOptions): Promise<PickedElement | null>
describeTarget(element: Element, options?: PickOptions): GuideTarget
toStep(element: Element, patch?: Partial<GuideStep>, options?: PickOptions): GuideStep
resolvePickTarget(element: Element, options?: ResolvePickTargetOptions): Element
isPicking(): boolean
```

候选权重（采集时按此顺序书写、按 `weight` 降序尝试）：

| kind | 采集来源 | 默认权重 | 何时不采 |
| --- | --- | --- | --- |
| `attr` | `data-guide` | 100 | 元素没有该属性 |
| `id` | `id` | 80 | id 像框架生成（`:r1:`、`el-id-2048-7`、含 6 位以上连续数字） |
| `name` | 表单 `name` | 70 | 没有 |
| `text` | 元素**自身**直接文本 | 60 | 超过 40 字（长文案会命中整块容器） |
| `path` | `tag:nth-of-type(n)` 链 | 30 | 关掉 `includePath` |

规则：

1. **采集即回验**：每条候选立刻用 resolver 的同一套查询跑一遍，命不中该元素就丢弃——宁可少一条兜底，不留永远命不中的候选。
2. **`match.max` 只在全唯一时写 1**：所有候选当前都唯一才加这条强约束，将来列表多一行就会按 miss 上报。
3. **提升只发生在 `data-guide` 上**：点容器里的文字，默认提到最近的 `data-guide` 祖先（4 层内），因为那是作者有意标注的语义块；按住 Alt 点选则精确到最里层。id 与文案不参与提升。
4. **采集阶段绝不触发页面业务**：监听全部走 capture，`click` 一律 `preventDefault + stopPropagation`——「点一下这个删除按钮」在采集时不能真的把数据删了。
5. **同一时刻只允许一个拾取会话**：新的 `pickElement()` 会取消上一次（旧 Promise 以 `null` 结束，调用方不会被吊死）；Esc / 右键 / `AbortSignal` 都能取消。

### 7.2 锚点健康度（顺位排行）

自愈让引导「不会因为改版就炸」，但代价是问题被藏起来了：降级到第三条候选仍然照着跑，
页面上没人看得出来，直到最后一条候选也失配。所以每步都要记「这次是第几顺位命中的」。

```ts
summarizeHits(
  reports: Array<GuideHitReport | GuideMissReport>,
  options?: { limit?: number; minSamples?: number; onlyRisky?: boolean },
): HitStatsRow[]

interface HitStatsRow {
  flowKey: string
  stepId: string
  samples: number   // 采样次数（含落空）
  fresh: number     // 首选命中
  degraded: number  // 靠兜底命中
  missed: number    // 全落空
  worstLevel: number // 0 = 一直首选；n = 曾降到第 n+1 顺位；-1 = 曾全落空
  lastAt: number
}

hitLevelLabel(level: number): string  // '首选命中' / '第 n 顺位' / '未命中'
```

规则：

1. **两个来源合流**：`reportHit` 与 `reportMiss` 一起进表，才能分清「一直健康」「一直靠兜底」「已经挂了」。
2. **`worstLevel` 记得住最差**：一旦出现过落空就固定为 `-1`，后面的顺利命中不能把它洗白——历史污点正是要看的。
3. **排序按「该修的程度」**：落空权重 100、兜底 10，同分看最近时间。
4. **纯说明卡不计入**：没有 `target` 的居中步骤既不算命中也不算落空（`hitLevel = -2`）。
5. **只做诊断，不影响播放**：统计出来的排行不会自动改 flow，要不要补 `data-guide` 由人决定。

配置台的做法：预览时的 store 包一层记账（`reportHit` + `reportMiss` 都写进 `localStorage` 的
`<storageKey>:hits`，上限 400 条），面板「锚点健康度」把排行画出来——预览走一遍就知道哪几步在靠兜底。

### 7.3 配置台：跨页编辑与 iframe 内预览

配置台（`@taplu/builder`）不是内核的一部分，但它改的每一处都落在上面的数据模型里，
所以这两个能力的边界也写在这里。

**跨页**：配置台只编辑 `GuideFlow.next` 的**一条**链路（`flowKey` + `route?` + `carryState?`）。

```ts
setNext(draft, { flowKey?: string; route?: string; carryState?: boolean }): void
```

- `flowKey` 留空 = 到此为止，导出的 flow 不带 `next`（`delete draft.next`）。
- `route` 留空 = 就在本页接着放；内核本来就允许「同一页上第二段引导」，不必编一个假路由。
- `carryState` 只有为真才写进 JSON，缺省不占位。
- 多分支（一个步骤走完去不同的 flow）需要条件表达式，本版不做：`next` 仍是数组，等真有
  需求再定 `when` 的形状，不提前造语法。

**iframe**：`BuilderOptions` 增加两个注入点。

```ts
createBuilder({
  frame?: HTMLIFrameElement, // 被引导的页面在同源 iframe 里
  playerUrl?: string,        // 要注入的 taplu.iife.js；缺省从宿主 <script src> 认
  playerCssUrl?: string,     // 配套样式；缺省由 playerUrl 推出（iife.js → css）
})
```

规则：

1. **遮罩必须画在它自己的文档里**。driver.js 只操作「它所在的 document」，宿主窗口里创建的
   实例盖不住 iframe 里的元素。所以 `frame` 存在时，配置台把 `taplu.iife.js` 与 `taplu.css`
   注入 iframe 的 `head`，在 iframe 的 window 里 `createGuide`，并用 `root: frame.contentDocument`
   指定挂载点。
2. **JS 与 CSS 必须一起注入**。只注入 JS 时气泡没有层级，会被遮罩的 SVG 挡住——看起来像
   「点击没反应」，实际是点在了遮罩上。
3. **跨 realm 不能用宿主的 `instanceof`**。iframe 里的元素不是宿主 realm 的 `Element` 实例，
   `node instanceof Element` 恒为 false。拾取器一律用 `doc.defaultView.Element` 判定
   （`pick.ts` 的 `asElement()`）。
4. **注入失败要说清楚**：`script.onload` 后仍找不到 `TapLu.createGuide` 就抛
   「可能是 CSP 挡住了外部脚本」，而不是静默不预览。

---

## 8. 错误与降级原则

1. **绝不阻断宿主页面**：所有内部异常 `try/catch` + `console.warn`，通过 `onError` 抛给宿主，页面照常可用。
2. **绝不锁死用户**：任何“必须操作”的超时后必须给出出路（`hint` / `skip` / `abort`）。
3. **数据坏了不白屏**：JSON 校验失败（zod/schema）→ 报错并放弃该 flow，不影响其他 flow。
4. **单页多 flow 冲突**：同一时刻只允许一条 flow 播放；新 flow 进队，等当前结束。
5. **一次性标记**：只有 `status='done'` 才写“不再自动弹”；`skipped` 也写（默认），但 `resetProgress` 能清掉。

---

## 9. 目录结构与产物

```
taplu/
├─ packages/
│  ├─ core/                     # taplu
│  │   ├─ src/index.ts
│  │   ├─ src/controller.ts     # 全局单例、跨页、队列
│  │   ├─ src/engine.ts         # 播放循环、advance 判定
│  │   ├─ src/resolve.ts        # 候选链 + 自愈 + 上报
│  │   ├─ src/renderer/driver.ts
│  │   ├─ src/store/memory.ts
│  │   └─ src/schema/           # 类型 + 校验
│  ├─ builder/                  # @taplu/builder（点选元素、步骤面板）
│  ├─ store-local/              # @taplu/store-local
│  ├─ store-http/               # @taplu/store-http
│  └─ vue/                      # （预留，不进第一版）@taplu/vue：useGuide 薄转发
├─ apps/
│  ├─ playground/               # 原生 HTML，验 IIFE 与新步骤
│  └─ demo-vue/                 # Vue 3 示例
└─ docs/                        # 文档站 + 本契约
```

core 的构建产物：

| 文件 | 用途 |
|---|---|
| `dist/index.mjs` | ESM，给 bundler |
| `dist/index.cjs` | CJS，给 Node/老工具链 |
| `dist/taplu.iife.js` | `<script>` 直用，全局 `TapLu` |
| `dist/index.d.ts` | 类型 |

---

## 10. 版本与兼容

- 包版本：semver。
- JSON 里 `schemaVersion` 单独走整数，`1` 之后只做加字段不做改字段；改语义必须升到 `2` 并提供迁移函数 `migrate(json)`。
- `flow.version` 与进度绑定：`flow.version` 变大时，旧进度（`stepIndex` 越界）视为失效，从第 0 步重来。

---

## 11. 待拍板（需要主人定）

1. **是否现在就做 builder，还是先手写 JSON 验证内核？** 建议：先内核 + 手写 JSON，跑通一条线，再上 builder。
2. **主题系统做到什么程度？** 只做「一组变量」够用，还是像竞品那样支持多主题切换 + 自定义 CSS 注入？建议第一版只做变量 + 一个自定义 CSS 逃生舱。
3. **`html` block 默认关闭**是否合适？（有 XSS 风险，但客户常要放视频/图表）
4. **许可证**：内核 Apache-2.0（推荐，带专利授权）；builder 同许可还是保留商业化空间？

---

## 12. 决策记录

| 日期 | 决策 | 理由 |
|---|---|---|
| 11-30 | 渲染层用 driver.js（MIT、零依赖、ESM/CJS/IIFE 三种产物现成），藏在 `GuideRenderer` 接口后 | 遮罩挖洞/定位/滚动是最难调的部分；接口隔开，将来换自研不动上层。**intro.js / shepherd.js 是 AGPL-3.0，一律不引入** |
| 11-30 | 目标用**候选链**而非单条选择器，命中后上报 `hitLevel` | 结构选择器一次改版就断；竞品把责任推给开发者手写 `data-tour`，我们把它变成可观测数据 |
| 11-30 | 内核不含“当前页面”概念，路由由宿主注入 `router` 钩子 | 宿主可能是 history / hash / 小程序 web-view，内核猜不准 |
| 11-30 | 跨页用 flow 串联 + sessionStorage（30 分钟窗口），一步之内不跨页 | 模型简单、可读、可单独测试；避免“一条 flow 跨 N 个页面”带来的状态地狱 |
| 11-30 | 包装只做**薄包装**（框架无关），不做 `useGuide` | 维护面最小、换框架不重做；事件回调带完整状态快照，以后加包装只需薄转发（约 1 人日/框架） |
| 11-30 | 定位为**开源项目**（Apache-2.0 内核） | 主人要一个拿得出手的作品；也避免被收费平台卡脖子 |
| 11-30 | 不做 open-core 的“目录歧视”授权 | Usertour 那种 `ee`/`enterprise` 目录另有许可的做法，会让自托管客户不敢用 |
| 12-01 | 跨页便签放 **sessionStorage**（`taplu:continue`），消费一次即清；30 分钟窗口 | 换页就是换文档，内存必丢；窗口过期自动丢，避免第二天突然弹引导 |
| 12-01 | 路由匹配**显式**：不写=任意页，尾星=前缀，其余精确（忽略查询串/锚点/尾斜杠） | 「隐式前缀」会让 `/p/abc` 吃掉 `/p/abcdef`，这种 bug 出现在引导里用户只会觉得「它乱弹」 |
| 12-01 | `next` 的 `route` 不写时**本页立刻接着放** | 不然「紧接着再讲一步」要绕一大圈给个假路由 |
| 12-01 | 进度实现先做 `createSessionStore`，不做 `localStore` | 第一版要的是「这一趟教完」，不是跨会话统计；localStorage 的永久语义反而容易变成「永远不再提示」 |
| 12-01 | 补 `createLocalStore()` 与 `guide.startOnce()`，并保留「只有 done / skipped 算看过」 | 真实接入方要的是「同一台设备只教一次」，之前只能靠 httpStore 自带后端；`flow.start.once === false` 可让作者显式要求每次都放 |

- **2026-12-01（M3）**：拾取器只采「能用 resolver 回验命中的候选」，命不中就丢弃——不留永远命不中的兜底。理由是候选链的价值在于「能用」，多一条永远错的候选只会让断链报告失真。
- **2026-12-01（M3）**：点容器内的文字默认提升到最近的 `data-guide` 祖先（4 层内），Alt 点选不提升。理由是 `data-guide` 是作者有意标注的语义块，而 id/文案常落在叶子上。
- **2026-12-01（M3）**：事件订阅同时支持 `on(handler)` 与 `on(type, handler)`；后者 `step` 事件额外给 `resolved`。理由是契约 5.3 早就这么写，而实现一度只有前者——契约优先，改实现。
- **2026-12-01（M4b）**：命中顺位也上报（`reportHit` + `hit` 事件 + `POST {base}/hit`），而不只在落空时上报。理由是「首选失效但兜底撑住」是静默故障，只记 miss 等于把最危险的一类漏掉。
- **2026-12-01（M4b）**：`worstLevel` 一旦出现落空就固定 `-1`，不被后续成功洗白。理由是排行是给维护者看「哪里曾经烂过」，历史污点不能自愈。
- **2026-12-01（M4b）**：配置台的命中记账放在 builder 的 store 装饰层（`localStorage` 的 `<storageKey>:hits`，上限 400 条），不进内核。理由是 inner core 不该为某个审计面板引入持久化策略。
- **2026-12-01（M6a）**：配置台只编辑**一条**跨页链路（`flowKey` + `route` + `carryState`），多分支留到有真实需求再定语法。理由是条件表达式一旦提前造出来，就要同时定义求值时机、状态可见性、与 `carryState` 的关系，代价远超收益。
- **2026-12-01（M6a）**：iframe 内预览走「注入播放器到 iframe 自己的文档」，不在宿主里代理。理由是 driver.js 只能操作它所在的 document，任何「在宿主画、往 iframe 投」的方案都做不到遮罩挖洞。
- **2026-12-01（M6a）**：注入时 JS 与 CSS 必须成对注入。只注入 JS 时气泡被遮罩 SVG 挡住，表现为「点不动」，排查成本高。
- **2026-12-01（M6a）**：拾取器判定元素一律用 `doc.defaultView.Element`，不用宿主 `instanceof`。理由是跨 realm 的实例判定恒假，症状是「点击被吞掉但不报错」。
- **2026-12-01（M6b）**：适配层只做薄转发，Vue 的生命周期只用来**挂/摘监听**，不持有引导实例。理由是跨页续播必须活过组件卸载；把实例放进组件状态是这类方案最常见的断法。
- **2026-12-01（M6b）**：实例按 `id` 缓存在模块级 `registry`，`disposeGuide()` 才销毁。理由是同一条新手引导会横跨多个路由，每个都 `createGuide` 会得到互不相认的多份进度。
- **2026-12-01（M6b）**：`vue` 走 peerDependency 且 IIFE 外置。理由是打第二份 Vue 进包会与宿主那份运行时打架（不同副本的 `ref` 互相不认识）。
