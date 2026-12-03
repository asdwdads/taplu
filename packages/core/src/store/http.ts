import type {
  FlowStatus,
  GuideAdminStore,
  GuideFlow,
  GuideFlowRecord,
  GuideHitReport,
  GuideMissReport,
  GuideProgress,
  GuideSaveResult,
  GuideStore,
} from '../types'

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

export type HttpAdminStore = GuideAdminStore

/**
 * 后台管理用存储适配器：流程的增删改查与发布状态。
 *
 * 与 `createHttpStore()` 分开创建，是因为播放端不需要写权限——只把播放页接进系统时，
 * 不应因为引入管理能力而多给一份可写凭据。
 *
 * 约定以下端点（契约 4.3 节）：
 *   GET    {base}/admin/flows              → { records: GuideFlowRecord[] }
 *   PUT    {base}/admin/flows/{key}        → GuideFlowRecord | null（新建或整体覆盖）
 *   DELETE {base}/admin/flows/{key}        → 任意 2xx 视为删除成功
 *   POST   {base}/admin/flows/{key}/status → GuideFlowRecord | null，body `{ "status": "published" }`
 *
 * 与管理页的习惯一致：失败返回 null / false，不向界面抛异常，由调用方给出提示。
 */
export function createHttpAdminStore(options: HttpStoreOptions): HttpAdminStore {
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

  /** 读响应体，解析失败不抛错（409 的响应体缺字段时也要能走 conflict 分支） */
  async function safeJson<T>(response: { json(): Promise<unknown> }): Promise<T | null> {
    try {
      return ((await response.json()) ?? null) as T | null
    } catch {
      return null
    }
  }

  async function send<T>(method: string, path: string, body?: unknown): Promise<T | null> {
    try {
      const response = await doFetch(`${base}${path}`, {
        method,
        headers: headers(body !== undefined),
        credentials: options.credentials ?? 'same-origin',
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
      if (!response.ok) return null
      if (response.status === 204) return null
      const text = await response.json()
      return (text ?? null) as T | null
    } catch {
      return null
    }
  }

  return {
    async listRecords(): Promise<GuideFlowRecord[]> {
      const data = await send<{ records?: GuideFlowRecord[] }>('GET', '/admin/flows')
      return data && Array.isArray(data.records) ? data.records : []
    },
    async saveRecord(record: GuideFlowRecord): Promise<GuideFlowRecord | null> {
      return send<GuideFlowRecord>('PUT', `/admin/flows/${encodeURIComponent(record.key)}`, record)
    },
    /**
     * 带版本校验的保存。
     *
     * 服务端认可时返回 `{ ok: true, record }`；版本过期时（HTTP 409 或响应体带
     * `current`）返回 `{ ok: false, reason: 'conflict', current }`，由调用方决定
     * 覆盖还是重新载入。其余失败一律算 `error`，不抛错。
     */
    async saveRecordVersioned(
      record: GuideFlowRecord,
      expected: { updatedAt: number },
    ): Promise<GuideSaveResult> {
      const path = `/admin/flows/${encodeURIComponent(record.key)}`
      let response: Awaited<ReturnType<FetchLike>>
      try {
        response = await doFetch(`${base}${path}`, {
          method: 'PUT',
          headers: headers(true),
          credentials: options.credentials ?? 'same-origin',
          body: JSON.stringify({ ...record, expectedUpdatedAt: expected.updatedAt }),
        })
      } catch (error) {
        return { ok: false, reason: 'error', message: (error as Error)?.message }
      }
      if (response.status === 409) {
        const payload = await safeJson<{ current?: GuideFlowRecord } | GuideFlowRecord>(response)
        const current = payload && 'current' in payload ? payload.current : (payload as GuideFlowRecord | null)
        return { ok: false, reason: 'conflict', current: current ?? null }
      }
      if (!response.ok) return { ok: false, reason: 'error', message: `保存失败：HTTP ${response.status}` }
      const saved = await safeJson<GuideFlowRecord>(response)
      if (!saved) return { ok: false, reason: 'error', message: '服务端返回的内容无法解析' }
      return { ok: true, record: saved }
    },
    async deleteRecord(key: string): Promise<boolean> {
      const data = await send<{ ok?: boolean }>('DELETE', `/admin/flows/${encodeURIComponent(key)}`)
      return Boolean(data && data.ok)
    },
    async setStatus(key: string, status: FlowStatus): Promise<GuideFlowRecord | null> {
      return send<GuideFlowRecord>('POST', `/admin/flows/${encodeURIComponent(key)}/status`, { status })
    },
  }
}
