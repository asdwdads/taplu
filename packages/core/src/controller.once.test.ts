import { describe, expect, it } from 'vitest'
import { createGuide } from './controller'
import { createLocalStore } from './store/local'
import type { StorageLike } from './store/session'
import type { GuideFlow, GuideProgress, GuideRenderer, ResolvedStep } from './types'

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
  steps: [{ id: 's1', content: { title: '第一步' } }, { id: 's2', content: { title: '第二步' } }],
}

function progress(status: GuideProgress['status']): GuideProgress {
  return { flowKey: 'publish', flowVersion: 1, stepIndex: 2, status, updatedAt: Date.now() }
}

function setup(shared: StorageLike, patch: Partial<GuideFlow> = {}) {
  const target = { ...flow, ...patch }
  const store = createLocalStore({ storage: shared, flows: [target] })
  const renderer = recorder()
  const guide = createGuide({ store, renderer })
  return { store, renderer, guide }
}

describe('startOnce', () => {
  it('没看过就放，画第一步', async () => {
    const shared = storage()
    const { renderer, guide } = setup(shared)
    expect(await guide.startOnce('publish')).toBe(true)
    expect(renderer.shown).toEqual(['s1'])
  })

  it('done 之后不再放，一个像素都不画', async () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress('done'))

    const { renderer, guide } = setup(shared)
    expect(await guide.startOnce('publish')).toBe(false)
    expect(renderer.shown).toEqual([])
  })

  it('skipped 也算看过（用户点过「跳过」就别再打扰）', async () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress('skipped'))
    const { guide } = setup(shared)
    expect(await guide.startOnce('publish')).toBe(false)
  })

  it('做到一半关掉页面（started）下次还接着教', async () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress('started'))
    const { renderer, guide } = setup(shared)
    expect(await guide.startOnce('publish')).toBe(true)
    expect(renderer.shown).toEqual(['s1'])
  })

  it('start() 仍然是「用户主动点重放」，看过也能放', async () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress('done'))

    const { renderer, guide } = setup(shared)
    expect(await guide.start('publish')).toBe(true)
    expect(renderer.shown).toEqual(['s1'])
  })

  it('resetProgress() 之后又能放一次', async () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress('done'))

    const { renderer, guide } = setup(shared)
    expect(await guide.startOnce('publish')).toBe(false)
    guide.resetProgress('publish')
    expect(await guide.startOnce('publish')).toBe(true)
    expect(renderer.shown).toEqual(['s1'])
  })

  it('flow.start.once === false 表示每次都放', async () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress('done'))

    const { guide } = setup(shared, { start: { trigger: 'first-visit', once: false } })
    expect(await guide.startOnce('publish')).toBe(true)
  })
})
