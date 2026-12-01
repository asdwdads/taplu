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
} from '@liuqinhang/taplu'

/**
 * 一个页面中可能同时存在多条引导流程（例如「新手引导」与「新功能提示」各自独立），
 * 但同一条流程必须**只有一个实例**：它需要在路由切换后继续存活，不随组件销毁。
 * 因此按 id 缓存：组件卸载只移除监听，实例保留在缓存中供后续页面复用。
 */
const registry = new Map<string, GuideInstance>()

export interface UseGuideOptions extends GuideInstanceOptions {
  /** 同一条引导流程的缓存键，缺省 `default`；多处需要独立实例时传入不同的 id */
  id?: string
  /** 挂载时若存在跨页续播便签则自动续播，缺省 true */
  autoResume?: boolean
}

/**
 * 获取或创建某条引导流程的实例。SSR 环境下没有 window，返回 null。
 *
 * 单独导出用于无法在 setup 内操作引导的场景，例如路由守卫与全局命令。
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

/** 移除缓存的实例，用于测试与彻底重置。会调用对应实例的 destroy。 */
export function disposeGuide(id = 'default'): void {
  const instance = registry.get(id)
  if (!instance) return
  instance.destroy()
  registry.delete(id)
}

export interface UseGuideReturns {
  /** 原始实例；SSR 环境下为 null */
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
  /** 开始引导流程（不传 key 时优先续播便签） */
  start: (flowKey?: string) => void
  resume: () => Promise<boolean>
  next: () => void
  prev: () => void
  skipStep: () => void
  skip: () => void
  stop: () => void
}

/**
 * 将引导接入 Vue 组件。
 *
 * 三层职责分开：内核（与框架无关）、实例（本文件的 registry，跨路由存活）、
 * 本 hook（仅将事件转换为 ref，卸载时只移除监听）。因此切换路由不会销毁引导，
 * 跨页续播仍可正常工作。
 */
export function useGuide(options: UseGuideOptions = {}): UseGuideReturns {
  const guide = getGuide(options)
  const state = shallowRef<GuideState | null>(guide ? guide.state() : null)
  const step = shallowRef<GuideStep | null>(guide ? guide.state().step : null)

  // 仅在组件内注册监听；在组件外使用 useGuide 只返回 refs 与命令，不产生副作用。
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
