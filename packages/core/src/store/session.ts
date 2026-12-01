import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress } from '../types'

/**
 * 浏览器存储的最小接口。
 *
 * 不直接依赖 `Storage` 类型，是因为单元测试里塞一个 Map 就够了，
 * 而且 Safari 无痕模式下 `setItem` 会抛异常——把这件事收在一个地方处理。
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
  /** 多久没动过就算过期，缺省 30 分钟 */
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
    // 无痕模式 / 被策略禁用：安静退回内存，别把宿主页面带崩
  }
  return createMemoryStorage()
}

/**
 * 把进度存进 sessionStorage。
 *
 * 选 session 而不是 local，是因为「引导做到一半」这件事的寿命本来就只有一次会话：
 * 用户关掉标签页，下次进来重新教一遍反而更对。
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
      // 数据被别的版本写坏 / JSON 截断：当作空进度，别白屏
      return { v: 1, progress: {}, misses: [], hits: [] }
    }
  }

  function write(snapshot: Snapshot): void {
    try {
      storage.setItem(dataKey, JSON.stringify(snapshot))
    } catch {
      // 配额满或被禁用：进度丢了不影响引导本身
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
