import { driver as createDriver } from 'driver.js'
import type { Config as DriverConfig, DriveStep, Driver, Popover, PopoverDOM } from 'driver.js'
import 'driver.js/dist/driver.css'
import './renderer.css'

import type {
  ContentBlock,
  GuideAllow,
  GuideStep,
  GuideTheme,
  GuideRenderer,
  ResolvedStep,
  ShowContext,
} from '../types'

/**
 * driver.js 渲染层：TapLu 唯一的外部依赖（MIT 许可，已打包进产物）。
 *
 * 职责划分：driver.js 负责遮罩镂空、气泡定位、自动滚动与箭头绘制；
 * 步骤推进、下一步的允许条件、跨页续播与进度均不交给它。
 * 它只是 renderer 接口的一个实现，替换为自绘渲染或其他库时，controller 无需改动。
 */

export interface DriverRendererOptions {
  theme?: GuideTheme
  /** 是否允许 content.blocks 中的 html 块，缺省 false（仅渲染文本、图片与视频） */
  allowHtml?: boolean
}

const SIDE: Record<string, Popover['side']> = {
  top: 'top',
  right: 'right',
  bottom: 'bottom',
  left: 'left',
}

function renderBlock(block: ContentBlock, allowHtml: boolean): HTMLElement | null {
  switch (block.type) {
    case 'text': {
      const p = document.createElement('p')
      p.className = 'taplu-block taplu-block-text'
      p.textContent = block.text
      return p
    }
    case 'image': {
      const img = document.createElement('img')
      img.className = 'taplu-block taplu-block-image'
      img.src = block.src
      img.alt = block.alt ?? ''
      img.loading = 'lazy'
      return img
    }
    case 'video': {
      const video = document.createElement('video')
      video.className = 'taplu-block taplu-block-video'
      video.src = block.src
      video.controls = true
      video.playsInline = true
      return video
    }
    case 'html': {
      if (!allowHtml) return null
      const box = document.createElement('div')
      box.className = 'taplu-block taplu-block-html'
      box.innerHTML = block.html
      return box
    }
    default:
      return null
  }
}

/** 将 blocks 插入气泡正文之后、按钮之前 */
function injectBlocks(popover: PopoverDOM, blocks: ContentBlock[] | undefined, allowHtml: boolean): void {
  const existing = popover.wrapper.querySelector('.taplu-blocks')
  existing?.remove()
  if (!blocks || blocks.length === 0) return

  const box = document.createElement('div')
  box.className = 'taplu-blocks'
  for (const block of blocks) {
    const node = renderBlock(block, allowHtml)
    if (node) box.appendChild(node)
  }
  if (box.childElementCount === 0) return

  if (popover.footer?.parentElement) {
    popover.footer.parentElement.insertBefore(box, popover.footer)
  } else {
    popover.wrapper.appendChild(box)
  }
}

/** 在气泡底部左侧插入「跳过」按钮；driver.js 的 showButtons 只支持上一步/下一步/关闭 */
function injectSkip(popover: PopoverDOM, text: string, onClick: () => void): void {
  popover.wrapper.querySelector('.taplu-skip')?.remove()
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'taplu-skip'
  button.textContent = text
  button.addEventListener('click', (event) => {
    event.preventDefault()
    onClick()
  })
  const footer = popover.footer
  if (footer?.parentElement) footer.parentElement.insertBefore(button, footer)
  else popover.wrapper.appendChild(button)
}

const A11Y_TITLE_ID = 'taplu-popover-title'
const A11Y_DESC_ID = 'taplu-popover-desc'

/** 系统设置了「减少动态效果」时不做动画 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 气泡内可聚焦元素，按 DOM 顺序；父级隐藏（display:none）的按钮不计入 */
function focusables(root: HTMLElement): HTMLElement[] {
  const nodes = root.querySelectorAll<HTMLElement>(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  )
  return Array.from(nodes).filter((el) => !el.hasAttribute('disabled') && el.tabIndex >= 0)
}

/**
 * 把气泡标记为对话框，把焦点收进气泡，并让 Tab 在气泡内循环。
 *
 * driver.js 只负责绘制，不提供任何语义或焦点管理：屏幕阅读器读到的是一个普通 div，
 * 键盘用户按 Tab 会跑到气泡外的页面元素上。这里补上 role / aria-* / tabindex 与焦点环路。
 */
