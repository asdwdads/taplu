# 契约：数据模型与 API（v0.1 草案）

> 本文档是本项目的**契约文档**。实现以本文档为准；文档不依据实现修改。
> 项目定名 **TapLu**（中文名「踏路」）：npm 包名 `@liuqinhang/taplu` + `@liuqinhang/*`（未加作用域的 `taplu` 被 npm 判定与 tap / tape / table / tmpl 过于相似而拒绝），浏览器全局变量 `TapLu`，仓库目录 `taplu/`。
> 定位：**一个包 + 一份 JSON，即可在任何网页上运行交互式引导；不安装浏览器扩展、不部署后端，`<script>` 直接引用与 npm 导入两种接入方式同时可用。**

---

## 1. 边界：做什么，不做什么

### 做

- 内核：播放、步骤编排、目标解析（含自愈降级）、跨页续播、进度记录、错误兜底。
- Builder：在页面里点选元素生成步骤、配文案/图片/风格、实时预览、导入导出 JSON。
- 适配器：存储（localStorage / 内存 / REST）、渲染（driver.js）、路由（宿主路由钩子）。
- 双形态产物：ESM / CJS / IIFE。

### 不做（第一版）

- 不做账号体系、不做后台管理界面、不做「平台」。
- 不做 checklist / survey / banner / resource center（Usertour 的对应功能）。后续如需支持，另起包实现，内核不参与。
- 不做 A/B、不做漏斗分析。只记「哪步看过、哪步卡住、哪步被跳过」。
- **包装策略：只做薄包装**（框架无关内核，2026-11-30 确定）。Vue/React 适配层不进入第一版。事件 API 按「可一行转换为 `ref`」的形式设计：回调携带完整 `GuideState` 快照，不暴露内核内部对象（见 5.3）。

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
| **flow** | 一条引导流程，例如「发布查询（普通）」。包含 key、步骤列表与启动条件 |
| **step** | 流程中的一步：指向某个元素（或不指向），显示一段说明，决定如何进入下一步 |
| **target** | 步骤指向的页面元素，以**候选选择器数组**表达；不使用单条选择器，候选链是自愈的基础 |
| **advance** | 进入下一步的方式：点击按钮 / 自动 / 等待用户真实操作（事件） |
| **store** | 读写流程与进度的适配器。内核不关心数据的存放位置 |
| **renderer** | 负责渲染的适配器。默认实现基于 driver.js |
| **controller** | 全局单例，管理生命周期、跨页与进度。与框架无关 |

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
  // 步骤级分支：按上下文走不同路径。未命中任何分支时按顺序进入下一步
  next?: GuideBranch[]
  // 元素找不到时的行为
  onMiss?: 'skip' | 'center' | 'abort'   // 默认 skip
  // 宿主自定义字段，内核原样带回事件里
  meta?: Record<string, unknown>
}
```

#### 3.3.1 一条流程跨多页

一条 `GuideFlow` 可以覆盖多个页面：把「这一步属于哪一页」写进 `step.route`。这个字段是可选的，
不写等于「任何页面都算本页」，适合单页内的分步讲解；跨页流程应当每一步都写。

内核的判定规则（`controller.ts` 的 `stepOnThisPage()`）：

| 情况 | 行为 |
| --- | --- |
| 当前步骤的 `route` 未写 | 视为属于当前页，正常展示 |
| `route.path` 与宿主注入的路由匹配 | 正常展示 |
| 当前页还有属于本页的后续步骤 | 跳过不匹配的步骤，直接落到本页该播的那一步 |
| 后续步骤都属于其他页 | 结束本次播放，进度记为 `started`，并写入续播便签 `{flowKey, route, stepIndex, at}` |

到达目标页后由宿主调用 `guide.resume()`，内核按便签里的 `stepIndex` 从那一 步继续，
而不是从第一步重来。续播窗口默认 30 分钟，便签只可消费一次。

`route` 的匹配规则由 `routeMatches()` 决定：完整相等视为匹配；以 `*` 开头表示「路径结尾匹配」
（`*tour/settings.html` 可命中任意前缀下的同名页面）；以 `*` 结尾表示前缀匹配。

#### 3.3.2 一个页面只允许一条自动播放

「进入页面就自动播放」的引导，占的是用户进入页面后的第一注意力。多个同时存在时，遮罩会互相覆盖、
文案会互相打断，用户只能一个个关掉，反而学不到东西。

因此约定：**同一个页面有且只有一条自动播放的引导**。

- 由接入方的存储层在**发布**时校验并拒绝（内核不替宿主做业务校验，因为「哪些流程算自动播放」
  是宿主语义）。
- 需要「点某个按钮才出现的提示」，不要做成第二条自动播放：把它做成同一段流程里的后续步骤，
  或通过 `guide.start(key)` 由业务事件手动触发。
- 草稿不参与播放，可以并存；发布时再收口。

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

**默认顺位**（builder 生成时按此顺序排列，手写时建议保持一致）：

```
data-guide / data-tour 属性  →  id  →  name  →  文本指纹  →  结构路径
   (最稳)                                            (最脆，兜底)
