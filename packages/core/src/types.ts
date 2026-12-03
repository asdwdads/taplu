/**
 * TapLu 数据模型 —— 与 docs/01-契约-数据模型与API.md 第 3 节一一对应。
 *
 * 修改此处前需同步更新契约：契约面向使用者，类型供编译器校验，两者描述同一份约定。
 * 两者不一致时以契约为准，随后补齐类型。
 */

/* ── 锚点元素 ───────────────────────────────────────────── */

/** 候选选择器的类型。命中顺位由 `weight` 决定，与数组顺序无关。 */
export type SelectorKind = 'attr' | 'id' | 'name' | 'text' | 'path' | 'css'

export interface GuideSelector {
  kind: SelectorKind
  /**
   * - attr: `data-guide="upload"`（属性选择器片段，不含方括号）
   * - id:   `wz-drop`
   * - name: `username`
   * - text: `点击或拖拽 Excel 到这里`
   * - path: `div.wrap > div:nth-child(2) > button`
   * - css:  任意 CSS 选择器
   */
  expr: string
  /** 在该选择器内部继续查找，可选，用于缩小范围 */
  scope?: string
  /** 数值越大顺位越前；缺省 50。同一锚点上的多个候选按此降序尝试 */
  weight?: number
}

export interface GuideExpect {
  tag?: string
  textIncludes?: string
}

export interface GuideTarget {
  /** 候选选择器列表：按命中顺位依次尝试，首选未命中时由后续候选接替 */
  candidates: GuideSelector[]
  expect?: GuideExpect
  /** 期望命中的元素数量范围，用于发现选择器匹配数量异常 */
  match?: { min?: number; max?: number }
  /** 采集时的元素快照，仅用于调试，不参与匹配 */
  snapshot?: string
}

/* ── 内容与表现 ─────────────────────────────────────────── */

export type Placement = 'top' | 'right' | 'bottom' | 'left' | 'auto' | 'center'

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; src: string; alt?: string }
  | { type: 'video'; src: string }
  | { type: 'html'; html: string }

export interface GuideContent {
  title?: string
  body?: string
  blocks?: ContentBlock[]
}

export interface GuideHighlight {
  /** 是否遮住锚点以外的区域 */
  mask?: boolean
  padding?: number
  radius?: number
  maskColor?: string
  scrollIntoView?: boolean
  pulse?: boolean
}

/* ── 推进方式 ───────────────────────────────────────────── */

export type ActionEvent = 'click' | 'input' | 'change' | 'navigate'

export interface GuideAction {
  event: ActionEvent
  /** `@self` 表示锚点元素本身；缺省同样是锚点元素 */
  target?: string
  /** 等待时长，超时后按 onTimeout 处理，缺省 20000 */
  timeoutMs?: number
  onTimeout?: 'skip' | 'abort' | 'hint'
}

export interface GuideAdvance {
  mode: 'click' | 'action' | 'auto'
  action?: GuideAction
  autoDelayMs?: number
}

export interface GuideAllow {
  /**
   * 显示「跳过」按钮。缺省不显示：省略时不渲染该按钮，只有显式写 true 才渲染，
   * 文案用 `step.skipBtnText`（缺省「跳过」）。点击后跳过当前步骤，最后一步则结束整条流程。
   */
  skip?: boolean
  /** 是否显示「上一步」，缺省显示（第一步不显示） */
  previous?: boolean
  /** 元素以外区域的行为：ignore 不响应 / skip 跳过该步骤 / block 阻断推进 */
  clickOutside?: 'ignore' | 'skip' | 'block'
  /** 是否允许关闭（右上角关闭按钮与 ESC 键），缺省允许。ESC 归属此项，与 keyboard 无关 */
  close?: boolean
  /** 是否允许键盘控制方向键与 Tab 焦点，缺省允许；不影响 ESC 能否关闭 */
  keyboard?: boolean
}

export interface GuideRouteMatch {
  path: string
  match?: 'exact' | 'prefix'
}

export type MissPolicy = 'skip' | 'center' | 'abort'

