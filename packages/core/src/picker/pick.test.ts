import { describe, expect, it } from 'vitest'

import { resolvePickTarget } from './pick'

/**
 * 点容器里的文字时该讲哪一块 —— 这条规则决定了拾取器是否好用。
 * 规则只有一条：只在 `data-guide` 上提升，Alt 时完全不提升。
 */

const mount = (html: string): void => {
  document.body.innerHTML = html
}

describe('resolvePickTarget', () => {
  it('点在 data-guide 容器内的文字上，提升到那个容器', () => {
    mount(
      '<div id="wz-drop" data-guide="upload"><p>点击或拖拽 Excel 到这里</p><span>支持 xlsx</span></div>',
    )
    const paragraph = document.querySelector('p') as Element

    expect(resolvePickTarget(paragraph)).toBe(document.querySelector('#wz-drop'))
  })

  it('元素自己就有 data-guide 时不提升', () => {
    mount('<button data-guide="next"><span>下一步</span></button>')
    const button = document.querySelector('button') as Element

    expect(resolvePickTarget(button)).toBe(button)
  })

  it('只在 id 上不提升（id 常在叶子上，提升会讲错东西）', () => {
    mount('<div id="panel"><button id="wz-save">保存</button></div>')
    const button = document.querySelector('button') as Element

    expect(resolvePickTarget(button)).toBe(button)
  })

  it('超过深度上限就不追了，避免点到 body 上', () => {
    mount(
      '<div data-guide="far"><div><div><div><div><b id="deep">文字</b></div></div></div></div></div>',
    )
    const deep = document.querySelector('#deep') as Element

    expect(resolvePickTarget(deep, { maxDepth: 3 })).toBe(deep)
    expect(resolvePickTarget(deep, { maxDepth: 10 })).toBe(document.querySelector('[data-guide]'))
  })

  it('Alt 点选（escalate: false）时永远返回点到的那个元素', () => {
    mount('<div data-guide="upload"><p id="inner">拖到这里</p></div>')
    const paragraph = document.querySelector('p') as Element

    expect(resolvePickTarget(paragraph, { escalate: false })).toBe(paragraph)
  })
})
