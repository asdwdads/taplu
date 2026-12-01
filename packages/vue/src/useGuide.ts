import {
  computed,
  getCurrentInstance,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  type ComputedRef,
  type Ref,
} from 'vue'
import {
  createGuide,
  type GuideInstance,
  type GuideInstanceOptions,
  type GuideState,
  type GuideStep,
} from 'taplu'

/**
 * 一个进程里可能同时存在多条引导（比如「新手引导」和「新功能提示」各走各的），
 * 但同一条引导必须**只有一个实例**——它要跨路由活着，不能跟着组件生灭。
 * 所以这里按 id 缓存：组件卸载只摘监听，实例留在缓存里等下一屏接着用。
 */
const registry = new Map<string, GuideInstance>()

export interface UseGuideOptions extends GuideInstanceOptions {
  /** 同一条引导的缓存键，缺省 `default`。两处要各走各的就给不同的 id */
  id?: string
  /** 挂载时若有跨页便签就自动续上，缺省 true */
  autoResume?: boolean
}

/**
 * 拿到（或创建）某条引导的实例。SSR 下没有 window，返回 null。
 *
 * 单独导出是给「不在 setup 里但也要控制引导」的场景用的（比如路由守卫、全局命令）。
 */
export function getGuide(options: UseGuideOptions = {}): GuideInstance | null {
  if (typeof window === 'undefined') return null

  const id = options.id ?? 'default'
  const existing = registry.get(id)
  if (existing) return existing

  const instanceOptions: GuideInstanceOptions = { ...options }
  delete (instanceOptions as UseGuideOptions).id
  delete (instanceOptions as UseGuideOptions).autoResume

  const instance = createGuide(instanceOptions)
  registry.set(id, instance)
  return instance
}

/** 丢掉缓存的实例（测试与「彻底重置」用）。会 destroy 对应的播放层。 */
export function disposeGuide(id = 'default'): void {
  const instance = registry.get(id)
  if (!instance) return
  instance.destroy()
  registry.delete(id)
}

export interface UseGuideReturns {
  /** 原始实例；SSR 下为 null */
  guide: GuideInstance | null
  /** 当前状态快照，随 change 事件更新 */
  state: Ref<GuideState | null>
  /** 当前步骤（含 meta），随 step 事件更新 */
  step: Ref<GuideStep | null>
  active: ComputedRef<boolean>
  index: ComputedRef<number>
  total: ComputedRef<number>
  canPrev: ComputedRef<boolean>
  canNext: ComputedRef<boolean>
  /** 开始（不传 key 时优先续播便签） */
  start: (flowKey?: string) => void
  resume: () => Promise<boolean>
  next: () => void
  prev: () => void
  skipStep: () => void
  skip: () => void
  stop: () => void
}

/**
 * 把引导接进 Vue 组件。
 *
 * 三件事刻意分开：内核（框架无关）→ 实例（本文件的 registry，跨路由存活）→ 这个 hook
 * （只把事件翻成 ref，卸载时只摘监听）。所以换路由不会把引导拆掉，跨页续播照常。
 */
export function useGuide(options: UseGuideOptions = {}): UseGuideReturns {
  const guide = getGuide(options)
  const state = shallowRef<GuideState | null>(guide ? guide.state() : null)
  const step = shallowRef<GuideStep | null>(guide ? guide.state().step : null)

  // 只在组件里挂监听；在组件外用 useGuide 就只拿到 refs 与命令，不会有副作用。
  if (guide && getCurrentInstance()) {
    let offs: Array<() => void> = []

    onMounted(() => {
      offs = [
        guide.on('change', (next: GuideState) => {
          state.value = next
        }),
        guide.on('step', (next: GuideState, resolved) => {
          state.value = next
          step.value = resolved.step
        }),
        guide.on('end', () => {
          state.value = guide.state()
        }),
      ]
      if (options.autoResume !== false) void guide.resume()
    })

    onBeforeUnmount(() => {
      for (const off of offs) off()
      offs = []
    })
  }

  return {
    guide,
    state,
    step,
    active: computed(() => state.value?.active === true),
    index: computed(() => state.value?.stepIndex ?? -1),
    total: computed(() => state.value?.total ?? 0),
    canPrev: computed(() => state.value?.canPrev === true),
    canNext: computed(() => state.value?.canNext === true),
    start: (flowKey?: string) => {
      void guide?.start(flowKey)
    },
    resume: () => guide?.resume() ?? Promise.resolve(false),
    next: () => guide?.next(),
    prev: () => guide?.prev(),
    skipStep: () => guide?.skipStep(),
    skip: () => guide?.skip(),
    stop: () => guide?.stop(),
  }
}