```

**为什么不是一条选择器**：结构路径只描述元素当前的 DOM 位置，页面改版一次即失效。候选链在该情况下自动降级，并**将降级上报**，使作者知道需要补充 `data-guide`。

### 3.5 跨页：GuideLink

一步之内不跨页。跨页靠 flow 之间串联：

```ts
interface GuideLink {
  flowKey: string          // 下一页接着播哪条
  route?: string           // 期望到达的路由，到达后才续播
  carryState?: boolean     // 默认 true：把 stepIndex 之外的状态（如“已完成第 X 步”）带过去
}
```

跨页续播规则（M2 已实现，代码位于 `controller.ts` 的 `handoff()` 与 `resume()`）：

1. 当前流程**正常走完**（`reason === 'done'`）且已写 `next` 时：
   - `next` 的 `route` 未写，或等于当前页 → **本页立即播放**下一条流程；
   - 写了其他 `route` → 向 `sessionStorage` 写入便签 `{flowKey, route, carry, at}`，在页面跳转后使用。
2. 到达目标页后，宿主调用 `guide.resume()`（或传入 `router` 并保持 `autoResume` 默认开启，路由变化时自动续播）：
   `route` 匹配且窗口未过期 → 继续播放，并**消费该便签**（只可续播一次）。
3. 窗口为 30 分钟（`continueWindowMs` 可修改，0 表示不过期）。过期便签在读取时丢弃，避免次日打开页面时意外弹出引导。
4. 宿主主动调用 `guide.start(key)` 时优先级高于续播：传入 key 时按传入值执行。
5. **步骤归属哪一页**：步骤写了 `route.path` 就按它算；没写则**继承相邻步骤的页面**——先往前找最近一个写了 route 的步骤，找不到再往后找。因此跨页流程开头那句「居中开场」不会在每个页面各弹一次，它跟着第一步所在的页面走。整条流程都没有写 route 时，才算「任意页面都能放」（单页教程的常见写法）。

   路由匹配规则：`undefined`/空串表示任意页面；以 `*` 结尾表示前缀匹配（`/p/*` 命中 `/p/abc`）；以 `*` 开头表示后缀匹配（`*tour/settings.html` 同时命中 `/apps/demo/tour/settings.html` 与 `/taplu/tour/settings.html`，用于同一套页面挂在开发路径与线上子路径两种情形）；其余情况在忽略查询串、锚点与结尾斜杠后精确比较。**不做隐式前缀匹配**，避免 `/p/abc` 误命中 `/p/abcdef`。
6. `carryState: true`（缺省）时，便签携带上一条流程的 `meta`，宿主可通过 `guide.pending()?.carry` 读取（例如上文中的活动 id）。

### 3.5.1 步骤级分支：GuideBranch

需要按状态走不同路径时，在步骤上写 `next`，不必为每种情况拆一条流程：

```ts
interface GuideBranch {
  when?: string          // 条件表达式；省略表示无条件命中
  stepId?: string        // 跳到本流程内的步骤 id
  flowKey?: string       // 结束当前流程，交给另一条流程
  route?: string         // 交给另一条流程时的目标路径；省略表示本页继续
  carryState?: boolean
}
```

求值与匹配规则：

1. 按数组顺序求值，**第一个命中的分支生效**；未写 `when` 的项作为兜底分支。
2. 条件只支持受限子集：字符串、数字、`true / false / null / undefined`、上下文路径 `a.b.c`、比较 `=== !== == != > < >= <=`、逻辑 `&& || !` 与括号。**不执行任意脚本**；解析失败按 `false` 处理（该分支不命中、按顺序继续），不抛异常。
3. 上下文由宿主提供：`createGuide({ context })`，或运行时 `guide.setContext(patch)` 合并；`matchBranch(branches, context)` 与 `evaluateCondition(expr, context)` 已导出，可在宿主侧先行判断。
4. 命中 `stepId` → 跳到该步骤；命中 `flowKey` → 当前流程记为 `done`，按 3.5 的规则交接；两者都未写 → 结束当前流程。
5. 未命中任何分支 → 按顺序进入下一步。
6. 一次运行最多切换 500 次步骤，超出按 `error` 结束，用于拦住互相跳转的分支。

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
  skip?: boolean                              // 默认不显示「跳过」；显式写 true 才渲染，文案取 step.skipBtnText
  previous?: boolean                          // 默认 true，显示“上一步”
  clickOutside?: 'ignore' | 'skip' | 'block'  // 点遮罩：忽略 / 跳过本步 / 完全挡住（默认 ignore）
  close?: boolean                             // 默认 true：右上角 × 与 Esc 键
  keyboard?: boolean                          // 默认 true：方向键与 Tab 焦点；不影响 Esc
}
```

> `clickOutside: 'block'` + `close:false` + `skip:false` 表示用户只能通过「下一步」走完整个流程，该组合常用于客户演示。

两条容易混的语义：

- **`keyboard` 不管 Esc。** 想禁掉 Esc 关闭要写 `close: false`；`keyboard: false` 只关掉方向键与 Tab 焦点控制。
- **「跳过」要显式开启。** 省略 `skip` 时气泡里没有跳过按钮；写 `skip: true` 才渲染，点击后跳过当前步骤，最后一步点击则整条流程记为 `skipped`。三种退出各自写入的状态见 3.12。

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
  status: 'started' | 'done' | 'skipped' | 'closed'
  updatedAt: number
  // started＝没走完（下次继续）；done／skipped／closed 都算“看过”，once=true 时不再自动弹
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

> 两个上报对应同一链路的两种结果：`reportHit` 表示本次由兜底候选命中，`reportMiss` 表示本次全部候选落空。
> 只记录 miss 会遗漏最需要关注的一类情况：**首选候选已经失效、但候选链仍能命中，页面表现完全正常**。

内置实现：

| 实现 | 包 | 说明 |
|---|---|---|
| `createMemoryStore()` | core | 默认。不持久化，用于测试与演示；`misses` / `hits` 数组可直接读出 |
| `createSessionStore()` | core | sessionStorage：进度、miss、hit 跟随标签页，30 分钟 TTL；无痕模式下退回内存 |
| `createLocalStore()` | core | localStorage：进度不随标签页消失（同一台设备只展示一次），`reset(key?)` 清除记录；`flow.version` 变化后旧进度自动作废；无痕模式下退回内存 |
| `createHttpStore({baseUrl})` | core | 通用 REST：`GET {base}/flows?page=`、`GET {base}/flows/{key}`、`GET {base}/progress/{key}`、`POST {base}/progress`、`POST {base}/miss`、`POST {base}/hit`。任意一次请求失败均静默降级，不向宿主抛出异常 |
| `createContinuationStore()` | core | 跨页续播便签，缺省存于 sessionStorage（`taplu:continue`） |

> store 的选择取决于需要回答的问题：
> - 「本次做到哪一步」→ `createSessionStore()`（跨页续播使用该实现，关闭标签页即作废）。
> - 「这台设备是否已展示过」→ `createLocalStore()`（配合 `guide.startOnce(key)`，实现「首次访问时展示一次」）。
> - 「该用户是否已展示过」→ `createHttpStore()`（服务端按用户记录，更换设备后仍然有效）。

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
  context?: Record<string, unknown>, // 分支条件的求值上下文，如 { role: 'teacher' }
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
guide.stop(): void   // 主动关闭：进度记 closed；与 skip()（记 skipped）区分
guide.destroy(): Promise<void>      // 摘掉遮罩、监听、DOM
guide.state: GuideState             // 只读快照
guide.getProgress(key: string): Promise<GuideProgress | null>
guide.startOnce(key?: string): Promise<boolean>  // 只看没看过的那一次；看过返回 false 且不画
guide.setContext(patch: Record<string, unknown>): void  // 合并分支条件上下文，下一次步骤切换生效
guide.getContext(): Record<string, unknown>             // 读取上下文副本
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
guide.on('end',    (result: { flowKey: string; reason: 'done'|'skipped'|'closed'|'route'|'error'|'interrupted' }) => void)
guide.on('error',  (err: Error, ctx: object) => void)
guide.off('step', handler)

// 另一种写法：不要类型判断，直接收完整事件（含 type 与 resolved）
guide.on((event: GuideEvent) => void)
```

两种订阅形态并存：`on(type, handler)` 用于只关注单一事件的调用方（实参见上，`step` 额外提供 `resolved`），`on(handler)` 用于统一处理全部事件的调用方。两者均返回退订函数，`off(type, handler)` 与返回值等价。事件顺序为 `change` → `step`。

> 事件回调必须携带**完整状态快照**，不暴露内核内部对象。这是后续 `useGuide` 能用一行代码转换为 `ref` 的前提。

### 5.4 双形态

```html
<!-- IIFE：全局 TapLu -->
<script src="https://unpkg.com/@liuqinhang/taplu/dist/taplu.iife.js"></script>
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
import { createGuide, createMemoryStore, driverRenderer } from '@liuqinhang/taplu'
// CJS
const { createGuide, createMemoryStore, driverRenderer } = require('taplu')
```

### 5.5 适配层：`@liuqinhang/vue`

适配层不是第二套内核。它的职责只有一项：把**同一条引导的唯一实例**与**组件生命周期**连接起来。

```ts
import { getGuide, useGuide, disposeGuide } from '@liuqinhang/vue'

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
| 实例登记 | `@liuqinhang/vue` 的模块级 `registry`（按 `id` 缓存） | 跨路由存活，仅在 `disposeGuide(id)` 时销毁 |
| 组件绑定 | `useGuide()` | `onMounted` 建立监听，`onBeforeUnmount` **只移除监听** |

规则：

1. **`useGuide` 不 `destroy` 实例**。组件卸载仅停止更新 ref，引导本身继续等待下一页，跨页续播因此不受 React/Vue 生命周期影响。
2. **同一 `id` 必为同一实例**。状态使用 `shallowRef`，并以 `guide.state()` 作为初值兜底，后挂载的组件读到的是真实进度，而非从第 1 步重新开始。
3. **SSR 安全**：`typeof window === 'undefined'` 时 `getGuide()` 返回 `null`，hook 返回全部为空的 refs 与空操作函数，不抛异常。
4. **`vue` 为 peerDependency**，不进入包体。IIFE 形态下页面需先存在全局 `Vue` 与 `TapLu`（产物已外置两者，`vue.iife.js` 为 1.6 KB）。

---

## 6. Renderer 适配器契约

渲染层封装在该接口之后，更换 driver.js 不影响上层。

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

默认实现 `driverRenderer` 由 driver.js 承载：`highlight()` 绘制遮罩并在锚点处挖空，`popover` 注入内容结构，`allowClose`/`showButtons`/`disableActiveInteraction` 映射 `allow` 字段。**必须**捕获 driver.js 的 `onHighlightStarted` 等钩子抛出的异常，仅输出 `console.warn`。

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

- `safeQuery` 必须使用 try/catch，非法选择器不得抛到宿主。
- 元素必须可见：判定只依据 `isConnected`、`display`、`visibility`，**不依据 `getBoundingClientRect`**（jsdom 无布局，以 rect 判定会把所有元素判为不可见，导致单元测试与 SSR 预览全部失效）。
- 元素可能在 iframe 内：同源 iframe 需把 `document` 替换为 iframe 的 document 后再查询（内核原生支持）。
- 元素可能在 shadow root 内：`document.querySelector` 穿不过 shadow 边界，因此本层查不到时**继续进入页面里的 shadow root 递归查找**（最多 200 个 shadow root，可关闭：`resolveTarget(target, { deep: false })`）。本层命中就停，不会为了找影子里的元素而改变原有优先级。
- 元素可能没有可见面积：0×0、被 `overflow: hidden` 祖先裁到框外、父级高度塌陷。这类锚点高亮出来只是一个点，气泡位置也算不准，因此按「锚点不可用」走 `onMiss`。判定只在页面有真实布局时进行（整页 `getBoundingClientRect` 全为 0 时视为无布局，直接跳过——jsdom 与预渲染环境不会被误判）。
- 元素可能在尚未打开的弹窗内：支持 `waitForElement`（`advance` 之前最多等待 N 秒）。
- 命中时若使用了非第一级选择器，**同样上报**（`reportHit`，携带 `hitLevel`），该信号表示需要补充 `data-guide`，见 7.2。

### 7.0 同一页面只放一处引导

两处引导同时播放时，两套遮罩会互相盖住，用户的点击会先被上面那层吃掉，表现是「点了没反应」。因此内核默认占屏：

- 新的引导开始播放时，先把页面上其它正在播放的实例以 `interrupted` 结束，再接管屏幕；
- 想自己管（例如同一页面不同区域的两条互不相干的引导）：`createGuide({ exclusive: false })`；
- 结束、跳过、关闭都会释放占用，不留残影。

被抢占用 `interrupted` 而不是 `closed`，是因为这两件事的后果不一样：`closed` 表示用户自己关掉了，算「看过」，以后不再自动播；`interrupted` 表示被别人接手，用户没看完，进度只记 `started`，下次进页面还应该教。

### 7.0.1 跨标签页

同一份教程在两个标签页里各播一套，遮罩会各盖各的，进度也会互相覆盖——最后写的那个赢，用户看到的可能是「明明看完了又被重播」。

内核用 `BroadcastChannel` 协调：任何一个实例开始播放时广播 `{ type: 'claim', tab, flowKey }`，收到同 `flowKey` 的广播且自己正在播的实例让出（同样是 `interrupted`）。

```ts
createGuide({ crossTab: 'halt' })    // 缺省：让出
createGuide({ crossTab: 'ignore' })  // 各播各的，互不干扰
```

三条边界：

- 只在浏览器支持 `BroadcastChannel` 时生效，老环境自动退化成「各标签页互不知情」，不报错；
- 收到广播的前提是**同一条流程**（`flowKey` 相同），不同教程互不影响；
- 广播的是「我要播」，不是「我在播到第几步」，所以它只解决抢屏与进度互相覆盖，不做跨标签的进度同步——续播靠 `taplu:continue` 便签。

### 7.1 拾取器（反向操作）

解析的方向是 `GuideTarget → Element`，拾取的方向是 `Element → GuideTarget`。两者共用同一套查询与可见性判定，因此拾取生成的步骤与播放时的解析结果一致。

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

1. **采集即回验**：每条候选立即用 resolver 的同一套查询执行一次，未能命中该元素即丢弃。宁可少一条兜底候选，也不保留始终无法命中的候选。
2. **`match.max` 仅在全部唯一时写 1**：所有候选当前均唯一时才添加该强约束；将来列表增加一行就会按 miss 上报。
3. **提升只发生在 `data-guide` 上**：点选容器内的文字时，默认提升到最近的 `data-guide` 祖先（4 层以内），该祖先为作者标注的语义块；按住 Alt 点选则精确到最内层元素。id 与文案不参与提升。
4. **采集阶段不触发页面业务**：监听全部使用 capture，`click` 一律 `preventDefault + stopPropagation`，避免采集时真实触发「删除」「提交」等操作。
5. **同一时刻只允许一个拾取会话**：新的 `pickElement()` 会取消上一次（旧 Promise 以 `null` 结束，调用方不会挂起等待）；Esc、右键与 `AbortSignal` 均可取消。

### 7.2 锚点健康度（顺位汇总）

自愈使引导在改版后仍能播放，代价是问题被隐藏：命中降级到第三条候选时播放照常继续，页面上没有可见异常，直到最后一条候选也失配。因此每一步都需要记录本次命中的顺位。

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

1. **两个来源合流**：`reportHit` 与 `reportMiss` 一并进表，才能区分「始终健康」「持续依赖兜底」与「已完全失效」。
2. **`worstLevel` 记录最差顺位**：一旦出现过落空即固定为 `-1`，后续正常命中不改变该值。历史异常是需要观察的对象。
3. **按修复紧迫程度排序**：落空权重 100，兜底权重 10；同分时按最近时间排序。
4. **纯说明卡不计入**：无 `target` 的居中步骤既不计为命中，也不计为落空（`hitLevel = -2`）。
5. **仅做诊断，不影响播放**：统计结果不会自动修改流程，是否补充 `data-guide` 由人工决定。

配置台的做法是：预览时对 store 增加一层记录（`reportHit` 与 `reportMiss` 均写入 `localStorage` 的 `<storageKey>:hits`，上限 400 条），面板的「锚点健康度」据此展示汇总，预览一次即可看出哪些步骤依赖兜底。

### 7.3 配置台：跨页编辑与 iframe 内预览

配置台（`@liuqinhang/builder`）不是内核的一部分，但它改的每一处都落在上面的数据模型里，
所以这两个能力的边界也写在这里。

**跨页**：配置台只编辑 `GuideFlow.next` 的**一条**链路（`flowKey` + `route?` + `carryState?`）。

```ts
setNext(draft, { flowKey?: string; route?: string; carryState?: boolean }): void
```

- `flowKey` 留空 = 到此为止，导出的 flow 不带 `next`（`delete draft.next`）。
- `route` 留空表示在当前页继续播放；内核允许「同一页上的第二段引导」，无需构造虚拟路由。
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

1. **遮罩必须绘制在目标元素所在的文档中**。driver.js 只操作其所在的 document，在宿主窗口中创建的实例无法覆盖 iframe 内的元素。因此 `frame` 存在时，配置台把 `taplu.iife.js` 与 `taplu.css` 注入 iframe 的 `head`，在 iframe 的 window 中调用 `createGuide`，并以 `root: frame.contentDocument` 指定挂载点。
2. **JS 与 CSS 必须成对注入**。仅注入 JS 时气泡缺少层级，会被遮罩的 SVG 遮挡，表现为点击无响应，实际是点击落在遮罩上。
3. **跨 realm 不能使用宿主的 `instanceof`**。iframe 中的元素不是宿主 realm 的 `Element` 实例，`node instanceof Element` 恒为 false。拾取器统一使用 `doc.defaultView.Element` 判定（`pick.ts` 的 `asElement()`）。
4. **注入失败必须明确报错**：`script.onload` 之后仍找不到 `TapLu.createGuide` 时抛出「可能是 CSP 挡住了外部脚本」，不静默跳过预览。

---

## 8. 错误与降级原则

1. **不阻断宿主页面**：内部异常一律 `try/catch` + `console.warn`，并通过 `onError` 通知宿主，页面保持可用。
2. **不锁定用户**：任何「必须操作」在超时后必须给出出口（`hint` / `skip` / `abort`）。
3. **数据异常不导致白屏**：JSON 校验失败（zod/schema）时报告错误并放弃该流程，不影响其他流程。
4. **单页多流程冲突**：同一时刻只允许一条流程播放；新流程进入队列，等待当前流程结束。
5. **一次性标记**：`done`、`skipped`、`closed` 都写入「不再自动弹出」（`startOnce()` 据此跳过）；只有 `started`（中途离开页面）下次继续。要每次都展示，写 `flow.start.once = false`；要重看，调用 `resetProgress(key)`。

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
│  ├─ builder/                  # @liuqinhang/builder（点选元素、步骤面板）
│  ├─ store-local/              # @liuqinhang/store-local
│  ├─ store-http/               # @liuqinhang/store-http
│  └─ vue/                      # （预留，不进第一版）@liuqinhang/vue：useGuide 薄转发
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

## 11. 待定事项

1. **builder 的开发时机：立即实现，或先手写 JSON 验证内核？** 建议先完成内核与手写 JSON，确认一条完整链路可用后再实现 builder。
2. **主题系统的范围**：仅提供一组变量是否足够，或需要像同类产品那样支持多主题切换与自定义 CSS 注入？建议第一版只做变量，并提供自定义 CSS 的扩展入口。
3. **`html` block 默认关闭**是否合适（存在 XSS 风险，但客户常需嵌入视频与图表）。
4. **许可证**：内核采用 Apache-2.0（推荐，包含专利授权）；builder 采用同一许可，或保留商业化空间。

---

## 12. 决策记录

| 日期 | 决策 | 理由 |
|---|---|---|
| 11-30 | 渲染层采用 driver.js（MIT 许可、零依赖、提供 ESM/CJS/IIFE 三种产物），封装在 `GuideRenderer` 接口之后 | 遮罩挖空、定位与滚动是最难调整的部分；接口隔离后，更换自研实现不影响上层。**intro.js / shepherd.js 为 AGPL-3.0，一律不引入** |
| 11-30 | 目标采用**候选链**而非单条选择器，命中后上报 `hitLevel` | 结构选择器在页面改版后即失效；同类产品要求开发者手写 `data-tour`，本项目将定位结果转为可观测数据 |
| 11-30 | 内核不包含「当前页面」概念，路由由宿主注入 `router` 钩子 | 宿主路由形式多样（history / hash / 小程序 web-view），内核无法准确推断 |
| 11-30 | 跨页采用流程串联 + sessionStorage（30 分钟窗口），单个步骤不跨页 | 模型简单、可读、可单独测试；避免一条流程跨 N 个页面导致状态难以维护 |
| 11-30 | 包装只做**薄包装**（框架无关），不做 `useGuide` | 维护成本最低，更换框架无需重做；事件回调携带完整状态快照，后续增加包装只需薄转发（约 1 人日/框架） |
| 11-30 | 定位为**开源项目**（Apache-2.0 内核） | 需要一个可对外交付的完整成品；同时避免受商业平台限制 |
| 11-30 | 不做 open-core 的分目录授权 | Usertour 对 `ee`/`enterprise` 目录另行授权的做法会阻碍自托管客户采用 |
| 12-01 | 跨页便签存放于 **sessionStorage**（`taplu:continue`），消费一次即清除；窗口 30 分钟 | 换页即换文档，内存状态必然丢失；窗口过期后自动丢弃，避免次日意外弹出引导 |
| 12-04 | 步骤没写 route 时继承相邻步骤的页面，不再视为「任意页」；每渲染一步都写续播便签 | 跨页流程里开场步骤原本在每一页各出现一次，进入新页时进度又从 1/N 开始 |
| 12-01 | 路由匹配**显式**：不写表示任意页，尾星表示前缀，其余精确匹配（忽略查询串/锚点/尾斜杠） | 隐式前缀会使 `/p/abc` 误命中 `/p/abcdef`；此类缺陷在引导中的表现为在不相关页面弹出 |
| 12-01 | 路由可用首星做后缀匹配 | 静态站与本地开发路径不同（`/taplu/tour/...` 对 `/apps/demo/tour/...`），逐份改 JSON 不现实 |
| 12-01 | `next` 的 `route` 未写时**本页立即继续播放** | 否则在同一页追加一个步骤需要虚构一个路由 |
| 12-01 | 进度实现先做 `createSessionStore`，不做 `localStore` | 第一版关注本次流程的完成情况，而非跨会话统计；localStorage 的永久语义容易导致「永远不再提示」 |
| 12-01 | 补 `createLocalStore()` 与 `guide.startOnce()`，并保留「仅 done / skipped 计为已看过」 | 实际接入方需要「同一台设备只展示一次」，此前只能依赖 httpStore 配套后端；`flow.start.once === false` 允许作者显式要求每次都播放 |

- **2026-12-01（M3）**：拾取器只采集「能通过 resolver 回验命中的候选」，未命中即丢弃，不保留始终无法命中的兜底候选。理由是候选链的价值在于可用性，多一条始终错误的候选会使断链报告失真。
- **2026-12-01（M3）**：点选容器内的文字时默认提升到最近的 `data-guide` 祖先（4 层以内），Alt 点选不提升。理由是 `data-guide` 是作者标注的语义块，而 id 与文案通常位于叶子节点。
- **2026-12-01（M3）**：事件订阅同时支持 `on(handler)` 与 `on(type, handler)`，后者在 `step` 事件中额外提供 `resolved`。理由是契约 5.3 已作此定义，而实现曾只支持前者；以契约为准，修改实现。
- **2026-12-01（M4b）**：命中顺位同样上报（`reportHit` + `hit` 事件 + `POST {base}/hit`），不只在上报落空时记录。理由是「首选失效但兜底命中」属于静默故障，只记录 miss 会遗漏该风险类型。
- **2026-12-01（M4b）**：`worstLevel` 一旦出现落空即固定为 `-1`，后续成功命中不改变该值。理由是汇总用于向维护者呈现历史异常，该类记录不随成功命中清除。
- **2026-12-01（M4b）**：配置台的命中记录位于 builder 的 store 装饰层（`localStorage` 的 `<storageKey>:hits`，上限 400 条），不进入内核。理由是内核不应为某个审计面板引入持久化策略。
- **2026-12-01（M6a）**：配置台只编辑**一条**跨页链路（`flowKey` + `route` + `carryState`），多分支语法在有真实需求后再定义。理由是条件表达式若提前实现，需同时定义求值时机、状态可见性及其与 `carryState` 的关系，成本远高于收益。
- **2026-12-01（M6a）**：iframe 内预览采用「向 iframe 自己的文档注入播放器」的方式，不在宿主文档中代理。理由是 driver.js 只能操作其所在的 document，在宿主绘制再投射到 iframe 的方案无法实现遮罩挖空。
- **2026-12-01（M6a）**：注入时 JS 与 CSS 必须成对注入。仅注入 JS 时气泡会被遮罩 SVG 遮挡，表现为点击无响应，排查成本较高。
- **2026-12-01（M6a）**：拾取器判定元素统一使用 `doc.defaultView.Element`，不使用宿主的 `instanceof`。理由是跨 realm 的实例判定恒为假，表现为点击被忽略且不报错。
- **2026-12-01（M6b）**：适配层只做薄转发，Vue 生命周期仅用于**建立与移除监听**，不持有引导实例。理由是跨页续播必须在组件卸载后继续生效；将实例放入组件状态是该类方案最常见的失败方式。
- **2026-12-01（M6b）**：实例按 `id` 缓存在模块级 `registry`，仅在 `disposeGuide()` 时销毁。理由是同一引导会跨多个路由，逐路由调用 `createGuide` 会产生互不共享的多份进度。
- **2026-12-01（M6b）**：`vue` 采用 peerDependency，IIFE 形态外置。理由是打入第二份 Vue 会与宿主运行时冲突（不同副本的 `ref` 互不识别）。
- **2026-12-02**：用户按 Esc 或用 × 关闭时，进度记为 `closed` 并视为「已看过」。理由是两种操作在用户认知里都是「不再看这条引导」，此前记为 `started` 会导致刷新后再次弹出，用户无法真正退出。
- **2026-12-02**：渲染层用「是否由宿主主动收起」区分关闭来源，而不是依赖 driver.js 的 `onCloseClick`。理由是 Esc 由 driver.js 内部直接销毁，不经过按钮回调；只监听按钮会漏掉整条按键路径。
- **2026-12-02**：`allow.skip` 省略时不渲染跳过按钮，只有显式写 `true` 才渲染。理由是默认给每一步加次要按钮会稀释主操作的视觉权重，而「给用户一条体面的退出路径」属于作者按场景决定的意图（参见 3.9）。
- **2026-12-02**：`keyboard` 与 Esc 解耦，Esc 归属 `close`。理由是两者分别对应「方向键与焦点」和「关闭」两件事，合并会让禁用方向键时误伤关闭能力。
- **2026-12-02**：构建产物的样式文件统一命名为 `taplu.css`，源文件名同步为 `taplu.css`，使 `dist/index.d.ts` 的 `import './taplu.css'` 指向真实存在的文件。理由是该导入会在未开启 `skipLibCheck` 的项目中产生「找不到模块」的类型错误。
- **2026-12-01（M6c）**：多分支采用**步骤级 `next` 数组 + 受限条件表达式**，不引入独立的分支节点。理由是分支的判断点就在某个步骤结束后，独立节点会让「讲什么」与「往哪走」分离；受限表达式可穷举测试，且不执行宿主脚本。
- **2026-12-01（M6c）**：条件解析失败按 `false` 处理，不抛异常。理由是引导属于增强层，一条写错的条件不应中断整条流程。
- **2026-12-01（M6c）**：上下文由宿主注入（`context` 选项与 `setContext()`），内核不读取任何全局状态。理由与路由注入一致：内核无法知道宿主的账号、套餐或权限模型。
- **2026-12-01（M6c）**：一次运行最多 500 次步骤切换，超出记 `error` 结束。理由是互跳分支是穷举表达式的必然风险，需要在运行时给出确定上限。
- **2026-12-01（M6c）**：React 侧不提供官方适配层，示例页 `apps/demo-react/` 用 `useEffect` 订阅 `change` 事件，约 15 行。理由是 React 与 Vue 的差异只在订阅方式，为对称增加一个包会扩大维护面；待有真实接入方提出需求后再提供 `@liuqinhang/react`。
- **2026-12-03**：新增结束原因 `interrupted`，被抢占不再记 `closed`。理由是 `closed` 表示用户主动关掉、计入「看过」，而被别处接管时用户并未看完；沿用 `closed` 会让「同页两条引导」或「多标签同播」把第一条永久标记成已看过。
- **2026-12-03**：跨标签页用 `BroadcastChannel` 广播 `claim`，收到同 `flowKey` 的实例让出；不支持的运行环境静默退化。理由是抢屏与进度互相覆盖是同一浏览器的局部问题，用浏览器自带的广播即可解决，不引入存储协调与轮询。
- **2026-12-03**：并发编辑采用**乐观并发控制**（保存时带 `expectedUpdatedAt`，服务端一条带条件的 `update` 判断版本），不引入锁、不做自动合并。理由是锁会带来超时与粒度问题且必须落在宿主存储层，不属于前端库职责；版本校验只需服务端多写一个 `where` 条件，接入成本最低。约定见 `docs/22-并发编辑与冲突.md`。
