import { describe, expect, it, vi } from 'vitest'

import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, GuideRenderer, GuideStep } from './types'

function stubRenderer(): GuideRenderer {
  return { mount: vi.fn(), show: vi.fn(), hide: vi.fn(), destroy: vi.fn() }
}

/** 无锚点的居中步骤：解析是同步完成的，便于断言步骤切换 */
function card(id: string, title: string, next?: GuideStep['next']): GuideStep {
  return { id, content: { title }, ...(next ? { next } : {}) }
}

function flowOf(key: string, steps: GuideStep[]): GuideFlow {
  return { schemaVersion: 1, key, version: 1, steps }
}

describe('步骤级分支', () => {
  it('条件命中时跳到指定步骤', async () => {
    const flow = flowOf('branch-jump', [
      card('upload', '上传名单', [{ when: "plan === 'pro'", stepId: 'advanced' }]),
      card('basic', '基础设置'),
      card('advanced', '高级设置'),
    ])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      context: { plan: 'pro' },
    })

    await guide.startFlow(flow)
    expect(guide.state().stepIndex).toBe(0)

    guide.next()
    expect(guide.state().stepIndex).toBe(2)
    expect(guide.state().step?.id).toBe('advanced')
  })

  it('条件未命中时按顺序前进', async () => {
    const flow = flowOf('branch-fallthrough', [
      card('upload', '上传名单', [{ when: "plan === 'pro'", stepId: 'advanced' }]),
      card('basic', '基础设置'),
      card('advanced', '高级设置'),
    ])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      context: { plan: 'free' },
    })

    await guide.startFlow(flow)
    guide.next()
    expect(guide.state().step?.id).toBe('basic')
  })

  it('setContext 之后的分支按新上下文求值', async () => {
    const flow = flowOf('branch-context', [
      card('upload', '上传名单', [{ when: "plan === 'pro'", stepId: 'advanced' }]),
      card('basic', '基础设置'),
      card('advanced', '高级设置'),
    ])
    const guide = createGuide({ store: createMemoryStore({ flows: [flow] }), renderer: stubRenderer() })

    await guide.startFlow(flow)
    guide.next()
    expect(guide.state().step?.id).toBe('basic')

    guide.setContext({ plan: 'pro' })
    expect(guide.getContext()).toEqual({ plan: 'pro' })
    guide.prev()
    guide.next()
    expect(guide.state().step?.id).toBe('advanced')
  })

  it('分支指向另一条流程：本流程记 done 并在本页接着放', async () => {
    const first = flowOf('branch-flow-a', [
      card('gate', '开始之前', [{ when: 'seats > 10', flowKey: 'branch-flow-b', carryState: true }]),
    ])
    const second = flowOf('branch-flow-b', [card('welcome', '欢迎回来')])
    const store = createMemoryStore({ flows: [first, second] })
    const guide = createGuide({ store, renderer: stubRenderer(), context: { seats: 20 } })

    await guide.startFlow(first)
    guide.next()

    await vi.waitFor(() => expect(guide.state().flowKey).toBe('branch-flow-b'))
    expect(guide.state().step?.id).toBe('welcome')
    expect(store.getProgress('branch-flow-a')?.status).toBe('done')
  })

  it('分支既没有 stepId 也没有 flowKey 时结束流程', async () => {
    const flow = flowOf('branch-end', [card('gate', '到此为止', [{ when: 'true', flowKey: undefined }])])
    const guide = createGuide({ store: createMemoryStore({ flows: [flow] }), renderer: stubRenderer() })

    await guide.startFlow(flow)
    guide.next()

    expect(guide.state().active).toBe(false)
  })

  it('分支指向不存在的步骤时按顺序前进', async () => {
    const flow = flowOf('branch-missing', [
      card('upload', '上传名单', [{ when: 'true', stepId: 'nope' }]),
      card('basic', '基础设置'),
    ])
    const guide = createGuide({ store: createMemoryStore({ flows: [flow] }), renderer: stubRenderer() })

    await guide.startFlow(flow)
    guide.next()
    expect(guide.state().step?.id).toBe('basic')
  })

  it('互相跳转的分支会触发死循环保护', async () => {
    const flow = flowOf('branch-loop', [
      card('a', 'A', [{ stepId: 'b' }]),
      card('b', 'B', [{ stepId: 'a' }]),
    ])
    const onError = vi.fn()
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      onError,
    })

    await guide.startFlow(flow)
    for (let i = 0; i < 600; i += 1) guide.next()

    expect(guide.state().active).toBe(false)
    expect(onError).toHaveBeenCalled()
  })
})
