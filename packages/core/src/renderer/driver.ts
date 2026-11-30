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
 * driver.js 渲染层 —— TapLu 唯一的外部依赖（MIT，被打进产物）。
 *
 * 分工：driver.js 负责「把东西画出来」（遮罩挖洞、气泡定位、自动滚动、箭头），
 * 我们不负责的那部分——走哪一步、什么时候允许下一步、跨页、进度——
 * 一个字都不交给它。它只是 renderer 接口的一个实现，将来换成自绘或别的库，
 * controller 一行都不用改。
 */

export interface DriverRendererOptions {
  theme?: GuideTheme
  /** 允许 content.blocks 里的 html 块，缺省 false（默认只放文本/图片/视频） */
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

/** 把 blocks 插到气泡正文之后、按钮之前 */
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

export function driverRenderer(options: DriverRendererOptions = {}): GuideRenderer {
  const allowHtml = options.allowHtml === true
  let instance: Driver | null = null
  let current: ResolvedStep | null = null
  let context: ShowContext | null = null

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

  /** 点遮罩/页面其它地方时的行为，直接对应契约里的 allow.clickOutside */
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

    // 需要用户真操作才放行的步骤：不给他「下一步」按，逼他动手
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
      onPopoverRender: (popoverDom) => injectBlocks(popoverDom, content.blocks, allowHtml),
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
        // driver.js 只有「遮罩整体透明度」，mask:false 用 0 让它看不见
        overlayOpacity: highlight.mask === false ? 0 : (merged.overlayOpacity ?? 0.6),
        stagePadding: highlight.padding ?? merged.stagePadding ?? 8,
        stageRadius: highlight.radius ?? merged.stageRadius ?? 12,
        overlayClickBehavior: 'none',
        showButtons: [],
        onInteraction: (_element, _step, opts) => handleInteraction(opts.region),
        onDestroyed: () => {
          current = null
        },
      }

      driverInstance.setConfig(config)
      driverInstance.highlight(buildStep(resolved))
    },

    hide(): void {
      if (instance?.isActive()) instance.destroy()
      current = null
    },

    destroy(): void {
      if (instance?.isActive()) instance.destroy()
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
