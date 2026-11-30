import { beforeEach, describe, expect, it } from 'vitest'

import { isVisible, matchesExpect, resolveTarget, waitForTarget } from './resolver'
import type { GuideTarget } from './types'

/**
 * 这些测试盯的是「页面的 class 被谁改了，教程还能不能活」。
 * 越靠后的用例越像事故现场：id 改了、文案挪了、元素被换成 div、
 * 目标被 display:none 藏起来——每一种都要求对应的兜底真的接住。
 */

function mount(html: string): void {
  document.body.innerHTML = html
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('候选链命中顺序', () => {
  it('第一顺位命中时 hitLevel 为 0', () => {
    mount('<button data-guide="upload" id="wz-drop">上传</button>')

    const target: GuideTarget = {
      candidates: [
        { kind: 'attr', expr: 'data-guide="upload"' },
        { kind: 'id', expr: 'wz-drop' },
      ],
    }

    const result = resolveTarget(target)
    expect(result.element?.id).toBe('wz-drop')
    expect(result.hitLevel).toBe(0)
    expect(result.triedSelectors).toHaveLength(1)
  })

  it('语义属性被删掉后降级到 id 候选', () => {
    mount('<button id="wz-drop">上传</button>')

    const target: GuideTarget = {
      candidates: [
        { kind: 'attr', expr: 'data-guide="upload"' },
        { kind: 'id', expr: 'wz-drop' },
      ],
    }

    const result = resolveTarget(target)
    expect(result.element?.id).toBe('wz-drop')
    expect(result.hitLevel).toBe(1)
    expect(result.triedSelectors).toEqual(['attr:data-guide="upload"', 'id:wz-drop'])
  })

  it('id 也改了还能靠文案认出它', () => {
    mount('<div class="drop"><span>点击或拖拽 Excel 到这里</span></div>')

    const target: GuideTarget = {
      candidates: [
        { kind: 'attr', expr: 'data-guide="upload"' },
        { kind: 'text', expr: '点击或拖拽 Excel 到这里' },
      ],
    }

    const result = resolveTarget(target)
    expect(result.element?.tagName.toLowerCase()).toBe('span')
    expect(result.hitLevel).toBe(1)
  })

  it('weight 高的候选先试，与书写顺序无关', () => {
    mount('<div class="wrap"><button class="go">下一步</button></div>')

    const target: GuideTarget = {
      candidates: [
        { kind: 'css', expr: '.wrap .go', weight: 10 },
        { kind: 'css', expr: '.wrap > button', weight: 90 },
      ],
    }

    const result = resolveTarget(target)
    expect(result.hitLevel).toBe(0)
    expect(result.triedSelectors[0]).toBe('css:.wrap > button')
  })
})

describe('expect 与可见性把关', () => {
  it('tag 对不上就不算命中，继续下一条', () => {
    mount('<div data-guide="upload">假的</div><button data-guide="upload">真的</button>')

    const target: GuideTarget = {
      candidates: [{ kind: 'attr', expr: 'data-guide="upload"' }],
      expect: { tag: 'button' },
    }

    const result = resolveTarget(target)
    expect(result.element?.tagName.toLowerCase()).toBe('button')
  })

  it('文案不符合 textIncludes 时跳过', () => {
    mount('<button data-guide="next">取消</button>')

    const target: GuideTarget = {
      candidates: [{ kind: 'attr', expr: 'data-guide="next"' }],
      expect: { textIncludes: '下一步' },
    }

    expect(resolveTarget(target).element).toBeNull()
  })

  it('display:none 的元素不算可用目标', () => {
    mount('<button data-guide="upload" style="display:none">上传</button>')

    const el = document.querySelector('[data-guide="upload"]')
    expect(el).not.toBeNull()
    expect(isVisible(el as Element)).toBe(false)

    const target: GuideTarget = { candidates: [{ kind: 'attr', expr: 'data-guide="upload"' }] }
    expect(resolveTarget(target).element).toBeNull()
  })

  it('expect 匹配与文本折叠对得上（多余空白不影响）', () => {
    mount('<button>  上传   文件 </button>')
    const el = document.querySelector('button') as Element
    expect(matchesExpect(el, { textIncludes: '上传 文件' })).toBe(true)
  })
})

describe('全部落空', () => {
  it('返回 element null 且 hitLevel 为 -1，并记录尝试过的选择器', () => {
    mount('<div>空页面</div>')

    const target: GuideTarget = {
      candidates: [
        { kind: 'attr', expr: 'data-guide="upload"' },
        { kind: 'id', expr: 'wz-drop' },
        { kind: 'css', expr: '.no-such-thing' },
      ],
    }

    const result = resolveTarget(target)
    expect(result.element).toBeNull()
    expect(result.hitLevel).toBe(-1)
    expect(result.triedSelectors).toHaveLength(3)
  })

  it('手写选择器语法错误不会让整条引导崩掉', () => {
    mount('<button id="go">走</button>')

    const target: GuideTarget = {
      candidates: [
        { kind: 'css', expr: 'div[[[', weight: 99 },
        { kind: 'id', expr: 'go' },
      ],
    }

    const result = resolveTarget(target)
    expect(result.element?.id).toBe('go')
  })
})

describe('waitForTarget', () => {
  it('元素晚一点出现也能等到', async () => {
    const target: GuideTarget = { candidates: [{ kind: 'id', expr: 'late' }] }

    const promise = waitForTarget(target, { timeoutMs: 800, intervalMs: 20 })
    setTimeout(() => {
      const button = document.createElement('button')
      button.id = 'late'
      document.body.appendChild(button)
    }, 30)

    const result = await promise
    expect(result.element?.id).toBe('late')
  })

  it('超时返回 null 而不是抛错', async () => {
    const target: GuideTarget = { candidates: [{ kind: 'id', expr: 'never' }] }
    const result = await waitForTarget(target, { timeoutMs: 60, intervalMs: 20 })
    expect(result.element).toBeNull()
    expect(result.hitLevel).toBe(-1)
  })
})
