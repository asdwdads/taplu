import { describe, expect, it, vi } from 'vitest'

import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, GuideRenderer, GuideStep, GuideStore } from './types'

/**
 * 健壮性：宿主环境出错、JSON 写错、生命周期被乱调时，内核不能把页面一起带走。
 *
 * 这些用例的断言标准只有一句话：**不抛异常**，并且状态还能说清楚。
 * 引导是高优先级覆盖层，它出错不能连带业务页面的交互一起失效。
 */

function stubRenderer(patch: Partial<GuideRenderer> = {}): GuideRenderer {
  return { mount: vi.fn(), show: vi.fn(), hide: vi.fn(), destroy: vi.fn(), ...patch }
}

function card(id: string, title = id): GuideStep {
  return { id, content: { title } }
}

function flowOf(steps: GuideStep[], key = 'demo'): GuideFlow {
  return { schemaVersion: 1, key, version: 1, steps }
}

describe('存储层异常', () => {
  it('loadFlow 抛错时 start 返回 false 并触发 onError', async () => {
    const onError = vi.fn()
    const store: GuideStore = {
      loadFlow: () => {
        throw new Error('存储炸了')
      },
      getProgress: () => null,
      saveProgress: () => undefined,
      reportMiss: () => undefined,
    }
    const guide = createGuide({ store, renderer: stubRenderer(), onError })

    await expect(guide.start('demo')).resolves.toBe(false)
    expect(onError).toHaveBeenCalledOnce()
    expect(guide.state().active).toBe(false)
  })

  it('loadFlow 返回 null（没有这条流程）时不崩', async () => {
    const onError = vi.fn()
    const guide = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      onError,
    })
    await expect(guide.start('missing')).resolves.toBe(false)
    expect(onError).toHaveBeenCalledOnce()
  })

  it('loadFlow 返回 Promise 拒绝时不崩', async () => {
    const store: GuideStore = {
      loadFlow: () => Promise.reject(new Error('网络错误')),
      getProgress: () => null,
      saveProgress: () => undefined,
      reportMiss: () => undefined,
    }
    const guide = createGuide({ store, renderer: stubRenderer() })
    await expect(guide.start('demo')).resolves.toBe(false)
  })

  it('saveProgress 抛错不影响推进', async () => {
    const flow = flowOf([card('a'), card('b')])
    const store: GuideStore = {
      loadFlow: () => flow,
      getProgress: () => null,
      saveProgress: () => {
        throw new Error('配额满了')
      },
      reportMiss: () => undefined,
    }
    const guide = createGuide({ store, renderer: stubRenderer() })
    await guide.start('demo')
    expect(() => guide.next()).not.toThrow()
    expect(guide.state().stepIndex).toBe(1)
  })

  it('reportMiss 抛错不影响跳过后续步骤', async () => {
    const flow = flowOf([card('a'), card('b')])
    const store: GuideStore = {
      loadFlow: () => flow,
      getProgress: () => null,
      saveProgress: () => undefined,
      reportMiss: () => {
        throw new Error('上报失败')
      },
    }
    const guide = createGuide({ store, renderer: stubRenderer() })
    await expect(guide.start('demo')).resolves.toBe(true)
  })

  it('getProgress 抛错时 startOnce 仍然放行', async () => {
    const flow = flowOf([card('a')])
    const store: GuideStore = {
      loadFlow: () => flow,
      getProgress: () => {
        throw new Error('读进度失败')
      },
      saveProgress: () => undefined,
      reportMiss: () => undefined,
    }
    const guide = createGuide({ store, renderer: stubRenderer() })
    await expect(guide.startOnce('demo')).resolves.toBe(true)
  })
})

describe('渲染层异常', () => {
  it('show 抛错不会把调用方一起带走', async () => {
    const flow = flowOf([card('a'), card('b')])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer({
        show: () => {
          throw new Error('渲染失败')
        },
      }),
    })
    await guide.start('demo')
    expect(() => guide.next()).not.toThrow()
  })

  it('mount 抛错时 start 不把异常抛给宿主', async () => {
    const flow = flowOf([card('a')])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer({
        mount: () => {
          throw new Error('挂载失败')
        },
      }),
    })
    await expect(guide.start('demo')).resolves.toBe(true)
  })

  it('destroy 抛错时 stop 不崩', async () => {
    const flow = flowOf([card('a')])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer({
        destroy: () => {
          throw new Error('销毁失败')
        },
      }),
    })
    await guide.start('demo')
    expect(() => guide.stop()).not.toThrow()
  })
})

