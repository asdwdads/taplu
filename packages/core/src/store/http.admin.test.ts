import { describe, expect, it } from 'vitest'
import { createHttpAdminStore } from './http'
import type { GuideFlow, GuideFlowRecord } from '../types'

const flow: GuideFlow = {
  schemaVersion: 1,
  key: 'demo',
  version: 1,
  name: '演示',
  steps: [{ id: 's1', content: { title: '第一步' } }],
}

interface Call {
  url: string
  method: string
  body?: unknown
}

function fakeFetch(reply: { ok?: boolean; status?: number; body?: unknown }, calls: Call[]) {
  return async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    })
    return {
      ok: reply.ok ?? true,
      status: reply.status ?? 200,
      json: async () => reply.body ?? null,
    }
  }
}

describe('createHttpAdminStore', () => {
  it('listRecords 读取 records 数组', async () => {
    const calls: Call[] = []
    const record: GuideFlowRecord = { key: 'demo', flow, status: 'draft', createdAt: 1, updatedAt: 2 }
    const store = createHttpAdminStore({
      baseUrl: '/api/guides/',
      fetch: fakeFetch({ body: { records: [record] } }, calls),
    })
    const list = await store.listRecords()
    expect(list).toHaveLength(1)
    expect(list[0]?.status).toBe('draft')
    // baseUrl 末尾斜杠被去掉，路径不重复
    expect(calls[0]?.url).toBe('/api/guides/admin/flows')
  })

  it('listRecords 在接口失败时返回空数组', async () => {
    const store = createHttpAdminStore({
      baseUrl: '/api/guides',
      fetch: fakeFetch({ ok: false, status: 500 }, []),
    })
    expect(await store.listRecords()).toEqual([])
  })

  it('saveRecord 用 PUT 提交到 /admin/flows/{key}', async () => {
    const calls: Call[] = []
    const record: GuideFlowRecord = { key: 'demo', flow, status: 'published', createdAt: 1, updatedAt: 2 }
    const store = createHttpAdminStore({
      baseUrl: '/api/guides',
      fetch: fakeFetch({ body: record }, calls),
    })
    const saved = await store.saveRecord(record)
    expect(saved?.key).toBe('demo')
    expect(calls[0]?.method).toBe('PUT')
    expect(calls[0]?.url).toBe('/api/guides/admin/flows/demo')
    expect((calls[0]?.body as GuideFlowRecord).status).toBe('published')
  })

  it('setStatus 用 POST 提交 status 字段', async () => {
    const calls: Call[] = []
    const store = createHttpAdminStore({
      baseUrl: '/api/guides',
      fetch: fakeFetch({ body: { key: 'demo', flow, status: 'published', createdAt: 1, updatedAt: 3 } }, calls),
    })
    const updated = await store.setStatus('demo', 'published')
    expect(updated?.status).toBe('published')
    expect(calls[0]?.method).toBe('POST')
    expect(calls[0]?.url).toBe('/api/guides/admin/flows/demo/status')
    expect(calls[0]?.body).toEqual({ status: 'published' })
  })

  it('deleteRecord 依据响应内容判断是否成功', async () => {
    const okStore = createHttpAdminStore({
      baseUrl: '/api/guides',
      fetch: fakeFetch({ body: { ok: true } }, []),
    })
    expect(await okStore.deleteRecord('demo')).toBe(true)

    const failStore = createHttpAdminStore({
      baseUrl: '/api/guides',
      fetch: fakeFetch({ ok: false, status: 404 }, []),
    })
    expect(await failStore.deleteRecord('demo')).toBe(false)
  })
})
