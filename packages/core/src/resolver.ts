import type { GuideExpect, GuideSelector, GuideTarget } from './types'

/**
 * 候选链解析 —— TapLu 的自愈能力全在这一个文件里。
 *
 * 为什么不是「一个 CSS 选择器走天下」：
 *   页面改一次 class、加一层 wrapper、把 <button> 换成 <div>，
 *   nth-child 整条链就错位，教程静默失效，作者毫不知情。
 * 这里的做法是给每个目标配一条候选链（语义属性 → id → name → 文案 → 结构路径），
 * 从最稳的开始试，命中即止，并把「命中在第几顺位」记下来。
 * 第一顺位命中 = 页面健康；命中到第 4 顺位 = 页面正在腐烂，该修了。
 */

export interface ResolveResult {
  element: Element | null
  /** -1 表示全部候选都落空 */
  hitLevel: number
  /** 实际尝试过的选择器描述，出问题时报给作者看 */
  triedSelectors: string[]
}

export interface ResolveOptions {
  /** 从哪个节点开始找，缺省 document */
  root?: ParentNode
  /** 调试输出 */
  onDebug?: (message: string) => void
}

const DEFAULT_WEIGHT = 50
const TEXT_SCAN_LIMIT = 6000

const collapse = (value: string | null | undefined): string =>
  (value ?? '').replace(/\s+/g, ' ').trim()

/** 元素自身文字（只算直接文本，避免 <div> 把整页文字都算成自己的） */
function ownText(element: Element): string {
  let text = ''
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === 3 /* TEXT_NODE */) text += node.nodeValue ?? ''
  }
  return collapse(text)
}

function cssEscapeIdent(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') return CSS.escape(value)
  return value.replace(/[^\w-]/g, (char) => `\\${char}`)
}

function safeQuery(scope: ParentNode, selector: string): Element | null {
  if (!selector) return null
  try {
    return scope.querySelector(selector)
  } catch {
    // 作者手写的选择器语法错误不该让整条引导崩掉，跳过这一条候选
    return null
  }
}

function safeQueryAll(scope: ParentNode, selector: string): Element[] {
  if (!selector) return []
  try {
    return Array.from(scope.querySelectorAll(selector))
  } catch {
    return []
  }
}

/**
 * 按 kind 把一个 GuideSelector 翻成 CSS 选择器并返回**全部**匹配。
 *
 * 为什么返回数组而不是第一个：页面里同一个语义属性可能被复用（列表里 20 个
 * 「更多」按钮），expect 里的 tag/文案正是用来在这些同名元素里挑出对的那个。
 * 只取第一个会在「列表第一项不是我们要的那行」时误判成选对了。
 */
export function queryAllBySelector(selector: GuideSelector, root: ParentNode): Element[] {
  const scope = selector.scope ? (safeQuery(root, selector.scope) ?? root) : root

  switch (selector.kind) {
    case 'attr':
      // expr 形如 data-guide="upload" 或 data-guide
      return safeQueryAll(scope, `[${selector.expr}]`)

    case 'id':
      return safeQueryAll(scope, `#${cssEscapeIdent(selector.expr)}`)

    case 'name':
      return safeQueryAll(scope, `[name="${selector.expr.replace(/"/g, '\\"')}"]`)

    case 'text': {
      const wanted = collapse(selector.expr)
      if (!wanted) return []
      const all = safeQueryAll(scope, '*')
      const limit = Math.min(all.length, TEXT_SCAN_LIMIT)
      const exact: Element[] = []
      const loose: Array<{ element: Element; length: number }> = []
      for (let index = 0; index < limit; index += 1) {
        const element = all[index]
        if (!element) continue
        const text = ownText(element)
        if (!text) continue
        if (text === wanted) exact.push(element)
        else if (text.includes(wanted)) loose.push({ element, length: text.length })
      }
      // 精确命中的优先；否则按文字长度升序（越短越像叶子节点）
      loose.sort((left, right) => left.length - right.length)
      return exact.length > 0 ? exact : loose.map((entry) => entry.element)
    }

    case 'path':
    case 'css':
    default:
      return safeQueryAll(scope, selector.expr)
  }
}

export function matchesExpect(element: Element, expect?: GuideExpect): boolean {
  if (!expect) return true
  if (expect.tag && element.tagName.toLowerCase() !== expect.tag.toLowerCase()) return false
  if (expect.textIncludes) {
    const text = collapse(element.textContent)
    if (!text.includes(collapse(expect.textIncludes))) return false
  }
  return true
}

