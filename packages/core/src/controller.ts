import { matchBranch } from './branch'
import { routeMatches, createContinuationStore } from './continuation'
import { resolveTarget, waitForTarget } from './resolver'
import { createMemoryStore } from './store/memory'
import { formatIssues, validateFlow } from './validate'
import type {
  ContinuationStore,
  GuideEndReason,
  GuideEventHandler,
  GuideFlow,
  GuideHitReport,
  GuideInstanceOptions,
  GuideLink,
  GuideMissReport,
  GuideProgress,
  GuideRenderer,
  GuideState,
  GuideStep,
  GuideStore,
  PendingContinuation,
  ResolvedStep,
  ShowContext,
} from './types'

/**
 * 状态机：当前流程、当前步骤、推进条件、锚点缺失时的处理与进度写入。
 *
 * 本模块不处理 DOM 细节：元素查找交给 resolver，界面绘制交给 renderer。
 * 因此更换渲染实现或页面解析策略无需改动本文件。
 */

const DEFAULT_WAIT_MS = 3000

/** 广播频道名：同源的所有标签页共用一条 */
const CHANNEL_NAME = 'taplu:guide'

export interface GuideInstance {
  /**
   * 开始一条引导流程。
   * 不传 key 时先读取跨页续播便签，路由匹配则继续；否则回退到上一次的流程。
   */
  start(flowKey?: string): Promise<boolean>
  /**
   * 仅当本设备尚未看过该流程时启动。
   * 配合 localStore 等持久化存储适配器时，这是「首次进入才展示一次」的唯一入口；
   * 已看过（done / skipped）则返回 false，不绘制任何内容。
   */
  startOnce(flowKey?: string): Promise<boolean>
  /** 仅执行续播：存在便签且路由匹配才启动，否则返回 false 且不绘制内容 */
  resume(): Promise<boolean>
  /** 读取续播便签，不消费。用于调试与「继续上次引导」按钮 */
  pending(): PendingContinuation | null
  startFlow(flow: GuideFlow): Promise<boolean>
  next(): void
  prev(): void
  /** 跳过当前步骤，继续下一步 */
  skipStep(): void
  /** 结束整条引导流程，进度记为 skipped */
  skip(): void
  stop(): void
  destroy(): void
  state(): GuideState
  getProgress(): GuideProgress | null
  resetProgress(flowKey?: string): void
  /** 合并分支条件的求值上下文；下一次步骤切换时生效 */
  setContext(patch: Record<string, unknown>): void
  /** 读取当前分支条件的求值上下文（副本） */
  getContext(): Record<string, unknown>
  /** 订阅全部事件，回调收到完整 GuideEvent（含 type 字段） */
  on(handler: GuideEventHandler): () => void
  /** 只订阅某一种事件，回调实参按契约 5.3 展开，无需自行判断 type */
  on<K extends keyof GuideEventPayloads>(
    type: K,
    handler: (...args: GuideEventPayloads[K]) => void,
  ): () => void
  /** 移除某种事件的一个监听 */
  off<K extends keyof GuideEventPayloads>(
    type: K,
    handler: (...args: GuideEventPayloads[K]) => void,
  ): void
}

/**
 * `on(type, handler)` 的实参表。
 * 使用元组而非联合类型，使每个事件只接收自身的参数。
 */
export interface GuideEventPayloads {
  change: [GuideState]
  step: [GuideState, ResolvedStep]
  miss: [GuideMissReport]
  hit: [GuideHitReport]
  end: [{ flowKey: string; reason: GuideEndReason }]
  error: [Error, Record<string, unknown>]
}

const EVENT_NAMES: Record<string, string[]> = {
  click: ['click'],
  input: ['input'],
  change: ['change'],
  navigate: ['popstate', 'hashchange'],
}

/**
 * 页面是否有真实布局。
 * jsdom 里所有 getBoundingClientRect 都是 0，若据此判「元素不可见」，测试与 SSR 预渲染会全线误判，
 * 所以先确认整页有尺寸，再对单个元素下结论。
 */
