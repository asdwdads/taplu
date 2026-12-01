import { describe, expect, it, vi } from 'vitest'

import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, GuideRenderer, GuideState, ResolvedStep } from './types'

/** 只记录调用次数的渲染层：事件测试不需要真的画东西 */
function stubRenderer(): GuideRenderer & { shown: number } {
  const renderer = {
    shown: 0,
    mount: vi.fn(),
    show: vi.fn(() => {
      renderer.shown += 1
    }),
    hide: vi.fn(),
    destroy: vi.fn(),
  }
  return renderer as GuideRenderer & { shown: number }
}

const flow: GuideFlow = {
  schemaVersion: 1,
  key: 'events',
  version: 1,
  steps: [
    { id: 'a', placement: 'center', content: { title: 'A' } },
    { id: 'b', placement: 'center', content: { title: 'B' } },
  ],
}

const makeGuide = () => createGuide({ store: createMemoryStore({ flows: [flow] }), renderer: stubRenderer() })

describe('事件订阅', () => {
  it('on(type, handler) 按契约 5.3 给到对应实参', async () => {
    const guide = makeGuide()
    const steps: Array<[GuideState, ResolvedStep]> = []
    const ends: Array<{ flowKey: string; reason: string }> = []

    guide.on('step', (state, resolved) => steps.push([state, resolved]))
    guide.on('end', (result) => ends.push(result))

    await guide.startFlow(flow)
    expect(steps).toHaveLength(1)
    expect(steps[0]?.[0].stepIndex).toBe(0)
    expect(steps[0]?.[1].step.id).toBe('a')

    guide.next()
    expect(steps).toHaveLength(2)
    expect(steps[1]?.[0].stepIndex).toBe(1)

    guide.next()
    expect(ends).toEqual([{ flowKey: 'events', reason: 'done' }])
  })

  it('on(handler) 仍然收到完整事件对象（含 type 与 resolved）', async () => {
    const guide = makeGuide()
    const types: string[] = []
    guide.on((event) => types.push(event.type))

    await guide.startFlow(flow)
    // 先 change 后 step：change 负责「状态变了」，step 带解析结果
    expect(types.slice(0, 2)).toEqual(['change', 'step'])
    expect(types).toContain('step')
  })

  it('退订函数与 off() 都能摘掉监听', async () => {
    const guide = makeGuide()
    const typed = vi.fn()
    const detach = guide.on('step', typed)
    await guide.startFlow(flow)
    expect(typed).toHaveBeenCalledTimes(1)

    detach()
    guide.next()
    expect(typed).toHaveBeenCalledTimes(1)

    const again = vi.fn()
    guide.on('step', again)
    guide.off('step', again)
    guide.next()
    expect(again).not.toHaveBeenCalled()
  })

  it('监听器抛错不会把引导带崩', async () => {
    const guide = makeGuide()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    guide.on('step', () => {
      throw new Error('宿主代码抛出异常')
    })

    await expect(guide.startFlow(flow)).resolves.toBe(true)
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
  })
})
