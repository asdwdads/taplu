import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress } from '../types'
import type { StorageLike } from './session'

/**
 * 进度存 localStorage —— 「这条引导我教过一次了，别再弹」。
 *
 * 与 sessionStore 的分工：
 * - sessionStore 管「这一趟做到哪一步了」，关标签页就作废（跨页续播用它）。
 * - localStore   管「这个人以前看完过没有」，要跨会话、跨天保留。
 *
 * 两个都不负责「他是谁」——那是 store-http 的活（服务端按用户记）。
 */
export interface LocalStoreOptions {
  /** 缺省用 localStorage；不可用时自动退回内存 */
  storage?: StorageLike
  /** 键名前缀，缺省 `taplu:local:` */
  keyPrefix?: string
  /** 进度多久没动过就算过期，缺省 0 = 永不过期 */
  ttlMs?: number
  /** 预置的引导清单（也支持后面 addFlow） */
  flows?: GuideFlow[]
  /**
   * flow.version 变了要不要把旧进度作废，缺省 true。
   * 教程改了、步骤加了，用户应该被重新教一遍，而不是看到半截新流程。
   */
  resetOnVersionChange?: boolean
  /** 最多保留多少条上报，缺省 200 */
  maxReports?: number
}

export interface LocalStore {
  loadFlow(key: string): GuideFlow | null
  getProgress(key: string): GuideProgress | null
  saveProgress(progress: GuideProgress): void
  reportMiss(report: GuideMissReport): void
  reportHit(report: GuideHitReport): void
  readonly misses: GuideMissReport[]
  readonly hits: GuideHitReport[]
  addFlow(flow: GuideFlow): void
  /** 清掉某条引导的进度（缺省清全部）——「重看一遍」按钮用它 */
  reset(key?: string): void
}

interface Snapshot {
  v: 1
  progress: Record<string, GuideProgress>
  misses: GuideMissReport[]
  hits: GuideHitReport[]
}

const MAX_REPORTS = 200

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

function resolveStorage(explicit?: StorageLike): StorageLike {
  if (explicit) return explicit
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = 'taplu:probe'
      window.localStorage.setItem(probe, '1')
      window.localStorage.removeItem(probe)
      return window.localStorage
    }
  } catch {
    // 无痕模式 / 被策略禁用（Safari 的 setItem 会抛）：安静退回内存
  }
  return createMemoryStorage()
}

const EMPTY: Snapshot = { v: 1, progress: {}, misses: [], hits: [] }

export function createLocalStore(options: LocalStoreOptions = {}): LocalStore {
  const storage = resolveStorage(options.storage)
  const prefix = options.keyPrefix ?? 'taplu:local:'
  const ttlMs = options.ttlMs ?? 0
  const resetOnVersionChange = options.resetOnVersionChange !== false
  const maxReports = options.maxReports ?? MAX_REPORTS
  const dataKey = `${prefix}data`
  const flows = new Map<string, GuideFlow>()
  for (const flow of options.flows ?? []) flows.set(flow.key, flow)

  function read(): Snapshot {
    try {
      const raw = storage.getItem(dataKey)
      if (!raw) return { ...EMPTY, progress: {}, misses: [], hits: [] }
      const parsed = JSON.parse(raw) as Partial<Snapshot>
      if (!parsed || typeof parsed !== 'object' || !parsed.progress) {
        return { ...EMPTY, progress: {}, misses: [], hits: [] }
      }
      return {
        v: 1,
        progress: parsed.progress,
        misses: Array.isArray(parsed.misses) ? parsed.misses : [],
        hits: Array.isArray(parsed.hits) ? parsed.hits : [],
      }
    } catch {
      // 被别的版本写坏 / JSON 截断：当作空进度，别白屏
      return { ...EMPTY, progress: {}, misses: [], hits: [] }
    }
  }

  function write(snapshot: Snapshot): void {
    try {
      storage.setItem(dataKey, JSON.stringify(snapshot))
    } catch {
      // 配额满或被禁用：进度丢了不影响引导本身
    }
  }

  function usable(progress: GuideProgress | undefined): GuideProgress | null {
    if (!progress) return null
    if (ttlMs > 0 && Date.now() - progress.updatedAt > ttlMs) return null
    const flow = flows.get(progress.flowKey)
    if (flow && resetOnVersionChange && progress.flowVersion !== flow.version) return null
    return progress
  }

  return {
    loadFlow(key: string): GuideFlow | null {
      return flows.get(key) ?? null
    },

    getProgress(key: string): GuideProgress | null {
      return usable(read().progress[key])
    },

    saveProgress(progress: GuideProgress): void {
      const snapshot = read()
      snapshot.progress[progress.flowKey] = progress
      write(snapshot)
    },

    reportMiss(report: GuideMissReport): void {
      const snapshot = read()
      snapshot.misses.push(report)
      if (snapshot.misses.length > maxReports) {
        snapshot.misses.splice(0, snapshot.misses.length - maxReports)
      }
      write(snapshot)
    },

    reportHit(report: GuideHitReport): void {
      const snapshot = read()
      snapshot.hits.push(report)
      if (snapshot.hits.length > maxReports) {
        snapshot.hits.splice(0, snapshot.hits.length - maxReports)
      }
      write(snapshot)
    },

    get misses(): GuideMissReport[] {
      return read().misses
    },

    get hits(): GuideHitReport[] {
      return read().hits
    },

    addFlow(flow: GuideFlow): void {
      flows.set(flow.key, flow)
    },

    reset(key?: string): void {
      if (!key) {
        write({ ...EMPTY, progress: {}, misses: [], hits: [] })
        return
      }
      const snapshot = read()
      delete snapshot.progress[key]
      write(snapshot)
    },
  }
}
