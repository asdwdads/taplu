import { describeTarget, type PickOptions, type PickedElement } from './target'

/**
 * 拾取器的交互部分：进入拾取模式后，用户点击哪个元素，就为该元素采集一组候选选择器。
 *
 * 不依赖任何框架与构建工具，仅使用一个 Promise、一层高亮框与若干 capture 监听。
 * 结果交由宿主（builder 页面、控制台或临时脚本）自行使用：内核不接管界面，
 * 也不向页面插入按钮。
 */

export interface PickModeOptions extends PickOptions {
  /** 拾取所在的文档，缺省 window.document（iframe 场景由宿主传入） */
  doc?: Document
  /** 顶部提示文案 */
  hint?: string
  /** 悬停回调，宿主可据此实现联动高亮 */
  onHover?: (element: Element | null) => void
  /** 外部取消信号（组件卸载、切换页面） */
  signal?: AbortSignal
}

/** 同一时刻只允许一个拾取会话：新的一次会取消上一次。 */
let cancelCurrent: (() => void) | null = null

export function isPicking(): boolean {
  return cancelCurrent !== null
}

const STYLE_ID = 'taplu-picker-style'
const PRIMARY = 'var(--taplu-primary, #2563eb)'
const DEFAULT_HINT = '点击要高亮的锚点元素；按住 Alt 选择具体子元素；Esc 取消'

const CSS = `
[data-taplu-picker] { box-sizing: border-box; }
[data-taplu-picker="box"] {
  position: fixed; left: 0; top: 0; width: 0; height: 0;
  pointer-events: none; z-index: 2147483000;
  border: 2px solid ${PRIMARY}; border-radius: 6px;
  background: rgba(37, 99, 235, 0.12);
  box-shadow: 0 0 0 200vmax rgba(15, 23, 42, 0.18);
  transition: left 60ms linear, top 60ms linear, width 60ms linear, height 60ms linear;
}
[data-taplu-picker="hint"] {
  position: fixed; left: 50%; top: 16px; transform: translateX(-50%);
  pointer-events: none; z-index: 2147483001;
  display: flex; align-items: center; gap: 8px;
  padding: 8px 14px; border-radius: 999px;
  background: rgba(15, 23, 42, 0.92); color: #f8fafc;
  font: 500 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  box-shadow: 0 6px 24px rgba(15, 23, 42, 0.28);
  max-width: min(90vw, 560px);
}
[data-taplu-picker="hint"] code {
  font: 600 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #93c5fd; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
`

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  ;(doc.head ?? doc.documentElement).appendChild(style)
}

/**
 * 进入拾取模式，返回用户点中的元素及其候选选择器；按 Esc 或外部取消时返回 null。
 *
 * 所有监听均注册在 capture 阶段：拾取过程中不会触发宿主页面的业务逻辑，
 * 例如采集「删除」按钮时不会真正删除数据。
 */