function hasLayout(): boolean {
  const body = typeof document === 'undefined' ? null : document.body
  if (!body || typeof body.getBoundingClientRect !== 'function') return false
  const rect = body.getBoundingClientRect()
  return rect.width > 0 || rect.height > 0
}

/** 元素被某个 overflow: hidden/clip 的祖先裁到外面去了吗 */
function clippedAway(element: Element): boolean {
  const view = element.ownerDocument?.defaultView
  if (!view) return false
  const rect = element.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  let node: Element | null = element.parentElement
  for (let depth = 0; node && depth < 32; depth += 1) {
    const style = view.getComputedStyle(node)
    const overflow = `${style.overflow} ${style.overflowX} ${style.overflowY}`
    if (overflow.includes('hidden') || overflow.includes('clip')) {
      const box = node.getBoundingClientRect()
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) return true
    }
    node = node.parentElement
    if (!node) {
      // 走到 shadow 边界就停：跨边界的高亮由渲染层自己处理
      break
    }
  }
  return false
}

/** 元素在页面上是否占着可见面积：0×0 或被裁掉的锚点高亮出来只是一个点，气泡位置也算不准 */
function hasBox(element: Element): boolean {
  if (!hasLayout()) return true
  if (typeof element.getBoundingClientRect !== 'function') return true
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  return !clippedAway(element)
}

/** 同一页面同时只该有一处引导：两套遮罩互相盖住，用户的点击会先被上面那层吃掉 */
const liveGuides = new Set<(by: string) => void>()

