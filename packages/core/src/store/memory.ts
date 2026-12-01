import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress } from '../types'

/**
 * 内存存储适配器：用于零配置试用、单元测试与单次展示场景。
 *
 * 页面刷新后数据即丢失，因此不适用于「首次登录才展示」的需求，
 * 该场景应使用 localStore（localStorage）或 httpStore（服务端）。
 * 本适配器的作用是让 createGuide() 在不传 store 时也能运行。
 */
export interface MemoryStoreOptions {
  flows?: GuideFlow[]
  progress?: GuideProgress[]
  /** 收到断链上报时的回调，便于在控制台输出 */
  onMiss?: (report: GuideMissReport) => void
  /** 收到命中上报时的回调，用于统计锚点健康度 */
  onHit?: (report: GuideHitReport) => void
}

export interface MemoryStore {
  readonly misses: GuideMissReport[]
  readonly hits: GuideHitReport[]
  addFlow(flow: GuideFlow): void
  loadFlow(key: string): GuideFlow | null
  getProgress(key: string): GuideProgress | null
  saveProgress(progress: GuideProgress): void
  reportMiss(report: GuideMissReport): void
  reportHit(report: GuideHitReport): void
}

/** 上报数组的上限，避免页面长时间运行时内存持续增长 */
const MAX_REPORTS = 500

export function createMemoryStore(options: MemoryStoreOptions = {}): MemoryStore {
  const flows = new Map<string, GuideFlow>()
  const progress = new Map<string, GuideProgress>()
  const misses: GuideMissReport[] = []
  const hits: GuideHitReport[] = []

  for (const flow of options.flows ?? []) flows.set(flow.key, flow)
  for (const item of options.progress ?? []) progress.set(item.flowKey, item)

  return {
    misses,
    hits,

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
      if (misses.length > MAX_REPORTS) misses.shift()
      options.onMiss?.(report)
    },

    reportHit(report: GuideHitReport): void {
      hits.push(report)
      if (hits.length > MAX_REPORTS) hits.shift()
      options.onHit?.(report)
    },
  }
}