function applyA11y(popover: PopoverDOM, allowClose: boolean): void {
  const wrapper = popover.wrapper
  wrapper.setAttribute('role', 'dialog')
  wrapper.setAttribute('aria-modal', 'true')
  wrapper.setAttribute('tabindex', '-1')

  const title = popover.title
  const description = popover.description
  if (title && title.textContent) {
    title.id = A11Y_TITLE_ID
    wrapper.setAttribute('aria-labelledby', A11Y_TITLE_ID)
  }
  if (description && description.textContent) {
    description.id = A11Y_DESC_ID
    wrapper.setAttribute('aria-describedby', A11Y_DESC_ID)
  }

  const closeButton = popover.closeButton
  if (closeButton) {
    if (allowClose) closeButton.setAttribute('aria-label', '关闭引导')
    else closeButton.setAttribute('aria-hidden', 'true')
  }

  // 遮罩只是装饰，别让屏幕阅读器读到。遮罩在气泡之后才插入 DOM，
  // 因此这里立刻设一次、下一帧再设一次，覆盖两种渲染时序。
  const markOverlay = (): void => {
    document.querySelectorAll('.driver-overlay').forEach((overlay) => {
      overlay.setAttribute('aria-hidden', 'true')
    })
  }
  markOverlay()
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(markOverlay)

  if (wrapper.dataset.tapluA11y === '1') return
  wrapper.dataset.tapluA11y = '1'
  wrapper.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return
    const items = focusables(wrapper)
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) {
      event.preventDefault()
      wrapper.focus()
      return
    }
    const active = document.activeElement
    const inside = active instanceof Node && wrapper.contains(active)
    if (!inside) {
      event.preventDefault()
      first.focus()
      return
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    } else if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    }
  })

  // 焦点移入气泡。用 wrapper 本身（tabindex=-1）而不是第一个按钮：
  // 屏幕阅读器会先读标题与正文，用户再按 Tab 逐个走按钮。
  if (!(document.activeElement instanceof Node) || !wrapper.contains(document.activeElement)) {
    wrapper.focus({ preventScroll: true })
  }
}

