import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress } from '../types'

/**
 * 浏览器存储的最小接口。
 *
 * 不直接依赖 `Storage` 类型：单元测试使用 Map 实现即可，
 * 且 Safari 无痕模式下 `setItem` 会抛出异常，统一在此处处理。
 */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SessionStoreOptions {
  /** 缺省用 sessionStorage；不可用时自动退回内存 */
  storage?: StorageLike
  /** 键名前缀，缺省 `taplu:` */
  keyPrefix?: string
  /** 无更新多久后视为过期，缺省 30 分钟 */
  ttlMs?: number
  /** 预置的引导清单（也支持后面 addFlow） */
  flows?: GuideFlow[]
}

export interface SessionStore {
  loadFlow(key: string): GuideFlow | null
  getProgress(key: string): GuideProgress | null
  saveProgress(progress: GuideProgress): void
  reportMiss(report: GuideMissReport): void
  readonly misses: GuideMissReport[]
  reportHit(report: GuideHitReport): void
  readonly hits: GuideHitReport[]
  addFlow(flow: GuideFlow): void
}

interface Snapshot {
  v: 1
  progress: Record<string, GuideProgress>
  misses: GuideMissReport[]
  hits: GuideHitReport[]
}

const DEFAULT_TTL = 30 * 60 * 1000
const MAX_MISSES = 50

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
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const probe = 'taplu:probe'
      window.sessionStorage.setItem(probe, '1')
      window.sessionStorage.removeItem(probe)
      return window.sessionStorage
    }
  } catch {
    // 无痕模式或被策略禁用：退回内存存储，不影响宿主页面
  }
  return createMemoryStorage()
}

/**
 * 将进度写入 sessionStorage。
 *
 * 选择 sessionStorage 而非 localStorage：未完成的进度仅在本次会话内有效，
 * 用户关闭标签页后重新展示引导更符合预期。
 */
export function createSessionStore(options: SessionStoreOptions = {}): SessionStore {
  const storage = resolveStorage(options.storage)
  const prefix = options.keyPrefix ?? 'taplu:'
  const ttlMs = options.ttlMs ?? DEFAULT_TTL
  const dataKey = `${prefix}progress`
  const flows = new Map<string, GuideFlow>()
  for (const flow of options.flows ?? []) flows.set(flow.key, flow)

  function read(): Snapshot {
    try {
      const raw = storage.getItem(dataKey)
      if (!raw) return { v: 1, progress: {}, misses: [], hits: [] }
      const parsed = JSON.parse(raw) as Partial<Snapshot>
      if (!parsed || typeof parsed !== 'object' || !parsed.progress) {
        return { v: 1, progress: {}, misses: [], hits: [] }
      }
      return {
        v: 1,
        progress: parsed.progress,
        misses: Array.isArray(parsed.misses) ? parsed.misses : [],
        hits: Array.isArray(parsed.hits) ? parsed.hits : [],
      }
    } catch {
      // 数据被其他版本写坏或 JSON 截断：按空进度处理
      return { v: 1, progress: {}, misses: [], hits: [] }
    }
  }

  function write(snapshot: Snapshot): void {
    try {
      storage.setItem(dataKey, JSON.stringify(snapshot))
    } catch {
      // 配额已满或被禁用：进度丢失不影响引导本身
    }
  }

  function fresh(progress: GuideProgress | undefined): GuideProgress | null {
    if (!progress) return null
    if (ttlMs > 0 && Date.now() - progress.updatedAt > ttlMs) return null
    return progress
  }

  return {
    loadFlow(key: string): GuideFlow | null {
      return flows.get(key) ?? null
    },
    getProgress(key: string): GuideProgress | null {
      return fresh(read().progress[key])
    },
    saveProgress(progress: GuideProgress): void {
      const snapshot = read()
      snapshot.progress[progress.flowKey] = progress
      write(snapshot)
    },
    reportMiss(report: GuideMissReport): void {
      const snapshot = read()
      snapshot.misses.push(report)
      if (snapshot.misses.length > MAX_MISSES) snapshot.misses.splice(0, snapshot.misses.length - MAX_MISSES)
      write(snapshot)
    },
    reportHit(report: GuideHitReport): void {
      const snapshot = read()
      snapshot.hits.push(report)
      if (snapshot.hits.length > MAX_MISSES) snapshot.hits.splice(0, snapshot.hits.length - MAX_MISSES)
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
  }
}
