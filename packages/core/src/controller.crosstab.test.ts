import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, ResolvedStep } from './types'

/**
 * 跨标签页协调：同一个流程在另一个标签页开始播放时，本页让出。
 *
 * 浏览器里靠 BroadcastChannel 通消息，测试里用一个假的频道实现——
 * 只要求「能建频道、能广播、能收到别人的消息」，够验证协调逻辑。
 */

type Handler = (event: MessageEvent) => void

/**
 * 说明：同一模块实例内的 `liveGuides` 负责「同一页面」的互斥，
 * 两个标签页各有自己的实例，不共享这个集合。测试里所有「另一个标签页」
 * 的实例都传 `exclusive: false`，才等价于真实的跨标签情形。
 */

class FakeChannel {
  static all: FakeChannel[] = []

  onmessage: Handler | null = null
  closed = false

  constructor(public name: string) {
    FakeChannel.all.push(this)
  }

  postMessage(data: unknown): void {
    for (const other of FakeChannel.all) {
      if (other === this || other.closed) continue
      other.onmessage?.({ data } as MessageEvent)
    }
  }

  close(): void {
    this.closed = true
  }
}

function flowOf(steps: Array<{ id: string; title?: string }>, key: string): GuideFlow {
  return {
    schemaVersion: 1,
    key,
    version: 1,
    steps: steps.map((step) => ({
      id: step.id,
      content: { title: step.title ?? step.id, body: '' },
    })),
  }
}

function stubRenderer() {
  const shown: string[] = []
  return {
    shown,
    mount() {},
    destroy() {},
    show(resolved: ResolvedStep) {
      shown.push(resolved.step.id)
    },
    hide() {},
  }
}

beforeEach(() => {
  FakeChannel.all = []
  ;(globalThis as { BroadcastChannel?: unknown }).BroadcastChannel = FakeChannel
})

afterEach(() => {
  delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel
})

describe('跨标签页协调', () => {
  it('另一个标签页开始播同一条流程时，本页让出并记 interrupted', async () => {
    const ended: string[] = []
    const first = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      crossTab: 'halt',
    })
    first.on('end', (payload) => ended.push(payload.reason))

    const second = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      exclusive: false,
    })

    await first.startFlow(flowOf([{ id: 'a1' }, { id: 'a2' }], 'same-flow'))
    expect(first.state().active).toBe(true)

    await second.startFlow(flowOf([{ id: 'b1' }], 'same-flow'))

    expect(first.state().active).toBe(false)
    expect(second.state().active).toBe(true)
    expect(ended).toEqual(['interrupted'])
  })

  it('流程 key 不同时互不影响', async () => {
    const first = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
    })
    const second = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      exclusive: false,
    })

    await first.startFlow(flowOf([{ id: 'a1' }], 'flow-a'))
    await second.startFlow(flowOf([{ id: 'b1' }], 'flow-b'))

    expect(first.state().active).toBe(true)
    expect(second.state().active).toBe(true)
  })

  it("crossTab: 'ignore' 时各播各的", async () => {
    const first = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      crossTab: 'ignore',
    })
    const second = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      exclusive: false,
    })

    await first.startFlow(flowOf([{ id: 'a1' }], 'same-flow'))
    await second.startFlow(flowOf([{ id: 'b1' }], 'same-flow'))

    expect(first.state().active).toBe(true)
    expect(second.state().active).toBe(true)
  })

  it('没有 BroadcastChannel 的环境照常播放', async () => {
    delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel
    const guide = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
    })
    const started = await guide.startFlow(flowOf([{ id: 'a1' }], 'flow-a'))
    expect(started).toBe(true)
    expect(guide.state().active).toBe(true)
  })

  it('被抢占后进度记 started，不算「看过」', async () => {
    const store = createMemoryStore({ flows: [] })
    const first = createGuide({ store, renderer: stubRenderer() })
    const second = createGuide({ store, renderer: stubRenderer() })

    await first.startFlow(flowOf([{ id: 'a1' }, { id: 'a2' }], 'shared'))
    await second.startFlow(flowOf([{ id: 'b1' }], 'shared'))

    const progress = store.getProgress('shared') as { status: string } | null
    expect(progress?.status).toBe('started')
  })

  it('destroy 之后不再响应广播', async () => {
    const ended: string[] = []
    const first = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
    })
    first.on('end', (payload) => ended.push(payload.reason))

    await first.startFlow(flowOf([{ id: 'a1' }], 'flow-a'))
    first.destroy()

    const second = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      exclusive: false,
    })
    await second.startFlow(flowOf([{ id: 'b1' }], 'flow-a'))

    expect(ended).toEqual([])
  })
})
