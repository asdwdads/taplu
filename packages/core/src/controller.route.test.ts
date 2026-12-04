import { describe, expect, it, vi } from 'vitest'

import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, GuideRenderer, GuideStep, PendingContinuation } from './types'

function stubRenderer(): GuideRenderer {
  return { mount: vi.fn(), show: vi.fn(), hide: vi.fn(), destroy: vi.fn() }
}

/** 无锚点的居中步骤：解析同步完成，便于断言「现在是第几步」 */
function card(id: string, title: string, routePath?: string): GuideStep {
  return { id, content: { title }, ...(routePath ? { route: { path: routePath, match: 'exact' as const } } : {}) }
}

function flowOf(key: string, steps: GuideStep[]): GuideFlow {
  return { schemaVersion: 1, key, version: 1, steps }
}

/** 一条流程跨两页：第 1 步在 /a，第 2 步在 /b */
function crossFlow() {
  return flowOf('cross', [card('a1', 'A 页第一步', '/a'), card('b1', 'B 页第一步', '/b')])
}

function makeGuide(flow: GuideFlow, route: string) {
  return createGuide({
    store: createMemoryStore({ flows: [flow] }),
    renderer: stubRenderer(),
    router: { getRoute: () => route, onChange: () => () => {} },
  })
}

describe('一条流程跨多页', () => {
  it('只播属于当前页的步骤', async () => {
    const flow = crossFlow()
    const guide = makeGuide(flow, '/b')

    await guide.startFlow(flow)
    // /a 那一步不属于本页，直接落到 /b 那一步
    expect(guide.state().stepIndex).toBe(1)
    expect(guide.state().step?.id).toBe('b1')
  })

  it('本页步骤走完后停在最后一步，不越界到别页', async () => {
    const flow = flowOf('cross2', [card('a1', 'A', '/a'), card('b1', 'B', '/b')])
    const guide = makeGuide(flow, '/a')

    await guide.startFlow(flow)
    expect(guide.state().step?.id).toBe('a1')
    guide.next()
    // 下一步属于 /b：这一页没有可播的步骤了，本次播放结束，而不是把 B 页的内容硬塞到 A 页
    expect(guide.state().active).toBe(false)
  })

  it('离开本页时留下续播便签，记下从第几步接', async () => {
    const flow = flowOf('cross3', [card('a1', 'A', '/a'), card('b1', 'B', '/b')])
    const written: PendingContinuation[] = []
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      router: { getRoute: () => '/a', onChange: () => () => {} },
      continuation: {
        read: () => null,
        write: (value) => {
          written.push(value)
        },
        clear: () => {},
      },
    })

    await guide.startFlow(flow)
    guide.next()

    // 每一步渲染成功都会记一次，方便同页刷新接续；最后一次必须是「下一步在 B 页」
    expect(written.length).toBeGreaterThanOrEqual(1)
    expect(written[written.length - 1]).toMatchObject({ flowKey: 'cross3', route: '/b', stepIndex: 1 })
  })

  it('没写 route 的开场步骤跟着第一步所在页面，不会在每一页各出现一次', async () => {
    // 第一步是跨页流程里的居中开场（没有 route），第二步在 /a，第三步在 /b
    const flow = flowOf('intro', [card('intro', '开场'), card('a1', 'A 页', '/a'), card('b1', 'B 页', '/b')])
    const onA = makeGuide(flow, '/a')
    await onA.startFlow(flow)
    expect(onA.state().step?.id).toBe('intro')
    expect(onA.state().stepIndex).toBe(0)

    const onB = makeGuide(flow, '/b')
    await onB.startFlow(flow)
    // 开场属于 /a，所以在 /b 上直接从 B 页那一步开始
    expect(onB.state().step?.id).toBe('b1')
    expect(onB.state().stepIndex).toBe(2)
  })

  it('没写 route 的单页流程在任何页都算本页', async () => {
    const flow = flowOf('loose', [card('any', '通用一步')])
    const guide = makeGuide(flow, '/whatever')

    await guide.startFlow(flow)
    expect(guide.state().step?.id).toBe('any')
  })
})
