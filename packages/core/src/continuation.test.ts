import { beforeEach, describe, expect, it } from 'vitest'

import { createGuide } from './controller'
import { createContinuationStore, routeMatches } from './continuation'
import { createStaticRouter } from './router/browser'
import { createMemoryStore } from './store/memory'
import { createSessionStore, type StorageLike } from './store/session'
import type { GuideFlow, GuideStep, PendingContinuation } from './types'

function fakeStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
    dump: () => Object.fromEntries(map.entries()),
  }
}

const step = (id: string): GuideStep => ({ id, content: { title: id } })

const flowA: GuideFlow = {
  schemaVersion: 1,
  key: 'flow-a',
  version: 1,
  steps: [step('a1')],
  next: [{ flowKey: 'flow-b', route: '/page-b', carryState: true }],
  meta: { activityId: 'act-9' },
}

const flowB: GuideFlow = {
  schemaVersion: 1,
  key: 'flow-b',
  version: 1,
  steps: [step('b1'), step('b2')],
}

function seed(flows: GuideFlow[], storage: StorageLike) {
  const store = createSessionStore({ storage, flows })
  return store
}

describe('routeMatches', () => {
  it('不写 route 就哪一页都算匹配', () => {
    expect(routeMatches(undefined, '/a')).toBe(true)
    expect(routeMatches('', '/a')).toBe(true)
  })

  it('精确匹配忽略查询串、锚点与结尾斜杠', () => {
    expect(routeMatches('/page-b', '/page-b?x=1')).toBe(true)
    expect(routeMatches('/page-b/', '/page-b')).toBe(true)
    expect(routeMatches('/page-b#top', '/page-b')).toBe(true)
    expect(routeMatches('/page-b', '/page-c')).toBe(false)
  })

  it('尾星是前缀匹配', () => {
    expect(routeMatches('/p/*', '/p/abc')).toBe(true)
    expect(routeMatches('/p/*', '/q/abc')).toBe(false)
  })

  it('首星是后缀匹配，适合同一套页面挂在不同子路径', () => {
    expect(routeMatches('*tour/settings.html', '/apps/demo/tour/settings.html')).toBe(true)
    expect(routeMatches('*tour/settings.html', '/taplu/tour/settings.html')).toBe(true)
    expect(routeMatches('*tour/settings.html', '/taplu/tour/create.html')).toBe(false)
  })
})

