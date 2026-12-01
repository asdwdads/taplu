import type { GuideFlow, GuideMissReport, GuideProgress } from '../types'

/**
 * 内存 store —— 零配置试用、单元测试、以及「只想弹一次」的场景。
 *
 * 页面刷新即忘，所以它不适合真正的「首次登录才弹」；
 * 那是 localStore（localStorage）或 store-http（后端）的事。
 * 这个类的存在意义是：让 createGuide() 不传 store 也能跑。
 */
export interface MemoryStoreOptions {
  flows?: GuideFlow[]
  progress?: GuideProgress[]
  /** 收到断链上报时的回调，便于控制台打印 */
  onMiss?: (report: GuideMissReport) => void
}

export interface MemoryStore {
  readonly misses: GuideMissReport[]
  addFlow(flow: GuideFlow): void
  loadFlow(key: string): GuideFlow | null
  getProgress(key: string): GuideProgress | null
  saveProgress(progress: GuideProgress): void
  reportMiss(report: GuideMissReport): void
}

export function createMemoryStore(options: MemoryStoreOptions = {}): MemoryStore {
  const flows = new Map<string, GuideFlow>()
  const progress = new Map<string, GuideProgress>()
  const misses: GuideMissReport[] = []

  for (const flow of options.flows ?? []) flows.set(flow.key, flow)
  for (const item of options.progress ?? []) progress.set(item.flowKey, item)

  return {
    misses,

    addFlow(flow: GuideFlow): void {
      flows.set(flow.key, flow)
    },

    loadFlow(key: string): GuideFlow | null {
      return flows.get(key) ?? null
    },

    getProgress(key: string): GuideProgress | null {
      return progress.get(key) ?? null
    },

    saveProgress(item: GuideProgress): void {
      progress.set(item.flowKey, item)
    },

    reportMiss(report: GuideMissReport): void {
      misses.push(report)
      options.onMiss?.(report)
    },
  }
}
