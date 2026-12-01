import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress, GuideStore } from '../types'

export interface HttpStoreOptions {
  /** 你的接口根地址，例如 `/api/guides` 或 `https://cfg.example.com/taplu` */
  baseUrl: string
  /** 注入 fetch（测试用；浏览器里缺省用全局 fetch） */
  fetch?: FetchLike
  headers?: Record<string, string>
  /** 额外透传给 fetch 的凭据策略，缺省 `same-origin` */
  credentials?: RequestCredentials
}

type FetchLike = (input: string, init?: RequestInit) => Promise<{
  ok: boolean
  status: number
  json(): Promise<unknown>
}>

export interface HttpStore extends GuideStore {
  listFlows(page?: string): Promise<GuideFlow[]>
}

function trimBase(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

/**
 * 把配置放在自己服务端的 store。
 *
 * 约定四个端点（契约第 4 节）：
 *   GET  {base}/flows              → { flows: GuideFlow[] }
 *   GET  {base}/flows/{key}        → GuideFlow | null
 *   GET  {base}/progress/{key}     → GuideProgress | null
 *   POST {base}/progress           → 任意 2xx
 *   POST {base}/miss               → 任意 2xx
 *   POST {base}/hit                → 任意 2xx
 *
 * 任何一次失败都不抛给宿主：读不到 flow 就当没有，写不进进度就当没写。
 * 引导本身不该因为配置接口抖一下就把用户卡住。
 */
export function createHttpStore(options: HttpStoreOptions): HttpStore {
  const base = trimBase(options.baseUrl)
  const doFetch: FetchLike =
    options.fetch ??
    ((input, init) => {
      const globalFetch = (globalThis as { fetch?: FetchLike }).fetch
      if (!globalFetch) return Promise.reject(new Error('当前环境没有 fetch，请自己注入'))
      return globalFetch(input, init)
    })

  function headers(json: boolean): Record<string, string> {
    return {
      accept: 'application/json',
      ...(json ? { 'content-type': 'application/json' } : {}),
      ...options.headers,
    }
  }

  async function getJson<T>(path: string): Promise<T | null> {
    try {
      const response = await doFetch(`${base}${path}`, {
        method: 'GET',
        headers: headers(false),
        credentials: options.credentials ?? 'same-origin',
      })
      if (!response.ok) return null
      return (await response.json()) as T
    } catch {
      return null
    }
  }

  async function postJson(path: string, body: unknown): Promise<void> {
    try {
      await doFetch(`${base}${path}`, {
        method: 'POST',
        headers: headers(true),
        credentials: options.credentials ?? 'same-origin',
        body: JSON.stringify(body),
      })
    } catch {
      // 上报失败就算了，用户不该看到这个
    }
  }

  return {
    async loadFlow(key: string): Promise<GuideFlow | null> {
      return getJson<GuideFlow>(`/flows/${encodeURIComponent(key)}`)
    },
    async listFlows(page?: string): Promise<GuideFlow[]> {
      const suffix = page ? `?page=${encodeURIComponent(page)}` : ''
      const data = await getJson<{ flows?: GuideFlow[] }>(`/flows${suffix}`)
      return data && Array.isArray(data.flows) ? data.flows : []
    },
    async getProgress(key: string): Promise<GuideProgress | null> {
      return getJson<GuideProgress>(`/progress/${encodeURIComponent(key)}`)
    },
    async saveProgress(progress: GuideProgress): Promise<void> {
      await postJson('/progress', progress)
    },
    async reportMiss(report: GuideMissReport): Promise<void> {
      await postJson('/miss', report)
    },
    async reportHit(report: GuideHitReport): Promise<void> {
      await postJson('/hit', report)
    },
  }
}
