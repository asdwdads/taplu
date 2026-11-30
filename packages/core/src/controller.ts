import { resolveTarget, waitForTarget } from './resolver'
import { createMemoryStore } from './store/memory'
import type {
  GuideEventHandler,
  GuideFlow,
  GuideInstanceOptions,
  GuideMissReport,
  GuideProgress,
  GuideRenderer,
  GuideState,
  GuideStep,
  GuideStore,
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
  /** 开始一条引导；不传 key 就沿用上一次的 */
  start(flowKey?: string): Promise<boolean>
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
  on(handler: GuideEventHandler): () => void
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

  let flow: GuideFlow | null = null
  let index = 0
  let active = false
  let cleaning: Array<() => void> = []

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

  function finish(reason: 'done' | 'skipped' | 'closed' | 'error'): void {
    const key = flow?.key ?? ''
    active = false
    cleanup()
    renderer?.hide()
    saveProgress(reason === 'done' ? 'done' : reason === 'skipped' ? 'skipped' : 'started')
    emit({ type: 'end', flowKey: key, reason })
    emit({ type: 'change', state: snapshot() })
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

  return {
    async start(flowKey?: string): Promise<boolean> {
      const key = flowKey ?? flow?.key
      if (!key) {
        fail(new Error('start() 需要一个 flowKey'))
        return false
      }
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
    on(handler: GuideEventHandler): () => void {
      handlers.add(handler)
      return () => handlers.delete(handler)
    },
  }
}
