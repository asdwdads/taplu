import { describe, expect, it } from 'vitest'

import { evaluateCondition, matchBranch } from './branch'
import type { GuideBranch } from './types'

describe('条件表达式求值', () => {
  const context = {
    role: 'teacher',
    plan: 'pro',
    seats: 12,
    trial: false,
    org: { verified: true, level: 3 },
  }

  it('字符串相等', () => {
    expect(evaluateCondition("role === 'teacher'", context)).toBe(true)
    expect(evaluateCondition('role === "teacher"', context)).toBe(true)
    expect(evaluateCondition("role === 'student'", context)).toBe(false)
  })

  it('数字比较', () => {
    expect(evaluateCondition('seats > 10', context)).toBe(true)
    expect(evaluateCondition('seats <= 10', context)).toBe(false)
    expect(evaluateCondition('seats >= 12 && seats < 13', context)).toBe(true)
  })

  it('布尔值与取反', () => {
    expect(evaluateCondition('trial', context)).toBe(false)
    expect(evaluateCondition('!trial', context)).toBe(true)
    expect(evaluateCondition('!trial === true', context)).toBe(true)
  })

  it('逻辑运算与括号', () => {
    expect(evaluateCondition("role === 'teacher' && plan === 'pro'", context)).toBe(true)
    expect(evaluateCondition("role === 'teacher' || plan === 'free'", context)).toBe(true)
    expect(
      evaluateCondition("(role === 'student' || plan === 'pro') && !trial", context),
    ).toBe(true)
  })

  it('嵌套路径与缺失路径', () => {
    expect(evaluateCondition('org.verified', context)).toBe(true)
    expect(evaluateCondition('org.level === 3', context)).toBe(true)
    expect(evaluateCondition('org.missing', context)).toBe(false)
    expect(evaluateCondition('unknown.deep.path', context)).toBe(false)
  })

  it('与 undefined 比较', () => {
    expect(evaluateCondition('missing === undefined', context)).toBe(true)
    expect(evaluateCondition('role !== null', context)).toBe(true)
  })

  it('宽松比较按作者书写的语义执行', () => {
    expect(evaluateCondition('seats == 12', context)).toBe(true)
    expect(evaluateCondition("seats != '12'", context)).toBe(false)
  })

  it('表达式写错时返回 false 而不抛异常', () => {
    expect(evaluateCondition("role === 'teacher", context)).toBe(false)
    expect(evaluateCondition('role ===', context)).toBe(false)
    expect(evaluateCondition('(role === 1', context)).toBe(false)
    expect(evaluateCondition("role === 'teacher' extra", context)).toBe(false)
    expect(evaluateCondition('', context)).toBe(false)
  })
})

describe('分支匹配', () => {
  const context = { plan: 'pro' }

  it('按顺序返回第一个命中的分支', () => {
    const branches: GuideBranch[] = [
      { when: "plan === 'free'", stepId: 'upgrade' },
      { when: "plan === 'pro'", stepId: 'advanced' },
      { stepId: 'default' },
    ]
    expect(matchBranch(branches, context)?.stepId).toBe('advanced')
  })

  it('没有 when 的项作为兜底分支', () => {
    const branches: GuideBranch[] = [
      { when: "plan === 'free'", stepId: 'upgrade' },
      { stepId: 'default' },
    ]
    expect(matchBranch(branches, { plan: 'team' })?.stepId).toBe('default')
  })

  it('没有分支或全部未命中时返回 null', () => {
    expect(matchBranch(undefined, context)).toBeNull()
    expect(matchBranch([], context)).toBeNull()
    expect(matchBranch([{ when: "plan === 'free'", stepId: 'x' }], context)).toBeNull()
  })

  it('分支可指向另一条流程', () => {
    const branches: GuideBranch[] = [
      { when: "plan === 'pro'", flowKey: 'advanced-publish', route: '/next/create', carryState: true },
    ]
    expect(matchBranch(branches, context)).toEqual({
      when: "plan === 'pro'",
      flowKey: 'advanced-publish',
      route: '/next/create',
      carryState: true,
    })
  })
})
