/**
 * TapLu 数据模型 —— 与 docs/01-契约-数据模型与API.md 第 3 节一一对应。
 *
 * 改这里之前先改契约：契约是给人看的承诺，类型是给编译器看的同一份承诺。
 * 两边不一致时以契约为准，然后回来把类型补齐。
 */

/* ── 目标元素 ───────────────────────────────────────────── */

/** 候选选择器的类型。优先级由 `weight` 决定，而不是数组顺序。 */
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
  /** 在该选择器内部继续查找（可选），用于缩小范围 */
  scope?: string
  /** 越大越优先；缺省 50。同一元素上多个候选按此降序尝试 */
  weight?: number
}

export interface GuideExpect {
  tag?: string
  textIncludes?: string
}

export interface GuideTarget {
  /** 候选链：一条断了还有下一条，这是自愈的全部秘密 */
  candidates: GuideSelector[]
  expect?: GuideExpect
  /** 期望命中的元素数量范围，用于发现「一个选择器突然匹配到 8 个按钮」 */
  match?: { min?: number; max?: number }
  /** 采集时的元素快照（调试用，不参与匹配） */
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
  /** 是否遮住元素以外的区域 */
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
  /** `@self` 表示目标元素本身；缺省也是目标元素 */
  target?: string
  /** 等多久没等到就按 onTimeout 处理，缺省 20000 */
  timeoutMs?: number
  onTimeout?: 'skip' | 'abort' | 'hint'
}

export interface GuideAdvance {
  mode: 'click' | 'action' | 'auto'
  action?: GuideAction
  autoDelayMs?: number
}

export interface GuideAllow {
  skip?: boolean
  previous?: boolean
  /** 点元素以外的区域：ignore 无反应 / skip 跳过本步 / block 完全锁住 */
  clickOutside?: 'ignore' | 'skip' | 'block'
  close?: boolean
  keyboard?: boolean
}

export interface GuideRouteMatch {
  path: string
  match?: 'exact' | 'prefix'
}

export type MissPolicy = 'skip' | 'center' | 'abort'

export interface GuideStep {
  id: string
  target?: GuideTarget
  placement?: Placement
  content?: GuideContent
  highlight?: GuideHighlight
  advance?: GuideAdvance
  allow?: GuideAllow
  route?: GuideRouteMatch
  /** 目标找不到时怎么办，缺省 skip */
  onMiss?: MissPolicy
  meta?: Record<string, unknown>
}

/* ── 流程 ───────────────────────────────────────────────── */

export type StartTrigger = 'manual' | 'first-visit' | 'element' | 'event'

export interface GuideStart {
  route?: string
  trigger?: StartTrigger
  element?: string
  event?: string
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

export type ProgressStatus = 'started' | 'done' | 'skipped'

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
 * 命中上报：这一步最终是「第几顺位」命中的。
 *
 * 0 = 首选候选命中（锚点健康），>0 = 靠后面的候选兜住了（说明首选已经失效），
 * -1 不会出现在这里（全落空走 `reportMiss`）。配置台用它排「哪些步骤的锚点正在烂」。
 */
export interface GuideHitReport {
  flowKey: string
  flowVersion: number
  stepId: string
  route: string
  hitLevel: number
  /** 这一步一共配了几条候选，便于判断「降级到最后一跳」有多危险 */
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

export interface GuideRouter {
  getRoute(): string
  /** 返回取消订阅函数 */
  onChange(handler: (route: string) => void): () => void
}

/** 跨页续播的便签：这条做完了，下一页接着放哪条 */
export interface PendingContinuation {
  flowKey: string
  /** 缺省表示「哪一页都行」；`/p/*` 表示前缀匹配 */
  route?: string
  /** 需要带过去的东西（`link.carryState` 为真时就是上一条 flow 的 meta） */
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
  /** 命中的是第几个候选（0 表示第一顺位命中，越大说明越靠兜底） */
  hitLevel: number
  /** -1 表示全部落空 */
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
  /** 可选的轻提示（例如「必须先点一下高亮按钮」） */
  nudge?(message: string): void
  /** 可选的重排（宿主布局变化后重新定位气泡） */
  refresh?(): void
}

export interface GuideInstanceOptions {
  store?: GuideStore
  renderer?: GuideRenderer
  router?: GuideRouter
  theme?: GuideTheme
  /** 允许 content.blocks 里的 html 块，缺省 false */
  allowHtml?: boolean
  /** 打开后往 console 打解析过程 */
  debug?: boolean
  /** 目标全部落空时是否继续往下走，缺省 true（配合每个 step 的 onMiss） */
  continueOnMiss?: boolean
  /** 等目标元素出现的最长时间，缺省 3000ms */
  waitForElementMs?: number
  /** 目标查找的根节点，缺省 document */
  root?: ParentNode
  /** 跨页续播便签的存放处，缺省 sessionStorage（30 分钟窗口） */
  continuation?: ContinuationStore
  /** 续播窗口毫秒数，缺省 30 分钟；填 0 表示不过期 */
  continueWindowMs?: number
  /** 路由变化时自动续上匹配的便签，缺省 true */
  autoResume?: boolean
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

export type GuideEvent =
  | { type: 'change'; state: GuideState }
  | { type: 'step'; state: GuideState; resolved: ResolvedStep }
  | { type: 'miss'; report: GuideMissReport }
  | { type: 'hit'; report: GuideHitReport }
  | { type: 'end'; flowKey: string; reason: 'done' | 'skipped' | 'closed' | 'error' }
  | { type: 'error'; error: Error }

export type GuideEventHandler = (event: GuideEvent) => void
