import type { ContinuationStore, PendingContinuation } from './types'
import type { StorageLike } from './store/session'

export type { ContinuationStore, PendingContinuation }

/**
 * 「这一条做完了，下一页接着来」——跨页续播的那张便签。
 *
 * 它只记三件事：下一步该放哪条 flow、在哪一页等、什么时候留的。
 * 存 sessionStorage 而不是内存，是因为跨页就是换一次文档，内存全没了。
 */

export interface ContinuationOptions {
  storage?: StorageLike
  /** 键名，缺省 `taplu:continue` */
  key?: string
  /** 多久之内还算数，缺省 30 分钟；填 0 表示不过期 */
  windowMs?: number
}

const DEFAULT_WINDOW = 30 * 60 * 1000

function memoryStorage(): StorageLike {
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
    if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage
  } catch {
    // 无痕模式：退回内存（跨页会失效，但不至于抛异常）
  }
  return memoryStorage()
}

export function createContinuationStore(options: ContinuationOptions = {}): ContinuationStore {
  const storage = resolveStorage(options.storage)
  const key = options.key ?? 'taplu:continue'
  const windowMs = options.windowMs ?? DEFAULT_WINDOW

  return {
    read(now = Date.now()): PendingContinuation | null {
      try {
        const raw = storage.getItem(key)
        if (!raw) return null
        const parsed = JSON.parse(raw) as Partial<PendingContinuation>
        if (!parsed || typeof parsed.flowKey !== 'string') return null
        const at = typeof parsed.at === 'number' ? parsed.at : 0
        if (windowMs > 0 && now - at > windowMs) {
          storage.removeItem(key)
          return null
        }
        return { flowKey: parsed.flowKey, route: parsed.route, carry: parsed.carry, at }
      } catch {
        return null
      }
    },
    write(pending: PendingContinuation): void {
      try {
        storage.setItem(key, JSON.stringify(pending))
      } catch {
        // 存不下就算了：最坏情况是用户重看一遍，不是白屏
      }
    },
    clear(): void {
      try {
        storage.removeItem(key)
      } catch {
        // 同上
      }
    },
  }
}

function normalize(route: string): string {
  const cut = route.indexOf('?')
  const path = cut >= 0 ? route.slice(0, cut) : route
  const hashCut = path.indexOf('#')
  const clean = hashCut >= 0 ? path.slice(0, hashCut) : path
  return clean.length > 1 ? clean.replace(/\/+$/, '') : clean
}

/**
 * 路由匹配规则（写进契约，别在背后加戏）：
 * - `undefined` / 空串：哪一页都算匹配
 * - 以 `*` 结尾：前缀匹配，`/p/*` 命中 `/p/abc`
 * - 其余：忽略查询串、锚点与结尾斜杠后精确比较
 */
export function routeMatches(route: string | undefined, current: string): boolean {
  if (!route) return true
  const target = route.trim()
  if (!target) return true
  if (target.endsWith('*')) {
    return normalize(current).startsWith(normalize(target.slice(0, -1)))
  }
  return normalize(target) === normalize(current)
}
