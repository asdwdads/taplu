import type { GuideExpect, GuideSelector, GuideTarget } from './types'

/**
 * 候选选择器解析：TapLu 的锚点自愈能力由本文件实现。
 *
 * 不使用单一 CSS 选择器的原因：
 *   页面改动一次 class、增加一层容器、把 <button> 改为 <div>，
 *   nth-of-type 链路即发生错位，引导静默失效，作者无法察觉。
 * 本实现的作法是给每个锚点配置一组候选选择器（语义属性 → id → name → 文案 → 结构路径），
 * 按稳定性从高到低依次尝试，命中即止，并记录命中的顺位。
 * 首选命中表示页面稳定；降到第 4 顺位表示候选选择器已失效，需要修复。
 */

export interface ResolveResult {
  element: Element | null
  /** -1 表示全部候选都落空 */
  hitLevel: number
  /** 实际尝试过的选择器描述，用于排查问题 */
  triedSelectors: string[]
}

export interface ResolveOptions {
  /** 解析起点，缺省 document */
  root?: ParentNode
  /** 是否在常规查询落空后进入页面里的 shadow root 继续找，缺省 true */
  deep?: boolean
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
    // 作者手写的选择器语法错误不应中断引导，跳过该候选选择器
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
 * 按 kind 将 GuideSelector 转换为 CSS 选择器，并返回**全部**匹配元素。
 *
 * 返回数组而非首个匹配元素：同一语义属性可能被多处复用（例如列表内的多个
 * 「更多」按钮），expect 中的 tag 与文案用于在这些同名元素中确定正确的一项。
 * 只取首个匹配元素会在首选元素不符时误判为命中。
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
 * 可见性判断：仅检查结构上确定不可见的情况（display:none / visibility:hidden / 未挂载到文档）。
 *
 * 不使用 getBoundingClientRect 判断：jsdom 没有布局，rect 恒为 0，
 * 会导致单元测试中所有元素都被判为不可见，也会使 SSR 预渲染环境误判。
 * 元素滚出视口不属于不可见，driver.js 会执行 scrollIntoView。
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

const SHADOW_ROOTS_LIMIT = 200

/**
 * 收集起点以下的 shadow root。
 * 宿主用 Web Components 时，锚点常住在 shadow root 里，而 `document.querySelector` 穿不过去——
 * 这类页面上一到那种步骤就整步落空，看起来像「引导坏了」，实际是查不到。
 */
function shadowRootsBelow(root: ParentNode, budget = SHADOW_ROOTS_LIMIT): ShadowRoot[] {
  const found: ShadowRoot[] = []
  const hosts = safeQueryAll(root, '*')
  for (const host of hosts) {
    if (found.length >= budget) break
    const shadow = (host as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot
    if (!shadow) continue
    found.push(shadow)
    if (found.length >= budget) break
    found.push(...shadowRootsBelow(shadow, budget - found.length))
  }
  return found
}

/** 先在起点本层查，落空再进 shadow root 里查；命中即止 */
function searchCandidates(selector: GuideSelector, root: ParentNode, deep: boolean): Element[] {
  const direct = queryAllBySelector(selector, root)
  if (direct.length > 0 || !deep) return direct
  for (const shadow of shadowRootsBelow(root)) {
    const hit = queryAllBySelector(selector, shadow)
    if (hit.length > 0) return hit
  }
  return []
}

/** 候选列表兜底：target 写坏时当空数组处理，不让一条脏数据打断整次播放 */
function listCandidates(target: GuideTarget | null | undefined): GuideSelector[] {
  const list = target?.candidates
  return Array.isArray(list) ? list : []
}

/** 候选链按 weight 降序排队；weight 相同则保持作者书写顺序 */
function ordered(candidates: GuideSelector[]): GuideSelector[] {
  return candidates
    // 手写 JSON 里 candidates 可能混进 null 或字符串，先剔掉再排序
    .filter((selector): selector is GuideSelector => typeof selector === 'object' && selector !== null)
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
 * 解析锚点元素。未命中时返回 element:null，由调用方按 onMiss 选择跳过、居中或中止。
 */
export function resolveTarget(target: GuideTarget, options: ResolveOptions = {}): ResolveResult {
  const root = options.root ?? document
  const deep = options.deep !== false
  const tried: string[] = []

  for (const selector of ordered(listCandidates(target))) {
    tried.push(describe(selector))
    const matches = searchCandidates(selector, root, deep)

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
 * 等待元素出现，用于上一步操作后页面异步渲染下一步锚点的场景。
 * 超时返回最后一次解析结果（element 为 null），不抛出异常：页面加载较慢不应中断引导。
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

    // 首次轮询前注册观察者：DOM 发生变化时立即重试，不依赖定时器轮询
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
