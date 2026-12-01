import type { GuideFlow, GuideHitReport, GuideMissReport, GuideProgress, GuideStore } from '../types'

export interface HttpStoreOptions {
  /** 接口根地址，例如 `/api/guides` 或 `https://cfg.example.com/taplu` */
  baseUrl: string
  /** 注入 fetch 实现（用于测试；浏览器中缺省使用全局 fetch） */
  fetch?: FetchLike
  headers?: Record<string, string>
  /** 透传给 fetch 的凭据策略，缺省 `same-origin` */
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
 * 将流程配置存放在自有服务端的存储适配器。
 *
 * 约定以下端点（契约第 4 节）：
 *   GET  {base}/flows              → { flows: GuideFlow[] }
 *   GET  {base}/flows/{key}        → GuideFlow | null
 *   GET  {base}/progress/{key}     → GuideProgress | null
 *   POST {base}/progress           → 任意 2xx
 *   POST {base}/miss               → 任意 2xx
 *   POST {base}/hit                → 任意 2xx
 *
 * 任何请求失败都不向宿主抛出异常：读取流程失败按无数据处理，写入进度失败按未写入处理。
 */
export function createHttpStore(options: HttpStoreOptions): HttpStore {
  const base = trimBase(options.baseUrl)
  const doFetch: FetchLike =
    options.fetch ??
    ((input, init) => {
      const globalFetch = (globalThis as { fetch?: FetchLike }).fetch
      if (!globalFetch) return Promise.reject(new Error('当前环境没有 fetch，请通过 options.fetch 注入'))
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
      // 上报失败可忽略，不向用户提示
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
