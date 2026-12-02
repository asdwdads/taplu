import { describe, expect, it } from 'vitest'
import { createGuide } from './controller'
import { createLocalStore } from './store/local'
import type { StorageLike } from './store/session'
import type { GuideFlow, GuideRenderer, GuideState, ResolvedStep } from './types'

/** 只记录「画了哪一步」，不碰 DOM */
function recorder(): GuideRenderer & { shown: string[] } {
  const shown: string[] = []
  return {
    shown,
    mount() {},
    show(step: ResolvedStep) {
      shown.push(step.step.id)
    },
    hide() {},
    destroy() {},
  }
}

function storage(): StorageLike {
  const map = new Map<string, string>()
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
}

const flow: GuideFlow = {
  schemaVersion: 1,
  key: 'publish',
  version: 1,
  steps: [
    { id: 's1', content: { title: '第一步' } },
    { id: 's2', content: { title: '第二步' } },
  ],
}

function setup(shared: StorageLike) {
  const store = createLocalStore({ storage: shared, flows: [flow] })
  const renderer = recorder()
  const guide = createGuide({ store, renderer })
  return { store, renderer, guide }
}

describe('主动关闭算作看过', () => {
  it('stop() 把进度记成 closed，并派发 end 事件', async () => {
    const shared = storage()
    const { store, guide } = setup(shared)
    const events: Array<{ type: string; reason?: string }> = []
    guide.on((event) => {
      events.push({ type: event.type, reason: event.type === 'end' ? event.reason : undefined })
    })

    await guide.startOnce('publish')
    guide.stop()

    expect(guide.state().active).toBe(false)
    expect(events.filter((e) => e.type === 'end')).toEqual([{ type: 'end', reason: 'closed' }])
    expect(store.getProgress('publish')?.status).toBe('closed')
  })

  it('关闭之后 startOnce 不再展示，start() 仍可主动重放', async () => {
    const shared = storage()
    const { renderer, guide } = setup(shared)

    await guide.startOnce('publish')
    guide.stop()

    expect(await guide.startOnce('publish')).toBe(false)
    expect(renderer.shown).toEqual(['s1'])

    expect(await guide.start()).toBe(true)
    expect(renderer.shown).toEqual(['s1', 's1'])
  })

  it('resetProgress 之后可以再看一遍', async () => {
    const shared = storage()
    const { renderer, guide } = setup(shared)

    await guide.startOnce('publish')
    guide.stop()
    guide.resetProgress('publish')

    expect(await guide.startOnce('publish')).toBe(true)
    expect(renderer.shown).toEqual(['s1', 's1'])
  })

  it('once: false 的流程即使关过也照常展示', async () => {
    const shared = storage()
    const target: GuideFlow = { ...flow, start: { trigger: 'first-visit', once: false } }
    const store = createLocalStore({ storage: shared, flows: [target] })
    const renderer = recorder()
    const guide = createGuide({ store, renderer })

    await guide.startOnce('publish')
    guide.stop()

    expect(await guide.startOnce('publish')).toBe(true)
    expect(renderer.shown).toEqual(['s1', 's1'])
  })

  it('中途离开页面仍是 started，下次继续教', async () => {
    const shared = storage()
    const { store, guide } = setup(shared)

    await guide.startOnce('publish')
    expect(store.getProgress('publish')?.status).toBe('started')

    const again = setup(shared)
    expect(await again.guide.startOnce('publish')).toBe(true)
  })

  it('state 快照在关闭后回到未激活', async () => {
    const shared = storage()
    const { guide } = setup(shared)
    const states: GuideState[] = []
    guide.on('change', (state) => states.push(state))

    await guide.startOnce('publish')
    guide.stop()

    expect(states[states.length - 1]?.active).toBe(false)
  })
})