describe('跨页续播', () => {
  let storage: StorageLike & { dump(): Record<string, string> }

  beforeEach(() => {
    storage = fakeStorage()
  })

  it('一条 flow 走完写了 next 之后，留下便签而不是就地乱放', () => {
    const guide = createGuide({
      store: seed([flowA, flowB], storage),
      router: createStaticRouter('/page-a'),
      continuation: createContinuationStore({ storage }),
    })

    return guide.start('flow-a').then(() => {
      guide.next()
      const pending = guide.pending()
      expect(pending?.flowKey).toBe('flow-b')
      expect(pending?.route).toBe('/page-b')
      expect(pending?.carry).toEqual({ activityId: 'act-9' })
    })
  })

  it('到下一页 resume() 就接着放第二条', async () => {
    const first = createGuide({
      store: seed([flowA, flowB], storage),
      router: createStaticRouter('/page-a'),
      continuation: createContinuationStore({ storage }),
    })
    await first.start('flow-a')
    first.next()

    const second = createGuide({
      store: seed([flowA, flowB], storage),
      router: createStaticRouter('/page-b'),
      continuation: createContinuationStore({ storage }),
    })

    expect(await second.resume()).toBe(true)
    expect(second.state().flowKey).toBe('flow-b')
    expect(second.state().total).toBe(2)
    // 便签只能用一次
    expect(second.pending()).toBeNull()
  })

  it('页面不对就先等着，resume() 返回 false 且便签还在', async () => {
    const first = createGuide({
      store: seed([flowA, flowB], storage),
      router: createStaticRouter('/page-a'),
      continuation: createContinuationStore({ storage }),
    })
    await first.start('flow-a')
    first.next()

    const second = createGuide({
      store: seed([flowA, flowB], storage),
      router: createStaticRouter('/page-x'),
      continuation: createContinuationStore({ storage }),
    })

    expect(await second.resume()).toBe(false)
    expect(second.pending()?.flowKey).toBe('flow-b')
  })

  it('过了窗口期便签作废', async () => {
    const continuation = createContinuationStore({ storage, windowMs: 1000 })
    const pending: PendingContinuation = { flowKey: 'flow-b', route: '/page-b', at: Date.now() - 5000 }
    continuation.write(pending)
    expect(continuation.read()).toBeNull()
  })

  it('next 不写 route 时本页立刻接着放', async () => {
    const inline: GuideFlow = { ...flowA, key: 'inline-a', next: [{ flowKey: 'flow-b' }] }
    const guide = createGuide({
      store: seed([inline, flowB], storage),
      router: createStaticRouter('/page-a'),
      continuation: createContinuationStore({ storage }),
    })

    await guide.start('inline-a')
    guide.next()
    await Promise.resolve()
    await Promise.resolve()
    expect(guide.state().flowKey).toBe('flow-b')
    expect(guide.pending()).toBeNull()
  })

  it('路由变化时自动续上（不清便签的话会重复放，所以要清）', async () => {
    const box: { fire: ((route: string) => void) | null } = { fire: null }

    const first = createGuide({
      store: seed([flowA, flowB], storage),
      router: createStaticRouter('/page-a'),
      continuation: createContinuationStore({ storage }),
    })
    await first.start('flow-a')
    first.next()

    const second = createGuide({
      store: seed([flowA, flowB], storage),
      router: {
        getRoute: () => '/page-a',
        onChange(handler) {
          box.fire = handler
          return () => {
            box.fire = null
          }
        },
      },
      continuation: createContinuationStore({ storage }),
    })

    expect(second.state().active).toBe(false)
    box.fire?.('/page-b')
    await Promise.resolve()
    await Promise.resolve()
    expect(second.state().flowKey).toBe('flow-b')
  })
})

describe('存储实现', () => {
  it('sessionStore 会记进度、也会过 TTL', async () => {
    const storage = fakeStorage()
    const store = createSessionStore({ storage, ttlMs: 500 })
    await store.saveProgress({ flowKey: 'x', flowVersion: 1, stepIndex: 2, status: 'started', updatedAt: Date.now() })
    expect(store.getProgress('x')?.stepIndex).toBe(2)

    await store.saveProgress({ flowKey: 'x', flowVersion: 1, stepIndex: 3, status: 'started', updatedAt: Date.now() - 2000 })
    expect(store.getProgress('x')).toBeNull()
  })

  it('数据写坏了也不白屏', () => {
    const storage = fakeStorage()
    storage.setItem('taplu:progress', '{ 这不是 JSON')
    const store = createSessionStore({ storage })
    expect(store.getProgress('x')).toBeNull()
  })

  it('miss 上报最多留 50 条', () => {
    const storage = fakeStorage()
    const store = createSessionStore({ storage })
    for (let i = 0; i < 60; i += 1) {
      store.reportMiss({
        flowKey: 'x',
        stepVersion: 1,
        stepId: `s${i}`,
        route: '/a',
        triedSelectors: [],
        hitLevel: -1,
        at: Date.now(),
      })
    }
    expect(store.misses).toHaveLength(50)
    expect(store.misses[49]?.stepId).toBe('s59')
  })

  it('memoryStore 仍然是最省事的那个', () => {
    const store = createMemoryStore({ flows: [flowA] })
    expect(store.loadFlow('flow-a')?.key).toBe('flow-a')
    expect(store.loadFlow('nope')).toBeNull()
  })
})