/**
 * 步骤级分支：按宿主提供的上下文决定接下来去哪里。
 *
 * 各项按数组顺序求值，第一个命中的分支生效；省略 when 的项作为兜底分支。
 * 同时省略 stepId 与 flowKey 表示结束当前流程。
 */
export interface GuideBranch {
  /** 条件表达式，例如 role === 'teacher'；省略表示无条件命中 */
  when?: string
  /** 跳转到本流程内的步骤 id */
  stepId?: string
  /** 结束当前流程并交给另一条流程继续 */
  flowKey?: string
  /** 交给另一条流程时的目标路径；省略表示本页继续 */
  route?: string
  /** 交给另一条流程时是否携带当前流程的 meta */
  carryState?: boolean
}

export interface GuideStep {
  id: string
  target?: GuideTarget
  placement?: Placement
  content?: GuideContent
  highlight?: GuideHighlight
  advance?: GuideAdvance
  allow?: GuideAllow
  route?: GuideRouteMatch
  /** 步骤级分支；未命中任何分支时按顺序进入下一步 */
  next?: GuideBranch[]
  /** 锚点未命中时的处理方式，缺省 skip */
  onMiss?: MissPolicy
  /** `allow.skip: true` 时「跳过」按钮的文案，缺省「跳过」 */
  skipBtnText?: string
  meta?: Record<string, unknown>
}

/* ── 流程 ───────────────────────────────────────────────── */

export type StartTrigger = 'manual' | 'first-visit' | 'element' | 'event'

export interface GuideStart {
  route?: string
  trigger?: StartTrigger
  element?: string
  event?: string
  /**
   * 是否只教一次：缺省 true，走完（done）、主动跳过（skipped）或主动关闭（closed）都算看过。
   * 写 false 表示每次进入都展示，`,startOnce()` 也会照常展示。
   */
  once?: boolean
  delayMs?: number
  waitSeconds?: number
}

export interface GuideLink {
  flowKey: string
  route?: string
  carryState?: boolean
}

export interface GuideTheme {
  primary?: string
  primaryContrast?: string
  text?: string
  surface?: string
  radius?: number
  overlayColor?: string
  overlayOpacity?: number
  stagePadding?: number
  stageRadius?: number
  fontFamily?: string
}

export interface GuideFlow {
  schemaVersion: 1
  key: string
  version: number
  name?: string
  start?: GuideStart
  theme?: GuideTheme
  steps: GuideStep[]
  next?: GuideLink[]
  meta?: Record<string, unknown>
}

/* ── 进度与上报 ─────────────────────────────────────────── */

/**
 * 进度状态。
 *
 * - `started`：进过这条流程但没走完（中途离开页面），下次仍会继续教
 * - `done`：走完最后一步
 * - `skipped`：用户主动跳过整条流程
 * - `closed`：用户用关闭按钮或 ESC 主动退出
 *
 * `done`、`skipped`、`closed` 都算「看过」，`startOnce()` 不再展示。
 */
export type ProgressStatus = 'started' | 'done' | 'skipped' | 'closed'

export interface GuideProgress {
  flowKey: string
  flowVersion: number
  stepIndex: number
  status: ProgressStatus
  updatedAt: number
}

export interface GuideMissReport {
  flowKey: string
  stepVersion: number
  stepId: string
  route: string
  triedSelectors: string[]
  hitLevel: number
  snapshot?: string
  at: number
}

/**
 * 命中上报：该步骤最终以第几顺位命中。
 *
 * 0 表示首选候选命中，大于 0 表示由后续候选命中（首选已失效）；
 * -1 不会出现在此处，全部候选未命中时走 `reportMiss`。配置台据此确定需关注的步骤。
 */
export interface GuideHitReport {
  flowKey: string
  flowVersion: number
  stepId: string
  route: string
  hitLevel: number
  /** 该步骤配置的候选数量，用于判断命中顺位下降的影响范围 */
  candidateCount: number
  at: number
}

/* ── 宿主注入的契约 ─────────────────────────────────────── */

