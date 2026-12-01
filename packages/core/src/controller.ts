import { routeMatches, createContinuationStore } from './continuation'
import { resolveTarget, waitForTarget } from './resolver'
import { createMemoryStore } from './store/memory'
import type {
  ContinuationStore,
  GuideEventHandler,
  GuideFlow,
  GuideHitReport,
  GuideInstanceOptions,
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
 * 状态机 —— 谁在第几步、什么时候能往前走、目标没了怎么办、进度怎么存。
 *
 * 刻意不碰 DOM 细节：查元素交给 resolver，画东西交给 renderer。
 * 于是「换渲染库」和「换页面解析策略」都不用动这个文件。
 */

const DEFAULT_WAIT_MS = 3000

export interface GuideInstance {
  /**
   * 开始一条引导。
   * 不传 key：先看有没有跨页续播的便签（匹配当前路由就接着放），再退回上一次的 flow。
   */
  start(flowKey?: string): Promise<boolean>
  /**
   * 只在「这台设备还没看过」时启动。
   * 用 localStore 这类持久化 store 时，它就是「首次进来才教一遍」的唯一入口；
   * 已经看过（done / skipped）就返回 false，一个像素都不画。
   */
  startOnce(flowKey?: string): Promise<boolean>
  /** 只做续播：有便签且路由匹配才启动，否则返回 false 且什么都不画 */
  resume(): Promise<boolean>
  /** 看一眼便签（不消费），调试与「继续上次引导」按钮用 */
  pending(): PendingContinuation | null
  startFlow(flow: GuideFlow): Promise<boolean>
  next(): void
  prev(): void
  /** 跳过本步，继续下一步 */
  skipStep(): void
  /** 结束整条引导（记为 skipped） */
  skip(): void
  stop(): void
  destroy(): void
  state(): GuideState
  getProgress(): GuideProgress | null
  resetProgress(flowKey?: string): void
  /** 订阅全部事件（收到完整 GuideEvent，含 type 字段） */
  on(handler: GuideEventHandler): () => void
  /** 只订阅某一种事件（回调实参按契约 5.3，一步到位不用自己 if 判断） */
  on<K extends keyof GuideEventPayloads>(
    type: K,
    handler: (...args: GuideEventPayloads[K]) => void,
  ): () => void
  /** 取消某种事件的某个监听 */
  off<K extends keyof GuideEventPayloads>(
    type: K,
    handler: (...args: GuideEventPayloads[K]) => void,
  ): void
}

/**
 * `on(type, handler)` 的实参表。
 * 用元组而不是联合类型，是为了让每个事件拿到自己那份参数，不多不少。
 */
export interface GuideEventPayloads {
  change: [GuideState]
  step: [GuideState, ResolvedStep]
  miss: [GuideMissReport]
  hit: [GuideHitReport]
  end: [{ flowKey: string; reason: 'done' | 'skipped' | 'closed' | 'error' }]
  error: [Error, Record<string, unknown>]
}

const EVENT_NAMES: Record<string, string[]> = {
  click: ['click'],
  input: ['input'],
  change: ['change'],
  navigate: ['popstate', 'hashchange'],
}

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
        // 宿主监听器炸了不能把引导带崩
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
    options.onError?.(normalized)
    emit({ type: 'error', error: normalized })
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
    log(`目标未命中：${resolved.step.id}（${reason}）`)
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

  function finish(reason: 'done' | 'skipped' | 'closed' | 'error'): void {
    const finished = flow
    const key = finished?.key ?? ''
    active = false
    cleanup()
    renderer?.hide()
    saveProgress(reason === 'done' ? 'done' : reason === 'skipped' ? 'skipped' : 'started')
    emit({ type: 'end', flowKey: key, reason })
    emit({ type: 'change', state: snapshot() })
    if (reason === 'done' && finished) handoff(finished)
  }

  /**
   * 一条 flow 走完了，看看 `next` 说接下来去哪。
   *
   * - 没写 route，或者 route 就是当前页 → 本页立刻接着放
   * - 写了别的 route → 留一张便签，等到了那一页再续（30 分钟作废）
   */
  function handoff(finished: GuideFlow): void {
    const links = finished.next ?? []
    const link = links[0]
    if (!link) return
    const route = currentRoute()
    if (!link.route || routeMatches(link.route, route)) {
      log(`本页接着放 ${link.flowKey}`)
      void loadAndBegin(link.flowKey)
      return
    }
    continuation.write({
      flowKey: link.flowKey,
      route: link.route,
      carry: link.carryState === true ? finished.meta : undefined,
      at: Date.now(),
    })
    log(`留了续播便签：${link.flowKey}（等到 ${link.route} 再放）`)
  }

  /**
   * 这台设备是不是已经看过这条引导。
   *
   * 只有 done / skipped 算「看过」：中途关掉页面（started）下次还该接着教；
   * 用户自己点跳过（skipped）就不再打扰他——那是明确的「我知道了」。
   * flow.start.once === false 表示作者要求每次都放，这里直接返回 false。
   */
  async function hasSeen(key: string): Promise<boolean> {
    try {
      const loaded = await store.loadFlow(key)
      if (loaded?.start?.once === false) return false
      const progress = await store.getProgress(key)
      return progress?.status === 'done' || progress?.status === 'skipped'
    } catch (error) {
      // 进度读失败不该拦住引导本身：当作没看过，继续放
      fail(error)
      return false
    }
  }

  async function loadAndBegin(key: string): Promise<boolean> {
    try {
      const loaded = await store.loadFlow(key)
      if (!loaded) {
        fail(new Error(`没有找到引导 ${key}`))
        return false
      }
      return begin(loaded)
    } catch (error) {
      fail(error)
      return false
    }
  }

  /** 需要用户真操作才放行的步骤：监听事件 + 超时兜底 */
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
          renderer?.nudge?.('请先点一下高亮的区域，再继续')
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

  function show(target: number): void {
    if (!flow || !active) return
    const steps = flow.steps
    if (target < 0 || target >= steps.length) {
      finish('done')
      return
    }

    cleanup()
    index = target
    const step = steps[target] as GuideStep

    const render = (value: ResolvedStep): void => {
      const onMissPolicy = step.onMiss ?? 'skip'

      if (!value.element && step.target) {
        reportMiss(value, '全部候选落空')
        if (onMissPolicy === 'abort' || options.continueOnMiss === false) {
          finish('error')
          return
        }
        if (onMissPolicy === 'skip') {
          const nextIndex = target + 1
          if (nextIndex >= steps.length) finish('done')
          else show(nextIndex)
          return
        }
        // center：目标没了也把话说完，居中显示
      }

      // 命中顺位要记账：首选失效却靠兜底撑住时，页面完全看不出来，只有数据知道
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
      armAction(step, value)
    }

    // 没有 target 的步骤就是一张纯说明卡（居中显示），不需要等元素
    if (!step.target) {
      render({ step, element: null, hitLevel: -2, triedSelectors: [] })
      return
    }

    const waitMs = options.waitForElementMs ?? DEFAULT_WAIT_MS
    void waitForTarget(step.target, { root: options.root, timeoutMs: waitMs, onDebug: log }).then(
      (value) => {
        // 等待期间用户可能已经点了跳过/关闭，别拿旧结果去画界面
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

  function next(): void {
    if (!active || !flow) return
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

  function begin(loaded: GuideFlow): boolean {
    if (!loaded.steps || loaded.steps.length === 0) {
      fail(new Error(`引导 ${loaded.key} 没有任何步骤`))
      return false
    }
    flow = loaded
    index = 0
    active = true
    emit({ type: 'change', state: snapshot() })
    show(0)
    return true
  }

  async function resume(): Promise<boolean> {
    if (active) return false
    const pending = continuation.read()
    if (!pending) return false
    if (!routeMatches(pending.route, currentRoute())) return false
    continuation.clear()
    log(`续上 ${pending.flowKey}（便签来自 ${pending.route ?? '任意页'}）`)
    return loadAndBegin(pending.flowKey)
  }

  let unroute: (() => void) | null = null
  if (options.autoResume !== false && options.router) {
    unroute = options.router.onChange((route) => {
      if (active) return
      const pending = continuation.read()
      if (!pending || !routeMatches(pending.route, route)) return
      log(`路由切到 ${route}，自动续上 ${pending.flowKey}`)
      continuation.clear()
      void loadAndBegin(pending.flowKey)
    })
  }

  return {
    async start(flowKey?: string): Promise<boolean> {
      const key = flowKey ?? flow?.key
      if (!key) {
        if (await resume()) return true
        fail(new Error('start() 需要一个 flowKey（想接着上次，用 resume()）'))
        return false
      }
      return loadAndBegin(key)
    },

    async startOnce(flowKey?: string): Promise<boolean> {
      const key = flowKey ?? flow?.key
      if (!key) {
        fail(new Error('startOnce() 需要一个 flowKey'))
        return false
      }
      if (await hasSeen(key)) {
        log(`跳过 ${key}：这台设备已经看过（想重看，先 resetProgress('${key}')）`)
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
