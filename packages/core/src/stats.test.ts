import { describe, expect, it } from 'vitest'

import { hitLevelLabel, summarizeHits } from './stats'
import type { GuideHitReport, GuideMissReport } from './types'

const hit = (stepId: string, hitLevel: number, at = 1): GuideHitReport => ({
  flowKey: 'f',
  flowVersion: 1,
  stepId,
  route: '/next/create',
  hitLevel,
  candidateCount: 3,
  at,
})

const miss = (stepId: string, at = 1): GuideMissReport => ({
  flowKey: 'f',
  stepVersion: 1,
  stepId,
  route: '/next/create',
  triedSelectors: ['attr:data-guide="x"'],
  hitLevel: -1,
  at,
})

describe('summarizeHits', () => {
  it('一直首选命中：fresh 累计、worstLevel 为 0', () => {
    const rows = summarizeHits([hit('a', 0, 1), hit('a', 0, 2), hit('a', 0, 3)])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ stepId: 'a', samples: 3, fresh: 3, degraded: 0, missed: 0, worstLevel: 0 })
    expect(rows[0]?.lastAt).toBe(3)
  })

  it('降级命中：记 degraded，worstLevel 记住最差顺位', () => {
    const rows = summarizeHits([hit('a', 0), hit('a', 2), hit('a', 1)])
    expect(rows[0]).toMatchObject({ samples: 3, fresh: 1, degraded: 2, worstLevel: 2 })
  })

  it('落空和命中混在一起：落空单独计数，且 worstLevel 固定在 -1', () => {
    const rows = summarizeHits([hit('a', 0), miss('a'), hit('a', 1)])
    expect(rows[0]).toMatchObject({ samples: 3, fresh: 1, degraded: 1, missed: 1, worstLevel: -1 })
  })

  it('先落空后命中，worstLevel 不被洗白', () => {
    const rows = summarizeHits([miss('a'), hit('a', 0), hit('a', 0)])
    expect(rows[0]?.worstLevel).toBe(-1)
  })

  it('不同 step 分开统计，坏的排前面', () => {
    const rows = summarizeHits([hit('ok', 0), hit('ok', 0), hit('warn', 1), miss('bad')])
    expect(rows.map((row) => row.stepId)).toEqual(['bad', 'warn', 'ok'])
  })

  it('同权重按最近时间倒序', () => {
    const rows = summarizeHits([hit('old', 1, 10), hit('new', 1, 20)])
    expect(rows.map((row) => row.stepId)).toEqual(['new', 'old'])
  })

  it('onlyRisky 过滤掉一直健康的步骤', () => {
    const rows = summarizeHits([hit('ok', 0), hit('warn', 1)], { onlyRisky: true })
    expect(rows.map((row) => row.stepId)).toEqual(['warn'])
  })

  it('minSamples 过滤采样太少的步骤', () => {
    const rows = summarizeHits([hit('once', 1), hit('twice', 0), hit('twice', 0)], { minSamples: 2 })
    expect(rows.map((row) => row.stepId)).toEqual(['twice'])
  })

  it('limit 截断，空输入返回空数组', () => {
    const many = Array.from({ length: 10 }, (_, i) => hit(`s${i}`, 1, i))
    expect(summarizeHits(many, { limit: 3 })).toHaveLength(3)
    expect(summarizeHits([])).toEqual([])
  })
})

describe('hitLevelLabel', () => {
  it('把顺位翻成人话', () => {
    expect(hitLevelLabel(0)).toBe('首选命中')
    expect(hitLevelLabel(1)).toBe('第 2 顺位')
    expect(hitLevelLabel(-1)).toBe('未命中')
  })
})
