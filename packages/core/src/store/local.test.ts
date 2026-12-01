import { describe, expect, it } from 'vitest'
import { createLocalStore } from './local'
import type { StorageLike } from './session'
import type { GuideFlow, GuideProgress } from '../types'

/** 两个 store 共用同一个 storage，等于「关掉浏览器再打开」 */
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
  version: 3,
  steps: [{ id: 's1' }],
}

function progress(patch: Partial<GuideProgress> = {}): GuideProgress {
  return {
    flowKey: 'publish',
    flowVersion: 3,
    stepIndex: 1,
    status: 'done',
    updatedAt: Date.now(),
    ...patch,
  }
}

describe('createLocalStore', () => {
  it('进度能跨 store 实例读到（关掉浏览器再来）', () => {
    const shared = storage()
    const first = createLocalStore({ storage: shared, flows: [flow] })
    first.saveProgress(progress())

    const second = createLocalStore({ storage: shared, flows: [flow] })
    expect(second.getProgress('publish')?.status).toBe('done')
  })

  it('flow.version 变了，旧进度作废', () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress())

    const bumped = createLocalStore({ storage: shared, flows: [{ ...flow, version: 4 }] })
    expect(bumped.getProgress('publish')).toBeNull()
  })

  it('resetOnVersionChange: false 时不校验版本', () => {
    const shared = storage()
    createLocalStore({ storage: shared, flows: [flow] }).saveProgress(progress())

    const loose = createLocalStore({ storage: shared, flows: [{ ...flow, version: 4 }], resetOnVersionChange: false })
    expect(loose.getProgress('publish')?.status).toBe('done')
  })

  it('ttlMs 到期后读不到', () => {
    const shared = storage()
    const store = createLocalStore({ storage: shared, ttlMs: 1000, flows: [flow] })
    store.saveProgress(progress({ updatedAt: Date.now() - 5000 }))
    expect(store.getProgress('publish')).toBeNull()
  })

  it('reset(key) 只清一条，reset() 清全部', () => {
    const shared = storage()
    const store = createLocalStore({ storage: shared, flows: [flow] })
    store.saveProgress(progress())
    store.saveProgress(progress({ flowKey: 'other' }))

    store.reset('publish')
    expect(store.getProgress('publish')).toBeNull()
    expect(store.getProgress('other')).not.toBeNull()

    store.reset()
    expect(store.getProgress('other')).toBeNull()
  })

  it('上报有上限，超出丢最旧的', () => {
    const store = createLocalStore({ storage: storage(), maxReports: 2 })
    for (let i = 0; i < 4; i++) {
      store.reportHit({ flowKey: 'publish', flowVersion: 3, stepId: `s${i}`, route: '/', hitLevel: 0, candidateCount: 1, at: i })
    }
    expect(store.hits).toHaveLength(2)
    expect(store.hits[0]?.stepId).toBe('s2')
  })

  it('同 key 的 miss 与 hit 写在同一个快照里，互不覆盖', () => {
    const store = createLocalStore({ storage: storage() })
    store.reportMiss({ flowKey: 'publish', stepVersion: 3, stepId: 's1', route: '/', triedSelectors: [], hitLevel: -1, at: 1 })
    store.reportHit({ flowKey: 'publish', flowVersion: 3, stepId: 's2', route: '/', hitLevel: 1, candidateCount: 2, at: 2 })
    expect(store.misses).toHaveLength(1)
    expect(store.hits).toHaveLength(1)
  })

  it('存储被写坏时当空进度，不抛错', () => {
    const broken: StorageLike = {
      getItem: () => '{ 这不是 JSON',
      setItem: () => {},
      removeItem: () => {},
    }
    const store = createLocalStore({ storage: broken, flows: [flow] })
    expect(store.getProgress('publish')).toBeNull()
    expect(store.misses).toEqual([])
  })

  it('setItem 抛异常（配额满 / 无痕）时静默', () => {
    const full: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {},
    }
    const store = createLocalStore({ storage: full, flows: [flow] })
    expect(() => store.saveProgress(progress())).not.toThrow()
    expect(store.getProgress('publish')).toBeNull()
  })
})