export function driverRenderer(options: DriverRendererOptions = {}): GuideRenderer {
  const allowHtml = options.allowHtml === true
  let instance: Driver | null = null
  let current: ResolvedStep | null = null
  let context: ShowContext | null = null
  /** 宿主主动 hide/destroy 期间置真，用来区分「用户关闭」与「我们自己收掉」 */
  let disposing = false
  /** onClose 回调里会再次走到 hide()，用它挡住同一次关闭的重复通知 */
  let notifying = false
  /** 引导开始前的焦点，收掉后还回去 */
  let returnFocus: HTMLElement | null = null

  /** 视口监听的挂载点与防抖计时器 */
  let viewportWatch: { win: Window; vv: VisualViewport | null; timer: number | null } | null = null

  /**
   * 重新定位气泡（防抖 150 毫秒）。
   *
   * 手机上软键盘弹出、地址栏收起都会改视口尺寸，而 driver.js 只在自己那套
   * 时机里算位置，不会跟进。这里补一层：视口一变就让渲染层重算，
   * 免得气泡被键盘挡住、或者停在已经滚走的位置。
   */
  function scheduleRefresh(): void {
    const watch = viewportWatch
    if (!watch) return
    if (watch.timer !== null) watch.win.clearTimeout(watch.timer)
    watch.timer = watch.win.setTimeout(() => {
      if (!viewportWatch) return
      viewportWatch.timer = null
      if (instance?.isActive()) {
        try {
          instance.refresh()
        } catch {
          /* 重算失败不影响已经画出来的东西 */
        }
      }
    }, 150)
  }

  function bindViewport(): void {
    if (viewportWatch || typeof window === 'undefined') return
    const vv = typeof window.visualViewport === 'object' ? window.visualViewport : null
    viewportWatch = { win: window, vv, timer: null }
    window.addEventListener('resize', scheduleRefresh)
    vv?.addEventListener('resize', scheduleRefresh)
    vv?.addEventListener('scroll', scheduleRefresh)
  }

  function unbindViewport(): void {
    const watch = viewportWatch
    if (!watch) return
    watch.win.removeEventListener('resize', scheduleRefresh)
    watch.vv?.removeEventListener('resize', scheduleRefresh)
    watch.vv?.removeEventListener('scroll', scheduleRefresh)
    if (watch.timer !== null) watch.win.clearTimeout(watch.timer)
    viewportWatch = null
  }

  function notifyUserClose(target: ShowContext): void {
    if (notifying) return
    notifying = true
    try {
      target.onClose()
    } finally {
      notifying = false
    }
  }

  function theme(): GuideTheme {
    return { ...options.theme, ...context?.theme }
  }

  function allow(): GuideAllow {
    return current?.step.allow ?? {}
  }

  function ensure(): Driver {
    if (!instance) {
      instance = createDriver({ steps: [], animate: true, duration: 220, showButtons: [] })
    }
    return instance
  }

  /** 点击遮罩或页面其他区域时的行为，对应契约中的 allow.clickOutside */
  function handleInteraction(region: string): false | void {
    if (!context) return undefined
    if (region !== 'outside') return undefined

    const policy = allow().clickOutside ?? 'ignore'
    if (policy === 'block') return false
    if (policy === 'skip') {
      context.onSkip()
      return false
    }
    return undefined
  }

  function buildStep(resolved: ResolvedStep): DriveStep {
    const step: GuideStep = resolved.step
    const content: NonNullable<GuideStep['content']> = step.content ?? {}
    const index = context?.index ?? 0
    const total = context?.total ?? 1
    const isLast = index >= total - 1
    const permissions = step.allow ?? {}
    const advance = step.advance ?? { mode: 'click' }

    // 需要用户实际操作的步骤：不提供「下一步」按钮
    const buttons: NonNullable<Popover['showButtons']> = []
    if (permissions.previous !== false && index > 0) buttons.push('previous')
    if (advance.mode !== 'action') buttons.push('next')
    if (permissions.close !== false) buttons.push('close')

    const popover: Popover = {
      title: content.title,
      description: content.body,
      side: SIDE[step.placement ?? 'auto'] ?? undefined,
      align: 'center',
      showButtons: buttons,
      showProgress: total > 1,
      progressText: total > 1 ? `${index + 1} / ${total}` : '',
      nextBtnText: isLast ? '完成' : '下一步',
      prevBtnText: '上一步',
      closeBtnLabel: '关闭',
      onNextClick: () => context?.onNext(),
      onPrevClick: () => context?.onPrev(),
      onCloseClick: () => context?.onClose(),
      onPopoverRender: (popoverDom) => {
        injectBlocks(popoverDom, content.blocks, allowHtml)
        if (permissions.skip === true) {
          injectSkip(popoverDom, step.skipBtnText ?? '跳过', () => context?.onSkip())
        }
        applyA11y(popoverDom, permissions.close !== false)
      },
    }

    return {
      element: resolved.element ?? undefined,
      popover,
      disableActiveInteraction: false,
      scrollIntoView: step.highlight?.scrollIntoView !== false,
      data: { stepId: step.id, hitLevel: resolved.hitLevel },
    }
  }

  function restoreFocus(): void {
    const target = returnFocus
    returnFocus = null
    if (target && target.isConnected) target.focus({ preventScroll: true })
  }

  return {
    mount(): void {
      ensure()
    },

    show(resolved: ResolvedStep, ctx: ShowContext): void {
      if (!current) {
        const active = document.activeElement
        returnFocus = active instanceof HTMLElement ? active : null
      }
      current = resolved
      context = ctx
      const driverInstance = ensure()
      const step = resolved.step
      const highlight = step.highlight ?? {}
      const permissions = step.allow ?? {}
      const merged = theme()

      const reduced = prefersReducedMotion()
      const config: DriverConfig = {
        animate: !reduced,
        duration: reduced ? 0 : 220,
        smoothScroll: true,
        allowClose: permissions.close !== false,
        allowScroll: false,
        allowKeyboardControl: permissions.keyboard !== false,
        overlayColor: highlight.maskColor ?? merged.overlayColor ?? 'rgb(9, 16, 29)',
        // driver.js 仅支持遮罩整体透明度，mask:false 时置为 0
        overlayOpacity: highlight.mask === false ? 0 : (merged.overlayOpacity ?? 0.6),
        stagePadding: highlight.padding ?? merged.stagePadding ?? 8,
        stageRadius: highlight.radius ?? merged.stageRadius ?? 12,
        overlayClickBehavior: 'none',
        showButtons: [],
        onInteraction: (_element, _step, opts) => handleInteraction(opts.region),
        // ESC 由 driver.js 内部直接销毁，不经过 onCloseClick；× 按钮会同时触发两者。
        // 因此这里按「是否我们自己收掉的」判断，避免漏通知又不重复通知。
        onDestroyed: () => {
          const target = context
          const userClosed = !disposing && current !== null
          current = null
          if (userClosed && target) notifyUserClose(target)
        },
      }

      bindViewport()
      driverInstance.setConfig(config)
      driverInstance.highlight(buildStep(resolved))
    },

    hide(): void {
      disposing = true
      try {
        if (instance?.isActive()) instance.destroy()
      } finally {
        disposing = false
      }
      current = null
      context = null
      restoreFocus()
    },

    destroy(): void {
      unbindViewport()
      disposing = true
      try {
        if (instance?.isActive()) instance.destroy()
      } finally {
        disposing = false
      }
      instance = null
      current = null
      context = null
      restoreFocus()
    },

    /** 超时提醒之类的小气泡提示 */
    nudge(message: string): void {
      if (instance?.isActive()) instance.nudge(message)
    },

    /** 宿主布局变化（比如侧栏展开）后重新定位气泡 */
    refresh(): void {
      if (instance?.isActive()) instance.refresh()
    },
  }
}