/**
 * 可见性判断：只做「结构上确定不可见」的检查（display:none / visibility:hidden / 不在文档里）。
 *
 * 刻意不做 getBoundingClientRect 判断——jsdom 没有布局，rect 永远是 0，
 * 那会让单元测试里所有元素都被判成不可见，也会让 SSR 预渲染环境误伤。
 * 元素被滚出视口不该算「不存在」，driver.js 会自己 scrollIntoView。
 */
export function isVisible(element: Element): boolean {
  if (!element.isConnected) return false
  const view = element.ownerDocument?.defaultView
  if (!view) return true
  const style = view.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  return true
}

function describe(selector: GuideSelector): string {
  return `${selector.kind}:${selector.expr}${selector.scope ? ` (scope ${selector.scope})` : ''}`
}

/** 候选链按 weight 降序排队；weight 相同则保持作者书写顺序 */
function ordered(candidates: GuideSelector[]): GuideSelector[] {
  return candidates
    .map((selector, index) => ({ selector, index }))
    .sort((left, right) => {
      const diff = (right.selector.weight ?? DEFAULT_WEIGHT) - (left.selector.weight ?? DEFAULT_WEIGHT)
      return diff !== 0 ? diff : left.index - right.index
    })
    .map((entry) => entry.selector)
}

function checkCount(target: GuideTarget, count: number): boolean {
  if (!target.match) return true
  const { min, max } = target.match
  if (min === undefined && max === undefined) return true
  if (min !== undefined && count < min) return false
  if (max !== undefined && count > max) return false
  return true
}

/**
 * 解析目标元素。找不到返回 element:null，由调用方按 onMiss 决定跳过/居中/中止。
 */
export function resolveTarget(target: GuideTarget, options: ResolveOptions = {}): ResolveResult {
  const root = options.root ?? document
  const tried: string[] = []

  for (const selector of ordered(target.candidates ?? [])) {
    tried.push(describe(selector))
    const matches = queryAllBySelector(selector, root)

    if (matches.length === 0) {
      options.onDebug?.(`未命中 ${describe(selector)}`)
      continue
    }
    if (!checkCount(target, matches.length)) {
      options.onDebug?.(`命中 ${matches.length} 个，超出 match 约定 ${describe(selector)}`)
      continue
    }

    const element = matches.find(
      (candidate) => isVisible(candidate) && matchesExpect(candidate, target.expect),
    )
    if (!element) {
      options.onDebug?.(`命中但不符合 expect 或不可见 ${describe(selector)}`)
      continue
    }

    return { element, hitLevel: tried.length - 1, triedSelectors: tried }
  }

  return { element: null, hitLevel: -1, triedSelectors: tried }
}

export interface WaitOptions extends ResolveOptions {
  timeoutMs?: number
  /** 轮询间隔，缺省 200ms */
  intervalMs?: number
}

/**
 * 等到元素出现，用于「上一步操作让页面异步渲染了下一步的目标」。
 * 超时返回最后一次解析结果（element 为 null），不抛错——引导不该因为页面慢就炸。
 */
export function waitForTarget(
  target: GuideTarget,
  options: WaitOptions = {},
): Promise<ResolveResult> {
  const timeoutMs = options.timeoutMs ?? 0
  const intervalMs = options.intervalMs ?? 200
  const immediate = resolveTarget(target, options)
  if (immediate.element || timeoutMs <= 0) return Promise.resolve(immediate)

  return new Promise((resolve) => {
    const startedAt = Date.now()
    let timer: ReturnType<typeof setTimeout> | undefined
    let observer: MutationObserver | undefined

    const finish = (result: ResolveResult): void => {
      if (timer !== undefined) clearTimeout(timer)
      observer?.disconnect()
      resolve(result)
    }

    const attempt = (): void => {
      const result = resolveTarget(target, options)
      if (result.element) {
        finish(result)
        return
      }
      if (Date.now() - startedAt >= timeoutMs) {
        finish(result)
        return
      }
      timer = setTimeout(attempt, intervalMs)
    }

    // 第一次轮询之前先挂观察者：DOM 一变就立刻重试，别死等定时器
    const rootNode = (options.root ?? document) as Node
    if (typeof MutationObserver !== 'undefined' && rootNode) {
      observer = new MutationObserver(() => {
        const result = resolveTarget(target, options)
        if (result.element) finish(result)
      })
      try {
        observer.observe(rootNode, { childList: true, subtree: true })
      } catch {
        // 某些宿主节点不可观察，退回纯轮询
      }
    }

    attempt()
  })
}
