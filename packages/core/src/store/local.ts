import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress } from '../types'
import type { StorageLike } from './session'

/**
 * 将进度写入 localStorage：用于「该流程在本设备已展示过，不再重复展示」。
 *
 * 与 sessionStore 的分工：
 * - sessionStore 保存本次会话内的步骤进度，关闭标签页即失效（跨页续播使用）。
 * - localStore 保存该设备此前的完成情况，需要跨会话、跨天保留。
 *
 * 两者都不记录用户身份，按用户记录由 httpStore（服务端）负责。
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
   * flow.version 变化时是否作废旧进度，缺省 true。
   * 流程改动或步骤增加后，用户应重新接收引导，而不是看到与旧进度不匹配的新流程。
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
  /** 清除某条引导流程的进度（缺省清除全部），供「重看一遍」按钮使用 */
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
    // 无痕模式或被策略禁用（Safari 的 setItem 会抛出异常）：退回内存存储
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
      // 数据被其他版本写坏或 JSON 截断：按空进度处理
      return { ...EMPTY, progress: {}, misses: [], hits: [] }
    }
  }

  function write(snapshot: Snapshot): void {
    try {
      storage.setItem(dataKey, JSON.stringify(snapshot))
    } catch {
      // 配额已满或被禁用：进度丢失不影响引导本身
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
