import { describeTarget, type PickOptions, type PickedElement } from './target'

/**
 * 拾取器的「交互」半边：进入拾取模式，用户点哪个元素就给哪个元素采一条候选链。
 *
 * 刻意不依赖任何框架与构建工具：一个 Promise、一层高亮框、若干 capture 监听。
 * 宿主（builder 页面、控制台、甚至一段临时脚本）拿到结果自己决定怎么用，
 * 内核不接管 UI，也不往页面里塞按钮。
 */

export interface PickModeOptions extends PickOptions {
  /** 在哪个文档里拾取，缺省 window.document（iframe 场景由宿主传入） */
  doc?: Document
  /** 顶部提示文案 */
  hint?: string
  /** 悬停时回报，宿主可以自己做联动高亮 */
  onHover?: (element: Element | null) => void
  /** 外部取消（组件卸载、切页） */
  signal?: AbortSignal
}

/** 同一时刻只允许一个拾取会话：新的一次会取消上一次。 */
let cancelCurrent: (() => void) | null = null

export function isPicking(): boolean {
  return cancelCurrent !== null
}

const STYLE_ID = 'taplu-picker-style'
const PRIMARY = 'var(--taplu-primary, #2563eb)'
const DEFAULT_HINT = '点击要高亮的元素（按住 Alt 选具体的子元素），Esc 取消'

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
 * 进入拾取模式，返回用户点中的元素与它的候选链；Esc / 外部取消返回 null。
 *
 * 注意事项都在实现里：所有监听走 capture 阶段，点哪儿都不会触发宿主页面的业务
 * （「点一下这个删除按钮」绝不能在采集阶段真的把数据删了）。
 */
export function pickElement(options: PickModeOptions = {}): Promise<PickedElement | null> {
  const doc = options.doc ?? (typeof document === 'undefined' ? null : document)
  if (!doc) return Promise.resolve(null)

  // 新会话接手时，先让旧的收摊（旧 Promise 以 null 结束，调用方不会被吊死）
  cancelCurrent?.()

  ensureStyle(doc)

  // 跨 realm 陷阱：iframe 里的元素不是宿主 realm 的 Element 实例，
  // 直接用 `instanceof Element` 会全部判 false（拾取器会静默失效）。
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
    // 采集阶段绝不能真的点下去：删除按钮、提交表单都会立刻生效
    event.preventDefault()
    event.stopPropagation()
    const raw = asElement(event.target) ?? hovered
    if (!raw) return
    // 按住 Alt 时不做提升：想要的就是这一刻点到的这个节点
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

/** 点容器里的文字时，默认提升到最近的 `data-guide` 祖先：作者标了它就是希望整块被讲。 */
const ESCALATE_DEPTH = 4

export interface ResolvePickTargetOptions {
  /** 是否允许提升到带 data-guide 的祖先，缺省 true（Alt 点选时传 false） */
  escalate?: boolean
  maxDepth?: number
}

/**
 * 把「用户实际点到的最里层元素」换算成「应该被讲解的元素」。
 *
 * 规则只有一条：**只在 `data-guide` 上提升**。
 * id 和文案常常落在叶子节点上，而 data-guide 是作者有意标注的语义块，
 * 点它内部任何位置都应该是「讲这块」。想精确到子元素就按住 Alt。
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

/** 提示条里那行短描述：`button#wz-next` 或 `div.pg-drop` 之类的可读形式 */
function describeShort(element: Element): string {
  const tag = element.tagName.toLowerCase()
  const id = element.getAttribute('id')
  if (id) return `${tag}#${id}`
  const guideKey = element.getAttribute('data-guide')
  if (guideKey) return `${tag}[data-guide="${guideKey}"]`
  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
  return text.length > 0 && text.length <= 20 ? `${tag}「${text}」` : tag
}
