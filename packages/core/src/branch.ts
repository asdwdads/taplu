import type { GuideBranch } from './types'

/**
 * 分支条件求值。
 *
 * 只支持一个受限表达式子集，不执行任意脚本：
 *   值     字符串（单双引号）、数字、true / false / null / undefined、上下文路径 a.b.c
 *   比较   ===  !==  ==  !=  >  <  >=  <=
 *   逻辑   &&  ||  !  （  ）
 *
 * 无法解析或取值失败时返回 false，不抛异常：条件写错只会让分支不命中，
 * 引导仍按顺序继续，不会中断整个流程。
 */

export type BranchContext = Record<string, unknown>

type Token =
  | { kind: 'value'; value: unknown }
  | { kind: 'op'; value: string }
  | { kind: 'paren'; value: '(' | ')' }

const OPERATORS = ['===', '!==', '>=', '<=', '==', '!=', '&&', '||', '>', '<', '!']

function tokenize(expr: string, context: BranchContext): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < expr.length) {
    const char = expr[i] as string
    if (char === ' ' || char === '\t' || char === '\n') {
      i += 1
      continue
    }
    if (char === '(' || char === ')') {
      tokens.push({ kind: 'paren', value: char })
      i += 1
      continue
    }
    if (char === '"' || char === "'") {
      const end = expr.indexOf(char, i + 1)
      if (end < 0) throw new Error('字符串未闭合')
      tokens.push({ kind: 'value', value: expr.slice(i + 1, end) })
      i = end + 1
      continue
    }
    const operator = OPERATORS.find((item) => expr.startsWith(item, i))
    if (operator) {
      tokens.push({ kind: 'op', value: operator })
      i += operator.length
      continue
    }
    const rest = expr.slice(i)
    const numberMatch = /^-?\d+(?:\.\d+)?/.exec(rest)
    if (numberMatch) {
      tokens.push({ kind: 'value', value: Number(numberMatch[0]) })
      i += numberMatch[0].length
      continue
    }
    const pathMatch = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/.exec(rest)
    if (!pathMatch) throw new Error(`无法解析：${rest.slice(0, 12)}`)
    const path = pathMatch[0]
    if (path === 'true') tokens.push({ kind: 'value', value: true })
    else if (path === 'false') tokens.push({ kind: 'value', value: false })
    else if (path === 'null') tokens.push({ kind: 'value', value: null })
    else if (path === 'undefined') tokens.push({ kind: 'value', value: undefined })
    else tokens.push({ kind: 'value', value: readPath(context, path) })
    i += path.length
  }
  return tokens
}

function readPath(context: BranchContext, path: string): unknown {
  let current: unknown = context
  for (const part of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

function compare(left: unknown, operator: string, right: unknown): boolean {
  switch (operator) {
    case '===':
      return left === right
    case '!==':
      return left !== right
    case '==':
      return left == right
    case '!=':
      return left != right
    case '>':
      return Number(left) > Number(right)
    case '<':
      return Number(left) < Number(right)
    case '>=':
      return Number(left) >= Number(right)
    case '<=':
      return Number(left) <= Number(right)
    default:
      return false
  }
}

export function evaluateCondition(expr: string, context: BranchContext = {}): boolean {
  try {
    const tokens = tokenize(expr, context)
    let cursor = 0

    const peek = (): Token | undefined => tokens[cursor]
    const take = (): Token | undefined => tokens[cursor++]

    const parsePrimary = (): boolean => {
      const token = take()
      if (!token) throw new Error('表达式不完整')
      if (token.kind === 'paren' && token.value === '(') {
        const value = parseOr()
        const close = take()
        if (!close || close.kind !== 'paren' || close.value !== ')') throw new Error('括号未闭合')
        return value
      }
      if (token.kind !== 'value') throw new Error(`意外的符号：${String(token.value)}`)
      const nextToken = peek()
      if (nextToken && nextToken.kind === 'op' && !['&&', '||', '!'].includes(nextToken.value)) {
        take()
        const right = take()
        if (!right || right.kind !== 'value') throw new Error('比较缺少右值')
        return compare(token.value, nextToken.value, right.value)
      }
      return Boolean(token.value)
    }

    const parseNot = (): boolean => {
      const token = peek()
      if (token && token.kind === 'op' && token.value === '!') {
        take()
        return !parseNot()
      }
      return parsePrimary()
    }

    const parseAnd = (): boolean => {
      let value = parseNot()
      while (true) {
        const token = peek()
        if (!token || token.kind !== 'op' || token.value !== '&&') return value
        take()
        const right = parseNot()
        value = value && right
      }
    }

    const parseOr = (): boolean => {
      let value = parseAnd()
      while (true) {
        const token = peek()
        if (!token || token.kind !== 'op' || token.value !== '||') return value
        take()
        const right = parseAnd()
        value = value || right
      }
    }

    const result = parseOr()
    if (cursor !== tokens.length) throw new Error('表达式存在多余内容')
    return result
  } catch {
    return false
  }
}

/** 返回第一个命中的分支；全部未命中返回 null。省略 when 的项视为无条件命中。 */
export function matchBranch(
  branches: GuideBranch[] | undefined,
  context: BranchContext = {},
): GuideBranch | null {
  if (!branches || !branches.length) return null
  for (const branch of branches) {
    if (!branch.when || evaluateCondition(branch.when, context)) return branch
  }
  return null
}
