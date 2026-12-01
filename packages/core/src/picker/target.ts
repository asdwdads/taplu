import { queryAllBySelector } from '../resolver'
import type { GuideSelector, GuideStep, GuideTarget, SelectorKind } from '../types'

/**
 * 从页面元素反向生成候选链 —— 拾取器的「采集」半边。
 *
 * 和 resolver 是同一套数据的两个方向：
 *   resolver:  GuideTarget → Element（宿主运行引导时每次都要做的事）
 *   collect:   Element → GuideTarget（作者在页面上点一次，只做一次）
 * 两边必须能来回对得上，所以这里采集完立刻用 resolver 的同一套查询函数回验一遍，
 * 对不上的候选直接丢掉 —— 宁可少给一条兜底，也不给一条永远命不中的。
 */

/** 采集时的默认权重：语义属性 > id > name > 文案 > 结构路径。 */
const DEFAULT_WEIGHTS: Record<SelectorKind, number> = {
  attr: 100,
  id: 80,
  name: 70,
  text: 60,
  path: 30,
  css: 25,
}

/** 文案候选的最大长度：太长会命中一片容器，太短容易撞车。 */
const DEFAULT_MAX_TEXT = 40
/** 快照只留这么多字符，够人认出是哪个元素即可。 */
const SNAPSHOT_LIMIT = 160

export interface PickOptions {
  /** 从哪个节点上找（一般就是 document），会用来判断候选是否唯一 */
  root?: ParentNode
  /** 文案候选允许的最大字符数，缺省 40 */
  maxTextLength?: number
  /** 是否附带结构路径兜底（`tag:nth-of-type(n)` 链），缺省 true */
  includePath?: boolean
  /** 覆盖某类候选的权重 */
  weights?: Partial<Record<SelectorKind, number>>
}

export interface PickedElement {
  element: Element
  target: GuideTarget
}

const collapse = (value: string | null | undefined): string =>
  (value ?? '').replace(/\s+/g, ' ').trim()

/** 元素自身文字（只算直接文本节点，与 resolver 的判定保持同一口径） */
function ownText(element: Element): string {
  let text = ''
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === 3) text += node.nodeValue ?? ''
  }
  return collapse(text)
}

/**
 * 判断 id 是不是框架自动生成的。
 * React 的 `:r1:`、Vue 的 `el-id-1234-1`、以及一长串数字的 id 明天就会变，
 * 写进候选链等于埋一颗定时炸弹。
 */
