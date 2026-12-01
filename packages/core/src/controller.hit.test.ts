import { describe, expect, it, vi } from 'vitest'

import { createGuide } from './controller'
import { createMemoryStore } from './store/memory'
import type { GuideFlow, GuideHitReport, GuideRenderer } from './types'

function stubRenderer(): GuideRenderer {
  return { mount: vi.fn(), show: vi.fn(), hide: vi.fn(), destroy: vi.fn() }
}

/** 解析是异步的（走 Promise 链），等它落地再断言 */
async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function flowWithTarget(): GuideFlow {
  return {
    schemaVersion: 1,
    key: 'hit',
    version: 3,
    steps: [
      {
        id: 'upload',
        placement: 'right',
        content: { title: '上传' },
        target: {
          candidates: [
            { kind: 'attr', expr: 'data-guide="upload"', weight: 100 },
            { kind: 'id', expr: 'wz-drop', weight: 80 },
          ],
        },
      },
    ],
  }
}

function mountTarget(): HTMLElement {
  document.body.innerHTML = '<div id="wz-drop" data-guide="upload">上传区</div>'
  return document.getElementById('wz-drop') as HTMLElement
}

describe('命中上报', () => {
  it('首选命中时上报 hitLevel 0 与候选数', async () => {
    mountTarget()
    const store = createMemoryStore({ flows: [flowWithTarget()] })
    const guide = createGuide({ store, renderer: stubRenderer() })

    await guide.startFlow(flowWithTarget())
    await flush()

    expect(store.hits).toHaveLength(1)
    expect(store.hits[0]).toMatchObject({ flowKey: 'hit', stepId: 'upload', hitLevel: 0, candidateCount: 2 })
  })

  it('首选失效、靠 id 兜住时上报 hitLevel 1', async () => {
    const el = mountTarget()
    el.removeAttribute('data-guide')

    const store = createMemoryStore({ flows: [flowWithTarget()] })
    const guide = createGuide({ store, renderer: stubRenderer() })

    await guide.startFlow(flowWithTarget())
    await flush()

    expect(store.hits[0]?.hitLevel).toBe(1)
  })

  it('命中也是一条事件，宿主可以自己收', async () => {
    mountTarget()
    const store = createMemoryStore({ flows: [flowWithTarget()] })
    const guide = createGuide({ store, renderer: stubRenderer() })
    const seen: GuideHitReport[] = []
    guide.on('hit', (report) => seen.push(report))

    await guide.startFlow(flowWithTarget())
    await flush()

    expect(seen).toHaveLength(1)
    expect(seen[0]?.stepId).toBe('upload')
  })

  it('没有目标的步骤是纯说明卡，不算「命中」', async () => {
    const flow: GuideFlow = {
      schemaVersion: 1,
      key: 'center',
      version: 1,
      steps: [{ id: 'intro', placement: 'center', content: { title: '开始' } }],
    }
    const store = createMemoryStore({ flows: [flow] })
    const guide = createGuide({ store, renderer: stubRenderer() })

    await guide.startFlow(flow)
    await flush()

    expect(store.hits).toHaveLength(0)
  })
})