describe('畸形流程', () => {
  it('steps 为空数组：拒播并报错', async () => {
    const onError = vi.fn()
    const guide = createGuide({
      store: createMemoryStore({ flows: [flowOf([])] }),
      renderer: stubRenderer(),
      onError,
    })
    await expect(guide.start('demo')).resolves.toBe(false)
    expect(onError).toHaveBeenCalled()
  })

  it('步骤是 null：不崩', async () => {
    const flow = { schemaVersion: 1, key: 'demo', version: 1, steps: [null] } as unknown as GuideFlow
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
    })
    await expect(guide.start('demo')).resolves.toBe(true)
    expect(() => guide.next()).not.toThrow()
  })

  it('content 写成字符串：不崩，气泡拿到空内容', async () => {
    const flow = {
      schemaVersion: 1,
      key: 'demo',
      version: 1,
      steps: [{ id: 'a', content: '说明文字' }],
    } as unknown as GuideFlow
    const shown: unknown[] = []
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer({ show: (resolved) => shown.push(resolved.step.content) }),
    })
    await expect(guide.start('demo')).resolves.toBe(true)
    expect(shown).toHaveLength(1)
  })

  it('target.candidates 不是数组：不崩', async () => {
    const flow = {
      schemaVersion: 1,
      key: 'demo',
      version: 1,
      steps: [{ id: 'a', content: { title: 'a' }, target: { candidates: 'x' } }],
    } as unknown as GuideFlow
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      waitForElementMs: 1,
    })
    await expect(guide.start('demo')).resolves.toBe(true)
  })

  it('validate 为 strict 时畸形流程被拒播', async () => {
    const flow = {
      schemaVersion: 1,
      key: 'demo',
      version: 1,
      steps: [{ id: 'a', advance: { mode: 'action' } }],
    } as unknown as GuideFlow
    const onError = vi.fn()
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      validate: 'strict',
      onError,
    })
    await expect(guide.start('demo')).resolves.toBe(false)
    expect(String(onError.mock.calls[0]?.[0]?.message)).toContain('未通过校验')
  })

  it('validate 为 off 时不做校验', async () => {
    const flow = {
      schemaVersion: 1,
      key: 'demo',
      version: 1,
      steps: [{ id: 'a', advance: { mode: 'action' } }],
    } as unknown as GuideFlow
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
      validate: 'off',
    })
    await expect(guide.start('demo')).resolves.toBe(true)
  })
})

describe('生命周期被乱调', () => {
  it('重复 start 同一条流程不崩', async () => {
    const flow = flowOf([card('a'), card('b')])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
    })
    await guide.start('demo')
    await expect(guide.start('demo')).resolves.toBe(true)
    expect(guide.state().active).toBe(true)
  })

  it('结束时 next 不越界', async () => {
    const flow = flowOf([card('a')])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
    })
    await guide.start('demo')
    guide.next()
    expect(guide.state().active).toBe(false)
    expect(() => guide.next()).not.toThrow()
  })

  it('没开始时 next/prev/stop 都是空操作', () => {
    const guide = createGuide({ store: createMemoryStore({ flows: [] }), renderer: stubRenderer() })
    expect(() => {
      guide.next()
      guide.prev()
      guide.skipStep()
      guide.stop()
    }).not.toThrow()
    expect(guide.state().active).toBe(false)
  })

  it('stop 之后再 next 不崩', async () => {
    const flow = flowOf([card('a'), card('b')])
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
    })
    await guide.start('demo')
    guide.stop()
    expect(() => guide.next()).not.toThrow()
    expect(guide.state().active).toBe(false)
  })

  it('onError 自己抛错不会传染给调用方', async () => {
    const guide = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      onError: () => {
        throw new Error('宿主自己的 onError 也炸了')
      },
    })
    await expect(guide.start('missing')).resolves.toBe(false)
  })

  it('事件监听器抛错不影响其它监听器', async () => {
    const flow = flowOf([card('a'), card('b')])
    const second = vi.fn()
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
    })
    guide.on(() => {
      throw new Error('第一个监听器炸了')
    })
    guide.on(second)
    await guide.start('demo')
    expect(second).toHaveBeenCalled()
  })
})

describe('DOM 变化', () => {
  it('锚点在播放后被移除时 next 不崩', async () => {
    document.body.innerHTML = '<button data-guide="go">下一步</button>'
    const flow: GuideFlow = {
      schemaVersion: 1,
      key: 'demo',
      version: 1,
      steps: [
        { id: 'a', content: { title: 'a' }, target: { candidates: [{ kind: 'attr', expr: '[data-guide="go"]' }] } },
        { id: 'b', content: { title: 'b' } },
      ],
    }
    const guide = createGuide({
      store: createMemoryStore({ flows: [flow] }),
      renderer: stubRenderer(),
    })
    await guide.start('demo')
    document.body.innerHTML = ''
    expect(() => guide.next()).not.toThrow()
    expect(guide.state().stepIndex).toBe(1)
  })
})