export function looksGeneratedId(id: string): boolean {
  if (!id) return true
  if (/[:\s[\](){}'"\\]/.test(id)) return true
  if (/\d{6,}/.test(id)) return true
  if (/^(el|rc|mui|ant|vue|radix|headlessui|ember|react)-?[a-z]*-?\d/i.test(id)) return true
  if (/^[a-z]?\d+$/i.test(id)) return true
  return false
}

/** `div > div > button` 这种绝对路径：不信 class，只信层级与标签。 */
function structurePath(element: Element, root: ParentNode): string | null {
  const segments: string[] = []
  let current: Element | null = element

  while (current && current !== root) {
    const tag = current.tagName.toLowerCase()
    if (tag === 'html' || tag === 'body') break

    const parent: Element | null = current.parentElement
    const siblings: Element[] = parent
      ? Array.from(parent.children).filter((child) => child.tagName === current?.tagName)
      : [current]
    const index = siblings.indexOf(current) + 1
    segments.unshift(`${tag}:nth-of-type(${index})`)

    // 遇见稳定 id 就收住：`#drop > button:nth-of-type(1)` 比一路 `div:nth-of-type(3)` 结实得多
    const parentId = parent?.getAttribute('id')
    if (parentId && !looksGeneratedId(parentId)) {
      segments.unshift(`#${parentId}`)
      break
    }
    current = parent
  }

  return segments.length > 0 ? segments.join(' > ') : null
}

/** 回验：这条候选现在能不能命中「就是它」，以及唯一不唯一。 */
function verify(
  selector: GuideSelector,
  element: Element,
  root: ParentNode,
): { usable: boolean; unique: boolean } {
  let matches: Element[]
  try {
    matches = queryAllBySelector(selector, root)
  } catch {
    return { usable: false, unique: false }
  }
  if (!matches.includes(element)) return { usable: false, unique: false }
  return { usable: true, unique: matches.length === 1 }
}

/**
 * 采集一个元素的候选链。
 *
 * 产出的顺序不代表优先级（真正决定顺序的是 `weight`），但按「稳 → 脆」书写，
 * 便于人读 JSON 时判断这条引导抗不抗改版。
 */
export function describeTarget(element: Element, options: PickOptions = {}): GuideTarget {
  const root = options.root ?? element.ownerDocument
  const maxText = options.maxTextLength ?? DEFAULT_MAX_TEXT
  const weights = { ...DEFAULT_WEIGHTS, ...options.weights }
  const candidates: GuideSelector[] = []
  const allUnique: boolean[] = []

  const push = (kind: SelectorKind, expr: string): void => {
    if (!expr) return
    const selector: GuideSelector = { kind, expr, weight: weights[kind] }
    const check = verify(selector, element, root)
    if (!check.usable) return
    if (candidates.some((item) => item.kind === kind && item.expr === expr)) return
    candidates.push(selector)
    allUnique.push(check.unique)
  }

  const guideKey = element.getAttribute('data-guide')
  if (guideKey) push('attr', `data-guide="${guideKey}"`)

  const id = element.getAttribute('id')
  if (id && !looksGeneratedId(id)) push('id', id)

  const name = element.getAttribute('name')
  if (name) push('name', name)

  const text = ownText(element)
  if (text && text.length <= maxText) push('text', text)

  if (options.includePath !== false) {
    const path = structurePath(element, root)
    if (path) push('path', path)
  }

  // 一条候选都留不下（元素被 display:none 遮住、或在 shadow root 里）时，
  // 至少给宿主播一个「点到了什么」的线索，别返回一个空对象让人猜。
  if (candidates.length === 0) {
    const path = structurePath(element, root)
    if (path) candidates.push({ kind: 'path', expr: path, weight: weights.path })
  }

  const target: GuideTarget = { candidates }

  const snapshot = collapse(element.outerHTML).slice(0, SNAPSHOT_LIMIT)
  if (snapshot) target.snapshot = snapshot

  const expect: GuideTarget['expect'] = { tag: element.tagName.toLowerCase() }
  if (text && text.length <= maxText) expect.textIncludes = text
  target.expect = expect

  // 每条候选都唯一 = 现在这份 DOM 上只有它；将来突然命中多个（例如列表加了一行）
  // 就按 miss 处理，正是我们要的告警。
  if (candidates.length > 0 && allUnique.every(Boolean)) target.match = { min: 1, max: 1 }

  return target
}

/** 用元素生成一个步骤骨架：target 采集好，文案留空给作者填。 */
export function toStep(
  element: Element,
  patch: Partial<GuideStep> = {},
  options: PickOptions = {},
): GuideStep {
  const step: GuideStep = {
    id: suggestStepId(element),
    target: describeTarget(element, options),
    placement: 'auto',
    content: { title: '', body: '' },
  }
  return { ...step, ...patch }
}

/** 步骤 id 的建议值：优先 data-guide，其次稳定 id，最后标签名。 */
export function suggestStepId(element: Element): string {
  const guideKey = element.getAttribute('data-guide')
  if (guideKey) return guideKey.replace(/[^\w-]+/g, '-')
  const id = element.getAttribute('id')
  if (id && !looksGeneratedId(id)) return id.replace(/[^\w-]+/g, '-')
  return element.tagName.toLowerCase()
}
