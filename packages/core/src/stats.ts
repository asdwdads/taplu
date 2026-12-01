import type { GuideHitReport, GuideMissReport } from './types'

/**
 * 锚点健康度统计。
 *
 * 候选选择器自愈使引导在页面改版后仍可运行，但也会掩盖问题：
 * 降级到第三个候选仍能正常展示，页面表现无差异，直到最后一个候选也失效。
 * 因此每次命中都记录命中顺位，汇总成表格，供维护者发现稳定性下降的步骤。
 */
export interface HitStatsRow {
  flowKey: string
  stepId: string
  /** 采样次数（包含未命中的采样） */
  samples: number
  /** 首选候选命中的次数 */
  fresh: number
  /** 非首选候选命中的次数 */
  degraded: number
  /** 全部候选均未命中的次数 */
  missed: number
  /**
   * 最差顺位：0 表示始终命中首选；n 表示曾降至第 n+1 顺位；
   * -1 表示曾全部未命中（风险最高，页面改版已导致锚点失效）。
   */
  worstLevel: number
  /** 最近一次采样时间 */
  lastAt: number
}

export interface SummarizeHitsOptions {
  /** 最多返回多少行，缺省 50 */
  limit?: number
  /** 少于该采样次数的行不返回，缺省 1 */
  minSamples?: number
  /** 仅保留存在降级或未命中的步骤，缺省 false */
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
 * 将命中上报与断链上报合并为一张表。
 *
 * 两个来源需要合并统计：`reportHit` 记录本次命中及其顺位，`reportMiss` 记录本次未命中，
 * 只有合并后才能区分始终命中首选、持续降级命中与完全失效三种情况。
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
    // -1（以及没有锚点的 -2）均计为未命中，不计入降级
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
      // 全部未命中为最差情况，记录后不会被后续命中覆盖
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

  // 排序依据：未命中次数、降级次数、最近采样时间
  const risk = (row: HitStatsRow): number => row.missed * 100 + row.degraded * 10 + (row.worstLevel > 1 ? 1 : 0)
  rows.sort((a, b) => risk(b) - risk(a) || b.lastAt - a.lastAt || a.stepId.localeCompare(b.stepId))

  return rows.slice(0, options.limit ?? 50)
}

/** 供配置台与日志使用的短标签。 */
export function hitLevelLabel(level: number): string {
  if (level < 0) return '未命中'
  if (level === 0) return '首选命中'
  return `第 ${level + 1} 顺位`
}