export interface GuideStore {
  loadFlow(key: string): GuideFlow | null | Promise<GuideFlow | null>
  getProgress(key: string): GuideProgress | null | Promise<GuideProgress | null>
  saveProgress(progress: GuideProgress): void | Promise<void>
  reportMiss?(report: GuideMissReport): void | Promise<void>
  /** 可选：每步解析成功后的命中顺位，用于统计锚点健康度 */
  reportHit?(report: GuideHitReport): void | Promise<void>
}

/**
 * 流程的发布状态。
 *
 * - `draft`：保存过但未上线；只有后台能看到它，播放端读到的仍是上一次发布的版本。
 * - `published`：线上版本；播放端只读这一种。
 */
export type FlowStatus = 'draft' | 'published'

/** 后台管理用的一条流程记录：配置本体 + 管理属性 */
export interface GuideFlowRecord {
  key: string
  flow: GuideFlow
  status: FlowStatus
  createdAt: number
  updatedAt: number
}

/**
 * 可选的管理能力：只有后台管理页用到，播放端不依赖它。
 *
 * 与 `GuideStore` 分开，是为了让接入方按需实现——只要播放，就不必提供增删改；
 * 要做后台管理，再实现这一层即可（参考实现在 apps/store-server/）。
 */
/**
 * 带版本校验的保存结果。
 *
 * `conflict` 表示「你基于的那一版已经被人改过了」：服务端没有写入，并把当前
 * 那一版一并返回，由界面决定是覆盖还是重新载入。
 */
export type GuideSaveResult =
  | { ok: true; record: GuideFlowRecord }
  | { ok: false; reason: 'conflict'; current: GuideFlowRecord | null }
  | { ok: false; reason: 'error'; message?: string }

export interface GuideAdminStore {
  listRecords(): GuideFlowRecord[] | Promise<GuideFlowRecord[]>
  /** 新建或整体覆盖一条记录（按 key 去重），返回落库后的记录 */
  saveRecord(record: GuideFlowRecord): GuideFlowRecord | null | Promise<GuideFlowRecord | null>
  deleteRecord(key: string): boolean | Promise<boolean>
  /** 切换发布状态；只有 published 的记录对播放端可见 */
  setStatus(key: string, status: FlowStatus): GuideFlowRecord | null | Promise<GuideFlowRecord | null>
  /**
   * 带版本校验的保存（乐观并发控制）。
   *
   * 可选：不实现就退化成 `saveRecord` 的「后写覆盖先写」。
   * 实现了、且调用方传了 `expectedUpdatedAt`，服务端应当在版本不一致时拒绝写入，
   * 并返回当前那一版。这不需要数据库行锁——一条带条件的 update 就够。
   */
  saveRecordVersioned?(
    record: GuideFlowRecord,
    expected: { updatedAt: number },
  ): GuideSaveResult | Promise<GuideSaveResult>
}

export interface GuideRouter {
  getRoute(): string
  /** 返回取消订阅函数 */
  onChange(handler: (route: string) => void): () => void
}

/** 跨页续播记录：当前流程结束后接着播放的流程 */
export interface PendingContinuation {
  flowKey: string
  /**
   * 从第几步接着放。一条流程可以跨多页，上一页放完属于它的步骤后，
   * 会把「下一页该从哪一步接」记在这里。
   */
  stepIndex?: number
  /** 缺省表示任意页面均可续播；`/p/*` 表示前缀匹配 */
  route?: string
  /** 需要传递的数据；`link.carryState` 为真时为上一条流程的 meta */
  carry?: unknown
  at: number
}

export interface ContinuationStore {
  read(now?: number): PendingContinuation | null
  write(pending: PendingContinuation): void
  clear(): void
}

/* ── 运行时 ─────────────────────────────────────────────── */

export interface ResolvedStep {
  step: GuideStep
  element: Element | null
  /** 命中的候选下标：0 表示首选候选命中，数值越大表示命中顺位越靠后 */
  hitLevel: number
  /** -1 表示全部候选未命中 */
  triedSelectors: string[]
}