export function createGuide(options: GuideInstanceOptions = {}): GuideInstance {
  const store: GuideStore = options.store ?? createMemoryStore()
  const renderer: GuideRenderer | null = options.renderer ?? null
  const handlers = new Set<GuideEventHandler>()
  const typedHandlers = new Map<string, Set<(...args: unknown[]) => void>>()
  const continuation: ContinuationStore =
    options.continuation ?? createContinuationStore({ windowMs: options.continueWindowMs })

  let flow: GuideFlow | null = null
  let index = 0
  let active = false
  let cleaning: Array<() => void> = []
  /** 分支条件的求值上下文，由宿主在接入时或运行中提供 */
  let context: Record<string, unknown> = { ...(options.context ?? {}) }
  /** 分支跳转的去向；非空时覆盖 flow.next，用于「按条件换一条流程」 */
  let branchNext: GuideLink | null = null
  /** 本次运行已展示的步骤次数，用于拦住互跳分支构成的死循环 */
  let visited = 0
  const MAX_VISITS = 500

  const currentRoute = (): string => options.router?.getRoute() ?? ''

  const debug = options.debug === true
  const log = (message: string): void => {
    if (debug) console.info(`[TapLu] ${message}`)
  }

  function emit(event: Parameters<GuideEventHandler>[0]): void {
    for (const handler of handlers) {
      try {
        handler(event)
      } catch (error) {
        // 宿主监听器抛错不得中断引导
        console.error('[TapLu] 监听器执行出错', error)
      }
    }

    const typed = typedHandlers.get(event.type)
    if (!typed) return
    const args = payloadOf(event)
    for (const handler of typed) {
      try {
        handler(...args)
      } catch (error) {
        console.error('[TapLu] 监听器执行出错', error)
      }
    }
  }

  /**
   * 两种写法都收：
   *   on(handler)        —— 要全部事件的人（自己 if 判断 type）
   *   on('step', cb)     —— 只要一种的人（实参按 GuideEventPayloads，一步到位）
   */
  function subscribe(first: unknown, second?: unknown): () => void {
    if (typeof first === 'function') {
      const handler = first as GuideEventHandler
      handlers.add(handler)
      return () => {
        handlers.delete(handler)
      }
    }

    if (typeof first !== 'string' || typeof second !== 'function') return () => undefined
    const handler = second as (...args: unknown[]) => void
    const bucket = typedHandlers.get(first) ?? new Set<(...args: unknown[]) => void>()
    bucket.add(handler)
    typedHandlers.set(first, bucket)
    return () => {
      bucket.delete(handler)
      if (bucket.size === 0) typedHandlers.delete(first)
    }
  }

  function unsubscribe(type: unknown, handler: unknown): void {
    if (typeof type !== 'string' || typeof handler !== 'function') return
    const bucket = typedHandlers.get(type)
    if (!bucket) return
    bucket.delete(handler as (...args: unknown[]) => void)
    if (bucket.size === 0) typedHandlers.delete(type)
  }

  /** 把完整事件拆成 `on(type, handler)` 约定的实参 */
  function payloadOf(event: Parameters<GuideEventHandler>[0]): unknown[] {
    switch (event.type) {
      case 'change':
        return [event.state]
      case 'step':
        return [event.state, event.resolved]
      case 'miss':
        return [event.report]
      case 'hit':
        return [event.report]
      case 'end':
        return [{ flowKey: event.flowKey, reason: event.reason }]
      case 'error':
        return [event.error, {}]
      default:
        return []
    }
  }

  function fail(error: unknown): void {
    const normalized = error instanceof Error ? error : new Error(String(error))
    // 宿主自己的 onError 抛错不能反过来打断引导流程
    try {
      options.onError?.(normalized)
    } catch (secondary) {
      if (typeof console !== 'undefined') console.error('[TapLu] onError 回调执行出错', secondary)
    }
    emit({ type: 'error', error: normalized })
  }

  /**
   * 播放前的结构校验。
   *
   * 默认 warn：把阻断性问题打印到控制台，但照旧尝试播放（免得一个拼错的步骤让整条引导消失）。
   * strict：直接拒播并触发 onError，适合 JSON 由人或模型手写、希望「错就大声说」的场景。
   */
  function checkFlow(candidate: GuideFlow): boolean {
    const mode = options.validate ?? 'warn'
    if (mode === 'off') return true
    const result = validateFlow(candidate)
    if (result.ok) return true
    const detail = formatIssues(result)
    if (mode === 'strict') {
      fail(new Error(`引导流程未通过校验：\n${detail}`))
      return false
    }
    if (typeof console !== 'undefined') {
      console.warn(`[TapLu] 引导流程「${String(candidate.key ?? '')}」存在阻断性问题，仍会尝试播放：\n${detail}`)
    }
    return true
  }

  function snapshot(): GuideState {
    const step = flow && flow.steps[index] ? (flow.steps[index] as GuideStep) : null
    return {
      active,
      flowKey: flow?.key ?? null,
      stepIndex: index,
      total: flow?.steps.length ?? 0,
      step,
      canPrev: active && index > 0,
      canNext: active && !!flow && index < flow.steps.length - 1,
    }
  }

  function cleanup(): void {
    for (const disposer of cleaning) {
      try {
        disposer()
      } catch (error) {
        log(`清理失败：${String(error)}`)
      }
    }
    cleaning = []
  }

  function saveProgress(status: GuideProgress['status']): void {
    if (!flow) return
    const progress: GuideProgress = {
      flowKey: flow.key,
      flowVersion: flow.version,
      stepIndex: index,
      status,
      updatedAt: Date.now(),
    }
    try {
      void store.saveProgress(progress)
    } catch (error) {
      fail(error)
    }
  }

  function reportMiss(resolved: ResolvedStep, reason: string): void {
    if (!flow) return
    const report: GuideMissReport = {
      flowKey: flow.key,
      stepVersion: flow.version,
      stepId: resolved.step.id,
      route: options.router?.getRoute() ?? '',
      triedSelectors: resolved.triedSelectors,
      hitLevel: resolved.hitLevel,
      snapshot: resolved.step.target?.snapshot,
      at: Date.now(),
    }
    options.onMiss?.(report)
    emit({ type: 'miss', report })
    try {
      void store.reportMiss?.(report)
    } catch (error) {
      fail(error)
    }
    log(`锚点未命中：${resolved.step.id}（${reason}）`)
  }

  function reportHit(resolved: ResolvedStep): void {
    if (!flow) return
    const report: GuideHitReport = {
      flowKey: flow.key,
      flowVersion: flow.version,
      stepId: resolved.step.id,
      route: options.router?.getRoute() ?? '',
      hitLevel: resolved.hitLevel,
      candidateCount: resolved.step.target?.candidates.length ?? 0,
      at: Date.now(),
    }
    emit({ type: 'hit', report })
    try {
      void store.reportHit?.(report)
    } catch (error) {
      fail(error)
    }
  }

  /** 被别处的引导接管：安静收起来，别丢下第二套遮罩 */
  function haltSelf(by: string): void {
    if (!active) return
    log(`${by}开始播放引导，本处停止`)
    finish('interrupted')
  }

  /** 开始播放前占住屏幕：先把页面上其它正在播的引导收起来，再通知其它标签页 */
  function claimScreen(): void {
    // 同页互斥只在管得着的时候做；广播无论 exclusive 与否都要发，
    // 否则「不同标签页之间互不共享 liveGuides」的情形就协调不起来了。
    if (options.exclusive !== false) {
      for (const halt of Array.from(liveGuides)) {
        if (halt === haltSelf) continue
        halt('同一页面的另一处引导')
      }
      liveGuides.add(haltSelf)
    }
    const channel = channelOf()
    if (channel && flow) {
      try {
        channel.postMessage({ type: 'claim', tab: tabId, flowKey: flow.key })
      } catch {
        /* 广播失败不影响本页播放 */
      }
    }
  }

  /**
   * 跨标签页协调用的频道（懒创建）。
   *
   * 浏览器的 BroadcastChannel 只在同源标签页之间通消息；老环境没有这个构造器时
   * 直接返回 null，行为退化成「各标签页互不知情」——这比抛错好。
   */
  function channelOf(): BroadcastChannel | null {
    if (options.crossTab === 'ignore') return null
    if (channel !== null) return channel
    const ctor = (globalThis as { BroadcastChannel?: typeof BroadcastChannel }).BroadcastChannel
    if (typeof ctor !== 'function') return null
    try {
      const created = new ctor(CHANNEL_NAME)
      created.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; tab?: string; flowKey?: string } | null
        if (!data || data.type !== 'claim' || data.tab === tabId) return
        if (!active || !flow || data.flowKey !== flow.key) return
        haltSelf('另一个标签页')
      }
      channel = created
      return created
    } catch {
      return null
    }
  }

  function closeChannel(): void {
    if (!channel) return
    try {
      channel.close()
    } catch {
      /* 已经关过了 */
    }
    channel = null
  }

  function finish(reason: GuideEndReason): void {
    liveGuides.delete(haltSelf)
    const finished = flow
    const key = finished?.key ?? ''
    active = false
    cleanup()
    renderer?.hide()
    saveProgress(
      reason === 'done'
        ? 'done'
        : reason === 'skipped'
          ? 'skipped'
          : reason === 'closed'
            ? 'closed'
            : 'started',
    )
    emit({ type: 'end', flowKey: key, reason })
    emit({ type: 'change', state: snapshot() })
    const override = branchNext
    branchNext = null
    if (reason === 'done' && finished) {
      handoff(override ? { ...finished, next: [override] } : finished)
    }
  }

  /**
   * 流程结束后按 `next` 决定后续去向。
   *
   * - 未写 route，或 route 指向当前页：本页立即继续下一流程
   * - 写了其他 route：写入续播便签，到达该页后续播（30 分钟内有效）
   */
  function handoff(finished: GuideFlow): void {
    const links = finished.next ?? []
    const link = links[0]
    if (!link) return
    const route = currentRoute()
    if (!link.route || routeMatches(link.route, route)) {
      log(`本页继续 ${link.flowKey}`)
      void loadAndBegin(link.flowKey)
      return
    }
    continuation.write({
      flowKey: link.flowKey,
      route: link.route,
      carry: link.carryState === true ? finished.meta : undefined,
      at: Date.now(),
    })
    log(`已写入续播便签：${link.flowKey}（等待路由 ${link.route}）`)
  }

  /**
   * 判断本设备是否已看过该引导流程。
   *
   * done / skipped / closed 视为已看过：中途离开页面（started）下次仍需继续，
   * 而用户主动跳过（skipped）或用关闭按钮、ESC 退出（closed）都表示「不想再看」。
   * flow.start.once === false 表示作者要求每次展示，此处直接返回 false。
   */
  async function hasSeen(key: string): Promise<boolean> {
    try {
      const loaded = await store.loadFlow(key)
      if (loaded?.start?.once === false) return false
      const progress = await store.getProgress(key)
      const status = progress?.status
      return status === 'done' || status === 'skipped' || status === 'closed'
    } catch (error) {
      // 进度读取失败不应阻止引导：视为未看过并继续
      fail(error)
      return false
    }
  }

  async function loadAndBegin(key: string, from = 0): Promise<boolean> {
    try {
      const loaded = await store.loadFlow(key)
      if (!loaded) {
        fail(new Error(`未找到引导流程 ${key}`))
        return false
      }
      return begin(loaded, from)
    } catch (error) {
      fail(error)
      return false
    }
  }

  /** 需要用户实际操作的步骤：监听事件，并在超时后按策略处理 */
  function armAction(step: GuideStep, resolved: ResolvedStep): void {
    const advance = step.advance
    if (!advance || advance.mode !== 'action' || !advance.action) return

    const action = advance.action
    const timeoutMs = action.timeoutMs ?? 20000
    const eventNames =
      action.event === 'navigate'
        ? EVENT_NAMES.navigate ?? []
        : EVENT_NAMES[action.event] ?? []

    const targets: Array<Element | Window> = []
    if (action.event === 'navigate') {
      targets.push(window)
    } else {
      const custom = action.target && action.target !== '@self' ? action.target : null
      const element = custom ? resolveTarget({ candidates: [{ kind: 'css', expr: custom }] }, { root: options.root }).element : resolved.element
      if (element) targets.push(element)
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    let hinted = false
    let done = false

    const disarm = (): void => {
      done = true
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
      for (const target of targets) {
        for (const name of eventNames) target.removeEventListener(name, onEvent)
      }
    }

    function onEvent(): void {
      if (done) return
      disarm()
      log(`步骤 ${step.id} 收到用户操作，进入下一步`)
      next()
    }

    const armTimeout = (): void => {
      timer = setTimeout(() => {
        const policy = action.onTimeout ?? 'skip'
        if (policy === 'hint' && !hinted) {
          hinted = true
          renderer?.nudge?.('请先点击高亮的锚点区域')
          armTimeout()
          return
        }
        disarm()
        if (policy === 'abort') {
          finish('error')
          return
        }
        skipStep()
      }, timeoutMs)
    }

    for (const target of targets) {
      for (const name of eventNames) target.addEventListener(name, onEvent)
    }
    armTimeout()
    cleaning.push(disarm)
  }

  /**
   * 每一步归属哪一页。
   *
   * 步骤自己写了 route 就用它；没写的继承相邻步骤的页面——先往前找，找不到再往后找。
   * 这样一条跨页流程里那句「居中开场」不会在每一个页面各出现一次：
   * 它在第一步之前，于是跟着第一步所在页面走。整条流程都没写 route 时返回 null，
   * 表示任意页面都能放（单页教程的常见写法）。
   */
  function pageRoutes(steps: GuideStep[]): Array<string | null> {
    const own = steps.map((step) => {
      const path = step && typeof step === 'object' ? step.route?.path : ''
      return path && path.length > 0 ? path : null
    })
    const routes: Array<string | null> = own.slice()
    let previous: string | null = null
    for (let i = 0; i < routes.length; i += 1) {
      if (own[i]) {
        previous = own[i] ?? null
        continue
      }
      routes[i] = previous
    }
    let next: string | null = null
    for (let i = routes.length - 1; i >= 0; i -= 1) {
      if (own[i]) {
        next = own[i] ?? null
        continue
      }
      if (!routes[i]) routes[i] = next
    }
    return routes
  }

  /** 当前流程每一步归属的页面；flow 为空时返回空数组 */
  function currentPages(): Array<string | null> {
    return flow ? pageRoutes(flow.steps) : []
  }

  /** 这一步是否属于当前页：没有归属页面（整条流程都没写 route）就算属于本页。 */
  function stepOnThisPage(step: GuideStep | null | undefined, position: number): boolean {
    // 步骤本身写坏了（null、字符串）时当作「本页步骤」，交给渲染与校验兜底，
    // 否则一条脏数据会让整条流程在当前页被判定为「不属于本页」而直接结束。
    if (!step || typeof step !== 'object') return true
    const pages = currentPages()
    const page = pages[position] ?? null
    return !page || routeMatches(page, currentRoute())
  }

  /** 取某一步；写坏的步骤补一张空白卡，避免渲染层拿 null 去读属性 */
  function stepAt(steps: GuideStep[], position: number): GuideStep {
    const step = steps[position]
    if (step && typeof step === 'object') return step
    return { id: `step-${position}`, content: { title: '', body: '' } }
  }

  /**
   * 记下「这条流程停在哪一步」，供刷新与跳页后接续。
   *
   * 只在渲染成功后写。同一页刷新时便签的页面与当前页一致，resume() 会从这一步接着放；
   * 跳到别的页面时页面对不上，resume() 不接，那条页面会从它自己的第一步开始——
   * 这也正是「一条流程跨多页」想要的：每一页只放属于这一页的步骤。
   */
  function remember(position: number): void {
    if (!flow) return
    const step = stepAt(flow.steps, position)
    const page = currentPages()[position] ?? currentRoute()
    continuation.write({ flowKey: flow.key, route: page ?? currentRoute(), stepIndex: position, at: Date.now() })
    void step
  }

  function show(target: number): void {
    if (!flow || !active) return
    visited += 1
    if (visited > MAX_VISITS) {
      fail(new Error(`步骤切换次数超过 ${MAX_VISITS}，疑似分支互相跳转`))
      finish('error')
      return
    }
    const steps = flow.steps
    if (target < 0 || target >= steps.length) {
      finish('done')
      return
    }

    // 一条流程可以跨多页：不属于当前页的步骤不在这一页出现。
    // 后面还有属于本页的步骤就跳过去；一条都没有了，就留一张便签，到那一页再接着放。
    let onPage = target
    while (onPage < steps.length && !stepOnThisPage(steps[onPage] as GuideStep, onPage)) onPage += 1
    if (onPage >= steps.length) {
      const parked = stepAt(steps, target)
      const parkedRoute = parked.route?.path
      if (parkedRoute) {
        continuation.write({ flowKey: flow.key, route: parkedRoute, stepIndex: target, at: Date.now() })
        log(`第 ${target + 1} 步属于 ${parkedRoute}，到这个页面会接着放`)
        finish('route')
      } else {
        finish('done')
      }
      return
    }
    target = onPage

    cleanup()
    index = target
    const step = stepAt(steps, target)

    const render = (value: ResolvedStep): void => {
      // 渲染层是外部实现：它抛错时不能让异常冒到宿主的 next() 里，业务页面必须还能用
      try {
        renderUnsafe(value)
      } catch (error) {
        fail(error)
      }
    }

    const renderUnsafe = (resolved: ResolvedStep): void => {
      let value = resolved
      const onMissPolicy = step.onMiss ?? 'skip'

      /** 锚点不可用时的统一降级；返回 false 表示已经接力到别处，本步不必继续渲染 */
      const degrade = (reason: string): boolean => {
        reportMiss(value, reason)
        if (onMissPolicy === 'abort' || options.continueOnMiss === false) {
          finish('error')
          return false
        }
        if (onMissPolicy === 'skip') {
          const nextIndex = target + 1
          if (nextIndex >= steps.length) finish('done')
          else show(nextIndex)
          return false
        }
        // center：锚点缺失时仍展示文案，居中显示；命中顺位一并清掉，免得统计里算成命中
        value = { ...value, element: null, hitLevel: -1 }
        return true
      }

      if (!value.element && step.target && !degrade('全部候选落空')) return
      // 元素找得到，但一个像素都不占（0×0、被 overflow 裁掉、父级高度塌陷）
      if (value.element && !hasBox(value.element) && !degrade('元素没有可见尺寸')) return

      // 记录命中顺位：首选候选失效、改由后续候选命中时，页面表现无差异，仅上报数据可见
      if (value.element && value.hitLevel >= 0) reportHit(value)

      saveProgress('started')
      emit({ type: 'step', state: snapshot(), resolved: value })
      emit({ type: 'change', state: snapshot() })

      if (!renderer) return
      renderer.mount()
      const ctx: ShowContext = {
        index: target,
        total: steps.length,
        canPrev: target > 0 && step.allow?.previous !== false,
        canNext: target < steps.length - 1,
        theme: flow?.theme,
        onNext: next,
        onPrev: prev,
        onSkip: skipStep,
        onClose: () => finish('closed'),
      }
      renderer.show(value, ctx)
      remember(target)
      armAction(step, value)
    }

    // 没有锚点的步骤为纯说明卡（居中显示），无需等待元素
    if (!step.target) {
      render({ step, element: null, hitLevel: -2, triedSelectors: [] })
      return
    }

    const waitMs = options.waitForElementMs ?? DEFAULT_WAIT_MS
    void waitForTarget(step.target, { root: options.root, timeoutMs: waitMs, onDebug: log }).then(
      (value) => {
        // 等待期间用户可能已跳过或关闭，避免用旧结果渲染界面
        if (!active || flow?.steps[index] !== step) return
        render({
          step,
          element: value.element,
          hitLevel: value.hitLevel,
          triedSelectors: value.triedSelectors,
        })
      },
      (error: unknown) => fail(error),
    )
  }

  /**
   * 前进到下一步。
   *
   * 当前步骤写了 next 分支时先按上下文求值：命中 stepId 则跳到该步骤，
   * 命中 flowKey 则结束本流程并交给另一条流程继续；未命中任何分支时按顺序前进。
   */
  function next(): void {
    if (!active || !flow) return
    const step = flow.steps[index]
    const branch = step ? matchBranch(step.next, context) : null
    if (branch) {
      if (branch.flowKey) {
        branchNext = {
          flowKey: branch.flowKey,
          ...(branch.route ? { route: branch.route } : {}),
          ...(branch.carryState === true ? { carryState: true } : {}),
        }
        log(`分支命中：交接到流程 ${branch.flowKey}`)
        finish('done')
        return
      }
      if (branch.stepId) {
        const target = flow.steps.findIndex((item) => item.id === branch.stepId)
        if (target >= 0) {
          log(`分支命中：跳到步骤 ${branch.stepId}`)
          show(target)
          return
        }
        log(`分支指向的步骤 ${branch.stepId} 不存在，按顺序前进`)
      } else {
        log('分支未指定去向，结束当前流程')
        finish('done')
        return
      }
    }
    if (index >= flow.steps.length - 1) {
      finish('done')
      return
    }
    show(index + 1)
  }

  function prev(): void {
    if (!active) return
    if (index <= 0) return
    show(index - 1)
  }

  function skipStep(): void {
    if (!active || !flow) return
    if (index >= flow.steps.length - 1) {
      finish('skipped')
      return
    }
    show(index + 1)
  }

  function begin(loaded: GuideFlow, from = 0): boolean {
    if (!loaded || typeof loaded !== 'object') {
      fail(new Error('引导流程不是对象：期望 { key, version, steps: [...] }'))
      return false
    }
    if (!Array.isArray(loaded.steps) || loaded.steps.length === 0) {
      fail(new Error(`引导流程 ${loaded.key ?? '(无 key)'} 没有步骤`))
      return false
    }
    if (!checkFlow(loaded)) return false
    flow = loaded
    index = from
    active = true
    claimScreen()
    branchNext = null
    visited = 0
    emit({ type: 'change', state: snapshot() })
    show(from)
    return true
  }

  async function resume(): Promise<boolean> {
    if (active) return false
    const pending = continuation.read()
    if (!pending) return false
    if (!routeMatches(pending.route, currentRoute())) return false
    continuation.clear()
    log(`续播 ${pending.flowKey}（便签来源路由 ${pending.route ?? '任意页'}）`)
    return loadAndBegin(pending.flowKey, pending.stepIndex ?? 0)
  }

  let unroute: (() => void) | null = null
  let channel: BroadcastChannel | null = null
  /** 本实例的临时标识，用来忽略自己发出的广播 */
  const tabId = Math.random().toString(36).slice(2) + Date.now().toString(36)
  if (options.autoResume !== false && options.router) {
    unroute = options.router.onChange((route) => {
      if (active) return
      const pending = continuation.read()
      if (!pending || !routeMatches(pending.route, route)) return
      log(`路由切换至 ${route}，自动续播 ${pending.flowKey}`)
      continuation.clear()
      void loadAndBegin(pending.flowKey, pending.stepIndex ?? 0)
    })
  }

  return {
    async start(flowKey?: string): Promise<boolean> {
      const key = flowKey ?? flow?.key
      if (!key) {
        if (await resume()) return true
        fail(new Error('start() 需要 flowKey 参数；续播请调用 resume()'))
        return false
      }
      return loadAndBegin(key)
    },

    async startOnce(flowKey?: string): Promise<boolean> {
      const key = flowKey ?? flow?.key
      if (!key) {
        fail(new Error('startOnce() 需要 flowKey 参数'))
        return false
      }
      if (await hasSeen(key)) {
        log(`跳过 ${key}：本设备已看过（如需重看，先调用 resetProgress('${key}')）`)
        return false
      }
      return loadAndBegin(key)
    },

    resume,

    pending(): PendingContinuation | null {
      return continuation.read()
    },

    async startFlow(target: GuideFlow): Promise<boolean> {
      return begin(target)
    },

    next,
    prev,
    skipStep,
    skip(): void {
      if (!active) return
      finish('skipped')
    },
    stop(): void {
      if (!active) return
      finish('closed')
    },
    destroy(): void {
      cleanup()
      closeChannel()
      active = false
      renderer?.destroy()
      unroute?.()
      unroute = null
      flow = null
      index = 0
    },
    state: snapshot,
    getProgress(): GuideProgress | null {
      if (!flow) return null
      try {
        const value = store.getProgress(flow.key)
        return value instanceof Promise ? null : value
      } catch (error) {
        fail(error)
        return null
      }
    },
    setContext(patch: Record<string, unknown>): void {
      context = { ...context, ...patch }
    },

    getContext(): Record<string, unknown> {
      return { ...context }
    },

    resetProgress(flowKey?: string): void {
      const key = flowKey ?? flow?.key
      if (!key) return
      try {
        void store.saveProgress({
          flowKey: key,
          flowVersion: flow?.version ?? 0,
          stepIndex: 0,
          status: 'started',
          updatedAt: Date.now(),
        })
      } catch (error) {
        fail(error)
      }
    },
    on: subscribe as GuideInstance['on'],
    off: unsubscribe as GuideInstance['off'],
  }
}
