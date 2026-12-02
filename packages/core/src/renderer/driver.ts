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

export function driverRenderer(options: DriverRendererOptions = {}): GuideRenderer {
  const allowHtml = options.allowHtml === true
  let instance: Driver | null = null
  let current: ResolvedStep | null = null
  let context: ShowContext | null = null
  /** 宿主主动 hide/destroy 期间置真，用来区分「用户关闭」与「我们自己收掉」 */
  let disposing = false
  /** onClose 回调里会再次走到 hide()，用它挡住同一次关闭的重复通知 */
  let notifying = false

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

  return {
    mount(): void {
      ensure()
    },

    show(resolved: ResolvedStep, ctx: ShowContext): void {
      current = resolved
      context = ctx
      const driverInstance = ensure()
      const step = resolved.step
      const highlight = step.highlight ?? {}
      const permissions = step.allow ?? {}
      const merged = theme()

      const config: DriverConfig = {
        animate: true,
        duration: 220,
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
    },

    destroy(): void {
      disposing = true
      try {
        if (instance?.isActive()) instance.destroy()
      } finally {
        disposing = false
      }
      instance = null
      current = null
      context = null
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