export interface ShowContext {
  index: number
  total: number
  canPrev: boolean
  canNext: boolean
  theme?: GuideTheme
  onNext(): void
  onPrev(): void
  onSkip(): void
  onClose(): void
}

export interface GuideRenderer {
  mount(): void
  show(resolved: ResolvedStep, ctx: ShowContext): void
  hide(): void
  destroy(): void
  /** 可选的轻提示，例如「请先点击高亮的锚点区域」 */
  nudge?(message: string): void
  /** 可选的重排（宿主布局变化后重新定位气泡） */
  refresh?(): void
}

export interface GuideInstanceOptions {
  store?: GuideStore
  renderer?: GuideRenderer
  router?: GuideRouter
  theme?: GuideTheme
  /** 是否允许 content.blocks 中的 html 块，缺省 false */
  allowHtml?: boolean
  /** 打开后在 console 输出解析过程 */
  debug?: boolean
  /** 锚点全部未命中时是否继续执行后续步骤，缺省 true，与每个步骤的 onMiss 配合使用 */
  continueOnMiss?: boolean
  /** 等待锚点元素出现的最长时间，缺省 3000ms */
  waitForElementMs?: number
  /** 同一页面是否只允许一处引导，缺省 true；关掉就会出现两套遮罩互相盖住 */
  exclusive?: boolean
  /**
   * 别的标签页开始播放同一条流程时，本页怎么处理。
   *
   * - `halt`（缺省）：让出，安静收起来并记 `interrupted`（不算看过，下次还会教）
   * - `ignore`：各播各的，互不干扰
   *
   * 仅在浏览器支持 BroadcastChannel 时生效。
   */
  crossTab?: 'halt' | 'ignore'
  /** 锚点查找的根节点，缺省 document */
  root?: ParentNode
  /** 跨页续播记录的存放处，缺省 sessionStorage，窗口 30 分钟 */
  continuation?: ContinuationStore
  /** 续播窗口毫秒数，缺省 30 分钟；填 0 表示不过期 */
  continueWindowMs?: number
  /** 路由变化时自动续播匹配的记录，缺省 true */
  autoResume?: boolean
  /** 分支条件的求值上下文，例如 { role: 'teacher', plan: 'pro' } */
  context?: Record<string, unknown>
  /**
   * 播放前的流程校验强度，缺省 warn：
   * - off：完全不校验（旧行为）
   * - warn：有阻断性问题时在控制台打印，仍然尝试播放
   * - strict：有阻断性问题时拒绝播放并触发 onError（适合「JSON 由人/模型手写」的场景）
   */
  validate?: 'off' | 'warn' | 'strict'
  onMiss?: (report: GuideMissReport) => void
  onError?: (error: Error) => void
}

export interface GuideState {
  active: boolean
  flowKey: string | null
  stepIndex: number
  total: number
  step: GuideStep | null
  canPrev: boolean
  canNext: boolean
}

/**
 * 引导结束的原因。
 *
 * - `done` 走到最后一步
 * - `skipped` 用户主动跳过
 * - `closed` 用户关掉气泡（按 Esc、点关闭按钮）
 * - `route` 本页的步骤播完，后续步骤在别的页面（已写续播便签）
 * - `error` 出错中断
 * - `interrupted` 被别处的引导抢占（同页另一条，或另一个标签页开始播同一条）
 *
 * 只有 `done`、`skipped`、`closed` 会写成「看过」；`interrupted` 记 `started`，
 * 因为用户并没有看完，下次进页面还应该教。
 */
export type GuideEndReason = 'done' | 'skipped' | 'closed' | 'error' | 'route' | 'interrupted'

export type GuideEvent =
  | { type: 'change'; state: GuideState }
  | { type: 'step'; state: GuideState; resolved: ResolvedStep }
  | { type: 'miss'; report: GuideMissReport }
  | { type: 'hit'; report: GuideHitReport }
  | { type: 'end'; flowKey: string; reason: GuideEndReason }
  | { type: 'error'; error: Error }

export type GuideEventHandler = (event: GuideEvent) => void