export function pickElement(options: PickModeOptions = {}): Promise<PickedElement | null> {
  const doc = options.doc ?? (typeof document === 'undefined' ? null : document)
  if (!doc) return Promise.resolve(null)

  // 新会话开始时先结束旧会话（旧 Promise 以 null 结束，调用方不会持续等待）
  cancelCurrent?.()

  ensureStyle(doc)

  // 跨 realm 注意：iframe 内的元素不是宿主 realm 的 Element 实例，
  // 直接使用 `instanceof Element` 会全部判为 false，导致拾取器静默失效。
  const ElementOfDoc = (doc.defaultView?.Element ?? Element) as typeof Element
  const asElement = (node: EventTarget | null): Element | null =>
    node && node instanceof ElementOfDoc ? (node as Element) : null

  const box = doc.createElement('div')
  box.setAttribute('data-taplu-picker', 'box')
  const hint = doc.createElement('div')
  hint.setAttribute('data-taplu-picker', 'hint')
  hint.textContent = options.hint ?? DEFAULT_HINT
  const label = doc.createElement('code')
  hint.appendChild(label)

  const host = doc.body ?? doc.documentElement
  host.appendChild(box)
  host.appendChild(hint)

  let hovered: Element | null = null
  let settled = false
  let resolve: (value: PickedElement | null) => void = () => undefined
  const promise = new Promise<PickedElement | null>((done) => {
    resolve = done
  })
  const previousCursor = doc.documentElement.style.cursor
  doc.documentElement.style.cursor = 'crosshair'

  const isOwn = (node: EventTarget | null): boolean =>
    asElement(node)?.closest('[data-taplu-picker]') !== null

  const place = (target: Element | null): void => {
    if (!target) {
      box.style.width = '0px'
      box.style.height = '0px'
      label.textContent = ''
      return
    }
    const rect = target.getBoundingClientRect()
    box.style.left = `${Math.round(rect.left)}px`
    box.style.top = `${Math.round(rect.top)}px`
    box.style.width = `${Math.round(rect.width)}px`
    box.style.height = `${Math.round(rect.height)}px`
    label.textContent = `已选：${describeShort(target)}`
  }

  const onMove = (event: MouseEvent): void => {
    if (isOwn(event.target)) return
    const target = asElement(event.target)
    if (target === hovered) return
    hovered = target
    place(target)
    options.onHover?.(target)
  }

  const onScroll = (): void => place(hovered)

  const onClick = (event: MouseEvent): void => {
    if (isOwn(event.target)) return
    // 采集阶段不得真正触发点击：删除按钮与表单提交会立即生效
    event.preventDefault()
    event.stopPropagation()
    const raw = asElement(event.target) ?? hovered
    if (!raw) return
    // 按住 Alt 时不提升到祖先元素，返回当前点中的节点
    const target = resolvePickTarget(raw, { escalate: !event.altKey })
    finish({ element: target, target: describeTarget(target, options) })
  }

  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    finish(null)
  }

  const onContext = (event: MouseEvent): void => {
    event.preventDefault()
    finish(null)
  }

  const cleanup = (): void => {
    doc.removeEventListener('mousemove', onMove, true)
    doc.removeEventListener('click', onClick, true)
    doc.removeEventListener('contextmenu', onContext, true)
    doc.removeEventListener('scroll', onScroll, true)
    doc.removeEventListener('keydown', onKey, true)
    doc.defaultView?.removeEventListener('resize', onScroll)
    options.signal?.removeEventListener('abort', onAbort)
    doc.documentElement.style.cursor = previousCursor
    box.remove()
    hint.remove()
    hovered = null
    if (cancelCurrent === cancel) cancelCurrent = null
  }

  function onAbort(): void {
    finish(null)
  }

  function finish(picked: PickedElement | null): void {
    if (settled) return
    settled = true
    cleanup()
    resolve(picked)
  }

  const cancel = (): void => finish(null)
  cancelCurrent = cancel

  doc.addEventListener('mousemove', onMove, true)
  doc.addEventListener('click', onClick, true)
  doc.addEventListener('contextmenu', onContext, true)
  doc.addEventListener('scroll', onScroll, true)
  doc.addEventListener('keydown', onKey, true)
  doc.defaultView?.addEventListener('resize', onScroll)
  options.signal?.addEventListener('abort', onAbort)

  return promise
}

/** 点到容器内文字时，默认提升到最近的 `data-guide` 祖先元素：该标记表示整块需要讲解。 */
const ESCALATE_DEPTH = 4

export interface ResolvePickTargetOptions {
  /** 是否允许提升到带 data-guide 的祖先元素，缺省 true（Alt 点选时传 false） */
  escalate?: boolean
  maxDepth?: number
}

/**
 * 将用户实际点中的最内层元素，换算为应被讲解的元素。
 *
 * 规则仅一条：**只在 `data-guide` 上提升**。
 * id 与文案通常落在叶子节点上，而 data-guide 是作者显式标注的语义块，
 * 点击其内部任意位置都应讲解该块。需要精确到子元素时按住 Alt。
 */
export function resolvePickTarget(
  element: Element,
  options: ResolvePickTargetOptions = {},
): Element {
  if (options.escalate === false) return element
  if (element.getAttribute('data-guide')) return element

  const maxDepth = options.maxDepth ?? ESCALATE_DEPTH
  let current: Element | null = element.parentElement
  for (let depth = 0; current && depth < maxDepth; depth += 1) {
    if (current.getAttribute('data-guide')) return current
    current = current.parentElement
  }
  return element
}

/** 提示条中的短描述，采用 `button#wz-next` 或 `div.pg-drop` 的可读形式 */
function describeShort(element: Element): string {
  const tag = element.tagName.toLowerCase()
  const id = element.getAttribute('id')
  if (id) return `${tag}#${id}`
  const guideKey = element.getAttribute('data-guide')
  if (guideKey) return `${tag}[data-guide="${guideKey}"]`
  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
  return text.length > 0 && text.length <= 20 ? `${tag}「${text}」` : tag
}
