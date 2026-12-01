import type { GuideHitReport, GuideMissReport } from './types'

/**
 * 锚点健康度统计。
 *
 * 解决的问题：选择器自愈让引导「不会因为改版就炸」，但也把问题藏起来了——
 * 降级到第三候选仍然能跑，页面上没人看得出来，直到某天最后一条候选也失配。
 * 所以每步都要记「这次是第几顺位命中的」，攒出排行，让维护者看见正在烂的那几步。
 */
export interface HitStatsRow {
  flowKey: string
  stepId: string
  /** 采样次数（含一直没命中的那几次） */
  samples: number
  /** 首选候选命中的次数 */
  fresh: number
  /** 靠兜底候选命中的次数 */
  degraded: number
  /** 全部候选落空的次数 */
  missed: number
  /**
   * 最差顺位：0 = 一直首选；n = 曾经降到第 n+1 顺位；
   * -1 = 曾经全落空（这一档最危险，页面改版已经打过脸了）。
   */
  worstLevel: number
  /** 最近一次采样时间 */
  lastAt: number
}

export interface SummarizeHitsOptions {
  /** 最多返回多少行，缺省 50 */
  limit?: number
  /** 少于这么多次采样就不进榜，缺省 1 */
  minSamples?: number
  /** 是否只保留「有降级或落空」的步骤，缺省 false */
  onlyRisky?: boolean
}

function rowOf(flowKey: string, stepId: string): HitStatsRow {
  return {
    flowKey,
    stepId,
    samples: 0,
    fresh: 0,
    degraded: 0,
    missed: 0,
    worstLevel: 0,
    lastAt: 0,
  }
}

/**
 * 把命中上报和断链上报合成一张表。
 *
 * 两个来源合流是有意的：`reportHit` 说「这次靠兜底过了」，`reportMiss` 说「这次没过」，
 * 只有放在一起才能分清「一直健康」「一直在靠兜底」「已经挂了」。
 */
export function summarizeHits(
  reports: ReadonlyArray<GuideHitReport | GuideMissReport>,
  options: SummarizeHitsOptions = {},
): HitStatsRow[] {
  const table = new Map<string, HitStatsRow>()

  const touch = (flowKey: string, stepId: string): HitStatsRow => {
    const id = `${flowKey}\u0000${stepId}`
    const found = table.get(id)
    if (found) return found
    const created = rowOf(flowKey, stepId)
    table.set(id, created)
    return created
  }

  for (const report of reports) {
    const row = touch(report.flowKey, report.stepId)
    row.samples += 1
    row.lastAt = Math.max(row.lastAt, report.at)
    // -1（以及没有 target 的 -2）都算「没命中」，不作降级
    if (report.hitLevel < 0) {
      row.missed += 1
    } else if (report.hitLevel === 0) {
      row.fresh += 1
    } else {
      row.degraded += 1
    }
    if (row.samples === 1) {
      row.worstLevel = report.hitLevel
    } else if (report.hitLevel < 0) {
      // 全落空是最差的一档，记住它就不再被后来的「其实命中了」洗白
      row.worstLevel = -1
    } else if (row.worstLevel >= 0) {
      row.worstLevel = Math.max(row.worstLevel, report.hitLevel)
    }
  }

  const rows = [...table.values()].filter((row) => {
    if (row.samples < (options.minSamples ?? 1)) return false
    if (options.onlyRisky && row.degraded === 0 && row.missed === 0) return false
    return true
  })

  // 越靠前越该修：先看有没有彻底挂掉的，再看降级次数，最后看最近一次
  const risk = (row: HitStatsRow): number => row.missed * 100 + row.degraded * 10 + (row.worstLevel > 1 ? 1 : 0)
  rows.sort((a, b) => risk(b) - risk(a) || b.lastAt - a.lastAt || a.stepId.localeCompare(b.stepId))

  return rows.slice(0, options.limit ?? 50)
}

/** 给配置台和日志用的短标签。 */
export function hitLevelLabel(level: number): string {
  if (level < 0) return '未命中'
  if (level === 0) return '首选命中'
  return `第 ${level + 1} 顺位`
}
