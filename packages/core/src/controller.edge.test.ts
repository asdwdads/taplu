import { afterEach, describe, expect, it, vi } from 'vitest'

import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, GuideMissReport, GuideRenderer, GuideStep } from './types'

/**
 * 边界情形：锚点没有尺寸、同一页面被两处引导同时占用。
 *
 * 这两类问题在开发机上很难复现，一旦出现在客户页面上的表现是
 * 「气泡飘到屏幕角落」或「点了没反应」，作者会以为是文案或 CSS 的问题。
 */

function stubRenderer(patch: Partial<GuideRenderer> = {}): GuideRenderer {
  return { mount: vi.fn(), show: vi.fn(), hide: vi.fn(), destroy: vi.fn(), ...patch }
}

function flowOf(steps: GuideStep[], key = 'demo'): GuideFlow {
  return { schemaVersion: 1, key, version: 1, steps }
}

function anchor(html: string): HTMLElement {
  const element = document.createElement('div')
  element.innerHTML = html
  document.body.append(element)
  return element
}

/** 让「页面有布局」成立：jsdom 里 body 的 rect 全是 0 */
function pretendLayout(width: number, height: number): () => void {
  const body = document.body
  const original = body.getBoundingClientRect
  body.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  }) as DOMRect
  return () => {
    body.getBoundingClientRect = original
  }
}

function zeroSize(element: HTMLElement): void {
  element.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  }) as DOMRect
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('锚点存在但没有可见尺寸', () => {
  it('onMiss 为 skip 时跳过这一步，并说明原因', async () => {
    const restore = pretendLayout(1280, 800)
    try {
      const box = anchor('<div id="ghost" data-guide="ghost"></div>')
      zeroSize(box.querySelector('#ghost') as HTMLElement)
      const misses: GuideMissReport[] = []
      const renderer = stubRenderer()
      const guide = createGuide({
        store: createMemoryStore({ flows: [] }),
        renderer,
      })
      guide.on('miss', (report) => misses.push(report))

      const flow = flowOf([
        { id: 'ghost', target: { candidates: [{ kind: 'attr', expr: 'data-guide="ghost"' }] }, onMiss: 'skip', content: { title: '看不见' } },
        { id: 'last', content: { title: '最后一步' } },
      ])
      await guide.startFlow(flow)

      expect(misses.length).toBe(1)
      expect(misses[0]?.stepId).toBe('ghost')
      // 跳到了下一步
      expect(guide.state().step?.id).toBe('last')
      expect(renderer.show).toHaveBeenCalledOnce()
    } finally {
      restore()
    }
  })

  it('onMiss 为 center 时居中展示文案，而不是高亮一个点', async () => {
    const restore = pretendLayout(1280, 800)
    try {
      const box = anchor('<div id="ghost2" data-guide="ghost2"></div>')
      zeroSize(box.querySelector('#ghost2') as HTMLElement)
      const renderer = stubRenderer()
      const guide = createGuide({ store: createMemoryStore({ flows: [] }), renderer })

      await guide.startFlow(
        flowOf([
          {
            id: 'ghost2',
            target: { candidates: [{ kind: 'attr', expr: 'data-guide="ghost2"' }] },
            onMiss: 'center',
            content: { title: '照样讲清楚' },
          },
        ]),
      )

      const shown = (renderer.show as unknown as { mock: { calls: Array<[unknown]> } }).mock.calls[0]?.[0] as {
        element: Element | null
        hitLevel: number
      }
      expect(shown.element).toBeNull()
      expect(shown.hitLevel).toBe(-1)
    } finally {
      restore()
    }
  })

  it('页面本身没有布局时（jsdom、预渲染）不做这项判断，照常高亮', async () => {
    const box = anchor('<div id="normal" data-guide="normal"></div>')
    zeroSize(box.querySelector('#normal') as HTMLElement)
    const renderer = stubRenderer()
    const guide = createGuide({ store: createMemoryStore({ flows: [] }), renderer })

    await guide.startFlow(
      flowOf([
        {
          id: 'normal',
          target: { candidates: [{ kind: 'attr', expr: 'data-guide="normal"' }] },
          content: { title: '正常播放' },
        },
      ]),
    )

    expect(guide.state().step?.id).toBe('normal')
    const shown = (renderer.show as unknown as { mock: { calls: Array<[unknown]> } }).mock.calls[0]?.[0] as {
      element: Element | null
    }
    expect(shown.element).not.toBeNull()
  })
})

describe('同一页面上的两处引导', () => {
  it('后开始的那处会先收起前一处，不留两套遮罩', async () => {
    const first = createGuide({ store: createMemoryStore({ flows: [] }), renderer: stubRenderer() })
    const second = createGuide({ store: createMemoryStore({ flows: [] }), renderer: stubRenderer() })
    const ended: string[] = []
    first.on('end', (payload) => ended.push(payload.reason))

    await first.startFlow(flowOf([{ id: 'a1', content: { title: '第一处' } }], 'first'))
    expect(first.state().active).toBe(true)

    await second.startFlow(flowOf([{ id: 'b1', content: { title: '第二处' } }], 'second'))

    expect(first.state().active).toBe(false)
    expect(second.state().active).toBe(true)
    // 被抢占不是「用户关掉」，所以记 interrupted——它不会被算作「看过」
    expect(ended).toEqual(['interrupted'])
  })

  it('exclusive: false 时允许并存（供宿主自己管）', async () => {
    const first = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      exclusive: false,
    })
    const second = createGuide({
      store: createMemoryStore({ flows: [] }),
      renderer: stubRenderer(),
      exclusive: false,
    })

    await first.startFlow(flowOf([{ id: 'a1', content: { title: '一' } }], 'a'))
    await second.startFlow(flowOf([{ id: 'b1', content: { title: '二' } }], 'b'))

    expect(first.state().active).toBe(true)
    expect(second.state().active).toBe(true)
    first.stop()
    second.stop()
  })
})
